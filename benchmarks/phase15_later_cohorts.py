"""Replay separately frozen V2 and V4 cohorts with pinned native scopes."""
import argparse
from ctypes import CDLL, c_char_p, c_int, c_ssize_t, c_void_p, string_at
from ctypes.util import find_library
from fractions import Fraction
from hashlib import sha256
from itertools import combinations, product
import json
import re
from pathlib import Path
from shutil import copytree
from subprocess import run
import sys
from tempfile import TemporaryDirectory

from ai.behavior_oracle import Vector
from vm.behavioral_executor import MiniCOracle

from . import phase15_arithmetic_pairs as arithmetic_pairs
from . import phase15_boundary_pairs as boundary_pairs
from . import phase15_final_pairs as final_pairs
from . import phase15_js_pairs as js_pairs, phase15_numeric_pairs as numeric_pairs
from . import phase15_scalar_pairs as scalar_pairs
from .phase15_extension import DATA, checked_manifest, compare
from .phase15_fresh_case import verify_adaptation
from .phase15_screening import ARCHIVES, DEVELOPMENT_ARCHIVES
from .phase15_semantic_data import Case
from .phase15_v4_independent import score


def googletest(archive, side, domain):
    prelude = """
#include <cstdio>
#include <string>
using Int32 = int;
constexpr int COLOR_YELLOW = 0, kTestTotalShards = 0, kTestShardIndex = 1;
int shard_index_input, shard_count_input;
namespace internal {
bool ShouldShard(int, int, bool) { return shard_count_input > 1; }
namespace posix {
const char* GetEnv(int key) {
    static std::string values[2];
    values[key] = std::to_string(key == kTestShardIndex ? shard_index_input : shard_count_input);
    return values[key].c_str();
}
}
}
Int32 Int32FromEnvOrDie(int key, int) { return std::stoi(internal::posix::GetEnv(key)); }
template<class... Args>
void ColoredPrintf(int, const char* format, Args... args) { std::printf(format, args...); }
void report_shard() {
"""
    driver = """
}
int main() {
    while (std::scanf("%d%d", &shard_index_input, &shard_count_input) == 2) {
        report_shard();
        if (shard_count_input == 1) std::puts("Unsharded");
    }
}
"""
    fragment = (archive / f"{side}.cc.txt").read_text()
    points = "".join(f"{index} {total}\n" for index, total in domain)
    with TemporaryDirectory(prefix="intentforge-shard-replay-") as directory:
        root = Path(directory)
        source, executable = root / "shard.cc", root / "shard"
        source.write_text(prelude + fragment + driver)
        run(["c++", "-std=c++17", str(source), "-o", str(executable)], cwd=root, check=True, timeout=30)
        process = run([str(executable)], input=points, capture_output=True, text=True, check=True, timeout=5)
    for line in process.stdout.splitlines():
        if line == "Unsharded":
            yield -1
        else:
            match = re.fullmatch(r"Note: This is test shard (\d+) of (\d+)\.", line)
            if match is None:
                raise ValueError(f"Unexpected native shard output {line!r}")
            ordinal, total = map(int, match.groups())
            yield ordinal * 16 + total


def lua_string(program):
    """Run the pinned pure Lua function and return its output string."""
    location = find_library("lua5.4") or find_library("lua5.3")
    if location is None:
        raise RuntimeError("The native split replay needs liblua5.4 or liblua5.3")
    lua = CDLL(location)
    signatures = {
        "luaL_newstate": ([], c_void_p),
        "luaL_openlibs": ([c_void_p], None),
        "luaL_loadstring": ([c_void_p, c_char_p], c_int),
        "lua_pcallk": ([c_void_p, c_int, c_int, c_int, c_ssize_t, c_void_p], c_int),
        "lua_tolstring": ([c_void_p, c_int, c_void_p], c_void_p),
        "lua_close": ([c_void_p], None),
    }
    for name, (args, result) in signatures.items():
        method = getattr(lua, name)
        method.argtypes, method.restype = args, result
    state = lua.luaL_newstate()
    if not state:
        raise RuntimeError("Lua failed to allocate a native state")
    try:
        lua.luaL_openlibs(state)
        if lua.luaL_loadstring(state, program.encode()) or lua.lua_pcallk(state, 0, 1, 0, 0, None):
            message = lua.lua_tolstring(state, -1, None)
            raise ValueError(string_at(message).decode() if message else "Lua replay failed")
        answer = lua.lua_tolstring(state, -1, None)
        if not answer:
            raise ValueError("Lua did not return the expected serialized replay")
        return string_at(answer).decode()
    finally:
        lua.lua_close(state)


