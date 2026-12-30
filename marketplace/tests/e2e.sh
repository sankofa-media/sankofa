#!/usr/bin/env bash
# Installs the applications in a cluster the way a tenant of Cozystack gets
# them, and uses them:
#
#   KUBECONFIG=... SANKOFA=<path to the command> marketplace/tests/e2e.sh <kind cluster>
#
# One kind cluster plays both parts: the platform, with Flux, where the order is
# made, and the tenant's Kubernetes cluster, which the order reaches through a
# kubeconfig Secret. The charts come from a small server in the cluster, as
# ExternalArtifacts, because nothing is published yet. Needs flux 2.7 or later.
set -euo pipefail

kind=${1:?name the kind cluster}
sankofa=${SANKOFA:-sankofa}
market=$(cd "$(dirname "$0")/.." && pwd)
ns=tenant-e2e
griot="sankofa-griot-demo"
work=$(mktemp -d)
forward=
finish() {
  [ -z "$forward" ] || kill "$forward" 2>/dev/null || true
  rm -rf "$work"
}
trap finish EXIT
die() { echo "FAIL $*" >&2; exit 1; }
ok() { echo "ok   $*"; }
k() { kubectl -n "$ns" "$@"; }

# until_ok <seconds> <command...>: repeats it until it succeeds.
until_ok() {
  local left=$1
  shift
  until "$@" >"$work/last" 2>&1; do
    left=$((left - 2))
    [ "$left" -gt 0 ] || { cat "$work/last" >&2; return 1; }
    sleep 2
  done
}

if ! kubectl get crd externalartifacts.source.toolkit.fluxcd.io >/dev/null 2>&1; then
  flux install --components=source-controller,helm-controller >/dev/null
  kubectl -n flux-system patch deployment helm-controller --type=json \
    -p '[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--feature-gates=ExternalArtifact=true"}]' >/dev/null
  kubectl -n flux-system rollout status deployment/helm-controller --timeout=3m >/dev/null
fi
kubectl create namespace "$ns" >/dev/null
kubectl label namespace "$ns" pod-security.kubernetes.io/enforce=restricted >/dev/null

# The kubeconfig that a Kubernetes application of Cozystack leaves in the tenant.
kind get kubeconfig --name "$kind" | sed 's#server: .*#server: https://kubernetes.default.svc#' >"$work/kubeconfig"
k create secret generic kubernetes-apps-admin-kubeconfig --from-file=super-admin.svc="$work/kubeconfig" >/dev/null

