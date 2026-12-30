#!/usr/bin/env python3
"""Checks of the catalog, on the tree that is published. Needs Helm, Go, PyYAML.

`cozypkg validate` checks the layout of the repository. These checks are about
the rest: that references lead to artifacts that exist, that schemas and values
agree, that INSTALL.md names the released versions. Each check then runs again
on a tree that was broken in the way it is there to notice, and has to fail.
"""
from __future__ import annotations

import importlib.util
import json
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
from collections.abc import Callable

import yaml

HERE = pathlib.Path(__file__).resolve().parent
MARKET = HERE.parent
ROOT = MARKET.parent
CLUSTER = ["--set", "cluster=demo"]
INDEX_FIELDS = {"name", "ociRef", "version", "description", "homepage", "maintainer", "tags", "signing"}

_spec = importlib.util.spec_from_file_location("gen", HERE / "gen-appdefs.py")
gen = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(gen)


class Broken(Exception):
    """What a check found."""


def need(ok: object, why: str) -> None:
    if not ok:
        raise Broken(why)


def load(path: pathlib.Path) -> dict:
    return yaml.safe_load(path.read_text(encoding="utf-8"))


def app(tree: pathlib.Path, part: str) -> pathlib.Path:
    return tree / "packages" / "apps" / f"sankofa-{part}"


def system(tree: pathlib.Path, part: str) -> pathlib.Path:
    return tree / "packages" / "system" / f"sankofa-{part}"


def helm(chart: pathlib.Path, *args: str) -> list[dict]:
    cmd = ["helm", "template", "sankofa-x", str(chart), "--namespace", "tenant-x", *args]
    run = subprocess.run(cmd, capture_output=True, text=True, check=False)
    need(run.returncode == 0, f"{chart.name} does not render: {run.stderr.strip()[-400:]}")
    return [doc for doc in yaml.safe_load_all(run.stdout) if doc]


def rejects(chart: pathlib.Path, *args: str) -> bool:
    try:
        helm(chart, *args)
    except Broken:
        return True
    return False


def artifacts(tree: pathlib.Path) -> dict[str, dict]:
    """The components of the PackageSource, by the name of their artifact."""
    src = load(tree / "packages" / "sources" / "sankofa.yaml")
    return {gen.artifact_name(src["metadata"]["name"], v["name"], c["name"]): c
            for v in src["spec"]["variants"] for c in v["components"]}


def given(chart: pathlib.Path) -> list[str]:
    return CLUSTER if "cluster" in load(chart / "values.yaml") else []


# --- the checks ---


def layout(tree: pathlib.Path) -> None:
    links = [p for p in tree.rglob("*") if p.is_symlink()]
    need(not links, f"symlinks do not get into an artifact: {links}")
    components = list(artifacts(tree).values())
    for c in components:
        need((tree / "packages" / c["path"] / "Chart.yaml").is_file(), f"no chart at {c['path']}")
    installed = [c["name"] for c in components if "install" in c]
    need(installed == ["sankofa-rd"], f"connecting the catalog should install only the entries, not {installed}")


def definitions(tree: pathlib.Path) -> None:
    need(not gen.stale(system(tree, "rd")), "the ApplicationDefinitions are out of date; run make gen")
    docs = helm(system(tree, "rd"))
    apps = {c["name"] for c in artifacts(tree).values() if c["path"].startswith("apps/")}
    need({d["metadata"]["name"] for d in docs} == apps, "not every application has one definition")
    for d in docs:
        release, name = d["spec"]["release"], d["metadata"]["name"]
        need(release["chartRef"]["name"] in artifacts(tree), f"{name} refers to an artifact that is not in the catalog")
        need(name.startswith("sankofa-"), f"{name}: definitions are cluster-scoped and need the prefix")
        need(d["spec"]["dashboard"]["category"] == "Art and Culture", f"{name} is in another category")
        chart = tree / "packages" / artifacts(tree)[release["chartRef"]["name"]]["path"]
        makes = any(x["kind"] == "HelmRelease" for x in helm(chart, *given(chart)))
        need(makes == (release.get("waitStrategy") == "legacy"), f"{name}: waitStrategy does not fit what it renders")


