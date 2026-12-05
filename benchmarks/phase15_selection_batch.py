"""Replay independent development/selection groups without admitting them to final cohorts."""
import argparse
from hashlib import sha256
from itertools import product
import json
from types import SimpleNamespace

from vm.behavioral_executor import MiniCOracle

from .phase15_extension import DATA, checked_manifest
from .phase15_external_selection import score_candidates
from .phase15_fresh_case import verify_adaptation
from .phase15_screening import ARCHIVES
from .phase15_semantic_data import Case


def method(archive, side, entry):
    path = archive / f"{side}.py.txt"
    namespace = {}
    exec(compile(path.read_text(), str(path), "exec"), namespace)
    return namespace[entry]


def native_eta(archive, side, domain):
    render = method(archive, side, "format_eta")
    for half, known in domain:
        value = render(SimpleNamespace(eta_known=known, eta=half / 2))
        if not value:
            yield -1
            continue
        duration = value.split()
        days = int(duration[0].removesuffix("d")) if len(duration) == 2 else 0
        hours, minutes, seconds = map(int, duration[-1].split(":"))
        yield days * 86_400 + hours * 3600 + minutes * 60 + seconds


def eta_expected(args):
    half, known = args
    if not known:
        return -1
    whole, _fraction = divmod(half, 2)
    return whole


def native_trial(archive, side, domain):
    get_trial = method(archive, side, "getEarlierTrial")
    for elapsed, upcoming, offset in domain:
        history = [10 + index for index in range(elapsed)]
        result = get_trial(SimpleNamespace(elapsedTrials=history, upcomingTrials=[0] * upcoming), offset)
        yield -1 if result is None else result


def trial_expected(args):
    elapsed, _, offset = args
    history = list(range(10, 10 + elapsed))
    return history[-abs(offset)]


def grid(fixture):
    return product(*(range(low, high + 1) for low, high in fixture["ranges"]))


def eta_domain(fixture):
    return ((half, bool(known)) for half, known in grid(fixture))


def trial_domain(fixture):
    return (args for args in grid(fixture) if abs(args[2]) <= args[0])


CASES = {
    "click-eta-rounding": (native_eta, eta_expected, eta_domain),
    "psychopy-earlier-trial": (native_trial, trial_expected, trial_domain),
}


def replay(archive):
    native, expected, build_domain = CASES[archive]
    stem = f"external-selection-{archive}"
    manifest = DATA / f"{stem}.json"
    fixture, digest = checked_manifest(manifest, archive, sorted(f"{name}.json" for name in ARCHIVES if name != stem))
    if fixture["eligibility"] != "development_and_selection_only":
        raise ValueError("Selection cases are not eligible for final evaluation")
    freeze = sha256((DATA / "bounded-v4-freeze.json").read_bytes()).hexdigest()
    if fixture["v4_freeze"] != freeze:
        raise ValueError("The pinned V4 freeze differs")
    domain = tuple(build_domain(fixture))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    before, after = (tuple(native(DATA / archive, side, domain)) for side in ("buggy", "fixed"))
    if after != tuple(map(expected, domain)):
        raise ValueError("The fixed native behavior disagrees with the independent expected results")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (before, after))
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each evidence partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    rows = score_candidates(oracle, case, expected)
    return {"schema_version": 1, "cohort": fixture["partition"], "repository": fixture["repository"],
            "family": fixture["family"], "manifest_sha256": digest, "native_fidelity_pairs": len(domain),
            "changed_pairs": len(changed), "changed_supplied": len(changed.intersection(supplied)),
            "changed_held": len(changed.intersection(held)),
            "top_candidate_labels": sum(bool(row["observations"]) for row in rows),
            "calibration": "insufficient_independent_labels", "rows": rows}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", choices=sorted(CASES), nargs="?")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if args.archive is None and not args.check:
        parser.error("Choose a specific archive when printing a report")
    for archive in (args.archive,) if args.archive else CASES:
        result = replay(archive)
        if args.check:
            path = DATA.parent / "reports" / f"phase15-external-selection-{archive}-v1.json"
            if result != json.loads(path.read_text()):
                raise SystemExit(f"The external {archive} selection replay differs.")
            print(f"Frozen selection {archive} replay reproduced.")
        else:
            print(json.dumps(result, indent=2, sort_keys=True))
