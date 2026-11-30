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
