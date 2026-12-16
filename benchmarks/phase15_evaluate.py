"""Replay the frozen Phase 15 experimental profiles on separated cohorts."""
import argparse
import ast
from collections import defaultdict
from hashlib import sha256
import json
from math import gcd
from pathlib import Path

from ai.behavior_oracle import ExecutionLimits, Status, Vector
from ai.intention_context import Example, build_context
from ai.intention_phase15 import experiment, features
from backend.app.routes.intention import IntentionRequest, intention_analysis
from vm.behavioral_executor import MiniCOracle

from .phase15_training import corpus, shape, signature

DATA = Path(__file__).resolve().parent / "phase15_data"
REPORTS = DATA.parent / "reports"
MATCH = Status.MATCHES_SUPPLIED_TESTS


def upstream(name, revision):
    path = DATA / "quixbugs" / f"{name}-{revision}.py.txt"
    tree = ast.parse(path.read_text())
    definition, = [row for row in tree.body if isinstance(row, ast.FunctionDef) and row.name == name]
    scope = {}
    # Archive integrity is checked before loading these selected, audited functions.
    exec(compile(ast.Module(body=[definition],type_ignores=[]),str(path),"exec"),scope)
    return scope[name]


def expected(name, args):
    if name=="gcd":
        return gcd(*args)
    return max(sum(args[start:end]) for start in range(len(args)+1) for end in range(start,len(args)+1))


def actual(oracle, source, entry, args, want):
    run=oracle.verify(source,entry,(Vector(arguments=args,expected=want),),ExecutionLimits(steps=10_000))
    return run.observations[0].actual if run.observations else run.execution.issue.code


def verify_adaptation(oracle, row):
    name=row["upstream"]
    before,after=upstream(name,"before"),upstream(name,"after")
    output=[]
    for args in [*row["supplied"],*row["held_out"]]:
        want=expected(name,args)
        variables=args if name=="gcd" else [args]
        assert after(*variables)==want
        try:
            old=before(*variables)
        except RecursionError:
            old="CALL_DEPTH"
        assert actual(oracle,row["source"],name,args,want)==old
        assert actual(oracle,row["reference"],name,args,want)==want
        output.append({"inputs":args,"old":old,"expected":want})
    return output


def verify_archive(manifest):
    for file, wanted in manifest["archive_sha256"].items():
        payload=(DATA/file).read_bytes()
        if file=="quixbugs/gcd-after.py.txt":
            payload+=b"\n"
        assert sha256(payload).hexdigest()==wanted, file


def model_score(row, model):
    return sum(value*model["weights"].get(key,0) for key,value in features(row).items())


def profiles(source, entry, supplied, model):
    generated=experiment(source,entry,supplied)
    pool=generated["candidates"]
    single=experiment(source,entry,supplied,pairs=False)["candidates"]
    learned=sorted(pool,key=lambda row: -model_score(row,model))
    hybrid=sorted(pool,key=lambda row: (row["cost"], -model_score(row,model)))
    return {"finite-pairs":pool,"finite-single":single,"existing-learned":pool,"logistic":learned,"hybrid":hybrid},generated["status"]


def shipped(source, entry, examples, mode, expression=None):
    req=None if mode=="code_only" else {"function":entry,
        "examples":[{"args":row.args,"expected_return":row.expected_return} for row in examples]}
    if expression:
        req["return_expression"]=expression
    response=intention_analysis(IntentionRequest(code=source,engine_version=13,mode=mode,requirement=req))
    return [{"source":row["proposed_code"],"id":row["id"],"category":row["category"]}
            for row in response["candidates"]]


def score(oracle, candidates, reference, entry, supplied, held, original):
    reference=signature(reference)
    rows=[]
    for row in candidates:
        source=row["source"]
        old_status=oracle.verify(source,entry,supplied,ExecutionLimits()).status if supplied else Status.ORACLE_UNAVAILABLE
        test_status=oracle.verify(source,entry,held,ExecutionLimits()).status
        rows.append({"id":row["id"],"compiler_valid":build_context(source).compiler_valid,"exact":signature(source)==reference,
                     "supplied_status":old_status,"holdout_status":test_status})
    return {"candidate_count":len(rows),"exact":any(row["exact"] for row in rows),
            "any_held_out":any(row["holdout_status"]==MATCH for row in rows),
            "top1_held_out":bool(rows and rows[0]["holdout_status"]==MATCH),
            "false_alert":original==MATCH and bool(rows),"candidates":rows}


def grade(manifest, model):
    oracle=MiniCOracle()
    design=corpus()
    seen={row[1] for split in design.values() for row in split}
    rows=[]
    def vector(name,args):
        return Vector(arguments=args,expected=expected(name,args))
    for case in manifest["cases"]:
        source, ref, entry=case["source"],case["reference"],case["upstream"]
        assert sha256(repr(shape(source)).encode()).hexdigest() not in seen
        fidelity=verify_adaptation(oracle,case)
        supplied=tuple(vector(entry,args) for args in case["supplied"])
        held=tuple(vector(entry,args) for args in case["held_out"])
        examples=tuple(Example(row.arguments,row.expected) for row in supplied)
        for cohort, program in (("external-injected",source),("correct-controls",ref)):
            original=oracle.verify(program,entry,supplied,ExecutionLimits()).status
            finite,status=profiles(program,entry,examples,model)
            for mode in ("code_only","examples"):
                rankings={"shipped-13":shipped(program,entry,examples,mode)}
                rankings.update(finite if mode=="examples" else {label:[] for label in finite})
                rows.append({"id":case["id"],"family":case["family"],"cohort":cohort,"mode":mode,
                             "source":program,"entry":entry,"examples":[row.model_dump() for row in supplied],
                             "original":original,"experimental_status":status if mode=="examples" else "insufficient_examples",
                             "fidelity":fidelity if mode=="examples" and cohort=="external-injected" else [],
                             "profiles":{label:score(oracle,params,ref,entry,supplied if mode=="examples" else (),held,original)
                                         for label,params in rankings.items()}})
    counts=defaultdict(lambda:{"cases":0,"top1":0,"any":0,"exact":0,"false_alerts":0,"abstentions":0})
    for row in rows:
        for label,result in row["profiles"].items():
            entry=counts[f'{row["cohort"]}/{row["mode"]}/{label}']
            entry["cases"]+=1
            entry["top1"]+=result["top1_held_out"]
            entry["any"]+=result["any_held_out"]
            entry["exact"]+=result["exact"]
            entry["false_alerts"]+=result["false_alert"]
            entry["abstentions"]+=result["candidate_count"]==0
    return {"schema_version":1,"partition":manifest["evaluation_partition"],"default":"13",
            "promotion":{"passed":False,"reasons":["Two externally sourced injected defects from one project.",
                                 "No eligible independent documented upstream-defect cohort.",
                                 "Two related controls, below the registered threshold."]},
            "metrics":dict(counts),"rows":rows}


def evaluate():
    manifest=json.loads((DATA/"manifest-v1.json").read_text())
    verify_archive(manifest)
    model=json.loads((REPORTS/"phase15-training-v1.json").read_text())
    return grade(manifest,model)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check",action="store_true")
    args=parser.parse_args()
    report=json.loads(json.dumps(evaluate(), sort_keys=True))
    if args.check:
        assert report==json.loads((REPORTS/"phase15-external-diagnostic-v1.json").read_text())
        print("Phase 15 external diagnostic replay reproduced.")
    else:
        print(json.dumps(report,indent=2,sort_keys=True))
