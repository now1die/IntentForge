"""Run preregistered V3 defect/control pairs on a common replay path."""
import argparse
from hashlib import sha256
from itertools import product
import json
import os
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from types import SimpleNamespace

from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_evaluate import REPORT as V3_FREEZE
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import V3_EXPOSURES, score_v3_case, verify_adaptation
from .phase15_paired_review import COHORTS
from .phase15_semantic_data import Case


def qutebrowser(archive, side, domain):
    """Observe the upstream method's Qt background color argument."""
    def style(odd, even):
        return SimpleNamespace(odd=SimpleNamespace(bg=odd, fg=0), even=SimpleNamespace(bg=even, fg=0))

    palette = style(1, 2)
    palette.selected = style(11, 12)
    colors = SimpleNamespace(tabs=palette)
    drawn = []

    def paint(_element, tab):
        drawn.append(tab.background)

    def tab_option():
        tab = SimpleNamespace(rect=SimpleNamespace(left=lambda: 0, right=lambda: 10))

        def set_color(role, color):
            if role == "window":
                tab.background = color

        tab.palette = SimpleNamespace(setColor=set_color)
        return tab

    environment = {
        "config": SimpleNamespace(val=SimpleNamespace(colors=colors)),
        "QPalette": SimpleNamespace(Window="window", WindowText="text", Base="base"),
        "QStyle": SimpleNamespace(CE_TabBarTab=0),
        "QStylePainter": lambda _widget: SimpleNamespace(drawControl=paint),
        "QStyleOptionTab": tab_option,
    }
    path = archive / f"{side}.py.txt"
    exec(compile(path.read_text(), str(path), "exec"), environment)
    widget = SimpleNamespace(count=lambda: 6, initStyleOption=lambda *_: None,
                             tab_indicator_color=lambda _: 0, width=lambda: 100)
    for index, selected in domain:
        drawn.clear()
        widget.currentIndex = lambda: selected
        environment["paintEvent"](widget, None)
        if len(drawn) != 6:
            raise ValueError("Expected all six tabs to be drawn")
        yield drawn[index]


PETGRAPH_TYPES = """
use std::{iter, slice};
use std::marker::PhantomData;
type DefaultIx = usize;
pub struct NodeIndex<Ix>(usize, PhantomData<Ix>);
impl<Ix> NodeIndex<Ix> { fn index(&self) -> usize { self.0 } }
trait IndexType {}
impl IndexType for usize {}
fn node_index<Ix: IndexType>(i: usize) -> NodeIndex<Ix> { NodeIndex(i, PhantomData) }
struct Node<N, Ix> { weight: N, marker: PhantomData<Ix> }
struct Graph<N, Ix> { nodes: Vec<Node<Option<N>, Ix>> }
struct StableGraph<N, Ix> { g: Graph<N, Ix> }
"""
PETGRAPH_DRIVER = """
fn main() {
    for (slots, bits) in INPUTS {
        let nodes = (0..slots).map(|i| Node {
            weight: ((bits >> i) & 1 == 1).then_some(()),
            marker: PhantomData,
        }).collect();
        let graph: StableGraph<(), usize> = StableGraph { g: Graph { nodes } };
        println!("{}", graph.node_bound());
    }
}
"""


def petgraph(archive, side, domain):
    """Keep the upstream methods and both iterator directions intact."""
    iterator = (archive / "iterator.rs.txt").read_text()
    indices = (archive / "indices.rs.txt").read_text()
    bound = (archive / f"{side}.rs.txt").read_text()
    driver = PETGRAPH_DRIVER.replace("INPUTS", repr(list(domain)), 1)
    rustc = os.getenv("INTENTFORGE_RUSTC", "rustc")
    with TemporaryDirectory(prefix="intentforge-node-bound-") as directory:
        root = Path(directory)
        source, executable = root / "bounds.rs", root / "bounds"
        source.write_text(f"{PETGRAPH_TYPES}{iterator}impl<N, Ix: IndexType> StableGraph<N, Ix> {{\n"
                          f"{indices}\n{bound}\n}}\n{driver}")
        run([rustc, "--edition", "2021", str(source), "-o", str(executable)], cwd=root,
            check=True, timeout=30)
        result = run([str(executable)], check=True, capture_output=True, text=True, timeout=5)
    return map(int, result.stdout.splitlines())


