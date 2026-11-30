# Phase 15 checkpoint ledger

- Repository and base: `now1die/IntentForge`, `phase-1-intention-benchmarking`, `efdd44952a54ccb5bfcaf7942100d0aea76d1c83`. The merged tree equals the approved PR 28 head `75c09ea`.
- Delivery branch: `phase-15-interactive-program-intelligence`. The acceptance matrix records implementation and verification separately. One PR will target the default branch. Release and hosting require a separate maintainer decision.
- Pre-A freeze: `dfd5a88`. Evaluation cohorts, leakage controls and promotion criteria are registered before inference changes. Existing reports and default profile 13 are preserved.
- A: shared source, analysis, AST, CFG, lexical binding and candidate identities and strict playback/evidence schema are defined. The light surface and interaction colors are unchanged by the initial token definitions. The typed contracts passed 2 focused Python tests. Baseline evidence and budgets are below.
- B: instrumented the existing VM and connected the lazy Research playback. Same-line control transfers, recursion, arrays, short-circuiting, bounds faults, and recording limits passed direct VM tests. Production build passed after freeing generated cache/output space. The live Phase 15 worker and synchronized browser playback need verification. Next, extend the semantic report and graph controls for C while the merged browser baseline finishes.
- C, D, E, F, G, H, I, J, K: pending.

## Default-branch baseline

The first worker-enabled Python run returned 870 passed and one failure in the Phase 11 held-out verification check during concurrent replay. The failing response lacked an original worker observation. The same test passed when rerun alone with the worker. The frozen static replay also reproduced all 12 cases. The historical live replay reproduced all 12 Phase 13 cases. Its documented result was 2/5 guided behavioral and 1/5 guided exact recoveries. Combined code-only historical result was 0/6. These are frozen historical measurements.

Production TypeScript and Vite build passed. The analysis-only local production preview returned the actual backend health response and produced five screenshots and browser measurements in `audit/phase15/baseline/`. Chromium 156 used a 1440×900 measurement viewport, with overflow smoke checks at 1920, 1440, 1280, 768 and 390 pixels. The offline smoke used the analysis-only preview. The full browser suite requires the existing worker and is running against the merged baseline on loopback port 5173.

The existing hosted configuration rewrites five workspace/compatibility paths and routes `/api` to the Python mount. Vite proxies an allowlisted set of endpoints. Private execution independently requires disabled-by-default configuration, loopback request checks and an owner-only Unix socket; Full C is analysis only. A local build and route smoke do not establish hosted operation. No hosted changes were authorized.

Production npm audit reported three findings, including a moderate DOMPurify finding through Monaco. The full audit reported seven including three high-severity development dependency findings. Exact machine output is retained alongside the captures. Python advisories, licensing and mitigations require follow-up. The doctor check on default ports found stale local frontend bridges and no backend on port 8000; the independent preview uses port 4174 and its API uses 8016.

## Performance budget

Report the same Chromium measurements before and after. The initial production entry, landing and deferred particle chunks were 61.91, 5.99 and 4.72 kB gzip. Keep their combined script budget within 83.6 kB, and avoid loading Monaco or Research on cold homepage entry. The active wave p95 was 33.3 ms, and the offscreen homepage and loaded compiler p95 were 16.8 ms. Budget 42 ms active and 22 ms offscreen. The recorded typing probe was 68 ms and the three route probes were 421 ms, 375 ms and 135 ms. Budget 90 ms for that typing probe and 540 ms, 480 ms and 175 ms for the route probes on comparable hardware. Retain zero offscreen wave frames and treat single-run timings as smoke thresholds. New playback and dashboard interactions need their own budgets and repeatable measurements.
