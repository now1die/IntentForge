# Phase 15 performance verification

Run the same headless Chromium command against a built Vite preview with the backend online.

```sh
node frontend/scripts/capture-phase145.mjs http://127.0.0.1:4173 audit/phase15/performance --measure
node frontend/scripts/profile-phase15.mjs http://127.0.0.1:4173 audit/phase15/performance/probes.json
```

The tracked baseline and Phase 15 measurements are single-machine smoke samples. Compiler, Research Lab and Learn navigation preserve lazy asset loading. The first Phase 15 performance pass ran alongside browser verification, while the initial baseline used a different amount of test concurrency. Consequently these data are useful for detecting differences under load, with limited attribution to an individual change. The homepage remained free of the Monaco and Research chunks at cold entry.

| Probe | Merged Optimus | Phase 15 initial sample | Budget |
| --- | ---: | ---: | ---: |
| Active hero p95 frame | 33.3 ms | 16.8 ms | 42 ms |
| Offscreen homepage p95 browser frame | 16.8 ms | 83.3 ms | 22 ms |
| Monaco typing | 68 ms | 108 ms | 90 ms |
| Navigate to Compiler | 421 ms | 459 ms | 540 ms |
| Navigate to Research Lab | 375 ms | 456 ms | 480 ms |
| Navigate to Learn | 135 ms | 215 ms | 175 ms |

The wave pauses offscreen. Its offscreen browser frame interval measures the full browser event loop, including other host work. The 1920, 1440, 1280, 768 and 390 pixel width smoke found no page overflow. Large graph, relative heap and renderer-task samples use the separate profiling script. The budgets and remaining sustained-runtime verification are release review items.

## Reduced-motion profiler

Headless Chromium 156 used a 1440×900 viewport and reduced motion. The source and versioned environment details are in [baseline-probes.json](../audit/phase15/performance/baseline-probes.json) and [probes.json](../audit/phase15/performance/probes.json).

| Probe | Merged Optimus | Phase 15 |
| --- | ---: | ---: |
| Cold home | 1,593 ms | 1,255 ms |
| Renderer task time during 1.5 s idle | 48 ms | 1 ms |
| Monaco ready | 2,493 ms | 771 ms |
| Three-route navigation sequence | 1,790 ms | 1,366 ms |
| Analyze and display a 50-statement graph | 417 ms | 313 ms |
| Graph filter and find | — | 185 ms |
| Dashboard chart filter and cohort selection | — | 61 ms |
| Ten theme switches | — | 713 ms |

Renderer heap and task time are included in the raw probes. The initial captures ran with different host workloads. Sustained resource behavior and comparative speed require repeat samples in a controlled environment.

The patched production build measured 61.91 kB gzip for the entry, 5.99 kB for the landing and 4.83 kB for the deferred particle chunk, 72.73 kB combined within the 83.6 kB budget. The workbench was 75.34 kB versus 69.85 kB at baseline, and the lazy Monaco editor was 764.82 kB versus 757.84 kB. The separate dashboard chunk was 8.24 kB and the scoped graph chunk was 3.04 kB. The initial browser sample breached the offscreen frame, typing and Learn route budgets.

## Sequential comparison

A second pass ran the same two builds sequentially without other local browser or test processes. Both previews used the local API. Every original smoke budget passed in this run. The Phase 15 sample measured 16.8 ms active and offscreen frame intervals, 81 ms typing, and 452 ms, 465 ms and 99 ms for navigation to Compiler, Research Lab and Learn. The paired baseline measured 16.8 ms for both frame intervals, 64 ms typing and 466 ms, 375 ms and 96 ms for those routes. The initial concurrent-run overages remain recorded. [Baseline sample](../audit/phase15/performance/quiet-baseline.json) · [Phase 15 sample](../audit/phase15/performance/quiet-phase15.json)

## One-minute idle smoke

Chromium DevTools reported 120 ms of renderer task time over 60.1 s with the home sculpture offscreen and 189 ms over 61.3 s with Monaco idle. The offscreen frame counter stayed at 7 in all four observations. The renderer heap fell from 8.72 to 5.50 MB on Home and from 13.56 to 11.75 MB in Compiler. This is one local smoke sample. A sustained, cross-device regression budget remains open. [Raw observations](../audit/phase15/performance/sustained-idle.json)