def references(tree: pathlib.Path) -> None:
    known = artifacts(tree)
    (release,) = helm(app(tree, "griot"), *CLUSTER, "--set", "excludeNamespaces={a,b},storageClass=fast")
    ref, spec = release["spec"]["chartRef"]["name"], release["spec"]
    need(ref in known, f"the release refers to {ref}, which is not in the catalog")
    labels = release["metadata"]["labels"]
    need(labels.get("sharding.fluxcd.io/key") == "tenants", "the release is not for the controllers of tenants")
    need(labels.get("cozystack.io/target-cluster-name") == "kubernetes-demo",
         "without its label the release blocks the deletion of the cluster")
    need(spec["kubeConfig"]["secretRef"] == {"name": "kubernetes-demo-admin-kubeconfig", "key": "super-admin.svc"},
         "the release does not go to the tenant cluster")
    need(spec["install"].get("disableTakeOwnership") and spec["upgrade"].get("disableTakeOwnership"),
         "a second order would take the API away from the first one")
    chart = tree / "packages" / known[ref]["path"]
    defaults = load(chart / "values.yaml")

    def known_keys(given_values: dict, have: dict, path: str) -> None:
        for key, value in given_values.items():
            need(key in have, f"the release sets {path}{key}, which {chart.name} does not have")
            if isinstance(value, dict):
                known_keys(value, have[key], f"{path}{key}.")

    known_keys(spec["values"], defaults, "")
    with tempfile.NamedTemporaryFile("w", suffix=".yaml") as values:
        yaml.safe_dump(spec["values"], values)
        values.flush()
        docs = helm(chart, "-f", values.name)
    claim = next(d for d in docs if d["kind"] == "PersistentVolumeClaim")
    need(claim["spec"]["storageClassName"] == "fast", "the storage class does not reach the volume")
    container = next(d for d in docs if d["kind"] == "Deployment")["spec"]["template"]["spec"]["containers"][0]
    need("--exclude-namespaces=a,b" in container["args"], "the left out namespaces do not reach Griot")


def schemas(tree: pathlib.Path) -> None:
    for chart in sorted((tree / "packages" / "apps").iterdir()):
        schema = json.loads((chart / "values.schema.json").read_text(encoding="utf-8"))
        values = load(chart / "values.yaml")
        need(schema["properties"].keys() == values.keys(), f"{chart.name}: the schema and values.yaml have different keys")
        need("additionalProperties" not in schema, f"{chart.name}: Cozystack adds keys to the root, it has to stay open")
        helm(chart, *given(chart), "--set", "_cluster.issuer-name=x,_namespace.ingress=y")
        for key, prop in schema["properties"].items():
            need(prop.get("description"), f"{chart.name}: {key} has no description")
            need("default" not in prop or prop["default"] == values[key], f"{chart.name}: two defaults for {key}")
            if prop["type"] != "string" or "pattern" in prop:
                need(rejects(chart, *given(chart), "--set-string", f"{key}=Not/valid:at all"), f"{chart.name} accepts a wrong {key}")
    need(rejects(app(tree, "griot")), "the application accepts an empty cluster name")


def labels(tree: pathlib.Path) -> None:
    """Flux adds +<digest> to the version of a chart, and a label must not have a plus."""
    valid = re.compile(r"([A-Za-z0-9]([-A-Za-z0-9_.]{0,61}[A-Za-z0-9])?)?")
    for chart in [*(tree / "packages" / "apps").iterdir(), system(tree, "griot-cluster")]:
        with tempfile.TemporaryDirectory() as tmp:
            copy = pathlib.Path(tmp) / chart.name
            shutil.copytree(chart, copy)
            meta = load(copy / "Chart.yaml")
            meta["version"] += "+3bd221ada6f9"
            (copy / "Chart.yaml").write_text(yaml.safe_dump(meta), encoding="utf-8")
            docs = helm(copy, *given(copy))
        for d in docs:
            for key, value in d["metadata"].get("labels", {}).items():
                need(valid.fullmatch(str(value)), f"{chart.name}: {d['kind']} has the invalid label {key}={value}")


def pods(tree: pathlib.Path) -> None:
    """Every pod meets the restricted Pod Security Standard and has an image that stays the same."""
    found = 0
    # Built by the release itself, which adds the digest.
    museum = f"ghcr.io/sankofa-media/sankofa/museum-open:{load(MARKET / 'index' / 'sankofa.yaml')['version']}"
    for chart in (app(tree, "museum"), app(tree, "handbook"), system(tree, "griot-cluster")):
        for d in helm(chart):
            if d["kind"] != "Deployment":
                continue
            found += 1
            spec = d["spec"]["template"]["spec"]
            need(spec["securityContext"].get("runAsNonRoot") and
                 spec["securityContext"].get("seccompProfile") == {"type": "RuntimeDefault"}, f"{chart.name} is not restricted")
            for c in spec["containers"]:
                ctx = c["securityContext"]
                need(ctx["allowPrivilegeEscalation"] is False and ctx["capabilities"] == {"drop": ["ALL"]}, f"{chart.name} is not restricted")
                need("@sha256:" in c["image"] or c["image"] == museum, f"{c['image']} is not pinned")
    need(found == 3, f"expected 3 Deployments, not {found}")


