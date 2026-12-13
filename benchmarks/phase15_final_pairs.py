"""Native replay for the last four independent frozen evaluation pairs."""
from itertools import product
import json
from subprocess import run

from .phase15_js_pairs import native
from .phase15_numeric_pairs import native_python


def byte_domain(fixture):
    yield from ((1, value, iec, space) for value, iec, space in product(fixture["byte_values"], range(2), range(2)))
    yield from ((0, 0, iec, space) for iec, space in product(range(2), repeat=2))


def byte_format(archive, side, domain):
    return native(archive, side, domain, module="numeral.cjs", body=r"""
const [present, bytes, iec, space] = args;
const formatted = observed(present ? bytes : null).format('0' + (space ? ' ' : '') + (iec ? 'ib' : 'b'));
const fields = /^(\d+)( ?)(B|KB|KiB)?$/.exec(formatted);
if (!fields || Number(fields[2] === ' ') !== space) throw new Error(formatted);
console.log(100 * Number(fields[1]) + 10 * ['', 'B', 'KB', 'KiB'].indexOf(fields[3] || '') + space);
""")


def bytes_expected(args):
    _, value, iec, space = args
    if value < 1024:
        return 100 * value + 10 + space
    quotient, remainder = divmod(value, 1024)
    return 100 * (quotient + (remainder >= 512)) + 10 * (2 + iec) + space


def pretty_domain(fixture):
    return product(range(fixture["minutes"] + 1), fixture["seconds"], fixture["fractions"])


def minute_format(archive, side, domain):
    driver = r"""
const fs = require('node:fs');
const format = require('./pretty.cjs');
for (const [minute, second, fraction] of JSON.parse(fs.readFileSync(0, 'utf8'))) {
    const value = format((60 * minute + second) * 1000 + fraction, {secDecimalDigits: 0});
    const fields = /^(?:(\d+)m)? ?(?:(\d+)s)?$/.exec(value);
    if (!fields || value.trim() === '') throw new Error(value);
    console.log(100 * Number(fields[1] || 0) + Number(fields[2] || 0));
}
"""
    result = run(["node", "-e", driver], cwd=archive / side, input=json.dumps(domain),
                 check=True, capture_output=True, text=True, timeout=20)
    return tuple(map(int, result.stdout.splitlines()))


def minutes_expected(args):
    minute, second, fraction = args
    minutes, seconds = divmod(60 * minute + second + (fraction > 500), 60)
    return 100 * minutes + seconds


def thumbnail(archive, side, domain):
    return native_python(archive / side, domain, """
import json
from types import SimpleNamespace
from dimensions import bounded_size

for original, half_width, height in json.loads(input()):
    image = SimpleNamespace(width=2*original, height=original)
    try:
        dimensions = bounded_size(image, (2*half_width, height))
    except ZeroDivisionError:
        print(-1)
    else:
        width, height = dimensions or (image.width, image.height)
        print(100 * width + height)
""")


def thumbnail_expected(args):
    original, half_width, height = args
    if height == 0:
        return 200 * half_width
    return 201 * min(original, half_width, height)


def prefix_paths(archive, side, domain):
    return native_python(archive / side, domain, """
import json
from paths import maximum, prefixItems

class Validator:
    def is_type(self, value, kind):
        return isinstance(value, list if kind == "array" else int)

    def descend(self, instance, schema, schema_path, path=None):
        for error in maximum(self, schema["maximum"], instance, schema):
            yield tuple() if path is None else (path,)

for count, a, b, c in json.loads(input()):
    checks = [{"maximum": maximum} for maximum in (1, 2, 3)][:count]
    packed = 1
    for path in prefixItems(Validator(), checks, [a, b, c], {}):
        packed = 10 * packed + (path[0] + 2 if path else 1)
    print(packed)
""")


def paths_expected(args):
    count, *values = args
    return int("1" + "".join(str(index + 2) for index, value in enumerate(values[:count]) if value > index + 1))


def verify_expected(archive, domain, observed):
    if archive == "numeral-zero-byte-suffix":
        from fractions import Fraction
        from math import floor
        reference = []
        for _, value, iec, space in domain:
            unit = 1 if value < 1024 else 2 + iec
            amount = Fraction(value, 1 if unit == 1 else 1024)
            reference.append(100 * floor(amount + Fraction(1, 2)) + 10 * unit + space)
    elif archive == "pretty-ms-minute-rollover":
        reference = []
        for minute, second, fraction in domain:
            milliseconds = 60_000 * minute + 1000 * second + fraction
            # The fixture excludes exact half-millisecond-digit ties.
            whole = round(milliseconds / 1000)
            reference.append(100 * (whole // 60) + whole % 60)
    elif archive == "pillow-zero-height-thumbnail":
        reference = []
        for original, half_width, height in domain:
            if height == 0:
                reference.append(200 * half_width)
            else:
                fitted = max(candidate for candidate in range(1, original + 1)
                             if candidate <= height and 2 * candidate <= 2 * half_width)
                reference.append(200 * fitted + fitted)
    elif archive == "jsonschema-prefix-item-path":
        reference = []
        for count, a, b, c in domain:
            packed = 1
            for position, fails in enumerate((a > 1, b > 2, c > 3)[:count], 2):
                if fails:
                    packed = 10 * packed + position
            reference.append(packed)
    else:
        raise ValueError(f"Missing independent oracle for {archive}")
    if observed != tuple(reference):
        raise ValueError(f"Independent mathematical references disagree for {archive}")