## Semantic v2 authored benchmark smoke

A local run measured 88 mixed-mode invocations per profile. The archived arithmetic probe measured 1.286 ms median and 3.813 ms p95. Semantic single-site measured 1.735 ms median and 17.298 ms p95. Semantic v2 measured 1.754 ms median and 44.783 ms p95. Shipped 13 measured 2.098 ms median and 6.071 ms p95. The broader search has a higher tail in this authored sample, which leaves the preregistered latency gate open. These values describe one environment and use `python -m benchmarks.phase15_semantic_evaluate --latency`.

## Research follow-through

The built analysis-only preview of `5de835a` used a live loopback API and local Chromium 156 with reduced motion. Five benchmark drilldowns measured a median of 46 ms at 1440 px and 36 ms at 390 px. The 30-second quiet window after each set added 85 ms and 13 ms of renderer task time, respectively. Renderer heap fell by 3.46 MiB on desktop and rose by 120 bytes in the emulated phone viewport. The repeated-route sequence took 879 ms, the 50-statement analysis and graph took 256 ms, and ten theme changes took 297 ms in this sample. Run the existing profiler with `--research-follow-through` as its last argument to collect the same observations. Physical-device and longer-duration measurements remain open. [Raw samples](../audit/phase15/performance/research-follow-through.json)

The entry, landing and deferred particle scripts total 72.81 kB gzip against the 83.6 kB cold-entry budget. The deferred Research dashboard measures 14.46 kB gzip. Lazy Monaco measures 764.91 kB gzip, and Vite still flags its uncompressed chunk size.

## Contractual v3 authored timing

The local profiling run sampled 72 invocations for each profile across the authored development and selection corpus, including controls and code-only runs. V3 measured 3.435 ms median and 73.536 ms at p95. The v3 single-site ablation measured 3.488 ms and 22.365 ms. Frozen semantic v2 measured 1.897 ms and 16.315 ms. Shipped 13 measured 2.634 ms and 7.737 ms. These local observations exceed the registered comparative latency ratios for v3. The independent performance gate remains open. Reproduce with `python -m benchmarks.phase15_contractual_evaluate --latency`.

## Scoped Dataflow checkpoint

One serial local production preview measured 876 ms for three-route navigation and 145 ms for the 50-statement graph, with 88 ms of renderer task time during graph loading. Five benchmark drilldowns had a median of 42 ms at 1440 px and 31 ms at 390 px. The following 30-second idle intervals used 99 ms and 13 ms of renderer task time. The entry, landing and deferred particle scripts total 72.81 kB gzip against the 83.6 kB budget. The lazy Research dashboard is 19.87 kB gzip and includes the new frozen cohort, and the separate scoped graph is 3.86 kB gzip. These single-machine observations leave physical-device, longer-duration and comparative release testing open. [Raw samples](../audit/phase15/performance/closure-probes.json)

### Compiler context reuse

On the same local authored workload, each profile had 72 calls. The original v3 measured 3.172 ms median and 71.294 ms p95. The context-reuse revision measured 1.413 ms median and 47.351 ms p95. The shipped comparator in the second run measured 1.741 ms median and 5.424 ms p95. Both shipped and experimental timings moved between the two runs. These are local observations, and the v3 tail still exceeds the promotion threshold. Both frozen authored reports reproduced exactly. [Measurements](../audit/phase15/performance/compiler-context-reuse.json)

The follow-up profiler found 482 lexer constructions across 18 guided authored mutations. Thread-local lexer reuse removed that repeated construction and clears each scanned input. The third 72-call sample measured v3 at 1.091 ms median and 26.277 ms p95, and shipped at 1.386 ms and 3.424 ms. The tail gate remains open. [Measurements](../audit/phase15/performance/compiler-context-reuse.json)

### Serial local production repeats

