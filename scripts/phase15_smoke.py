"""Verify an explicitly selected analysis-only IntentForge target."""
import argparse
import json
from urllib.request import Request, urlopen


def check(base):
    def read(path, data=None):
        payload = json.dumps(data).encode() if data is not None else None
        request = Request(base.rstrip("/") + path, data=payload, headers={"Content-Type": "application/json"} if payload else {})
        with urlopen(request, timeout=12) as response:
            assert response.status == 200
            return response.read(), response.headers.get_content_type()

    for path in ("/", "/compiler", "/intention", "/research", "/learn", "/workbench", "/classic"):
        body, content_type = read(path)
        assert content_type == "text/html" and b"IntentForge" in body, path
        print(f"{path} served the application HTML")
    health, _ = read("/api/health")
    assert json.loads(health)["status"] == "ok"
    for code, valid in (("int f(){return 3;}", True), ("int f(){return @;}", False)):
        body, _ = read("/api/analyze", {"code": code})
        assert json.loads(body)["success"] is valid
    code = "int f(int a,int b){return a-b;}"
    cases = [{"args": [5, 3], "expected_return": 8}, {"args": [3, 2], "expected_return": 5}]
    body, _ = read("/api/v1/intention-analysis", {"code": code, "engine_version": 13, "mode": "examples",
                                                  "include_presentation": True,
                                                  "requirement": {"function": "f", "examples": cases}})
    result = json.loads(body)
    assert result["compiler_valid"] and result["candidates"] and result["presentation"]["relations"]
    body, _ = read("/api/v1/behavioral-verification/capability")
    assert json.loads(body)["status"] == "disabled"
    body, _ = read("/api/v1/behavioral-verification", {"source": code, "entry_point": "f",
                  "vectors": [{"arguments": [5, 3], "expected": 8}], "trace": True})
    assert json.loads(body)["original"] is None
    print("Health, compiler, guided repair evidence and the public execution boundary passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", help="Explicitly selected analysis-only base URL")
    check(parser.parse_args().base)
