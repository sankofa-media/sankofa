# The Cozystack catalog of Sankofa

Cozystack is a platform for building clouds, and its tenants order applications from a catalog. This directory adds Sankofa to it. To install, read [INSTALL.md](../INSTALL.md); this page is for working on the catalog.

| Path | What |
|---|---|
| `repos/sankofa/packages` | What is published: the charts, the application definitions, and the list of both (`sources/sankofa.yaml`) |
| `handbook/` | Makes the handbook from the documents of this repository; `book.json` says which part goes into which chapter |
| `index/sankofa.yaml` | The entry for the community index |
| `tests/e2e.sh` | Orders the applications in a kind cluster and uses them |
| `tools/` | The commands below |

`make gen` writes the application definitions from each chart's `values.schema.json` and logo. `make check` renders the charts, compares what is written in two places, and breaks each of the checked rules on purpose to see the check fail. It needs Go, Helm, PyYAML and ShellCheck. `make stage validate` makes the tree that is published and runs `cozypkg validate` on it; `tools/cozypkg.sh <directory>` downloads `cozypkg`.

## Decisions

**Griot goes into a Kubernetes cluster of the tenant.** It reads every object of a cluster and registers an API there, so it cannot run in a tenant's namespace of the platform. The application is one `HelmRelease`: Flux takes the Secret `kubernetes-<cluster>-admin-kubeconfig`, as it does for Cozystack's own addons, and installs [charts/griot](../charts/griot) in the cluster it leads to.

**One memory for each cluster.** The API `history.sankofa.kuberoot.dev` exists once in a cluster. A second order for the same cluster fails with a message about ownership, and the first one goes on working.

**The admission webhooks are not in the catalog.** Kgotla refuses deletions while Griot is down, by design. Whoever runs a cluster can want that; an order in a catalog should not decide it. [INSTALL.md](../INSTALL.md#all-add-ons) installs them by hand.

**The image of Griot is the one from `images.yml`,** pinned by digest in `charts/griot/values.yaml`. The catalog builds no image of its own. The handbook is a ConfigMap behind a stock nginx.

**There are no browser labs.** An exercise with Griot needs a cluster that remembers. A simulated one in the browser would not run Griot's code.

## Release

1. Set the version in `index/sankofa.yaml` and in `INSTALL.md`. If Griot has changed, set the tag and the digest of its new image in `charts/griot/values.yaml`, and the same commit and digests in `INSTALL.md`. `make check` compares them.
2. Merge, and push the tag: `git tag catalog-v0.1.0 && git push origin catalog-v0.1.0`.
3. Run `gh workflow run publish.yml --ref main -f version=v0.1.0`. It tests the applications in a cluster, publishes the catalog and the charts, and signs each of them.
4. After the first release, make the new packages public: `sankofa/catalog`, `sankofa/charts/griot` and `sankofa/charts/sankofa-handbook`.
