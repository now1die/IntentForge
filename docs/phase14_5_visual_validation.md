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
