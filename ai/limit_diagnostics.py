"""Request-local limit observations. Instrumentation never changes a budget."""
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from typing import Literal


@dataclass(frozen=True, slots=True)
class LimitEvent:
    kind: Literal["analysis_deadline", "search_budget", "projection_limit", "verification_limit"]
    code: str


_events: ContextVar[dict[LimitEvent, None] | None] = ContextVar("limit_events", default=None)
VERIFICATION_LIMITS = frozenset({"STEP_LIMIT", "CALL_DEPTH", "MEMORY_CELLS", "VERIFICATION_BUDGET", "SOURCE_LIMIT"})


@contextmanager
def capture_limits():
    events: dict[LimitEvent, None] = {}
    token = _events.set(events)
    try:
        yield events
    finally:
        _events.reset(token)


def record_limit(kind, code):
    events = _events.get()
    if events is not None:
        events[LimitEvent(kind, code)] = None


def verification_events(original, candidates=()):
    events = {}
    for result in (original, *(candidate.behavior for candidate in candidates)):
        issue = result.execution.issue if result and result.execution else None
        if issue and issue.code in VERIFICATION_LIMITS:
            events[LimitEvent("verification_limit", issue.code)] = None
    return tuple(events)