def luanti(archive, side, domain):
    rows = []
    for width, mask, include_empty in domain:
        value = "".join("," if mask & (1 << offset) else "x" for offset in range(width))
        rows.append(f"#string.split({json.dumps(value)}, ',', {str(include_empty).lower()}, 6)")
    source = (archive / f"{side}.lua.txt").read_text()
    return map(int, lua_string(source + "\nreturn table.concat({" + ",".join(rows) + "}, ',')").split(","))


def shard_expected(args):
    index, total = args
    return 16 * (index + 1) + total if total > 1 else -1


def split_expected(args):
    width, mask, include_empty = args
    contents = "".join("," if (mask >> offset) % 2 else "x" for offset in range(width))
    fields = contents.split(",")
    return len(fields) if include_empty else sum(map(bool, fields))


def grid(fixture):
    return product(*(range(low, high + 1) for low, high in fixture["ranges"]))


def shard_domain(fixture):
    return (args for args in grid(fixture) if args[0] < args[1])


def split_domain(fixture):
    return ((width, mask, bool(empty)) for width, mask, empty in grid(fixture))


def tennis_rounds(archive, side, domain):
    path = archive / f"{side}.py.txt"
    namespace = {}
    exec(compile(path.read_text(), str(path), "exec"), namespace)
    schedule = namespace["_round_robin_rounds"]
    tournaments = {n: schedule(range(n)) for n in sorted({n for n, _, _ in domain})}
    if side == "fixed":
        for n, rows in tournaments.items():
            pairs = sorted(tuple(sorted(pair)) for row in rows for pair in row)
            if pairs != list(combinations(range(n), 2)):
                raise ValueError("The fixed schedule does not meet the complete-pairing invariant")
    for n, round_index, slot in domain:
        a, b = tournaments[n][round_index][slot]
        yield 16 * a + b


def tennis_expected(args):
    n, round_index, slot = args
    # The fixed player is at the top of the circle. Rotating back identifies
    # the positions of each diametrical pair before the round.
    ring = tuple(range(1, n))
    offset = (len(ring) - round_index) % len(ring)
    rotated = ring[offset:] + ring[:offset]
    if slot == 0:
        return rotated[0]
    return 16 * rotated[slot] + rotated[-slot]


