"""Check pinned Phase 15 recruitment metadata across research partitions."""
from hashlib import sha256
import json
import re

from .phase15_contractual_data import CASES
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import EXTERNAL_SELECTION_ARCHIVES
from .phase15_math_selection_batch import DEFINITE, PREFIX, REPORTS as MATH_SELECTION_REPORTS
from .phase15_paired_review import COHORTS, V4_ARCHIVES, V4_COHORT_LABELS, case_pair
from .phase15_semantic_evaluate import shape_id

SELECTION_REPORTS = {
    "external-selection-commons-lang-range": "phase15-external-selection-v1.json",
    "external-selection-ethiocal-new-year": "phase15-external-selection-ethiocal-v1.json",
    "external-selection-openimageio-negative-floor": "phase15-external-selection-openimageio-v1.json",
    "external-selection-click-eta-rounding": "phase15-external-selection-click-eta-rounding-v1.json",
    "external-selection-psychopy-earlier-trial": "phase15-external-selection-psychopy-earlier-trial-v1.json",
}
ADDITIONAL_SELECTION_REPORTS = {
    "external-selection-etxt-alignment": "phase15-external-selection-etxt-alignment-v1.json",
}
ARCHIVES = {
    "documented-extension-v2": "guava",
    "documented-prime-cache-v2": "sympy",
    "documented-bit-width-v2": "boltons",
    "documented-cpython-tier-thresholds-v2": "cpython-tier-thresholds",
    "documented-googletest-shard-display-v2": "googletest-shard-display",
    "documented-narwhals-duration-seconds-v2": "narwhals-duration-seconds",
    "documented-underscore-last-count-v2": "underscore-last-count",
    "documented-date-fns-weekend-endpoint-v2": "date-fns-weekend-endpoint",
    "documented-moment-offset-range-v2": "moment-offset-range",
    "documented-ramda-zero-drop-transducer-v2": "ramda-zero-drop-transducer",
    "documented-toolz-iterator-accumulation-v2": "toolz-iterator-accumulation",
    "documented-mpmath-mantissa-type-v2": "mpmath-mantissa-type",
    "documented-python-future-reciprocal-power-v2": "python-future-reciprocal-power",
    "documented-yargs-leading-zero-decimal-v2": "yargs-leading-zero-decimal",
    "documented-yup-iso-milliseconds-v2": "yup-iso-milliseconds",
    "documented-nunjucks-explicit-zero-stop-v2": "nunjucks-explicit-zero-stop",
    "documented-gsl-negative-half-sine-v2": "gsl-negative-half-sine",
    "documented-arrow-reflected-time-difference-v2": "arrow-reflected-time-difference",
    "documented-numeral-zero-byte-suffix-v2": "numeral-zero-byte-suffix",
    "documented-tick-difference-v3": "micropython",
    "documented-cyberchef-median-v3": "cyberchef",
    "documented-llama-cpp-slice-v3": "llama-cpp-slice",
    "documented-commons-numbers-fraction-v3": "commons-numbers-fraction",
    "documented-go-binomial-v3": "go-binomial",
    "documented-julia-mod1-v3": "julia-mod1",
    "documented-pandas-year-range-v3": "pandas-year-range",
    "documented-mathjs-sparse-gcd-v3": "mathjs-sparse-gcd",
    "documented-dart-more-lcm-v3": "dart-more-lcm",
    "documented-ray-bisect-indices-v3": "ray-bisect-indices",
    "documented-sdl-scissor-edges-v3": "sdl-scissor-edges",
    "external-selection-commons-lang-range": "commons-lang-range",
    "external-selection-ethiocal-new-year": "ethiocal-new-year",
    "external-selection-openimageio-negative-floor": "openimageio-negative-floor",
    "documented-qutebrowser-tab-parity-v3": "qutebrowser-tab-parity",
    "documented-petgraph-node-bound-v3": "petgraph-node-bound",
    "documented-htop-uid-width-v3": "htop-uid-width",
    "documented-matplotlib-terminal-glyph-v3": "matplotlib-terminal-glyph",
    "documented-gnucash-fiscal-quarter-v3": "gnucash-fiscal-quarter",
    "documented-dask-rolling-lookback-v3": "dask-rolling-lookback",
    "documented-three-keyframe-origin-v3": "three-keyframe-origin",
    "documented-openttd-road-snow-v3": "openttd-road-snow",
    "documented-processing-stack-lines-v3": "processing-stack-lines",
    "external-selection-click-eta-rounding": "click-eta-rounding",
    "external-selection-psychopy-earlier-trial": "psychopy-earlier-trial",
    "external-selection-etxt-alignment": "etxt-alignment",
    **{stem: stem.removeprefix(PREFIX) for stem in MATH_SELECTION_REPORTS},
    **V4_ARCHIVES,
}


DEVELOPMENT_ARCHIVES = {
    "development-alicevision-mask-grid-samples": "alicevision-mask-grid-samples",
    "development-dank-weather-display": "dank-weather-display",
    "development-fortio-recordn": "fortio-recordn",
    "development-xrayvision-page-count": "xrayvision-page-count",
    "development-numpy-base-repr-zero": "numpy-base-repr-zero",
    "development-pydub-final-silence-window": "pydub-final-silence-window",
    "development-sparse-zero-order-diff": "sparse-zero-order-diff",
    "development-scipy-yulesimon-fractional-sf": "scipy-yulesimon-fractional-sf",
    "development-decimal-negative-nearest": "decimal-negative-nearest",
    "development-radashi-zero-range-end": "radashi-zero-range-end",
    "development-dayjs-negative-second": "dayjs-negative-second",
    "development-rxjs-range-resubscription": "rxjs-range-resubscription",
    "development-pendulum-month-state": "pendulum-month-state",
    "development-stdlib-negative-output-stride": "stdlib-negative-output-stride",
    "development-gl-matrix-parallel-slerp": "gl-matrix-parallel-slerp",
    "development-jstat-two-sided-probability": "jstat-two-sided-probability",
}


