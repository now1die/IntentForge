"""Native replays and reference calculations for bounded numeric projections."""
from bisect import bisect_right
from itertools import accumulate
import json
from math import gcd, ldexp
import os
from pathlib import Path
import subprocess
import sys

from .phase15_js_pairs import native


def histogram(archive, side, domain):
    return native(archive, side, domain, module="src/histogram.js", body="""
const [low, high, sample] = args;
const bins = observed().domain([0, 4]).thresholds([low, 2, high])([0, sample, 4]);
const last = bins[bins.length - 1];
const sampleBin = bins.findIndex(bin => bin.includes(sample));
console.log(1000 * bins.length + 100 * last.x0 + 10 * (sampleBin + 1) + last.length);
""")


def histogram_expected(args):
    low, high, sample = args
    boundaries = [value for value in (low, 2, high) if 0 < value <= 4]
    index = sum(value <= sample for value in boundaries) if 0 <= sample <= 4 else -1
    last = boundaries[-1]
    population = sum(last <= value <= 4 for value in (0, sample, 4))
    return 1000 * (len(boundaries) + 1) + 100 * last + 10 * (index + 1) + population


def native_python(directory, domain, driver):
    result = subprocess.run([sys.executable, "-c", driver], cwd=directory,
                            input=json.dumps(domain), capture_output=True, check=True, text=True,
                            env={**os.environ, "MPMATH_NOGMPY": "1", "PYTHONDONTWRITEBYTECODE": "1"},
                            timeout=20)
    return tuple(map(int, result.stdout.splitlines()))


def accumulation(archive, side, domain):
    return native_python(archive / side, domain, """
import ast
import itertools
import json
import operator
from pathlib import Path

path = Path("core.py")
tree = ast.parse(path.read_text())
function = next(node for node in tree.body if isinstance(node, ast.FunctionDef) and node.name == "accumulate")
exec(compile(ast.Module(body=[function], type_ignores=[]), str(path), "exec"))
for iterator, start, step in json.loads(input()):
    values = [start, start + step, start + 2 * step]
    encoded = 1
    for partial in accumulate(operator.add, iter(values) if iterator else values):
        encoded = 100 * encoded + partial
    print(encoded)
""")


def accumulation_expected(args):
    _, start, step = args
    return 1_000_000 + 10_000 * start + 100 * (2 * start + step) + (3 * start + 3 * step)


def mantissa(archive, side, domain):
    return native_python(archive / side, domain, """
import json
from pinned_mpmath.libmp.libmpf import from_man_exp, to_int

for floating, number, exponent in json.loads(input()):
    try:
        mantissa = number / 2 if floating else number
        print(to_int(from_man_exp(mantissa, exponent)))
    except TypeError:
        print(-9999)
""")


def mantissa_expected(args):
    floating, number, exponent = args
    return -9999 if floating else number * 2 ** exponent


def aperiodicity(archive, side, domain):
    return native_python(archive / side, domain, """
from importlib.util import spec_from_file_location
import json
from pathlib import Path
import sys

class PinnedDag:
    @staticmethod
    def find_spec(fullname, path=None, target=None):
        if fullname == "networkx.algorithms.dag":
            return spec_from_file_location(fullname, Path.cwd() / "dag.py")

sys.path.insert(0, str(Path.cwd().parent / "runtime.zip"))
sys.meta_path.insert(0, PinnedDag())
import networkx as nx

for size, inbound, outbound, shortcut, loop in json.loads(input()):
    graph = nx.DiGraph()
    graph.add_nodes_from(range(size + 1))
    graph.add_edges_from((node, (node + 1) % size) for node in range(size))
    if inbound:
        graph.add_edge(0, size)
    if outbound:
        graph.add_edge(size, 0)
    if shortcut:
        graph.add_edge(0, 2)
    if loop:
        graph.add_edge(size, size)
    try:
        print(int(nx.is_aperiodic(graph)))
    except nx.NetworkXError as error:
        if str(error) != "Graph is not strongly connected.":
            raise
        print(-1)
""")


def period_expected(args):
    size, inbound, outbound, shortcut, loop = args
    if not (inbound and outbound):
        return -1
    # The extra node creates a 2-cycle. The shortcut adds a cycle of length size - 1.
    return int(gcd(size, 2, size - 1 if shortcut else 0, loop) == 1)


def verify_expected(archive, domain, observed):
    if archive == "d3-histogram-upper-threshold":
        reference = []
        for low, high, sample in domain:
            edges = [edge for edge in range(1, 5) if edge in (low, 2, high)]
            bins = [[] for _ in range(len(edges) + 1)]
            for value in (0, sample, 4):
                if 0 <= value <= 4:
                    bins[bisect_right(edges, value)].append(value)
            index = next((i + 1 for i, values in enumerate(bins) if sample in values), 0)
            reference.append(1000 * len(bins) + 100 * edges[-1] + 10 * index + len(bins[-1]))
    elif archive == "toolz-iterator-accumulation":
        reference = []
        for _, start, step in domain:
            values = (start + index * step for index in range(3))
            reference.append(int("1" + "".join(f"{value:02d}" for value in accumulate(values))))
    elif archive == "mpmath-mantissa-type":
        reference = [int(ldexp(number, exponent)) if floating == 0 else -9999
                     for floating, number, exponent in domain]
    elif archive == "networkx-aperiodic-connectivity":
        reference = []
        for size, inbound, outbound, shortcut, loop in domain:
            edges = {(node, (node + 1) % size) for node in range(size)}
            optional = ((0, size), (size, 0), (0, 2), (size, size))
            edges.update(edge for edge, enabled in zip(optional, (inbound, outbound, shortcut, loop)) if enabled)
            walks = {(node, node) for node in range(size + 1)}
            reachable = set(walks)
            closed_lengths = []
            for length in range(1, 2 * (size + 1) + 1):
                walks = {(u, v) for u, w in walks for x, v in edges if w == x}
                reachable.update(walks)
                if (0, 0) in walks:
                    closed_lengths.append(length)
            reference.append(int(gcd(*closed_lengths) == 1) if len(reachable) == (size + 1)**2 else -1)
    else:
        raise ValueError(f"Missing independent oracle for {archive}")
    if observed != tuple(reference):
        raise ValueError(f"Independent mathematical references disagree for {archive}")