def tennis_domain(fixture):
    return ((n, round_index, slot) for n in fixture["player_counts"]
            for round_index in range(n - 1) for slot in range(n // 2))


def score_v2(oracle, case, expected):
    supplied, held = (tuple(Vector(arguments=args, expected=expected(args)) for args in partition)
                      for partition in (case.supplied, case.held))
    return compare(oracle, case, supplied, held)


def humanize_years(archive, side, domain):
    driver = r"""
from datetime import timedelta
import json
import re
from humanize.time import naturaldelta

for (days,) in json.loads(input()):
    value = naturaldelta(timedelta(days=days), months=False)
    if value == "a year":
        print(1000)
    else:
        match = re.fullmatch(r"(\d+) years?(?:, (\d+) days?)?", value)
        if match is None:
            raise ValueError(value)
        print(1000 * int(match[1]) + int(match[2] or 0))
"""
    with TemporaryDirectory(prefix="intentforge-humanize-") as directory:
        root = Path(directory)
        copytree(archive / side / "src" / "humanize", root / "humanize")
        result = run([sys.executable, "-c", driver], input=json.dumps(domain), cwd=root, check=True,
                     capture_output=True, text=True, timeout=20)
    return tuple(map(int, result.stdout.splitlines()))


def years_expected(args):
    days, = args
    years, remainder = divmod(days, 365)
    return 1000 + remainder if years == 1 else 1000 * round(Fraction(days, 365))


def years_domain(fixture):
    return ((day,) for low, high in fixture["day_intervals"] for day in range(low, high + 1))


JS_CASES = {
    "es-toolkit-pull-at": ("v4", js_pairs.pull_at, js_pairs.remaining_expected, js_pairs.grid, score),
    "moment-offset-range": ("v2", js_pairs.parse_offset, js_pairs.offset_expected, js_pairs.grid, score_v2),
    "ramda-zero-drop-transducer": ("v2", js_pairs.drop_transducer, js_pairs.retained_expected, js_pairs.grid, score_v2),
    "underscore-last-count": ("v2", js_pairs.underscore, js_pairs.tail_expected, js_pairs.grid, score_v2),
    "simple-statistics-quartile": ("v4", js_pairs.statistics, js_pairs.quartile_expected, js_pairs.grid, score),
    "date-fns-weekend-endpoint": ("v2", js_pairs.business_days, js_pairs.weekday_expected, js_pairs.grid, score_v2),
}

NUMERIC_CASES = {
    "d3-histogram-upper-threshold": ("v4", numeric_pairs.histogram, numeric_pairs.histogram_expected, js_pairs.grid, score),
    "toolz-iterator-accumulation": ("v2", numeric_pairs.accumulation, numeric_pairs.accumulation_expected, js_pairs.grid, score_v2),
    "mpmath-mantissa-type": ("v2", numeric_pairs.mantissa, numeric_pairs.mantissa_expected, js_pairs.grid, score_v2),
    "networkx-aperiodic-connectivity": ("v4", numeric_pairs.aperiodicity, numeric_pairs.period_expected, js_pairs.grid, score),
}

ARITHMETIC_CASES = {
    "mljs-triangular-matrix-power": ("v4", arithmetic_pairs.matrix_power, arithmetic_pairs.matrix_expected, js_pairs.grid, score),
    "zarr-empty-regular-axis": ("v4", arithmetic_pairs.regular_chunks, arithmetic_pairs.chunks_expected, js_pairs.grid, score),
    "python-future-reciprocal-power": ("v2", arithmetic_pairs.reciprocal_power, arithmetic_pairs.reciprocal_expected, js_pairs.grid, score_v2),
    "yargs-leading-zero-decimal": ("v2", arithmetic_pairs.numeric_token, arithmetic_pairs.token_expected, js_pairs.grid, score_v2),
}

BOUNDARY_CASES = {
    "yup-iso-milliseconds": ("v2", boundary_pairs.iso_milliseconds, boundary_pairs.milliseconds_expected, js_pairs.grid, score_v2),
    "nunjucks-explicit-zero-stop": ("v2", boundary_pairs.template_range, boundary_pairs.range_expected, boundary_pairs.range_domain, score_v2),
    "fpdf2-rounded-radius": ("v4", boundary_pairs.rounded_corner, boundary_pairs.corner_expected, js_pairs.grid, score),
    "transitions-enum-removal": ("v4", boundary_pairs.remove_transition, boundary_pairs.transition_expected, js_pairs.grid, score),
}

SCALAR_CASES = {
    "gsl-negative-half-sine": ("v2", scalar_pairs.sine_pi, scalar_pairs.sine_expected, js_pairs.grid, score_v2),
    "arrow-reflected-time-difference": ("v2", scalar_pairs.reflected_subtraction, scalar_pairs.subtraction_expected, js_pairs.grid, score_v2),
    "pydantic-zero-interval-bound": ("v4", scalar_pairs.interval, scalar_pairs.interval_expected, js_pairs.grid, score),
    "xarray-signed-zero-padding": ("v4", scalar_pairs.padded_text, scalar_pairs.padded_expected, js_pairs.grid, score),
}

FINAL_CASES = {
    "numeral-zero-byte-suffix": ("v2", final_pairs.byte_format, final_pairs.bytes_expected, final_pairs.byte_domain, score_v2),
    "pretty-ms-minute-rollover": ("v4", final_pairs.minute_format, final_pairs.minutes_expected, final_pairs.pretty_domain, score),
    "pillow-zero-height-thumbnail": ("v4", final_pairs.thumbnail, final_pairs.thumbnail_expected, js_pairs.grid, score),
    "jsonschema-prefix-item-path": ("v4", final_pairs.prefix_paths, final_pairs.paths_expected, js_pairs.grid, score),
}

CASES = {
    **JS_CASES,
    **FINAL_CASES,
    **SCALAR_CASES,
    **BOUNDARY_CASES,
    **ARITHMETIC_CASES,
    **NUMERIC_CASES,
    "humanize-whole-year-rounding": ("v4", humanize_years, years_expected, years_domain, score),
    "googletest-shard-display": ("v2", googletest, shard_expected, shard_domain, score_v2),
    "luanti-trailing-split": ("v4", luanti, split_expected, split_domain, score),
    "tennis-round-robin": ("v4", tennis_rounds, tennis_expected, tennis_domain, score),
}


def verify(archive):
    profile, native, expected, build_domain, scorer = CASES[archive]
    stem = f"documented-{archive}-{profile}"
    fixture, digest = checked_manifest(DATA / f"{stem}.json", archive,
                                       sorted(f"{peer}.json" for peer in (ARCHIVES.keys() | DEVELOPMENT_ARCHIVES.keys()) - {stem}))
    freeze_path = (DATA / "bounded-v4-freeze.json" if profile == "v4"
                   else DATA.parent / "reports" / "phase15-semantic-development-v2.json")
    freeze = freeze_path.read_bytes()
    if sha256(freeze).hexdigest() != fixture[f"{profile}_freeze"]:
        raise ValueError(f"The pinned {profile} freeze differs")
    domain = tuple(build_domain(fixture))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    before, after = (tuple(native(DATA / archive, side, domain)) for side in ("buggy", "fixed"))
    if after != tuple(map(expected, domain)):
        raise ValueError("The fixed native behavior disagrees with the independent reference")
    if archive in JS_CASES:
        js_pairs.verify_expected(archive, domain, after)
    if archive in FINAL_CASES:
        final_pairs.verify_expected(archive, domain, after)
    if archive in SCALAR_CASES:
        scalar_pairs.verify_expected(archive, domain, after)
    if archive in BOUNDARY_CASES:
        boundary_pairs.verify_expected(archive, domain, after)
    if archive in ARITHMETIC_CASES:
        arithmetic_pairs.verify_expected(archive, domain, after)
    if archive in NUMERIC_CASES:
        numeric_pairs.verify_expected(archive, domain, after)
    if archive == "humanize-whole-year-rounding" and after != tuple(
            1000 + days - 365 if days < 730 else 1000 * ((days + 182) // 365) for (days,) in domain):
        raise ValueError("Independent year rounding references disagree")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (before, after))
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Both partitions need an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    freeze_fields = ({"configuration_revision": json.loads(freeze)["configuration_revision"]} if profile == "v4"
                     else {"authored_freeze_sha256": sha256(freeze).hexdigest()})
    report = {"schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
            "manifest_sha256": digest, **freeze_fields,
            "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
            "fidelity": {"tested_pairs": len(domain), "changed_pairs": len(changed),
                         "changed_supplied": len(changed.intersection(supplied)),
                         "changed_held": len(changed.intersection(held)), "supplied": len(supplied), "held": len(held)},
            "promotion": "sample_below_preregistered_threshold"}
    return oracle, case, expected, scorer, report


def replay(archive):
    oracle, case, expected, scorer, report = verify(archive)
    return report | {"rows": scorer(oracle, case, expected)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", choices=sorted(CASES), nargs="?")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--parity", action="store_true")
    args = parser.parse_args()
    if args.archive is None and not args.check:
        parser.error("Choose a specific archive when printing a report")
    for archive in (args.archive,) if args.archive else CASES:
        report = verify(archive)[-1] if args.parity else replay(archive)
        if args.check:
            path = DATA.parent / "reports" / f"phase15-{report['partition']}.json"
            if report != json.loads(path.read_text()):
                raise SystemExit(f"The frozen {archive} replay differs.")
            print(f"Frozen {archive} replay reproduced.")
        else:
            print(json.dumps(report, indent=2, sort_keys=True))
