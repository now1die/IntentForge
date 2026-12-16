"""Inventory dependency licensing metadata for the local release candidate."""
from importlib.metadata import PackageNotFoundError, distribution
import json
from pathlib import Path

from packaging.requirements import Requirement
from packaging.utils import canonicalize_name

ROOT = Path(__file__).resolve().parents[1]


def python_packages():
    pending = []
    for filename in ("requirements.txt", "requirements-clang.txt"):
        for line in (ROOT / filename).read_text().splitlines():
            if line.strip() and not line.lstrip().startswith("#"):
                pending.append((Requirement(line), filename))
    packages = {}
    while pending:
        requirement, source = pending.pop()
        name = canonicalize_name(requirement.name)
        if name in packages:
            packages[name]["declared_by"].append(source)
            continue
        try:
            package = distribution(name)
        except PackageNotFoundError:
            packages[name] = {"version": None, "declared_by": [source], "status": "not installed"}
            continue
        metadata = package.metadata
        notices = sorted(str(file) for file in package.files or ()
                         if file.name.lower().startswith(("license", "copying", "notice")))
        licenses = [value for value in metadata.get_all("Classifier", ()) if value.startswith("License ::")]
        expression = metadata.get("License-Expression")
        declared = metadata.get("License", "").strip()
        packages[name] = {
            "version": package.version, "declared_by": [source],
            "license_expression": expression,
            "license_metadata": declared if len(declared) <= 256 else None,
            "license_classifiers": licenses, "notice_paths": notices,
            "status": "metadata recorded" if expression or declared or licenses or notices else "license metadata unavailable",
        }
        for dependent in map(Requirement, package.requires or ()):
            if dependent.marker is None or dependent.marker.evaluate({"extra": ""}):
                pending.append((dependent, name))
    for package in packages.values():
        package["declared_by"] = sorted(set(package["declared_by"]))
    return packages


def js_packages():
    lock = json.loads((ROOT / "frontend" / "package-lock.json").read_text())
    return {path: {
        "version": package["version"], "license": package.get("license"),
        "development": package.get("dev", False), "optional": package.get("optional", False),
    } for path, package in lock["packages"].items() if path and "version" in package}


def archive_notices():
    archive = ROOT / "benchmarks" / "phase15_data"
    return sorted(str(file.relative_to(ROOT)) for file in archive.glob("*/*")
                  if file.name.lower().startswith(("license", "copying", "notice"))
                  or file.stem.lower().endswith(("_license", "_notice")))


if __name__ == "__main__":
    print(json.dumps({"python": python_packages(), "npm_lock_packages": js_packages(),
                      "upstream_archive_notices": archive_notices(),
                      "root_license_present": any(ROOT.glob("LICENSE*"))}, indent=2, sort_keys=True))