Three serial Chromium runs on `6ea5d40` measured median elapsed times of 643 ms for cold Home, 492 ms to Monaco readiness, 799 ms for the three-route sequence and 151 ms for the 50-statement graph. Median graph filtering took 89 ms, chart filtering took 40 ms and ten theme switches took 293 ms. Cold Home requested the particles chunk and deferred the editor and Research scripts. The observations use headless Chromium with reduced motion at 1440 × 900. They do not establish hosted or physical-device limits. [Raw repeats](../audit/phase15/performance/local-release-repeats.json)

### Check supplied agreement before repair search

Three alternating serial passes of the 72-call authored v3 benchmark measured a median-of-medians of 1.125 ms at `08a2965` and 1.019 ms with the early agreement return. Median-of-p95s were 27.209 and 27.195 ms. Shipped profile 13 measured 1.527 ms median and 3.598 ms p95 across the revised runs. The change retains compiler admission and checked projection on the original. It skips hypothesis generation only after all supplied returns agree. It provides no measured tail improvement, and the promotion tail gate remains open. [Raw observations](../audit/phase15/performance/checked-agreement-first.json)

### Reuse AST field descriptors

Profiling 18 guided authored mutations found 20,084 repeated calls to dataclass field introspection. The shared AST walk now caches the field names by compiler node type. Walk order, compiler admission and checked candidate validation remain in the same path. Three alternate serial runs measured v3 at 1.002 ms median and 26.646 ms p95 at `91ce010`, and 0.946 ms median and 25.383 ms p95 with the cache. The median and p95 are medians across the three run summaries. The p95 still exceeds the comparative gate. The measurements cover the existing authored corpus. [Raw observations](../audit/phase15/performance/ast-field-reuse.json)

### Two-minute research idle observations

The built analysis-only preview at `69fa4df` passed all seven route checks before profiling. After five live benchmark drilldowns at each width, the 120-second idle windows accumulated 132 ms of renderer tasks at 1440 px and 8 ms at an emulated 390 px. The JavaScript heap fell by 4,057,004 bytes on desktop and rose by 120 bytes at the narrower viewport. Cold Home took 697 ms, Monaco readiness took 518 ms, and ten theme switches took 334 ms. Run `profile-phase15.mjs` with `--sustained-research` to repeat the two-minute windows. These samples cover one local Chromium instance under reduced motion. [Raw measurements](../audit/phase15/performance/sustained-research.json)

### Repeated private worker load

Two serial runs sent 60 source-bound requests each at one-second intervals. Each request verified three bounded Mini-C vectors with recording enabled. All 120 requests returned matching evidence. Median round-trip times were 322.585 ms and 316.807 ms, with p95 at 629.283 ms and 631.162 ms. The supervisor RSS moved from 39,244 to 41,776 KiB in the first window and from 41,776 to 41,808 KiB in the repeat. Its lifetime high-water mark stayed at 48,552 KiB. The reaped child processes used 20.4 and 20.1 CPU seconds respectively. Longer-run observations and child peak memory remain open. [Raw observations](../audit/phase15/performance/sustained-worker.json)

Repeat against an existing authorized loopback gateway with `python -m scripts.phase15_profile_worker --port 8055 --container WORKER_CONTAINER --revision REVIEWED_COMMIT`. The profiler samples the existing container and uses the same trusted-origin API and limits as the application.

### Single-binding lookup experiment

Three alternating authored runs compared collecting the full visible scope with resolving only the requested binding. Median V3 elapsed time across run medians moved from 0.957 ms to 0.913 ms, while p95 moved from 25.416 ms to 27.321 ms. The frozen V2 and V3 authored reports and the Ray replay reproduced. The variant was dropped and the tail gate remains open. [Raw timings](../audit/phase15/performance/single-binding-experiment.json)

### Expanded paired cohort resource sample

An alternating serial probe measured five guided generations per source and profile on exposed cases. V2 and shipped 13 measured median times of 4.555 and 7.867 ms and p95 of 206.020 and 28.837 ms. V3 and shipped 13 measured 4.287 and 6.508 ms median and 220.018 and 14.829 ms p95. The separate V4 pair set measured 3.161 and 3.746 ms median and 98.520 and 10.958 ms p95. The raw artifact records 340 timed calls with process CPU time and separately traced Python allocations. The p95 comparisons exceed the registered ratios in all three samples. The full promotion sample sizes remain unmet. [Raw observations](../audit/phase15/performance/current-exposed-cohort-resources.json)