def pages(tree: pathlib.Path) -> None:
    config = next(d for d in helm(app(tree, "handbook")) if d["metadata"]["name"].endswith("-pages"))
    need("install.html" in config["data"], "the handbook has no installation page")
    size = sum(len(v.encode()) for v in config["data"].values())
    need(size < 900_000, f"the handbook has {size} bytes, too many for a ConfigMap")


def index(tree: pathlib.Path) -> None:
    file = tree / "index.yaml"
    entry = load(file if file.exists() else MARKET / "index" / "sankofa.yaml")
    need(entry.keys() == INDEX_FIELDS, f"the index entry has to have the fields {sorted(INDEX_FIELDS)}")
    need(entry["ociRef"].startswith("oci://") and entry["ociRef"].count(":") == 1, "ociRef has to be without a tag")
    for chart in (tree / "packages").glob("*/*/Chart.yaml"):
        need("v" + load(chart)["version"] == entry["version"], f"{chart.parent.name} has another version than the entry")


def install(tree: pathlib.Path) -> None:
    """INSTALL.md has the released versions, and no names of anybody's clusters."""
    file = tree / "INSTALL.md"
    text = (file if file.exists() else ROOT / "INSTALL.md").read_text(encoding="utf-8")
    entry, griot = load(MARKET / "index" / "sankofa.yaml"), load(ROOT / "charts" / "griot" / "values.yaml")["image"]
    commands = re.sub(r"\\\n\s*", " ", text).splitlines()
    tags = re.findall(re.escape(entry["ociRef"].removeprefix("oci://")) + r":([^\s`\"')]+)", text)
    need(tags and set(tags) == {entry["version"]}, f"the catalog is {tags}, not {entry['version']}")
    charts = [c for c in commands if "oci://" in c and "/charts/" in c]
    need(charts, "no chart is installed")
    for c in charts:
        need(re.search(rf"--version {re.escape(entry['version'][1:])}(\s|$)", c), f"another version, or none: {c}")
    commits = set(re.findall(r"sankofa-media/sankofa/([0-9a-f]{40})/", text))
    short = griot["tag"].removeprefix("sha-")
    need(commits and all(c.startswith(short) for c in commits), f"a commit is not {short}, the one of the image")
    need(griot["digest"] in text, "the image of Griot has another digest than in charts/griot")
    cli = re.findall(r"(?:cmd/sankofa@|sankofa/sankofa:)([^\s`\"')]+)", text)
    need(len(cli) == 2 and set(cli) == {f"catalog-{entry['version']}"}, f"the command is {cli}, not catalog-{entry['version']}")
    for bad in ("<version>", ":latest", "releases/latest", "aenix", "workshop"):
        need(bad not in text, f"INSTALL.md contains {bad}")


# --- the ways to break each of them ---


def sub(path: Callable[[pathlib.Path], pathlib.Path], old: str, new: str) -> Callable[[pathlib.Path], None]:
    def change(tree: pathlib.Path) -> None:
        file = path(tree)
        text = file.read_text(encoding="utf-8")
        if old not in text:
            sys.exit(f"a mutation is out of date: {file} has no {old!r}")
        file.write_text(text.replace(old, new), encoding="utf-8")
    return change


def page(old: str, new: str) -> Callable[[pathlib.Path], None]:
    def change(tree: pathlib.Path) -> None:
        shutil.copy(ROOT / "INSTALL.md", tree / "INSTALL.md")
        sub(lambda t: t / "INSTALL.md", old, new)(tree)
    return change


SOURCE = lambda t: t / "packages" / "sources" / "sankofa.yaml"
RELEASE = lambda t: app(t, "griot") / "templates" / "release.yaml"
GRIOT = lambda t: system(t, "griot-cluster") / "templates" / "deployment.yaml"
ENTRY = load(MARKET / "index" / "sankofa.yaml")

