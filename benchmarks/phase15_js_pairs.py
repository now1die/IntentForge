"""Native JavaScript adapters for pinned mathematical benchmark pairs."""
from datetime import date, timedelta
from fractions import Fraction
from itertools import product
import json
import os
from pathlib import Path
import re
from subprocess import run
from tempfile import TemporaryDirectory


def grid(fixture):
    return product(*(range(low, high + 1) for low, high in fixture["ranges"]))


def native(archive, side, domain, *, module, body):
    with TemporaryDirectory(prefix="intentforge-js-pair-") as directory:
        root = Path(directory)
        (root / "package.json").write_text('{"type":"module"}\n')
        if module.endswith(".cjs"):
            (root / module).write_bytes((archive / f"{side}.cjs").read_bytes())
        else:
            for file in (archive / side).rglob("*.js"):
                target = root / file.relative_to(archive / side)
                target.parent.mkdir(parents=True, exist_ok=True)
                # Resolve historical directory imports for Node's ESM loader.
                target.write_text(re.sub(r"(from ['\"])(\.[^'\"]+)(['\"])",
                                         lambda match: match[0] if match[2].endswith(".js")
                                         else match[1] + match[2].rstrip("/") + "/index.js" + match[3],
                                         file.read_text()))
        script = root / "replay.mjs"
        script.write_text(f'import observed from "./{module}";\n'
                          f'for (const args of {json.dumps(domain)}) {{\n{body}\n}}\n')
        result = run(["node", str(script)], cwd=root, check=True, capture_output=True,
                     text=True, timeout=20, env={**os.environ, "TZ": "UTC"})
    return tuple(map(int, result.stdout.splitlines()))


def underscore(archive, side, domain):
    return native(archive, side, domain, module="underscore.cjs", body=f"""
const [size, count] = args;
const values = Array.from({{length: size}}, (_, i) => i);
const result = observed.last(values, count);
if ({json.dumps(side)} === "fixed" &&
    String(result) !== String(values.filter((_, i) => i >= size - count))) {{
    throw new Error("Observed suffix elements differ");
}}
console.log(result.length);
""")


def tail_expected(args):
    size, count = args
    return sum(index >= size - count for index in range(size))


def statistics(archive, side, domain):
    return native(archive, side, domain, module="quantile.js", body="""
const [gap, middle, q] = args;
console.log(4 * observed([2 * gap + middle, gap, 0, gap + middle], q / 4));
""")


def quartile_expected(args):
    gap, middle, q = args
    sample = (0, gap, gap + middle, 2 * gap + middle)
    index, fraction = divmod(3 * q, 4)
    weight = Fraction(fraction, 4)
    return int(4 * ((1 - weight) * sample[index] + weight * sample[index + 1]))


def business_days(archive, side, domain):
    return native(archive, side, domain, module="src/differenceInBusinessDays/index.js", body="""
const [left, right] = args;
const day = offset => new Date(Date.UTC(2019, 6, 15 + offset, 12));
console.log(observed(day(left), day(right)));
""")


def weekday_expected(args):
    left, right = args
    monday = date(2019, 7, 15)
    direction = 1 if left >= right else -1
    return direction * sum((monday + timedelta(days=offset)).weekday() < 5
                           for offset in range(right, left, direction))


def verify_expected(archive, domain, observed):
    if archive == "underscore-last-count":
        reference = (min(size, count) for size, count in domain)
    elif archive == "simple-statistics-quartile":
        reference = ((3 * gap, 4 * gap + 2 * middle, 5 * gap + 4 * middle)[q - 1]
                     for gap, middle, q in domain)
    else:
        # Weekday prefixes count whole weeks and a partial Monday-first week.
        def prefix(day):
            return 5 * (day // 7) + min(day % 7, 5)
        reference = (prefix(left) - prefix(right) if left >= right
                     else prefix(left + 1) - prefix(right + 1) for left, right in domain)
    if observed != tuple(reference):
        raise ValueError(f"Independent mathematical references disagree for {archive}")
