"""Replay SDL's viewport scissor edges against frozen V3."""
import argparse
from hashlib import sha256
from itertools import product
import json
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from vm.behavioral_executor import MiniCOracle

from .phase15_contractual_evaluate import REPORT as V3_FREEZE
from .phase15_extension import DATA, checked_manifest
from .phase15_fresh_case import V3_EXPOSURES, score_v3_case, verify_adaptation
from .phase15_paired_review import COHORTS
from .phase15_semantic_data import Case

ARCHIVE = "sdl-scissor-edges"
MANIFEST = DATA / "documented-sdl-scissor-edges-v3.json"
REPORT = DATA.parent / "reports" / "phase15-documented-sdl-scissor-edges-v3.json"

NATIVE_TYPES = """
#include <stdbool.h>
#include <stdio.h>
typedef struct { int x, y, w, h; } SDL_Rect;
typedef struct { int left, right, top, bottom; } Scissor;
typedef struct { int OffsetX, OffsetY; Scissor scissor; } GSGlobal;
typedef struct { SDL_Rect *viewport; GSGlobal *gsGlobal; } PS2_RenderData;
typedef struct { void *internal; } SDL_Renderer;
typedef struct { struct { struct { SDL_Rect rect; } viewport; } data; } SDL_RenderCommand;
#define GS_SETREG_SCISSOR(left, right, top, bottom) ((Scissor){left, right, top, bottom})
static void gsKit_set_scissor(GSGlobal *gs, Scissor value) { gs->scissor = value; }
"""
DRIVER = r"""
int main(void) {
    int x, y, w, h;
    while (scanf("%d%d%d%d", &x, &y, &w, &h) == 4) {
        GSGlobal gs = {0};
        PS2_RenderData data = {.gsGlobal = &gs};
        SDL_Renderer renderer = {.internal = &data};
        SDL_RenderCommand command = {.data.viewport.rect = {x, y, w, h}};
        if (!PS2_QueueSetViewport(&renderer, &command) ||
            data.viewport != &command.data.viewport.rect ||
            gs.scissor.left != x || gs.scissor.top != y) return 1;
        printf("%d\n", 16 * gs.scissor.right + gs.scissor.bottom);
    }
    return 0;
}
"""


def native(side, domain):
    fragment = (DATA / ARCHIVE / f"{side}.c.txt").read_text()
    points = "".join(" ".join(map(str, args)) + "\n" for args in domain)
    with TemporaryDirectory(prefix="intentforge-sdl-") as directory:
        root = Path(directory)
        source, binary = root / "viewport.c", root / "viewport"
        source.write_text(NATIVE_TYPES + fragment + DRIVER)
        run(["cc", "-std=c11", str(source), "-o", str(binary)], cwd=root,
            check=True, capture_output=True, text=True, timeout=30)
        result = run([str(binary)], input=points, check=True, capture_output=True, text=True, timeout=5)
    return tuple(map(int, result.stdout.splitlines()))


def expected(args):
    x, y, width, height = args
    return 16 * max(range(x, x + width)) + max(range(y, y + height))


def replay():
    peers = {*V3_EXPOSURES, *(f"{stem}.json" for stem in COHORTS["contractual-v3"] if stem != MANIFEST.stem)}
    fixture, digest = checked_manifest(MANIFEST, ARCHIVE, sorted(peers))
    freeze = sha256(V3_FREEZE.read_bytes()).hexdigest()
    if freeze != fixture["v3_freeze"]:
        raise ValueError("The pinned V3 freeze differs")
    domain = tuple(product(*(range(low, high + 1) for low, high in fixture["ranges"])))
    supplied, held = (tuple(map(tuple, fixture[key])) for key in ("supplied", "held"))
    if set(supplied) & set(held) or not set(supplied + held) <= set(domain):
        raise ValueError("Invalid evidence partitions")
    before, after = (native(side, domain) for side in ("before", "after"))
    if after != tuple(map(expected, domain)):
        raise ValueError("Fixed native viewport edges disagree with the occupied pixel bounds")
    oracle = MiniCOracle()
    changed = verify_adaptation(oracle, fixture, domain, (before, after))
    if not (changed.intersection(supplied) and changed.intersection(held)):
        raise ValueError("Each partition needs an upstream mismatch")
    case = Case(fixture["family"], fixture["partition"], fixture["source"], fixture["reference"],
                supplied, held, fixture["entry"])
    return {"schema_version": 1, "repository": fixture["repository"], "partition": fixture["partition"],
            "manifest_sha256": digest, "authored_freeze_sha256": freeze,
            "denominators": {"documented_defects": 1, "clean_controls": 1, "projects": 1, "families": 1},
            "fidelity": {"tested_pairs": len(domain), "changed_pairs": len(changed),
                         "changed_supplied": len(changed.intersection(supplied)),
                         "changed_held": len(changed.intersection(held)), "supplied": len(supplied), "held": len(held)},
            "promotion": "sample_below_preregistered_threshold", "rows": score_v3_case(oracle, case, expected)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    report = replay()
    if parser.parse_args().check:
        if report != json.loads(REPORT.read_text()):
            raise SystemExit("The frozen SDL scissor replay differs.")
        print("Phase 15 documented SDL scissor replay reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
