#!/usr/bin/env bash
# Installs the chart into a namespace of its own and reads the site:
#
#   KUBECONFIG=... marketplace/tests/museum.sh [helm flags, such as --set image=...]
#
# The namespace enforces the restricted Pod Security Standard. The museum has to
# answer in both languages, find its media, have none that is only quoted, and
# name the address it is asked for in everything that search engines and feed
# readers get.
set -euo pipefail

chart=$(cd "$(dirname "$0")/.." && pwd)/repos/sankofa/packages/apps/sankofa-museum
ns=museum-e2e-$RANDOM
work=$(mktemp -d)
forward=
finish() {
  [ -z "$forward" ] || kill "$forward" 2>/dev/null || true
  kubectl delete namespace "$ns" --ignore-not-found --wait=false >/dev/null
  rm -rf "$work"
}
trap finish EXIT
die() { echo "FAIL $*" >&2; exit 1; }
ok() { echo "ok   $*"; }

# open: forwards a free port to the Service and sets url.
open() {
  [ -z "$forward" ] || kill "$forward" 2>/dev/null || true
  : >"$work/forward"
  kubectl -n "$ns" port-forward service/museum :80 >"$work/forward" 2>&1 &
  forward=$!
  for _ in $(seq 50); do
    port=$(sed -n 's/^Forwarding from 127.0.0.1:\([0-9]*\).*/\1/p' "$work/forward")
    [ -z "$port" ] || break
    sleep 0.2
  done
  [ -n "$port" ] || { cat "$work/forward" >&2; die "no port-forward"; }
  url=http://127.0.0.1:$port
}

# addresses <expected origin>: every document names it, and none the one of the image.
addresses() {
  local page
  for page in / /ru/ /features/angel/ /ru/features/forever-changes/ /cards/sun-ra/ /sitemap.xml /robots.txt /llms.txt /ru/features.atom; do
    curl -fsS "$url$page" -o "$work/page" || die "$page does not answer"
    ! grep -q sankofa.example.org "$work/page" || die "$page still has the address of the image"
    grep -qF "$1/" "$work/page" || die "$page does not name $1"
  done
  ok "nine documents name $1"
}

kubectl create namespace "$ns" >/dev/null
kubectl label namespace "$ns" pod-security.kubernetes.io/enforce=restricted >/dev/null
helm install museum "$chart" -n "$ns" --wait --timeout 5m "$@" >/dev/null
ok "installed without a host"
open
addresses "$url"
# What the pages of the two stories ask for, and what they must not find.
curl -fsS "$url/data/features/angel.json" "$url/data/features/forever-changes.json" -o "$work/angel" -o "$work/forever"
photos=$(grep -hoE '"file":"[^"]+\.jpg"' "$work/angel" "$work/forever" | cut -d'"' -f4 | sort -u)
[ -n "$photos" ] || die "the stories have no photographs"
for file in $photos; do curl -fsS "$url/media/$file" -o /dev/null || die "$file is missing"; done
ok "all $(wc -l <<<"$photos") photographs in two stories load"
for file in angel-stem-{bass,drums,vocals,other}.flac angel-mezzanine-cover.{jpg,webp} forever-changes-cover-1967.{jpg,webp}; do
  [ "$(curl -s -o /dev/null -w '%{http_code}' "$url/media/$file")" = 404 ] || die "$file is only quoted and must not be here"
done
! curl -fsS "$url/" | grep -q yandex-verification || die "the owner of sankofa.black could claim this host"
ok "nothing that is only quoted is served"
[ "$(curl -s -o /dev/null -w '%{http_code}' "$url/features/none/")" = 404 ] || die "an unknown page is not a 404"
ok "an unknown page is a 404"

helm upgrade museum "$chart" -n "$ns" --reuse-values --set host=museum.example.net --wait --timeout 5m >/dev/null
kubectl -n "$ns" rollout status deployment/museum --timeout=2m >/dev/null
open
addresses https://museum.example.net
[ "$(kubectl -n "$ns" get ingress museum -o jsonpath='{.spec.rules[0].host} {.spec.tls[0].hosts[0]}')" = "museum.example.net museum.example.net" ] || die "no Ingress for the host"
ok "the host has an Ingress"

helm uninstall museum -n "$ns" --wait >/dev/null
left=$(kubectl -n "$ns" get deployment,service,configmap,ingress -o name | grep -v kube-root-ca.crt || true)
[ -z "$left" ] || die "left behind: $left"
ok "removed without a trace"
