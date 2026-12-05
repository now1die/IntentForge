from pydantic import ValidationError
import pytest

from ai.behavior_oracle import program_identity
from analysis_evidence.identity import analysis_identity, block_identity, candidate_identity, edge_identity
from analysis_evidence.intelligence_contract import PlaybackEvent, PlaybackTrace, SourceIdentity


def test_source_analysis_and_edit_identities_are_reproducible():
    original = program_identity("int f(){return 0;}")
    changed = program_identity("int f(){return 1;}")
    assert original != changed
    assert candidate_identity(original, changed) != candidate_identity(changed, original)
    assert analysis_identity(original, "profile", {"a": 1, "b": 2}) == analysis_identity(
        original, "profile", {"b": 2, "a": 1}
    )
    assert block_identity(1, 2) != block_identity(2, 1)
    assert edge_identity(0, 1, 2, "true") != edge_identity(0, 1, 2, "false")


def test_trace_contract_is_versioned_bounded_and_strict():
    source = SourceIdentity(language="mini-c", file="main.mc", revision=program_identity(""))
    event = PlaybackEvent(sequence=0, vector=0, step=1, kind="expression", mapping="none")
    record = PlaybackTrace(source=source, events=(event,))
    assert PlaybackTrace.model_validate_json(record.model_dump_json()) == record
    with pytest.raises(ValidationError):
        PlaybackTrace(source=source, events=(event,) * 151)
    with pytest.raises(ValidationError):
        PlaybackEvent(sequence=0, vector=0, step=1, kind="expression", mapping="guessed")
