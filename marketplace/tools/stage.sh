#!/usr/bin/env bash
# Makes the tree that is published as the catalog artifact:
#
#   stage.sh <new directory>
#
# In the repository the chart of Griot is a symlink, because it exists once.
# Flux leaves symlinks out of an artifact, so here it becomes files. The
# handbook is built into its chart, and every chart gets the version in
# index/sankofa.yaml. Needs Go.
set -euo pipefail

out=${1:?name a new directory}
market=$(cd "$(dirname "$0")/.." && pwd)
version=$(sed -n 's/^version: v//p' "$market/index/sankofa.yaml")
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "stage.sh: no version in index/sankofa.yaml" >&2; exit 1; }
[ ! -e "$out" ] || { echo "stage.sh: $out exists; name a new directory" >&2; exit 2; }

mkdir -p "$(dirname "$out")"
cp -RL "$market/repos/sankofa" "$out"
out=$(cd "$out" && pwd)
(cd "$market/handbook" && go run . -out "$out/packages/apps/sankofa-handbook/site")
for chart in "$out"/packages/*/*/Chart.yaml; do
  sed -i "s/^version: .*/version: $version/" "$chart"
done
echo "$out: sankofa v$version"
