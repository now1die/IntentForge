"""Identifiers shared by analysis, review, and recorded execution."""
from hashlib import sha256
import json
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Digest = str


class SourceIdentity(BaseModel):
    model_config = ConfigDict(frozen=True, extra="forbid")
    schema_version: Literal[1] = 1
    language: Literal["mini-c", "c"]
    revision: Digest = Field(pattern=r"^[0-9a-f]{64}$")
    file: str = Field(min_length=1, max_length=200)


def source_revision(source: str) -> Digest:
    return sha256(source.encode("utf-8")).hexdigest()


def analysis_identity(revision: Digest, profile: str, requirements=None) -> Digest:
    canonical = json.dumps([revision, profile, requirements], sort_keys=True, separators=(",", ":"))
    return source_revision(canonical)


def node_identity(ordinal: int) -> str:
    """Stable within a source revision and compiler schema."""
    return f"ast:{ordinal}"


def block_identity(function_ordinal: int, block: int) -> str:
    return f"cfg:{function_ordinal}:{block}"


def edge_identity(function_ordinal: int, source: int, target: int, kind: str) -> str:
    return f"edge:{function_ordinal}:{source}:{target}:{kind}"


def binding_identity(symbol_id: str) -> str:
    return f"binding:{symbol_id}"


def candidate_identity(original: Digest, changed: Digest) -> Digest:
    return analysis_identity(original, "candidate-v1", changed)