def htop(archive, side, domain):
    """Call the original native UID width routine with its pinned constants."""
    driver = r"""
int Process_uidDigits = PROCESS_MIN_UID_DIGITS;
void Process_setUidColumnWidth(uid_t maxUid);
int main(void) {
    int scale, offset;
    int centers[] = {100000, 1000000, 10000000};
    while (scanf("%d%d", &scale, &offset) == 2) {
        Process_setUidColumnWidth(centers[scale] + offset);
        printf("%d\n", Process_uidDigits);
    }
    return 0;
}
"""
    header = (archive / f"{side}.h.txt").read_text()
    function = (archive / f"{side}.c.txt").read_text()
    includes = "#include <assert.h>\n#include <math.h>\n#include <stdio.h>\n#include <sys/types.h>\n"
    return compiled_output(includes + header + driver + function, domain, "cc", "c11", "c", ("-lm",))


def compiled_output(program, domain, compiler, standard, extension, options=()):
    points = "".join(" ".join(map(str, args)) + "\n" for args in domain)
    with TemporaryDirectory(prefix="intentforge-native-replay-") as directory:
        root = Path(directory)
        source, executable = root / f"replay.{extension}", root / "replay"
        source.write_text(program)
        run([compiler, f"-std={standard}", str(source), *options, "-o", str(executable)],
            cwd=root, check=True, timeout=30)
        result = run([str(executable)], input=points, capture_output=True, text=True, check=True, timeout=5)
    return map(int, result.stdout.splitlines())


