"""Measure serial loopback requests through an already verified Mini-C gateway."""
import argparse
from collections import Counter
from http.client import HTTPConnection
import json
from statistics import median
from subprocess import check_output
from time import monotonic, sleep

SOURCE = "int sum_to(int n){int total=0;for(int i=0;i<n;i+=1){total+=i;}return total;}"
INPUTS = (3, 9, 20)
SAMPLE = """
import json
from os import sysconf
from pathlib import Path

process = Path("/proc/1")
fields = (process / "stat").read_text().rsplit(")", 1)[1].split()
rows = (process / "status").read_text().splitlines()
stats = dict(line.split(":", 1) for line in rows if line.startswith(("VmRSS:", "VmHWM:", "Threads:")))
print(json.dumps({
    "clock_ticks_per_second": sysconf("SC_CLK_TCK"),
    "service_cpu_ticks": sum(map(int, fields[11:13])),
    "reaped_child_cpu_ticks": sum(map(int, fields[13:15])),
    "service_rss_kib": int(stats["VmRSS"].split()[0]),
    "service_peak_rss_kib": int(stats["VmHWM"].split()[0]),
    "service_threads": int(stats["Threads"]),
}))
"""


def sample(container):
    return json.loads(check_output(["docker", "exec", "--", container, "python", "-c", SAMPLE], text=True))


def observe(port):
    body = {
        "source": SOURCE, "entry_point": "sum_to", "engine_version": 13,
        "compare_candidates": False, "trace": True,
        "vectors": [{"arguments": [value], "expected": value * (value - 1) // 2} for value in INPUTS],
    }
    headers = {"Content-Type": "application/json", "Origin": "http://127.0.0.1:5173"}
    connection = HTTPConnection("127.0.0.1", port, timeout=9)
    start = monotonic()
    try:
        connection.request("POST", "/v1/behavioral-verification", json.dumps(body), headers=headers)
        response = connection.getresponse()
        evidence = json.loads(response.read())
    finally:
        connection.close()
    availability = evidence.get("availability", {}).get("status", "unknown")
    status = (evidence.get("original") or {}).get("status", "none")
    return (response.status, availability, status), round((monotonic() - start) * 1000, 3)


def profile(port, container, requests):
    before = sample(container)
    statuses, timings = Counter(), []
    start = monotonic()
    for index in range(requests):
        sleep(max(0, start + index - monotonic()))
        status, elapsed = observe(port)
        statuses[status] += 1
        timings.append(elapsed)
    elapsed = monotonic() - start
    after = sample(container)
    return {
        "requests": requests, "interval_seconds": 1, "elapsed_seconds": round(elapsed, 3),
        "scope": "Serial loopback verification of three bounded Mini-C vectors with trace enabled.",
        "resource_scope": "Worker service PID 1 RSS and reaped-child CPU ticks. Child peak RSS is outside the sample.",
        "before": before, "after": after,
        "statuses": [{"http": http, "availability": capacity, "original": outcome, "count": count}
                     for (http, capacity, outcome), count in statuses.items()],
        "elapsed_ms": timings, "median_ms": round(median(timings), 3),
        "p95_ms": sorted(timings)[(95 * requests + 99) // 100 - 1],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, required=True, help="Loopback FastAPI gateway port")
    parser.add_argument("--container", required=True, help="Existing isolated Mini-C worker container")
    parser.add_argument("--requests", type=int, default=60)
    parser.add_argument("--revision", help="Commit of the measured FastAPI gateway")
    arguments = parser.parse_args()
    if arguments.requests < 1:
        parser.error("--requests must be positive")
    report = profile(arguments.port, arguments.container, arguments.requests)
    if arguments.revision:
        report["revision"] = arguments.revision
    print(json.dumps(report, indent=2, sort_keys=True))
    expected = {"http": 200, "availability": "available", "original": "MATCHES_SUPPLIED_TESTS",
                "count": arguments.requests}
    if report["statuses"] != [expected]:
        raise SystemExit("The worker did not verify every requested test.")