"$market/tools/stage.sh" "$work/staged" >/dev/null
nginx=$(sed -n 's/^image: //p' "$work/staged/packages/apps/sankofa-handbook/values.yaml")
helm package "$work/staged/packages/system/sankofa-griot-cluster" -d "$work/tgz" >/dev/null
mv "$work"/tgz/*.tgz "$work/tgz/griot.tgz"
k create configmap artifacts --from-file="$work/tgz/griot.tgz" >/dev/null
k apply -f - >/dev/null <<YAML
apiVersion: v1
kind: Pod
metadata: {name: artifacts, labels: {app: artifacts}}
spec:
  securityContext: {runAsNonRoot: true, runAsUser: 101, seccompProfile: {type: RuntimeDefault}}
  containers:
    - name: web
      image: $nginx
      securityContext: {allowPrivilegeEscalation: false, capabilities: {drop: [ALL]}}
      volumeMounts: [{name: files, mountPath: /usr/share/nginx/html, readOnly: true}]
  volumes: [{name: files, configMap: {name: artifacts}}]
---
apiVersion: v1
kind: Service
metadata: {name: artifacts}
spec: {selector: {app: artifacts}, ports: [{port: 80, targetPort: 8080}]}
---
apiVersion: source.toolkit.fluxcd.io/v1
kind: ExternalArtifact
metadata: {name: sankofa-apps-default-sankofa-griot-cluster}
spec: {}
YAML
k wait pod/artifacts --for=condition=Ready --timeout=3m >/dev/null
digest=sha256:$(sha256sum "$work/tgz/griot.tgz" | cut -d' ' -f1)
now=$(date -u +%FT%TZ)
k patch externalartifact sankofa-apps-default-sankofa-griot-cluster --subresource=status --type=merge -p "{\"status\": {
  \"artifact\": {\"url\": \"http://artifacts.$ns.svc/griot.tgz\", \"path\": \"griot.tgz\", \"revision\": \"e2e@$digest\",
    \"digest\": \"$digest\", \"size\": $(wc -c <"$work/tgz/griot.tgz"), \"lastUpdateTime\": \"$now\"},
  \"conditions\": [{\"type\": \"Ready\", \"status\": \"True\", \"reason\": \"Test\", \"message\": \"e2e\", \"lastTransitionTime\": \"$now\"}]}}" >/dev/null

order() {
  helm upgrade --install "$1" "$work/staged/packages/apps/sankofa-griot" -n "$ns" \
    --set "cluster=apps,size=1Gi,artifactNamespace=$ns,excludeNamespaces={e2e-secret}" >/dev/null
}

order "$griot"
k wait "helmrelease/$griot-cluster" --for=condition=Ready --timeout=5m >/dev/null || die "$(k get helmrelease -o yaml)"
kubectl wait apiservice v1alpha1.history.sankofa.kuberoot.dev --for=condition=Available --timeout=3m >/dev/null
ok "an order puts Griot into the tenant's cluster"

for n in e2e-shop e2e-secret; do
  kubectl create namespace "$n" >/dev/null
  kubectl -n "$n" create deployment web --image=registry.k8s.io/pause:3.10 >/dev/null
  kubectl -n "$n" scale deployment web --replicas=2 >/dev/null
done
kubectl -n e2e-shop create secret generic till --from-literal=pin=e2e-pin-300 >/dev/null
sleep 5
kubectl -n e2e-shop delete deployment web --wait >/dev/null
kubectl -n e2e-secret delete deployment web --wait >/dev/null
dead() { "$sankofa" -n e2e-shop tell deployment/web | grep -qi died; }
until_ok 30 dead || die "Griot does not know that the Deployment died"
ok "it tells the life of a deleted Deployment"
"$sankofa" -n e2e-shop fetch deployment/web >/dev/null
[ "$(kubectl -n e2e-shop get deployment web -o jsonpath='{.spec.replicas}')" = 2 ] || die "it came back in another state"
ok "and brings it back with its two replicas"
! "$sankofa" -n e2e-secret tell deployment/web 2>/dev/null | grep -qi died || die "a left out namespace is in the memory"
ok "a namespace that was left out is not in the memory"

all=$(kubectl get --raw /apis/history.sankofa.kuberoot.dev/v1alpha1/namespaces/e2e-shop/timelines)
[ -n "$all" ] || die "the memory of the namespace is empty"
! grep -qE "e2e-pin-300|$(printf e2e-pin-300 | base64)" <<<"$all" || die "the memory has the value of a Secret"
ok "no value of a Secret is in the memory"
kubectl -n e2e-shop create serviceaccount stranger >/dev/null
[ "$(kubectl auth can-i get deployments -n e2e-shop --as=system:serviceaccount:e2e-shop:stranger || true)" = no ]
if "$sankofa" -n e2e-shop --as=system:serviceaccount:e2e-shop:stranger tell deployment/web >/dev/null 2>&1; then
  die "a stranger reads the memory"
fi
ok "who may not read a Deployment may not read its past"

order sankofa-griot-second
refused() { k get helmrelease sankofa-griot-second-cluster -o jsonpath='{.status.conditions}' | grep -q "invalid ownership metadata"; }
until_ok 90 refused || die "a second memory was not refused"
sleep 30 # Flux tries again meanwhile, and cleans up after itself
"$sankofa" -n e2e-shop tell deployment/web >/dev/null || die "the refused order broke the first one"
helm uninstall sankofa-griot-second -n "$ns" --wait >/dev/null
k wait helmrelease/sankofa-griot-second-cluster --for=delete --timeout=3m >/dev/null
sleep 5
"$sankofa" -n e2e-shop tell deployment/web >/dev/null || die "deleting the refused order broke the first one"
ok "a second memory in the same cluster is refused, and the first one works"

helm uninstall "$griot" -n "$ns" >/dev/null
k wait "helmrelease/$griot-cluster" --for=delete --timeout=3m >/dev/null
! kubectl get apiservice v1alpha1.history.sankofa.kuberoot.dev >/dev/null 2>&1 || die "the API stays behind"
kubectl -n "$griot" get persistentvolumeclaim "$griot-memory" >/dev/null || die "the memory is gone"
ok "deleting the order removes Griot and keeps the memory"
order "$griot"
k wait "helmrelease/$griot-cluster" --for=condition=Ready --timeout=5m >/dev/null
kubectl wait apiservice v1alpha1.history.sankofa.kuberoot.dev --for=condition=Available --timeout=3m >/dev/null
until_ok 30 dead || die "the new order does not know the old story"
ok "a new order with the same name continues it"

helm install sankofa-handbook-demo "$work/staged/packages/apps/sankofa-handbook" -n "$ns" --wait --timeout 3m >/dev/null
k port-forward service/sankofa-handbook-demo :80 >"$work/forward" 2>&1 &
forward=$!
ported() { grep -q '^Forwarding from 127' "$work/forward"; }
until_ok 20 ported
url=http://127.0.0.1:$(sed -n 's/^Forwarding from 127.0.0.1:\([0-9]*\).*/\1/p' "$work/forward")
pages=$(curl -fsSL "$url/" | grep -oE 'href="[a-z-]+\.html"' | sort -u | cut -d'"' -f2)
[ "$(wc -l <<<"$pages")" = 6 ] || die "the handbook has the chapters $pages"
for page in $pages; do curl -fsS "$url/handbook/$page" | grep -q '<main>' || die "$page is not served"; done
ok "the handbook serves its six chapters"

helm uninstall sankofa-handbook-demo "$griot" -n "$ns" >/dev/null
k wait "helmrelease/$griot-cluster" --for=delete --timeout=3m >/dev/null
kubectl delete namespace "$ns" e2e-shop e2e-secret "$griot" sankofa-griot-second --ignore-not-found >/dev/null
ok "cleaned up"
