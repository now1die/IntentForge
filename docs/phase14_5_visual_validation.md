# Visual validation

The public Optimus preview has a restrained, light product frame, large type and a technical particle field. IntentForge uses original artwork computed in Canvas, electric-blue actions, five separate routes and compact functional workspaces. The Phase 14 materials record the underlying layout and features. [Optimus public reference](https://v0.app/templates/optimus-the-ai-platform-to-build-and-ship-LHv4frpA7Us) · [Phase 14 baseline captures](../audit/phase14_5/comparisons)

The first browser pass exposed a global headline rule that shrank nested text and a five-pixel Learn overflow at 768px. The final CSS isolates headline typography and allows the learning grid to shrink. The final captures use real Chromium pages. Delayed loading, offline and server-error fixtures are identified separately.

| Evidence | Capture directory |
| --- | --- |
| Desktop routes and flows | [1440px route captures](../audit/phase14_5/screenshots/viewport-1440) · [Compiler, Intention and landing states](../audit/phase14_5/screenshots/desktop) |
| Wide and compact desktop | [1920px](../audit/phase14_5/screenshots/viewport-1920) · [1280px](../audit/phase14_5/screenshots/viewport-1280) |
| Tablet and phone | [768px](../audit/phase14_5/screenshots/viewport-768) · [390px](../audit/phase14_5/screenshots/viewport-390) · [Touch/reduced-motion cases](../audit/phase14_5/screenshots/mobile) |
| Research tabs and genuine trace | [Research captures](../audit/phase14_5/screenshots/research) |
| Navbar geometry | [0, 30, 60, 90, 120px and return](../audit/phase14_5/screenshots/navigation) |
| Pending, offline, and particle modes | [State captures](../audit/phase14_5/screenshots/states) |

Screenshot and video sampling is reproducible from a running preview using `node frontend/scripts/capture-phase145.mjs http://127.0.0.1:4173 audit/phase14_5`. The development-only trace and test fixtures are captured by setting `INTENTFORGE_PHASE145_CAPTURES` and running the Phase 14.5 browser spec.

## Approved reference refinement

The November 30 refinement uses the seven approved images from the Phase 14.5 attachment. The comparison starts with fresh 1440 × 900 captures of PR #28 at `4877b109`. The refined screenshots were captured at the same size. Each sheet also includes the supplied reference at its original aspect ratio. The workspaces use the shared top bar and the application’s actual status, analysis data, evidence, and lesson counts.

| Workspace | Three-column comparison | Captured state |
| --- | --- | --- |
| Landing | [Compare](../audit/phase14_5/refinement/comparisons/home.jpg) | Default layered wave, four callouts, capabilities and workflow |
| Compiler | [Compare](../audit/phase14_5/refinement/comparisons/compiler.jpg) | Successful Mini-C analysis and token stream |
| Intention | [Compare](../audit/phase14_5/refinement/comparisons/intention.jpg) | Addition example and a compiler-valid candidate in analysis-only mode |
| Research Lab | [Compare](../audit/phase14_5/refinement/comparisons/research.jpg) | Analyzed branch graph with the conditional block selected |
| Learn | [Compare](../audit/phase14_5/refinement/comparisons/learn.jpg) | Actual lessons and guided learning |

The responsive capture includes five routes at [1920 × 1080](../audit/phase14_5/refinement/screenshots/viewport-1920), [1440 × 900](../audit/phase14_5/refinement/screenshots/viewport-1440), [1280 × 800](../audit/phase14_5/refinement/screenshots/viewport-1280), [768 × 1024](../audit/phase14_5/refinement/screenshots/viewport-768) and [390 × 844](../audit/phase14_5/refinement/screenshots/viewport-390). The browser checks document width. The visual review also checked editor sizing, heading wraps, filter and tab access, and clipping.

Use `node frontend/scripts/capture-phase145.mjs http://127.0.0.1:4173 audit/phase14_5/refinement` for the responsive and interaction captures. Run the same command with `--startup` for stages recorded while the App chunk is pending. Set `INTENTFORGE_PHASE145_CAPTURES` for browser-test screenshots and `INTENTFORGE_PRODUCT_CAPTURES` for the Phase 14 verification flows.

## Final-polish comparisons

The baseline and final browser views use a 1440 × 900 viewport. Compiler shows actual tokens, Intention shows the supported addition repair, Research shows a real selected CFG condition, and Learn displays the actual library. The middle column uses the approved references.

[Home](../audit/phase14_5/final_polish/comparisons/home.jpg) · [Compiler](../audit/phase14_5/final_polish/comparisons/compiler.jpg) · [Intention](../audit/phase14_5/final_polish/comparisons/intention.jpg) · [Research](../audit/phase14_5/final_polish/comparisons/research.jpg) · [Learn](../audit/phase14_5/final_polish/comparisons/learn.jpg)

[1920 × 1080](../audit/phase14_5/final_polish/screenshots/viewport-1920) · [1440 × 900](../audit/phase14_5/final_polish/screenshots/viewport-1440) · [1280 × 800](../audit/phase14_5/final_polish/screenshots/viewport-1280) · [768 × 1024](../audit/phase14_5/final_polish/screenshots/viewport-768) · [390 × 844](../audit/phase14_5/final_polish/screenshots/viewport-390)
