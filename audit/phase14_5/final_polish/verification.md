# Final-polish verification

The comparison baseline is `9e8fe59`. The final screenshots use Chromium, actual Mini-C results, and the supplied references. The 25 viewport checks reported zero page or console errors and zero horizontal document overflow. [Baseline](before) · [Final](after) · [Comparisons](comparisons) · [Recordings](animations)

| Check | Result |
| --- | --- |
| TypeScript and Vite | Production build passed. The existing lazy Monaco chunk still produces a Vite size warning. |
| Focused preview suite | 23 passed. Two restricted-worker cases are development-only. |
| Production preview smoke tests | Product and classic entry points passed with the API online and offline. |
| Restricted worker evidence | Actual verification, source-event stepping and playback were captured through the local worker. |
| Visual review | Five populated comparisons, workspace controls, startup sequence, both graph modes, and five routes at five widths. |
| GitHub | The first polish checkpoint `d549296` passed all five workflows on the PR and branch. See the PR and its checks for the delivered head and full-suite counts. |

The previously recorded Chromium baseline had a 16.7 ms median and a 33.3 ms 95th-percentile active homepage frame interval. The final sample, taken while another local browser suite was running, recorded 16.7 ms median and 66.7 ms at the 95th percentile. Offscreen frame samples were 16.8 ms at the 95th percentile in both recordings, and the particle loop stopped offscreen. The final active particle draw sampled 1.1 ms at 3,952 particles. These runs do not isolate background contention. [Baseline measurements](baseline-browser-measurements.json) · [Final measurements](browser-measurements.json)

The final Chromium recording loaded neither Monaco nor Research on cold Home or Learn, and loaded Monaco on Compiler. The sampled input edit took 100 ms from the automation action through rendered text. Compiler, Research and Learn route samples were 489 ms, 404 ms and 113 ms, including Playwright input and readiness checks. These are individual local observations. [GitHub checks](https://github.com/now1die/IntentForge/pull/28/checks)
