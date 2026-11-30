# Refinement verification

| Check | Result |
| --- | --- |
| TypeScript and Vite production build | Passed. Vite reports the existing Monaco chunk-size warning. |
| Production preview, API online and offline | Both product and classic smoke tests passed, including the lazy Monaco worker asset. |
| Browser suite with the restricted worker | 91 passed. The single default-disabled profile case belongs to the analysis-only run. |
| Focused production preview | 18 passed. The two worker-only flows passed separately with the local worker enabled. |
| Focused additions | Live token counts, visible token selection, inert lesson exits and the resulting filter update passed. |
| Analysis-only Python suite | 856 passed and 15 worker-dependent cases skipped. |
| Restricted-worker Python suite | 871 passed. A preliminary run overlapping browser capture had three failures involving runtime availability or short subprocess deadlines. Five focused cases passed on retest, then the complete suite passed without concurrent browser capture. |
| Visual and motion evidence | All 25 responsive screenshots, five populated comparisons, navbar sequence, startup stages and four browser recordings. |

The original browser failures on PR #28 and the branch isolated workflow both occurred in the stale-source checkpoint after closing the repair dialog. The artifact showed the edit never landed. The regression now waits for dialog removal and verifies Monaco focus and the changed text before checking the existing stale-result assertion. The named classic compiler status also resolves a local browser failure in which Monaco and the compiler each exposed a simultaneous status announcement.

The PR isolation run at `e864032` also exposed a trace test failure after launching Intention from a cold Learn page. The follow-up regression holds the real capability response until static analysis completes, then checks that the app sends a trace request, displays a verified candidate, and advances actual source events. [Isolation run](https://github.com/now1die/IntentForge/actions/runs/46368541597)

The refined Chromium production-preview sample measured a median frame interval of 16.7 ms and a 95th percentile of 33.3 ms on the active homepage. The offscreen sample had a 16.8 ms 95th percentile. The homepage used 4 script resources and loaded Monaco only on reaching the compiler. The capture reported zero console or page errors. Browser timings describe this local sample.

[PR checks](https://github.com/now1die/IntentForge/pull/28/checks) · [Browser measurements](browser-measurements.json) · [Acceptance matrix](../../../docs/PHASE_14_5_FINAL_REVIEW.md)
