"""Source-bound presentation and playback contracts. Records make no proof claims."""
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

from .contract import Span
from .identity import SourceIdentity

FactKind = Literal["observation", "must", "may", "assumption", "unsupported"]
Value = int | bool | None


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class EvidenceItem(Record):
    id: str
    kind: Literal["requirement", "source", "observation", "assumption", "hypothesis",
                  "candidate", "validation", "contradiction", "abstention"]
    modality: FactKind
    label: str
    provider: str
    span: Span | None = None
    candidate: str | None = None


class EvidenceRelation(Record):
    source: str
    target: str
    kind: Literal["supports", "contradicts", "requires", "changes", "validates", "unknown"]


class EvidenceNetwork(Record):
    schema_version: Literal[1] = 1
    source: SourceIdentity
    analysis: str
    items: list[EvidenceItem]
    relations: list[EvidenceRelation]


class RuntimeFrame(Record):
    id: str
    parent: str | None = None
    function: str
    arguments: tuple[Value, ...] = Field(max_length=16)


class RuntimeChange(Record):
    operation: Literal["declare", "write", "read", "remove"]
    instance: str
    binding: str
    frame: str | None = None
    name: str
    type_name: str
    storage: Literal["parameter", "local", "global"] | None = None
    index: int | None = None
    length: int | None = None
    value: Value = None


class PlaybackEvent(Record):
    sequence: int = Field(ge=0)
    vector: int = Field(ge=0, lt=12)
    step: int = Field(ge=0)
    kind: Literal["block", "edge", "enter", "return", "leave", "state", "fault", "expression"]
    mapping: Literal["exact", "source", "none"]
    span: Span | None = None
    node: str | None = None
    block: str | None = None
    edge: str | None = None
    frame: RuntimeFrame | None = None
    changes: tuple[RuntimeChange, ...] = Field(default=(), max_length=20)
    outcome: Value = None
    detail: str | None = None


class PlaybackTrace(Record):
    schema_version: Literal[1] = 1
    source: SourceIdentity
    events: tuple[PlaybackEvent, ...] = Field(max_length=150)
    truncated: bool = False
