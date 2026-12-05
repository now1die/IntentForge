"""Replay two documented upstream fixes with pinned native and Mini-C evidence."""
import argparse
import calendar
from collections import defaultdict
from collections.abc import Sequence
import datetime
from functools import cached_property, partial
from hashlib import sha256
from itertools import count, takewhile
import json
from math import copysign
import operator
from warnings import warn

from ai.behavior_oracle import ExecutionLimits, Vector
from ai.intention_context import Example
from vm.behavioral_executor import MiniCOracle

from .phase15_evaluate import DATA, MATCH, REPORTS, actual, profiles, score, shipped
from .phase15_training import corpus, shape


def native_definition(case, version):
    root = DATA / case["archive"]
    filename = version + ".py.txt"
    content = (root / filename).read_bytes()
    assert sha256(content).hexdigest() == case["archive_sha256"][filename]
    scope = {"Sequence": Sequence, "cached_property": cached_property, "partial": partial,
             "count": count, "takewhile": takewhile, "lt": operator.lt, "gt": operator.gt,
             "datetime": datetime, "calendar": calendar, "operator": operator,
             "copysign": copysign, "warn": warn}
    # Only audited class excerpts from the recorded license and upstream revisions.
    exec(compile(content, str(root / filename), "exec"), scope)
    return scope["relativedelta"] if case["archive"] == "dateutil" else scope["numeric_range"]


def encode(indices):
    value = 0
    for index in indices:
        value = value * 10 + index + 1
    return value


def expected(case, args):
    if case["archive"] == "dateutil":
        _, day = args
        return day
    length, stride = args
    return encode(index for index in reversed(range(length)) if (length - 1 - index) % stride == 0)


def projected(case, native, args, alternate_calendar=False):
    if case["archive"] == "dateutil":
        leap, day = args
        year = (2024 if leap else 2023) if alternate_calendar else (2000 if leap else 1900)
        start = datetime.date(year, 1, 1)
        return (start + native(yearday=day) - start).days + 1
    length, stride = args
    return encode(native(length)[::-stride])


def replay():
    oracle = MiniCOracle()
    manifest = json.loads((DATA / "documented-v1.json").read_text())
    model = json.loads((REPORTS / "phase15-training-v1.json").read_text())
    seen = {row[1] for split in corpus().values() for row in split}
    reports = []
    for case in manifest["cases"]:
        assert sha256(repr(shape(case["source"])).encode()).hexdigest() not in seen
        source, reference, entry = (case[key] for key in ("source", "reference", "entry"))
        upstream_before = native_definition(case, "before")
        upstream_after = native_definition(case, "after")
        assert sha256((DATA / case["archive"] / "LICENSE.txt").read_bytes()).hexdigest() == case["archive_sha256"]["LICENSE.txt"]
        assert {tuple(row) for row in case["supplied"]}.isdisjoint(tuple(row) for row in case["held_out"])
        fidelity = []
        for args in [*case["supplied"], *case["held_out"]]:
            want = expected(case, args)
            old = projected(case, upstream_before, args)
            assert projected(case, upstream_after, args) == want
            assert projected(case, upstream_before, args, True) == old
            assert projected(case, upstream_after, args, True) == want
            assert actual(oracle, source, entry, args, want) == old
            assert actual(oracle, reference, entry, args, want) == want
            fidelity.append({"args": args, "observed_before": old, "expected": want})
        supplied, held = (tuple(Vector(arguments=row, expected=expected(case,row)) for row in case[key])
                          for key in ("supplied", "held_out"))
        examples = tuple(Example(row.arguments,row.expected) for row in supplied)
        for cohort, program in (("documented-defect", source), ("correct-controls", reference)):
            original = oracle.verify(program,entry,supplied,ExecutionLimits())
            assert (original.status == MATCH) == (cohort == "correct-controls")
            experimented, status = profiles(program,entry,examples,model)
            modes = ("code_only","examples","explicit") if case["archive"] == "dateutil" else ("code_only","examples")
            for mode in modes:
                rankings = {"shipped-13": shipped(program,entry,examples,mode,expression="day" if mode=="explicit" else None)}
                if mode != "explicit":
                    rankings.update(experimented if mode=="examples" else {name:[] for name in experimented})
                run = {name:score(oracle,candidates,reference,entry,supplied if mode!="code_only" else (),held,original.status)
                       for name,candidates in rankings.items()}
                for record in run.values():
                    checked = [row for row in record["candidates"] if row["holdout_status"]==MATCH and
                               (mode=="code_only" or row["supplied_status"]==MATCH)]
                    row0 = record["candidates"][0] if record["candidates"] else None
                    record.update(any_held_out=bool(checked),top1_held_out=bool(row0 and row0 in checked))
                reports.append({"id":case["id"],"family":case["family"],"cohort":cohort,"mode":mode,
                                "source":program,"entry":entry,"examples":[row.model_dump() for row in supplied],
                                "original":original.status,"experimental_status":status if mode=="examples" else "not_evaluated",
                                "fidelity":fidelity if cohort=="documented-defect" and mode=="examples" else [],
                                "profiles":run})
    counts = defaultdict(lambda:{"cases":0,"top1":0,"any":0,"exact":0,"false_alerts":0,"abstentions":0})
    for report in reports:
        for name, row in report["profiles"].items():
            entry = counts[f'{report["cohort"]}/{report["mode"]}/{name}']
            entry["cases"]+=1
            entry["top1"]+=row["top1_held_out"]
            entry["any"]+=row["any_held_out"]
            entry["exact"]+=row["exact"]
            entry["false_alerts"]+=row["false_alert"]
            entry["abstentions"]+=row["candidate_count"]==0
    return {"schema_version":1,"partition":manifest["evaluation_partition"],"default":"13",
            "promotion":{"passed":False,"reasons":["The pilot covers two eligible defects from two projects and two paired controls.",
                                                  "Pre-registered sample and diversity thresholds are unmet."]},
            "metrics":dict(counts),"rows":reports}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    report = json.loads(json.dumps(replay(), sort_keys=True))
    if args.check:
        assert report == json.loads((REPORTS / "phase15-documented-pilot-v1.json").read_text())
        print("Phase 15 documented-defect pilot reproduced.")
    else:
        print(json.dumps(report, indent=2, sort_keys=True))