### Completed V3 cohort resource probe

The serial probe over the 20 exposed V3 pairs captured 200 candidate-generation calls per profile. V3 median and p95 were 3.406 ms and 215.307 ms. Profile 13 recorded 6.505 ms and 17.571 ms. The 12.25× p95 ratio exceeds the 1.5× gate. Separate traced calls recorded up to 2,031,867 allocated Python bytes for V3 and 449,721 bytes for profile 13. The same command recorded 100 separate V2 calls. These exposed-input observations exclude held-out oracle execution and whole-process memory. [Raw samples](../audit/phase15/performance/frozen-v3-complete-cohort-resources.json)

The reaching-definition reuse trial reproduced candidate identities and outcomes across six serial passes. Median elapsed time moved from 3.037 ms to 3.462 ms and p95 from 187.665 ms to 189.071 ms across the three pass summaries for each variant. Separate tracing showed lower allocation peaks in the two sampled cases. The latency regression disqualified the change. [Raw comparisons](../audit/phase15/performance/reaching-definition-reuse-experiment.json)

## Relational solver microbenchmark

Exact integer division and cached candidate columns reduced median time per batch from 5.044 ms to 2.660 ms across three alternating passes per implementation. Each pass timed 20 batches of 20 authored six-site, 14-row systems. The paired edit results matched throughout. Profiling the baseline found 720 Fraction constructions in one such batch. These timings cover the development solver kernel. The registered end-to-end latency gate still applies. [Raw measurements](../audit/phase15/performance/relational-math-solver.json)

## Sustained private trace playback

A built Chromium run recorded the exclusive-loop example through the isolated worker and then ran 13 playback and theme rounds over 63.9 seconds. It checked 208 keyboard scrubs, playback and pause at quarter speed, and preservation of the paused position on every Light or Dark switch. Only the initial trace made a worker request. The sampled renderer heap ranged from 15.9 to 30.2 MB and ended at 16.6 MB. The run used reduced motion at 1440 × 900 while a separate native build was active. It supplies local functional and resource observations. Physical-device results and a controlled performance comparison remain open. [Raw samples](../audit/phase15/performance/sustained-playback.json)

### Sustained interaction across Compiler and Research

Two serial production-preview runs each completed 33 rounds at 1440 × 900 with motion enabled. Each round typed and undid a character in Monaco, rendered and searched a 50-statement graph, interrupted a chart metric change, switched themes and navigated between Compiler and Research. The baseline ran for 60.8 seconds and the ablation-header fix ran for 60.7 seconds. The timing samples include browser interaction and assertion overhead.

| Interaction | Baseline median / p95 | Header fix median / p95 |
|---|---:|---:|
| Typing and DOM update | 39.7 / 70.5 ms | 34.6 / 68.8 ms |
| Graph search and selection | 242.6 / 422.1 ms | 251.3 / 374.1 ms |
| Two chart switches and label updates | 35.6 / 73.1 ms | 39.5 / 82.9 ms |
| Whole round | 1,731.8 / 2,460.9 ms | 1,742.4 / 2,452.1 ms |

Cumulative renderer task time was 45.17 and 45.37 seconds. Sampled heap start, end and peak were 18.1, 24.2 and 47.4 MB before the fix and 23.7, 41.1 and 46.1 MB after it. The endpoint samples depend on garbage collection timing. Longer and physical-device runs are needed to characterize retained memory. The built entry, landing and particle scripts totaled 73.11 kB gzip in each run, within the 83.6 kB budget. [Baseline samples](../audit/phase15/performance/sustained-product-before-ablation-fix.json) · [Updated samples](../audit/phase15/performance/sustained-product-after-ablation-fix.json)

Run `node scripts/verify-phase15-product.mjs sustained http://127.0.0.1:4173 OUTPUT_DIR` from `frontend/` against a local production preview. The `visual` mode checks the five required viewport sizes and accepts an installed axe-core script via `INTENTFORGE_AXE_SCRIPT`. The `background` mode uses a dedicated headed Chromium debug endpoint in `INTENTFORGE_HEADED_CDP` and the existing authorized loopback worker on the local runtime origin.