CHECKS: dict[Callable, list[tuple[str, Callable[[pathlib.Path], object]]]] = {
    layout: [
        ("a chart is a symlink", lambda t: (t / "packages" / "link").symlink_to(app(t, "griot"))),
        ("a component without a chart", sub(SOURCE, "path: apps/sankofa-handbook", "path: apps/nope")),
        ("an application is installed at once", sub(SOURCE, "path: apps/sankofa-handbook", "path: apps/sankofa-handbook\n          install: {}")),
    ],
    definitions: [
        ("a schema changed after make gen", sub(lambda t: app(t, "griot") / "values.schema.json", '"maxLength": 40', '"maxLength": 41')),
        ("a source with another name", sub(SOURCE, "name: sankofa.apps", "name: sankofa.other")),
    ],
    references: [
        ("a renamed component", sub(SOURCE, "name: sankofa-griot-cluster", "name: sankofa-memory")),
        ("a release without a shard", sub(RELEASE, "sharding.fluxcd.io/key: tenants", "other: tenants")),
        ("no label of the target cluster", sub(RELEASE, "cozystack.io/target-cluster-name", "cozystack.io/other")),
        ("the wrong key of the kubeconfig", sub(RELEASE, "super-admin.svc", "super-admin.conf")),
        ("an order that takes over another one", sub(RELEASE, "disableTakeOwnership: true", "timeout: 5m")),
        ("a value the chart does not have", sub(RELEASE, "maxAge: {{", "age: {{")),
    ],
    schemas: [
        ("a value that is not in the schema", sub(lambda t: app(t, "griot") / "values.yaml", "size: 10Gi", "size: 10Gi\nextra: 1")),
        ("a closed root", sub(lambda t: app(t, "handbook") / "values.schema.json", '"$comment"', '"additionalProperties": false, "$comment"')),
        ("another default", sub(lambda t: app(t, "griot") / "values.yaml", "maxAge: 720h", "maxAge: 24h")),
    ],
    labels: [("a version with a plus in a label", sub(RELEASE, ' | replace "+" "_"', "")),
             ("the same in Griot", sub(lambda t: system(t, "griot-cluster") / "templates" / "_helpers.tpl", ' | replace "+" "_"', ""))],
    pods: [
        ("a pod that may run as root", sub(GRIOT, "runAsNonRoot: true, ", "")),
        ("a museum of another version", sub(lambda t: app(t, "museum") / "values.yaml", "museum-open:v", "museum-open:v9")),
        ("the museum that is not for passing on", sub(lambda t: app(t, "museum") / "values.yaml", "/museum-open:", "/museum:")),
        ("an image without a digest", sub(lambda t: app(t, "handbook") / "values.yaml", "@sha256:", "-")),
    ],
    pages: [("a handbook without the installation", lambda t: (app(t, "handbook") / "site" / "install.html").unlink())],
    index: [
        ("a ninth field", lambda t: (t / "index.yaml").write_text(
            (MARKET / "index" / "sankofa.yaml").read_text(encoding="utf-8") + "type: app\n", encoding="utf-8")),
        ("a chart of another version", sub(lambda t: app(t, "handbook") / "Chart.yaml", "\nversion: ", "\nversion: 9")),
    ],
    install: [
        ("another tag of the catalog", page(f"catalog:{ENTRY['version']}", "catalog:v0.0.1")),
        ("a chart without a version", page(f"--version {ENTRY['version'][1:]}", "")),
        ("another commit", page("sankofa-media/sankofa/4", "sankofa-media/sankofa/5")),
        ("another version of the command", page("cmd/sankofa@catalog-", "cmd/sankofa@")),
        ("another image", page("sha256:6", "sha256:7")),
        ("a placeholder", page("tenant-example", "<version>")),
    ],
}


def main() -> None:
    failed = 0

    def say(ok: bool, text: str) -> None:
        nonlocal failed
        failed += not ok
        print(f"{'ok  ' if ok else 'FAIL'} {text}")

    with tempfile.TemporaryDirectory() as tmp:
        tree = pathlib.Path(tmp) / "staged"
        subprocess.run([str(HERE / "stage.sh"), str(tree)], check=True, stdout=subprocess.DEVNULL)
        for check, mutations in CHECKS.items():
            try:
                check(tree)
                say(True, check.__name__)
            except Broken as why:
                say(False, f"{check.__name__}: {why}")
                continue  # it would fail on a broken tree for the same reason
            for what, change in mutations:
                copy = pathlib.Path(tmp) / "broken"
                shutil.copytree(tree, copy)
                change(copy)
                try:
                    check(copy)
                    say(False, f"{check.__name__} does not notice {what}")
                except Broken:
                    say(True, f"{check.__name__} notices {what}")
                shutil.rmtree(copy)
    sys.exit(f"{failed} failed" if failed else 0)


if __name__ == "__main__":
    main()
