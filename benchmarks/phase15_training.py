"""Auditable authored development/selection experiment. Does not load the final holdout."""
from hashlib import sha256
import json
from pathlib import Path
import platform

import sklearn
from sklearn.feature_extraction import DictVectorizer
from sklearn.linear_model import LogisticRegression

from ai.intention_context import Example, build_context
from ai.intention_phase15 import PROFILE, experiment, features
from ai.intention_requirements import expression_key

ROOT = Path(__file__).resolve().parents[1]
SEED = 15
# Structural groups, not random rows. Variants never cross partitions.
FAMILIES = {
    "development": [
        ("binary", "int f(int x,int y){return x-y;}", "int f(int x,int y){return x+y;}", [(2,1),(3,4)], [3,7]),
        ("scale-offset", "int f(int x){return x*2+1;}", "int f(int x){return x*3+3;}", [(2,),(3,)], [9,12]),
        ("helper-scaling", "int h(int x){return x*2;} int f(int x){return h(x)+1;}",
         "int h(int x){return x*3;} int f(int x){return h(x)+1;}", [(1,),(3,)], [4,10]),
        ("retained-scalar", "int f(int x){int a=x+1;return a*3;}",
         "int f(int x){int a=x+2;return a*3;}", [(0,),(3,)], [6,15]),
    ],
    "selection": [
        ("signed-remainder", "int f(int x){return x%3;}", "int f(int x){return x%4;}", [(-4,),(5,)], [0,1]),
        ("symmetric-square", "int f(int x){return x*x-2;}",
         "int f(int x){return x*x+2;}", [(0,),(2,)], [2,6]),
    ],
}


def shape(source):
    context = build_context(source)
    return tuple((type(row.node).__name__, row.relation) for row in context.nodes)


def corpus():
    seen = {}
    rows = {}
    for split, examples in FAMILIES.items():
        rows[split] = []
        for family, source, fixed, inputs, outputs in examples:
            fingerprint = sha256(repr(shape(source)).encode()).hexdigest()
            if fingerprint in seen:
                raise ValueError(f"Duplicate structural group: {family}, {seen[fingerprint]}")
            seen[fingerprint] = family
            cases = tuple(Example(args, expected) for args,expected in zip(inputs,outputs,strict=True))
            rows[split].append((family, fingerprint, source, fixed, cases))
    return rows


def signature(source):
    ctx = build_context(source)
    return tuple(expression_key(fn.body) for fn in ctx.parsed.ast.functions)


def train():
    data = corpus()
    training = []
    labels = []
    groups = {}
    for split, rows in data.items():
        groups[split] = []
        for family,fingerprint,source,fixed,cases in rows:
            result = experiment(source,"f",cases)
            exact = signature(fixed)
            candidates = [(row,signature(row["source"])==exact) for row in result["candidates"]]
            groups[split].append({"family":family,"shape":fingerprint,"source":source,"reference":fixed,
                                  "examples":[{"args":r.args,"expected_return":r.expected_return} for r in cases],
                                  "candidates":len(candidates),"exact_in_pool":sum(label for _, label in candidates)})
            if split == "development":
                training.extend(features(row) for row,_ in candidates)
                labels.extend(int(label) for _,label in candidates)
    card = {"profile":PROFILE,"seed":SEED,"sklearn":sklearn.__version__,"python":platform.python_version(),
            "groups":groups,"training_candidates":len(labels),"positive":sum(labels),
            "status":"fit" if set(labels)=={0,1} else "insufficient_labels"}
    if card["status"]!="fit":
        return card
    vectorizer = DictVectorizer(sparse=False)
    matrix = vectorizer.fit_transform(training)
    model = LogisticRegression(random_state=SEED,solver="liblinear").fit(matrix,labels)
    card["weights"] = dict(zip(vectorizer.get_feature_names_out(), model.coef_[0].tolist(), strict=True))
    card["intercept"] = model.intercept_[0].item()
    return card


if __name__ == "__main__":
    print(json.dumps(train(), indent=2, sort_keys=True))
