"""Checks for the archived-pool and timeout boundaries of the final supplement."""
import signal
from time import sleep

from benchmarks import phase15_final_supplement as supplement


def test_archived_replay_preserves_original_order_and_rejects_pool_drift():
    first, second = {"id": "first"}, {"id": "second"}
    assert supplement.archive_pool([second, first], [first, second]) == [first, second]
    assert supplement.archive_pool([first], [first, second]) is None
    assert supplement.archive_pool([first, first], [first]) is None


def test_measurement_timeout_is_distinct_and_restores_alarm(monkeypatch):
    monkeypatch.setattr(supplement, "MEASUREMENT_SECONDS", 0.01)
    previous = signal.getsignal(signal.SIGALRM)
    assert supplement.time_limited(sleep, 0.1)["status"] == "measurement_timeout"
    assert signal.getsignal(signal.SIGALRM) == previous
    assert signal.getitimer(signal.ITIMER_REAL) == (0.0, 0.0)
