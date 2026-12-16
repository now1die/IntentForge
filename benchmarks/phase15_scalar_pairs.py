"""Native scalar projections for four held-out Phase 15 benchmark pairs."""
from datetime import datetime, timedelta, timezone
from math import pi, sin
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory

from .phase15_numeric_pairs import native_python


def sine_pi(archive, side, domain):
    source = (archive / f"{side}.c").read_text().split('#include "eval.h"', 1)[0]
    source = "\n".join(line for line in source.splitlines() if not line.startswith("#include <gsl/"))
    prelude = """
#include <float.h>
#define GSL_DBL_EPSILON DBL_EPSILON
#define GSL_SUCCESS 0
typedef struct { double val; double err; } gsl_sf_result;
"""
    driver = r"""
#include <stdio.h>
int main(void) {
  int doubled;
  while (scanf("%d", &doubled) == 1) {
    gsl_sf_result result;
    if (gsl_sf_sin_pi_e(doubled / 2.0, &result) != GSL_SUCCESS) return 1;
    if (result.val != -1.0 && result.val != 0.0 && result.val != 1.0) return 2;
    printf("%d\n", (int)result.val);
  }
}
"""
    with TemporaryDirectory(prefix="intentforge-gsl-sine-") as directory:
        folder = Path(directory)
        (folder / "replay.c").write_text(prelude + source + driver)
        run(["cc", "-std=gnu11", "replay.c", "-lm", "-o", "replay"], cwd=folder,
            check=True, capture_output=True, text=True, timeout=20)
        result = run(["./replay"], cwd=folder, input="".join(f"{value}\n" for value, in domain),
                     check=True, capture_output=True, text=True, timeout=20)
        return tuple(map(int, result.stdout.splitlines()))


def sine_expected(args):
    doubled, = args
    return (0, 1, 0, -1)[doubled % 4]


def reflected_subtraction(archive, side, domain):
    return native_python(archive / side, domain, """
from datetime import datetime, timedelta, timezone
import json
from reflected import Arrow

for left, right, west, east in json.loads(input()):
    plain = datetime(2020, 1, 1, 12, left, tzinfo=timezone(timedelta(minutes=15 * west)))
    wrapped = Arrow(datetime(2020, 1, 1, 12, right, tzinfo=timezone(timedelta(minutes=15 * east))))
    print(int((plain - wrapped).total_seconds()))
""")


def subtraction_expected(args):
    left, right, west, east = args
    return 60 * (left - 15 * west - right + 15 * east)


def interval(archive, side, domain):
    return native_python(archive / side, domain, """
from annotated_types import Interval
import json
from pydantic_core import SchemaValidator, ValidationError
from bounded import _apply_constraint

for mode, bound, value in json.loads(input()):
    key, other_key, other = [('ge', 'le', 2), ('gt', 'le', 2), ('le', 'ge', -2), ('lt', 'ge', -2)][mode]
    validator = SchemaValidator(_apply_constraint({'type': 'int'}, Interval(**{key: bound, other_key: other})))
    try:
        validator.validate_python(value)
        print(1)
    except ValidationError:
        print(0)
""")


def interval_expected(args):
    mode, bound, value = args
    return int((bound <= value <= 2, bound < value <= 2, -2 <= value <= bound, -2 <= value < bound)[mode])


def padded_text(archive, side, domain):
    return native_python(archive / side, domain, """
import json
import numpy as np
from padded import zfill

class NativeArray:
    def __init__(self, value):
        self.data = np.array([value])

    def rjust(self, width, fillchar):
        return np.strings.rjust(self.data, width, fillchar).item()

    def _method(self, name):
        assert name == 'zfill'
        return str.zfill

    def _apply(self, func, np_func, func_args):
        return np_func(self.data, *func_args).item()

for sign, digit, width in json.loads(input()):
    token = ('', '+', '-')[sign] + str(digit)
    filled = zfill(NativeArray(token), width)
    print(int('1' + filled.translate(str.maketrans('+-', '89'))))
""")


def padded_expected(args):
    sign, digit, width = args
    token = ("", "+", "-")[sign] + str(digit)
    return int("1" + token.zfill(width).translate(str.maketrans("+-", "89")))


def verify_expected(archive, domain, observed):
    if archive == "gsl-negative-half-sine":
        # Independent floating-point evaluation, rounded only on exact half steps.
        reference = [round(sin(pi * doubled / 2)) for doubled, in domain]
    elif archive == "arrow-reflected-time-difference":
        reference = []
        for left, right, west, east in domain:
            a = datetime(2020, 1, 1, 12, left, tzinfo=timezone(timedelta(minutes=15 * west)))
            b = datetime(2020, 1, 1, 12, right, tzinfo=timezone(timedelta(minutes=15 * east)))
            reference.append(int(a.timestamp()) - int(b.timestamp()))
    elif archive == "pydantic-zero-interval-bound":
        reference = [int(value in (range(bound, 3), range(bound + 1, 3),
                                   range(-2, bound + 1), range(-2, bound))[mode])
                     for mode, bound, value in domain]
    elif archive == "xarray-signed-zero-padding":
        reference = []
        for sign, digit, width in domain:
            sign_digit = (0, 8, 9)[sign]
            zeros = max(0, width - 1 - int(sign != 0))
            prefix = 10 + sign_digit if sign else 1
            reference.append(prefix * 10 ** (zeros + 1) + digit)
    else:
        raise ValueError(f"Missing independent oracle for {archive}")
    if observed != tuple(reference):
        raise ValueError(f"Independent mathematical references disagree for {archive}")
