"""Bounded arithmetic replays for independent Phase 15 defect pairs."""
from decimal import Decimal, InvalidOperation
from fractions import Fraction
import json
from subprocess import run

from .phase15_js_pairs import native
from .phase15_numeric_pairs import native_python


def matrix_power(archive, side, domain):
    driver = """
const fs = require('node:fs');
const {Matrix} = require('./matrix.cjs');
for (const [a, b, exponent] of JSON.parse(fs.readFileSync(0, 'utf8'))) {
  const result = new Matrix([[a, b], [0, 1]]).mpow(exponent);
  if (result.get(1, 0) !== 0 || result.get(1, 1) !== 1) throw new Error("Matrix shape changed");
  console.log(1000 * result.get(0, 0) + result.get(0, 1));
}
"""
    result = run(["node", "-e", driver], cwd=archive / side, input=json.dumps(domain),
                 check=True, capture_output=True, text=True, timeout=20)
    return tuple(map(int, result.stdout.splitlines()))


def matrix_expected(args):
    a, b, exponent = args
    return 1000 * a ** exponent + b * sum(a ** power for power in range(exponent))


def reciprocal_power(archive, side, domain):
    return native_python(archive / side, domain, """
import json
from future.types.newint import newint

for negative, large, exponent in json.loads(input()):
    base = (2 + 2 * large) * (-1 if negative else 1)
    result = pow(base, newint(exponent))
    print(int(64 * result))
""")


def reciprocal_expected(args):
    negative, large, exponent = args
    base = (2 + 2 * large) * (-1 if negative else 1)
    value = 64 * Fraction(base) ** exponent
    assert value.denominator == 1
    return int(value)


def regular_chunks(archive, side, domain):
    return native_python(archive / side, domain, """
import json
from regular import _chunk_sizes_from_shape

def encode(sizes):
    value = 1
    for size in sizes:
        value = 5 * value + size
    return value

for length, width, chunk, block in json.loads(input()):
    rows, columns = _chunk_sizes_from_shape((length, width), (chunk, block))
    print(1000 * encode(rows) + encode(columns))
""")


def chunks_expected(args):
    length, width, chunk, block = args
    encodings = []
    for extent, step in ((length, chunk), (width, block)):
        full, tail = divmod(extent, step)
        digits = "1" + str(step) * full
        if tail:
            digits += str(tail)
        encodings.append(int(digits, 5))
    return 1000 * encodings[0] + encodings[1]


def numeric_token(archive, side, domain):
    return native(archive, side, domain, module="lib/string-utils.ts", export="looksLikeNumber", body="""
const token = String.fromCharCode(...args);
console.log(Number(observed(token)));
""")


def token_expected(args):
    token = "".join(map(chr, args))
    if token.startswith("0") and token[1] != ".":
        return 0
    if token.count(".") > 1:
        return 0
    return int(token.replace(".", "").isdigit())


def verify_expected(archive, domain, observed):
    if archive == "mljs-triangular-matrix-power":
        reference = []
        for a, b, exponent in domain:
            total = [[1, 0], [0, 1]]
            matrix = [[a, b], [0, 1]]
            for _ in range(exponent):
                total = [[sum(x * y for x, y in zip(row, column, strict=True))
                          for column in zip(*matrix, strict=True)] for row in total]
            reference.append(1000 * total[0][0] + total[0][1])
    elif archive == "python-future-reciprocal-power":
        reference = [(-1 if negative and exponent % 2 else 1) * (1 << (6 + (1 + large) * exponent))
                     for negative, large, exponent in domain]
    elif archive == "zarr-empty-regular-axis":
        reference = []
        for length, width, chunk, block in domain:
            encoded = []
            for extent, step in ((length, chunk), (width, block)):
                buckets = {}
                for index in range(extent):
                    key = index // step
                    buckets[key] = buckets.get(key, 0) + 1
                value = 1
                for size in buckets.values():
                    value = 5 * value + size
                encoded.append(value)
            reference.append(1000 * encoded[0] + encoded[1])
    elif archive == "yargs-leading-zero-decimal":
        reference = []
        for args in domain:
            token = "".join(map(chr, args))
            try:
                Decimal(token)
                reference.append(int(token[0] != "0" or token[1] == "."))
            except InvalidOperation:
                reference.append(0)
    else:
        raise ValueError(f"Missing independent oracle for {archive}")
    if observed != tuple(reference):
        raise ValueError(f"Independent mathematical references disagree for {archive}")
