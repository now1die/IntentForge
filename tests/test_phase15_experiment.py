from ai.intention_context import Example
from ai.intention_phase15 import MAX_TRIALS, experiment
from benchmarks.phase15_training import corpus, train


def test_two_site_constraints_and_static_provenance():
    source = "int f(int x){return x*2+1;}"
    examples = (Example((2,),9), Example((3,),12))
    assert not experiment(source,"f",examples,pairs=False)["candidates"]
    paired = experiment(source,"f",examples)
    assert paired["trials"] <= MAX_TRIALS
    assert paired["candidates"][0]["source"] == "int f(int x){return x*3+3;}"
    assert paired["candidates"][0]["validation"] == "compiler_valid_and_static_agreement"
    assert len(paired["candidates"][0]["edits"]) == 2


def test_abstention_and_checked_signed_arithmetic():
    source = "int f(int x){return x*2;}"
    assert experiment(source,"f",())["status"] == "insufficient_examples"
    assert experiment(source,"f",(Example((0,),0),Example((0,),1),Example((2,),4)))["status"] == "contradictory_examples"
    assert experiment(source,"f",(Example((2,),4),Example((2**30,),0)))["status"] == "unsupported_checked_arithmetic"
    unsupported = "int f(int x){ if(x>0)return x;return 0;}"
    assert experiment(unsupported,"f",(Example((0,),0),Example((2,),4)))["status"] == "unsupported_domain"


def test_authored_ml_groups_are_disjoint_and_reproducible():
    groups=corpus()
    train_shapes={row[1] for row in groups["development"]}
    assert train_shapes.isdisjoint(row[1] for row in groups["selection"])
    card=train()
    assert card == train()
    assert card["status"] == "fit" and 0 < card["positive"] < card["training_candidates"]