def fingerprint(fixture):
    for name in ("source", "reference"):
        source = fixture[name]
        yield sha256(source.encode()).hexdigest()
        yield shape_id(source)


def verify():
    final_archives = set().union(*COHORTS.values())
    v4 = set(V4_ARCHIVES)
    selection = {name.removesuffix(".json") for name in EXTERNAL_SELECTION_ARCHIVES}
    selection.update(MATH_SELECTION_REPORTS)
    all_selection = SELECTION_REPORTS | ADDITIONAL_SELECTION_REPORTS | MATH_SELECTION_REPORTS
    if set(ARCHIVES) != final_archives | v4 | selection or set(all_selection) != selection:
        raise ValueError("Every registered research archive needs a named partition")
    occupied = {}
    registered = {}
    registered_shapes = {}
    final_candidates = set()
    selection_candidates = set()
    authored = {shape_id(source) for case in CASES for source in (case.before, case.reference)}
    archives = ARCHIVES | DEVELOPMENT_ARCHIVES
    partitions = (("v2/v3 final", final_archives), ("v4 final", v4), ("external selection", selection),
                  ("independent-development", set(DEVELOPMENT_ARCHIVES)))
    for group, stems in partitions:
        for stem in sorted(stems):
            path = DATA / f"{stem}.json"
            manifest, digest = checked_manifest(path, archives[stem], ("manifest-v1.json", "documented-v1.json"))
            registered[stem] = manifest
            if stem in final_archives or stem in v4:
                _, paired = case_pair(stem, V4_COHORT_LABELS) if stem in v4 else case_pair(stem)
                final_candidates.update(observation["id"] for row in paired.values()
                                        for outcomes in row["outcomes"].values() for observation in outcomes)
            elif stem in selection:
                report = json.loads((DATA.parent / "reports" / all_selection[stem]).read_text())
                if report["manifest_sha256"] != digest or report["repository"] != manifest["repository"]:
                    raise ValueError(f"Report provenance mismatch in {stem}")
                observations = [row["observations"] for row in report["rows"]]
                if stem in MATH_SELECTION_REPORTS:
                    for pool in observations:
                        for value in pool:
                            definite = value["supplied_status"] in DEFINITE and value["held_status"] in DEFINITE
                            if value["qualifying_label"] != definite:
                                raise ValueError(f"Unsupported candidate label in {stem}")
                    qualified = sum(value["qualifying_label"] for pool in observations for value in pool)
                    if report["qualifying_labels"] != qualified:
                        raise ValueError(f"Incorrect qualifying candidate label count in {stem}")
                top_labels = sum(bool(pool and pool[0].get("qualifying_label", True)) for pool in observations)
                if report["top_candidate_labels"] != top_labels:
                    raise ValueError(f"Incorrect top candidate label count in {stem}")
                identities = [value["id"] for pool in observations for value in pool]
                if len(set(identities)) != len(identities) or selection_candidates.intersection(identities):
                    raise ValueError(f"Duplicate selection candidate in {stem}")
                selection_candidates.update(identities)
            elif manifest["partition"] != group:
                raise ValueError(f"Incorrect development partition in {stem}")
            revisions = [manifest.get("buggy_revision", manifest.get("before")),
                         manifest.get("fixed_revision", manifest.get("after"))]
            supplied, held = ({json.dumps(value) for value in manifest[name]} for name in ("supplied", "held"))
            if (not all(isinstance(value, str) and re.fullmatch("[a-f0-9]{40}", value) for value in revisions)
                    or revisions[0] == revisions[1] or not manifest["license"]
                    or not supplied or not held or supplied & held):
                raise ValueError(f"Incomplete provenance or overlapping inputs in {stem}")
            shapes = set(fingerprint(manifest))
            if shapes & authored:
                raise ValueError(f"Authored program overlap in {stem}")
            for key in shapes:
                previous = registered_shapes.setdefault(key, stem)
                if previous != stem:
                    raise ValueError(f"Duplicated program or AST shape in {previous} and {stem}")
            for key in {manifest["family"].casefold(), manifest["repository"].casefold()}:
                if occupied.setdefault(key, group) != group:
                    raise ValueError(f"Cross-cohort overlap in {stem}")
    for group, stems in (*COHORTS.items(), ("bounded-v4", v4), ("external selection", selection),
                         ("independent development", DEVELOPMENT_ARCHIVES)):
        for field in ("repository", "family"):
            keys = {registered[stem][field].casefold() for stem in stems}
            if len(keys) != len(stems):
                raise ValueError(f"Repeated {field} in {group}")

    if final_candidates & selection_candidates:
        raise ValueError("Candidate identity overlap between external selection and final evaluation")
    excluded = json.loads((DATA / "screening-exclusions.json").read_text())
    revision_keys = {(row["repository"].lower(), row["fixed_revision"]) for row in excluded}
    if len(revision_keys) != len(excluded) or any(not row["reason"].strip() or not row["license"]
                                                 or not re.fullmatch("[a-f0-9]{40}", row["fixed_revision"])
                                                 for row in excluded):
        raise ValueError("Screening exclusions need unique revisions, licenses and reasons")
    return len(ARCHIVES), len(excluded)


if __name__ == "__main__":
    registrations, exclusions = verify()
    print(f"Verified {registrations} research registrations, {len(DEVELOPMENT_ARCHIVES)} development registrations"
          f" and {exclusions} documented exclusions.")