def matplotlib(archive, side, domain):
    """Observe an archived font constructor given exact in-memory metrics."""
    class WidthMap(dict):
        def iterkeys(self):
            return iter(self)

    path = archive / f"{side}.py.txt"
    environment = {}
    exec(compile(path.read_text(), str(path), "exec"), environment)
    for keys in domain:
        widths = WidthMap({code: (code + 1) * (1 << 20) for code in keys if code >= 0})
        font = SimpleNamespace()
        environment["__init__"](font, 1 << 16, SimpleNamespace(width=widths), "test", None)
        yield 16 * len(font.widths) + (font.widths[-1] // 1000 if font.widths else 0)


def gnucash(archive, side, domain):
    """Observe the quarter and fall-through month offsets before normalization."""
    prelude = """
#include <cstdio>
#include <ctime>
enum class RelativeDateOffset { QUARTER, THREE };
bool reldate_is_prev(int) { return false; }
bool reldate_is_next(int) { return false; }
bool gnc_relative_date_is_ending(int period) { return period == 1; }
int quarter(int month, int fiscal, int period) {
    std::tm now{}, acct_per{};
    now.tm_mon = month;
    acct_per.tm_mon = fiscal;
    switch (RelativeDateOffset::QUARTER) {
"""
    driver = r"""
    }
    return now.tm_mon;
}
int main() {
    int month, fiscal, ending;
    while (std::scanf("%d%d%d", &month, &fiscal, &ending) == 3)
        std::printf("%d\n", quarter(month, fiscal, ending));
}
"""
    fragment = (archive / f"{side}.cc.txt").read_text()
    return compiled_output(prelude + fragment + driver, domain, "c++", "c++17", "cc")


class RollingPartition:
    """The positional operations used by the archived rolling orchestration."""

    def __init__(self, values):
        self.values = tuple(values)
        self.shape = (len(self.values),)
        self.iloc = self

    def __getitem__(self, index):
        return RollingPartition(self.values[index])


def dask(archive, side, domain):
    def concat(partitions):
        return RollingPartition(value for part in partitions for value in part.values)

    def rolling_sum(partition, window):
        values = partition.values
        return RollingPartition(
            sum(values[end - window:end]) if end >= window else None for end in range(1, len(values) + 1)
        )

    path = archive / f"{side}.py.txt"
    environment = {"pd": SimpleNamespace(concat=concat)}
    exec(compile(path.read_text(), str(path), "exec"), environment)
    for previous, window, value in domain:
        left = RollingPartition(range(1, previous + 1))
        right = RollingPartition((value,))
        try:
            result = environment["rolling_chunk"](rolling_sum, left, right, window)
        except NotImplementedError as error:
            if str(error) != "Window larger than partition size":
                raise
            yield 99
        else:
            result, = result.values
            yield result


def three(archive, side, domain):
    methods = (archive / f"{side}.js.txt").read_text()
    driver = """
for (const [base, offset, scale] of domain) {
    const track = {keys: [base, base + 2, base + 5].map(time => ({time}))};
    methods.shift.call(track, offset);
    methods.scale.call(track, scale);
    console.log(128 * track.keys[0].time + track.keys[2].time);
}
"""
    program = f"const methods = {{{methods}}}; const domain = {json.dumps(domain)};" + driver
    result = run(["node"], input=program, capture_output=True, text=True, check=True, timeout=5)
    return map(int, result.stdout.splitlines())


def openttd(archive, side, domain):
    prelude = """
#include <cstdio>
#include <tuple>
enum class LandscapeType { Arctic };
enum Slope { SLOPE_FLAT, SLOPE_PITCHED, SLOPE_ELEVATED };
struct Tile { int base, shape, snowline; bool snow; };
using TileIndex = Tile*;
std::tuple<Slope, int> GetFoundationSlope(TileIndex tile) {
    return {static_cast<Slope>(tile->shape), tile->base};
}
int GetTileMaxZ(TileIndex tile) { return tile->base + tile->shape; }
int GetTileZ(TileIndex tile) { return tile->base; }
bool IsOnSnowOrDesert(TileIndex tile) { return tile->snow; }
void ToggleSnowOrDesert(TileIndex tile) { tile->snow = !tile->snow; }
void MarkTileDirtyByTile(TileIndex) {}
int snowline;
int GetSnowLine() { return snowline; }
void update(TileIndex tile) {
    switch (LandscapeType::Arctic) {
"""
    driver = r"""
    }
}
int main() {
    Tile tile{};
    while (std::scanf("%d%d%d", &tile.base, &tile.shape, &tile.snowline) == 3) {
        snowline = tile.snowline;
        tile.snow = tile.base % 2 != 0;
        update(&tile);
        std::printf("%d\n", tile.snow);
    }
}
"""
    fragment = (archive / f"{side}.cc.txt").read_text()
    return map(bool, compiled_output(prelude + fragment + driver, domain, "c++", "c++17", "cc"))


def processing(archive, side, domain):
    prelude = """
import java.util.Iterator;
import java.util.List;
import java.util.Scanner;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
class TestDriver {
    static class RunnerException {
        RunnerException(String message, boolean flag) {}
    }
    static class Sketch {
        int last = -1;
        RunnerException placeException(String message, String file, int line) {
            last = line;
            return new RunnerException(message, false);
        }
    }
    static class Editor {
        final Sketch sketch = new Sketch();
        Sketch getSketch() { return sketch; }
        void statusError(RunnerException result) {}
        void statusError(String message) { throw new IllegalArgumentException(message); }
    }
    static class Runner {
        static boolean handleCommonErrors(String type, String message, Editor editor) { return false; }
    }
    final Editor editor = new Editor();
"""
    driver = """
    static String frame(boolean sketch, int line) {
        return (sketch ? "at processing.android.Sketch.draw" : "at testing.Runner.draw") +
            "(Sketch.java:" + line + ")";
    }
    public static void main(String[] args) {
        Scanner input = new Scanner(System.in);
        while (input.hasNextInt()) {
            int first = input.nextInt(), second = input.nextInt(), mask = input.nextInt();
            TestDriver driver = new TestDriver();
            driver.stacktrace(List.of("java.lang.IllegalStateException: fixture",
                frame((mask & 1) != 0, first), frame((mask & 2) != 0, second)));
            System.out.println(driver.editor.sketch.last);
        }
    }
}
"""
    points = "".join(f"{first} {second} {mask}\n" for first, second, mask in domain)
    fragment = (archive / f"{side}.java.txt").read_text()
    with TemporaryDirectory(prefix="intentforge-stack-lines-") as directory:
        root = Path(directory)
        source = root / "TestDriver.java"
        source.write_text(prelude + fragment + driver)
        run(["javac", str(source)], cwd=root, check=True, timeout=30)
        result = run(["java", "-cp", str(root), "TestDriver"], cwd=root, input=points,
                     capture_output=True, text=True, check=True, timeout=10)
    return map(int, result.stdout.splitlines())


def snow_expected(args):
    base, shape, snowline = args
    effective_heights = (base, base, base + 1)
    return effective_heights[shape] > snowline


def line_expected(args):
    first, second, mask = args
    fixtures = {0: -1, 1: first - 1, 2: second - 1, 3: second - 1}
    return fixtures[mask]


def rolling_expected(args):
    previous, window, value = args
    lookback = window - 1
    if lookback > previous:
        return 99
    return value + lookback * (2 * previous - lookback + 1) // 2


def track_expected(args):
    base, offset, scale = args
    first = (base + offset) * scale
    return 129 * first + 5 * scale


def glyph_expected(args):
    table_length = max(args) + 1
    return 17 * table_length


def quarter_expected(args):
    month, fiscal, ending = args
    starts = range(fiscal - 12, fiscal + 12, 3)
    return max(start for start in starts if start <= month) + 2 * ending


def width_expected(args):
    bucket, offset = args
    return max(5, len(str(10 ** (bucket + 5) + offset)))


def tab_expected(args):
    index, selected = args
    position = index + 1
    odd_positions = (1, 3, 5)
    return (10 if index == selected else 0) + (1 if position in odd_positions else 2)


def bound_expected(args):
    slots, bits = args
    visible_mask = bits & ((1 << slots) - 1)
    return visible_mask.bit_length()


CASES = {
    "qutebrowser-tab-parity": (qutebrowser, tab_expected),
    "petgraph-node-bound": (petgraph, bound_expected),
    "htop-uid-width": (htop, width_expected),
    "matplotlib-terminal-glyph": (matplotlib, glyph_expected),
    "gnucash-fiscal-quarter": (gnucash, quarter_expected),
    "dask-rolling-lookback": (dask, rolling_expected),
    "three-keyframe-origin": (three, track_expected),
    "openttd-road-snow": (openttd, snow_expected),
    "processing-stack-lines": (processing, line_expected),
}


def replay(archive):
    native, expected = CASES[archive]
    stem = f"documented-{archive}-v3"
    manifest = DATA / f"{stem}.json"
    peers = {*V3_EXPOSURES, *(f"{name}.json" for name in COHORTS["contractual-v3"] if name != stem)}
    fixture, digest = checked_manifest(manifest, archive, sorted(peers))
    freeze = sha256(V3_FREEZE.read_bytes()).hexdigest()
    if freeze != fixture["v3_freeze"]:
        raise ValueError("The pinned V3 freeze differs")
    domain = tuple(product(*(range(lower, upper + 1) for lower, upper in fixture["ranges"])))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    before, after = (tuple(native(DATA / archive, side, domain)) for side in ("buggy", "fixed"))
    if after != tuple(map(expected, domain)):
        raise ValueError("Fixed native behavior disagrees with the independent reference")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (before, after))
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each evidence partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    return {
        "schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
        "manifest_sha256": digest, "authored_freeze_sha256": freeze,
        "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
        "fidelity": {"tested_pairs": len(domain), "changed_pairs": len(changed),
                     "changed_supplied": len(changed.intersection(supplied)),
                     "changed_held": len(changed.intersection(held)), "supplied": len(supplied), "held": len(held)},
        "promotion": "sample_below_preregistered_threshold", "rows": score_v3_case(oracle, case, expected),
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", choices=sorted(CASES), nargs="?")
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    if args.archive is None and not args.check:
        parser.error("Choose a specific archive when printing a report")
    for archive in (args.archive,) if args.archive else CASES:
        report = replay(archive)
        if args.check:
            tracked = DATA.parent / "reports" / f"phase15-documented-{archive}-v3.json"
            if report != json.loads(tracked.read_text()):
                raise SystemExit(f"The frozen {archive} replay differs.")
            print(f"Frozen V3 {archive} replay reproduced.")
        else:
            print(json.dumps(report, indent=2, sort_keys=True))
