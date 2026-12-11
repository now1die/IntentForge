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


def native(archive, side, domain, *, module, body, export="default"):
    with TemporaryDirectory(prefix="intentforge-js-pair-") as directory:
        root = Path(directory)
        (root / "package.json").write_text('{"type":"module"}\n')
        if module.endswith(".cjs"):
            (root / module).write_bytes((archive / f"{side}.cjs").read_bytes())
        else:
            for file in (archive / side).rglob("*"):
                if file.suffix not in {".js", ".ts"}:
                    continue
                target = root / file.relative_to(archive / side)
                target.parent.mkdir(parents=True, exist_ok=True)
                # Resolve missing extensions and historical directory imports for Node.
                def import_path(match):
                    specifier = match[2]
                    if specifier.endswith((".js", ".ts")):
                        return match[0]
                    sibling = (file.parent / specifier).with_suffix(".js")
                    suffix = ".js" if sibling.is_file() else "/index.js"
                    return match[1] + specifier.rstrip("/") + suffix + match[3]

                target.write_text(re.sub(r"(from ['\"])(\.[^'\"]+)(['\"])", import_path, file.read_text()))
        script = root / "replay.mjs"
        script.write_text(f'import {{ {export} as observed }} from "./{module}";\n'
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
    elif archive == "date-fns-weekend-endpoint":
        # Weekday prefixes count whole weeks and a partial Monday-first week.
        def prefix(day):
            return 5 * (day // 7) + min(day % 7, 5)
        reference = (prefix(left) - prefix(right) if left >= right
                     else prefix(left + 1) - prefix(right + 1) for left, right in domain)
    elif archive == "es-toolkit-pull-at":
        reference = (encode(value for value in (1, 2, 3, 4) if value not in {1 + a % 4, 1 + b % 4})
                     for a, b in domain)
    elif archive == "moment-offset-range":
        reference = ((-1 if negative else 1) * (hours * 60 + minutes)
                     if minutes <= 59 and (hours, minutes) <= (12 if negative else 14, 0) else -9999
                     for negative, hours, minutes in domain)
    elif archive == "ramda-zero-drop-transducer":
        reference = (len(tuple(range(size))[:size - min(size, count)]) for size, count in domain)
    else:
        raise ValueError(f"Missing independent oracle for {archive}")
    if observed != tuple(reference):
        raise ValueError(f"Independent mathematical references disagree for {archive}")


def encode(values):
    return int("".join(map(str, values)))


def pull_at(archive, side, domain):
    return native(archive, side, domain, module="src/array/pullAt.ts", export="pullAt", body="""
const values = [1, 2, 3, 4];
const removed = observed(values, args);
if (String(removed) !== String(args.map(index => 1 + ((index + 4) % 4)))) {
  throw new Error("Selected elements differ");
}
console.log(values.join(""));
""")


def remaining_expected(args):
    indices = {index if index >= 0 else 4 + index for index in args}
    return encode(index + 1 for index in range(4) if index not in indices)


def parse_offset(archive, side, domain):
    return native(archive, side, domain, module="offset.js", body="""
const [negative, hours, minutes] = args;
const token = (negative ? "-" : "+") + [hours, minutes].map(n => String(n).padStart(2, "0")).join(":");
console.log(observed(token) ?? -9999);
""")


def offset_expected(args):
    negative, hours, minutes = args
    total = 60 * hours + minutes
    if minutes >= 60 or total > (720 if negative else 840):
        return -9999
    return -total if negative else total


def drop_transducer(archive, side, domain):
    return native(archive, side, domain, module="source/internal/_xdropLast.js", body=f"""
const [size, count] = args;
const values = Array.from({{length: size}}, (_, index) => index + 1);
const collector = {{
  "@@transducer/step": (result, value) => result.concat(value),
  "@@transducer/result": result => result
}};
const xf = observed(count, collector);
const result = xf["@@transducer/result"](values.reduce((acc, value) => xf["@@transducer/step"](acc, value), []));
if ({json.dumps(side)} === "fixed" && String(result) !== String(values.filter((_, index) => index + count < size))) {{
  throw new Error("Transduced prefix differs");
}}
console.log(result.length);
""")


def retained_expected(args):
    size, count = args
    return max(0, size - count)
