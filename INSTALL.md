# Installing Sankofa

[What Sankofa is](README.md)

This page is about what Sankofa adds to a Kubernetes cluster.

## What you will get

| Application | What it gives you | Cozystack | Any Kubernetes | Your own computer |
|---|---|---|---|---|
| Sankofa Griot | The memory of a cluster: every object as it was at any moment, deleted ones too, with diffs and restores | yes, in a cluster made by Cozystack's Kubernetes application | yes | with [kind](https://kind.sigs.k8s.io) |
| Sankofa Handbook | This documentation as a site | yes | yes | with kind |
| All add-ons | Griot, and with it Kgotla, Polyrhythm, Credits, and the dictionary of cards and quests in the cluster | no: they change how the API of the cluster answers, so whoever runs the cluster installs them by hand | yes, from the manifests | with kind |
| `sankofa` | The command that reads all of these | | | Linux and macOS |

[The README](README.md#what-it-does-for-a-cluster) explains the names.

## In Cozystack

### What you need

- Cozystack 1.7.0 or later, the first release whose `cozypkg` can connect a repository.
- For connecting it, administrator access to the Cozystack cluster, and the command `flux`, which `cozypkg` calls. The [Flux documentation](https://fluxcd.io/flux/installation/#install-the-flux-cli) says how to install it. For ordering, access to a tenant.
- For Griot, a cluster made by Cozystack's Kubernetes application in the same tenant, with a storage class. Griot requests 0.1 CPU and 256 MiB of memory in that cluster, uses up to 1 GiB, and takes a volume of 10 GiB.
- For the handbook, 0.1 CPU and 64 MiB in the tenant's quota.

### Get cozypkg

Linux, amd64 (for arm64 replace `amd64` in all names):

```bash
curl -fsSLO https://github.com/cozystack/cozystack/releases/download/v1.8.1/cozypkg-linux-amd64.tar.gz
curl -fsSLO https://github.com/cozystack/cozystack/releases/download/v1.8.1/cozypkg-checksums.txt
sha256sum --check --ignore-missing cozypkg-checksums.txt
tar -xzf cozypkg-linux-amd64.tar.gz cozypkg
sudo install cozypkg /usr/local/bin/
```

macOS, Apple silicon (for Intel replace `arm64` with `amd64`):

```bash
curl -fsSLO https://github.com/cozystack/cozystack/releases/download/v1.8.1/cozypkg-darwin-arm64.tar.gz
curl -fsSLO https://github.com/cozystack/cozystack/releases/download/v1.8.1/cozypkg-checksums.txt
shasum -a 256 --check --ignore-missing cozypkg-checksums.txt
tar -xzf cozypkg-darwin-arm64.tar.gz cozypkg
sudo install cozypkg /usr/local/bin/
```

### Administrator: connect the repository

```bash
cozypkg tap oci://ghcr.io/sankofa-media/sankofa/catalog:v0.1.0
```

This registers the repository. Then create a `Package`, which offers the applications to the tenants:

```bash
kubectl apply -f - <<EOF
apiVersion: cozystack.io/v1alpha1
kind: Package
metadata:
  name: sankofa.apps
spec:
  variant: default
EOF
```

`cozypkg add sankofa.apps` does the same and asks questions in the terminal: first which variant to take, and there is one, so press Enter.

The applications are there when this lists two:

```bash
kubectl get applicationdefinitions | grep sankofa
```

### Tenant: order Griot

In the dashboard, open **Art and Culture** in the catalog, choose **Sankofa Griot**, give it a name, and set `cluster` to the name of your Kubernetes cluster.

The same as a manifest, for a tenant called `example` and a cluster called `my-cluster`:

```yaml
apiVersion: apps.cozystack.io/v1alpha1
kind: SankofaGriot
metadata:
  name: demo
  namespace: tenant-example
spec:
  cluster: my-cluster
```

| Setting | Default | Meaning |
|---|---|---|
| `cluster` | required | Name of the Kubernetes cluster in this tenant. |
| `size` | `10Gi` | Size of the volume with the memory, in that cluster. |
| `storageClass` | the default one | Storage class in that cluster. |
| `maxAge` | `720h` | Changes older than this are forgotten. The latest state of every object stays. |
| `tombstoneTTL` | `2160h` | Deleted objects are forgotten entirely after this. |
| `excludeNamespaces` | none | Namespaces to leave out. |

A cluster has one memory, so order Griot once for each cluster. It is ready when the cluster's API lists the memory. Use the kubeconfig of that cluster:

```bash
kubectl wait apiservice v1alpha1.history.sankofa.kuberoot.dev --for=condition=Available --timeout=5m
```

Now [delete something and bring it back](#delete-something-and-bring-it-back).

### Tenant: order the handbook

```yaml
apiVersion: apps.cozystack.io/v1alpha1
kind: SankofaHandbook
metadata:
  name: demo
  namespace: tenant-example
spec: {}
```

It needs no settings. Open it from your computer:

```bash
kubectl -n tenant-example port-forward service/sankofa-handbook-demo 8080:80
```

It is then at http://127.0.0.1:8080. To publish it, set `host` to a name that leads to the ingress of the tenant; the certificate comes from cert-manager.

### Update and remove

To update, the administrator runs `cozypkg tap` with the new version.

A tenant removes an order in the dashboard, or with

```bash
kubectl -n tenant-example delete sankofagriots.apps.cozystack.io demo
```

The volume with the memory stays in your Kubernetes cluster, in the namespace `sankofa-griot-demo`, and an order with the same name continues it. If you don't need it any more, delete that namespace. The administrator takes the applications out of the catalog with

```bash
cozypkg del sankofa.apps
cozypkg untap sankofa.apps
```

Remove the orders first: afterwards nothing manages them any more.

## On any Kubernetes

You need Helm 3.8 or later, administrator rights, and for Griot a default storage class.

### Griot

```bash
helm install griot oci://ghcr.io/sankofa-media/sankofa/charts/griot --version 0.1.0 \
  --namespace griot --create-namespace --wait
kubectl wait apiservice v1alpha1.history.sankofa.kuberoot.dev --for=condition=Available --timeout=5m
```

Griot reads every object of the cluster, and keeps no values of Secrets. Whoever may read an object may read its past, and nobody else. [Running Griot](docs/griot.md#running-it) has the settings, and how to keep the memory in PostgreSQL.

`helm uninstall griot --namespace griot` removes it and leaves the volume with the memory, which the next installation continues. `kubectl delete namespace griot` deletes that too.

### Delete something and bring it back

Get the command [as described below](#on-your-own-computer). Then:

```bash
kubectl create namespace shop
kubectl -n shop create deployment web --image=registry.k8s.io/pause:3.10
kubectl -n shop scale deployment web --replicas=2
sleep 5
kubectl -n shop delete deployment web
sleep 5
sankofa -n shop tell deployment/web
sankofa -n shop fetch deployment/web
kubectl -n shop get deployment web
```

`tell` prints the life of the Deployment, from its birth to its death. `fetch` creates it again as it was last, with two replicas.

### The handbook

```bash
helm install sankofa-handbook oci://ghcr.io/sankofa-media/sankofa/charts/sankofa-handbook --version 0.1.0 \
  --namespace sankofa-docs --create-namespace --wait
kubectl -n sankofa-docs port-forward service/sankofa-handbook 8080:80
```

It is then at http://127.0.0.1:8080.

### All add-ons

This installs Griot together with the rest, in the namespace `sankofa-system`. Use it instead of the chart above, not next to it.

```bash
base=https://raw.githubusercontent.com/sankofa-media/sankofa/41a676c7176f47c1b0d30b80c8355f9a8f6bf887/deploy
kubectl apply -f $base/crds/sankofa.kuberoot.dev_cards.yaml \
  -f $base/crds/sankofa.kuberoot.dev_quests.yaml -f $base/crds/sankofa.kuberoot.dev_kgotlas.yaml
curl -fsSL $base/griot.yaml \
  | sed 's#GRIOT_IMAGE#ghcr.io/sankofa-media/sankofa/griot@sha256:6776ed7879e793d9625b72fcd9f7c1a4c92c9ba12281d106e711f4e91f85e3c8#' \
  | kubectl apply -f -
kubectl -n sankofa-system rollout status deployment/griot --timeout=5m
kubectl wait apiservice v1alpha1.history.sankofa.kuberoot.dev --for=condition=Available --timeout=5m
kubectl apply -f $base/webhooks.yaml
kubectl wait validatingwebhookconfiguration/sankofa-validating --timeout=2m \
  --for=jsonpath='{.webhooks[0].clientConfig.caBundle}'
```

The last command waits until Griot has put its certificate into the webhooks. Griot brings the cards with it and puts them into the cluster. Read one:

```bash
sankofa dict bridgetower --plain
```

Protect a namespace, and see that nobody can delete it without a council:

```bash
kubectl create namespace library
kubectl label namespace library sankofa.kuberoot.dev/kgotla=protected
kubectl delete namespace library
```

While Griot is down, objects with this label cannot be deleted at all. Take the label off to delete the namespace without a council.

To remove everything, webhooks first:

```bash
kubectl delete -f $base/webhooks.yaml
kubectl delete -f $base/griot.yaml
kubectl delete -f $base/crds/sankofa.kuberoot.dev_cards.yaml \
  -f $base/crds/sankofa.kuberoot.dev_quests.yaml -f $base/crds/sankofa.kuberoot.dev_kgotlas.yaml
```

This deletes the volume with the memory as well.

## On your own computer

On Linux with Docker, take the `sankofa` command out of its image, for amd64 or arm64:

```bash
container=$(docker create ghcr.io/sankofa-media/sankofa/sankofa@sha256:a6050bcc1e950c0e28eddd2d8674837865927a8ef7e36c63b350ad7bad48db11)
docker cp "$container:/usr/local/bin/service" sankofa
docker rm "$container"
sudo install sankofa /usr/local/bin/
```

On macOS, or without Docker, build it with [Go](https://go.dev/dl/) 1.26.12 or later. This downloads the whole repository, about 200 MB:

```bash
go install github.com/sankofa-media/sankofa/cmd/sankofa@41a676c7176f47c1b0d30b80c8355f9a8f6bf887
```

The dictionary works without a cluster too, from a clone of this repository: `sankofa --content content/cards dict`.

With kind, the commands for any Kubernetes work as they are, in a cluster made by `kind create cluster`.

## When it does not work

**Griot's pod stays `Pending`.** Its volume has no storage class. The first command shows it, and the second shows what the cluster has:

```bash
kubectl -n griot get events --field-selector type=Warning
kubectl get storageclass
```

Name a class: `--set store.sqlite.storageClass=...` for the chart, `storageClass` for the order in Cozystack.

**`invalid ownership metadata`, about `v1alpha1.history.sankofa.kuberoot.dev`.** This cluster has a Griot already, installed under another name. In Cozystack the message is in the release:

```bash
kubectl -n tenant-example get helmrelease sankofa-griot-demo-cluster
```

Remove one of the two.

**The order in Cozystack waits, and `kubernetes-my-cluster-admin-kubeconfig` is not found.** The tenant has no Kubernetes cluster with that name, or it is still being created. This lists them:

```bash
kubectl -n tenant-example get kuberneteses.apps.cozystack.io
```

**`sankofa tell` knows nothing about an object.** Griot remembers what it has seen since it was installed. What was deleted before that is not in the memory.
