#!/usr/bin/env bash
# Makes the tree that is published as the catalog artifact:
#
#   stage.sh <new directory>
#
# In the repository the chart of Griot is a symlink, because it exists once.
# Flux leaves symlinks out of an artifact, so here it becomes files. The
# handbook is built into its chart, and every chart gets the version in
# index/sankofa.yaml. Needs Go.
#
# A release passes MUSEUM_IMAGE, the image of the museum with its digest.
# Without it the image in the chart stays.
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
if [ -n "${MUSEUM_IMAGE:-}" ]; then
  python3 - "$out/packages/apps/sankofa-museum" "$MUSEUM_IMAGE" <<'PY'
import pathlib
import re
import sys

chart, image = pathlib.Path(sys.argv[1]), sys.argv[2]
for name, pattern in (("values.yaml", r"(?m)^(image: ).*$"), ("values.schema.json", r'("default": ")ghcr\.io/[^"]*')):
    text, n = re.subn(pattern, lambda m: m.group(1) + image, (chart / name).read_text(encoding="utf-8"))
    if n != 1:
        sys.exit(f"{name}: found {n} images, expected one")
    (chart / name).write_text(text, encoding="utf-8")
PY
  # The catalog entry carries the schema.
  python3 "$market/tools/gen-appdefs.py" "$out/packages/system/sankofa-rd" >/dev/null
fi
echo "$out: sankofa v$version"
