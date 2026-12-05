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
    points = "".join(f"{scale} {offset}\n" for scale, offset in domain)
    with TemporaryDirectory(prefix="intentforge-uid-width-") as directory:
        root = Path(directory)
        source, executable = root / "uid.c", root / "uid"
        source.write_text(includes + header + driver + function)
        run(["cc", "-std=c11", str(source), "-lm", "-o", str(executable)], cwd=root, check=True, timeout=30)
        result = run([str(executable)], input=points, capture_output=True, text=True, check=True, timeout=5)
    return map(int, result.stdout.splitlines())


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
