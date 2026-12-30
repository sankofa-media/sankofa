# The Cozystack catalog of Sankofa

Cozystack is a platform for building clouds, and its tenants order applications from a catalog. This directory adds Sankofa to it. To install, read [INSTALL.md](../INSTALL.md); this page is for working on the catalog.

| Path | What |
|---|---|
| `repos/sankofa/packages` | What is published: the charts, the application definitions, and the list of both (`sources/sankofa.yaml`) |
| `handbook/` | Makes the handbook from the documents of this repository; `book.json` says which part goes into which chapter |
| `index/sankofa.yaml` | The entry for the community index |
| `tests/museum.sh` | Installs the museum and reads it |
| `tests/e2e.sh` | Orders Griot and the handbook in a kind cluster and uses them |
| `tools/` | The commands below |

`make gen` writes the application definitions from each chart's `values.schema.json` and logo. `make check` renders the charts, compares what is written in two places, and breaks each of the checked rules on purpose to see the check fail. It needs Go, Helm, PyYAML and ShellCheck. `make stage validate` makes the tree that is published and runs `cozypkg validate` on it; `tools/cozypkg.sh <directory>` downloads `cozypkg`.

## Decisions

**The museum is the open edition.** The image `sankofa/museum-open` is built from the same content as sankofa.black, with `EDITION=open`. [web/open.yaml](../web/open.yaml) lists the licences that let anybody pass a file on. The build leaves out the files that the museum only quotes, stops at a file without a licence on record, and at the end looks through the built site once more. `web/tests/open-content.test.ts` tests all three.

**One image for every host.** The image is built for `https://sankofa.example.org`, and the chart's nginx puts the address of the order in its place.

**Griot goes into a Kubernetes cluster of the tenant.** It reads every object of a cluster and registers an API there, so it cannot run in a tenant's namespace of the platform. The application is one `HelmRelease`: Flux takes the Secret `kubernetes-<cluster>-admin-kubeconfig`, as it does for Cozystack's own addons, and installs [charts/griot](../charts/griot) in the cluster it leads to.

**One memory for each cluster.** The API `history.sankofa.kuberoot.dev` exists once in a cluster. A second order for the same cluster fails with a message about ownership, and the first one goes on working.

**The admission webhooks are not in the catalog.** Kgotla refuses deletions while Griot is down, by design. Whoever runs a cluster can want that; an order in a catalog should not decide it. [INSTALL.md](../INSTALL.md#all-add-ons) installs them by hand.

**The image of Griot is the one from `images.yml`,** pinned by digest in `charts/griot/values.yaml`. The handbook is a ConfigMap behind a stock nginx.

**There are no browser labs.** An exercise with Griot needs a cluster that remembers. A simulated one in the browser would not run Griot's code.

## Release

1. Set the version in `index/sankofa.yaml` and in `INSTALL.md`. If Griot has changed, set the tag and the digest of its new image in `charts/griot/values.yaml`, and the same commit and digest in `INSTALL.md`. `make check` compares them.
2. Merge, and push the tag: `git tag catalog-v0.1.1 && git push origin catalog-v0.1.1`.
3. Run `gh workflow run publish.yml --ref main -f version=v0.1.1`. It tests the applications in a cluster, builds the image of the museum and the one of the `sankofa` command, publishes them with the catalog and the charts, and signs each of them.
4. After the first release, make the new packages public: `sankofa/museum-open`, `sankofa/catalog`, `sankofa/charts/griot`, `sankofa/charts/sankofa-museum` and `sankofa/charts/sankofa-handbook`.
