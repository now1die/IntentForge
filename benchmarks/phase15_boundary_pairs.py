"""Native replays for independently sourced boundary and dispatch defects."""
from datetime import datetime
from itertools import product

from .phase15_js_pairs import native
from .phase15_numeric_pairs import native_python


def iso_milliseconds(archive, side, domain):
    return native(archive, side, domain, module="parse.cjs", body="""
const [second, comma, hundred, tail] = args;
const fractional = String(100 * hundred + tail).padStart(3, "0");
const date = "2020-01-01T00:00:0" + second + (comma ? "," : ".") + fractional + "Z";
console.log(observed(date) - Date.UTC(2020, 0, 1));
""")


def milliseconds_expected(args):
    second, _, hundred, tail = args
    return second * 1000 + 100 * hundred + tail


def template_range(archive, side, domain):
    return native(archive, side, domain, module="globals.cjs", body="""
const [present, start, stop, step] = args;
const range = observed().range;
const result = present ? range(start, stop, step) : range(start);
console.log(Number("1" + result.map(value => String(value + 5)).join("")));
""")


def range_domain(fixture):
    start, stop, step = (range(low, high + 1) for low, high in fixture["ranges"])
    yield from ((0, a, 0, 0) for a in start)
    yield from ((1, a, b, c) for a, b, c in product(start, stop, step))


def range_expected(args):
    present, start, stop, step = args
    values = range(start, stop, step or 1) if present else range(start)
    return int("1" + "".join(str(value + 5) for value in values))


def rounded_corner(archive, side, domain):
    return native_python(archive / side, domain, """
import json
from types import SimpleNamespace
from rounded import _draw_rounded_rect

for a, b, r in json.loads(input()):
    axes = []
    recorder = SimpleNamespace(k=1, h=100, _out=lambda line: None,
                               _draw_arc_segment=lambda x, y, d, start, end: axes.append(d))
    _draw_rounded_rect(recorder, 0, 0, 10 * 2**a, 10 * 2**b, SimpleNamespace(operator='S'), True, r)
    assert len(axes) == 4 and len(set(axes)) == 1
    print(round(500 * axes[0]))
""")


def corner_expected(args):
    a, b, radius = args
    shorter = 10 * 2 ** min(a, b)
    return 1000 * min(radius or shorter // 5, shorter // 2)


EDGES = ((0, 1), (0, 2), (1, 2), (2, 0))


def remove_transition(archive, side, domain):
    return native_python(archive / side, domain, f"""
from enum import Enum
import json
from pathlib import Path
import sys

sys.path.insert(0, str(Path.cwd().parent))
from transitions.extensions.nesting import HierarchicalMachine

class States(str, Enum):
    IDLE = 'idle-value'
    LEFT = 'left-value'
    RIGHT = 'right-value'

values = list(States)
edges = {EDGES!r}
for source, dest, enum_source, enum_dest in json.loads(input()):
    machine = HierarchicalMachine(states=States, initial=States.IDLE, auto_transitions=False)
    for a, b in edges:
        machine.add_transition('move', values[a], values[b])
    current_source = values[source]
    current_dest = values[dest]
    machine.remove_transition('move', source=current_source if enum_source else current_source.name,
                              dest=current_dest if enum_dest else current_dest.name)
    observed = {{(t.source, t.dest) for t in machine.get_transitions('move')}}
    expected_labels = tuple((values[a].name, values[b].name) for a, b in edges)
    if not observed.issubset(expected_labels):
        raise ValueError(observed)
    print(sum(2 ** i for i, edge in enumerate(expected_labels) if edge in observed))
""")


def transition_expected(args):
    source, dest, _, _ = args
    return sum(2 ** i for i, edge in enumerate(EDGES) if edge != (source, dest))


def verify_expected(archive, domain, observed):
    if archive == "yup-iso-milliseconds":
        epoch = datetime.fromisoformat("2020-01-01T00:00:00Z")
        reference = []
        for second, comma, hundred, tail in domain:
            separator = "," if comma else "."
            time = datetime.fromisoformat(f"2020-01-01T00:00:0{second}{separator}{hundred}{tail:02d}Z")
            delta = time - epoch
            reference.append(delta.seconds * 1000 + delta.microseconds // 1000)
    elif archive == "nunjucks-explicit-zero-stop":
        reference = []
        for present, start, stop, step in domain:
            begin, end, stride = (start, stop, step or 1) if present else (0, start, 1)
            direction = 1 if stride > 0 else -1
            distance = max(0, direction * (end - begin))
            count = (distance + abs(stride) - 1) // abs(stride)
            value = 1
            for index in range(count):
                value = 10 * value + begin + index * stride + 5
            reference.append(value)
    elif archive == "fpdf2-rounded-radius":
        reference = []
        for a, b, radius in domain:
            width, height = 10 << a, 10 << b
            diameter = 2 * radius if radius else min(width, height) * 2 // 5
            while diameter > width or diameter > height:
                diameter -= 1
            reference.append(500 * diameter)
    elif archive == "transitions-enum-removal":
        masks = ((15, 14, 13), (15, 15, 11), (7, 15, 15))
        reference = [masks[a][b] for a, b, _, _ in domain]
    else:
        raise ValueError(f"Missing independent oracle for {archive}")
    if observed != tuple(reference):
        raise ValueError(f"Independent mathematical references disagree for {archive}")
