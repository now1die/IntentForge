# Motion verification

The browser suite samples geometry, CSS and rendered Canvas frames. It checks the same navbar node over four intermediate scroll distances and the reverse path. It tests pixel changes during normal particle motion, pointer deflection, click ripple, recovery, all four morph targets, scroll dispersion and pausing offscreen. A controlled visibility event checks inactive-document pausing. Touch and reduced-motion checks use a separate Chromium context.

The loading test holds real asset requests, checks pending feedback and releases those requests. The walkthrough exercises stage changes, play, pause, replay and explicit example approval. Workspace tests cover actual compiler results, diagnostic focus, typed and stale expectations, worker results, branch inspection, zoom, pan, trace stepping, all research tabs and filtering. [Browser spec](../frontend/tests/phase145.spec.ts) · [Product regressions](../frontend/tests/phase14.spec.ts)

Recordings use timestamped Chromium screencast frames and FFmpeg encoding. The homepage walkthrough includes the particle shapes, hover forces, navbar reversal and the illustrative approval. The workspace walkthrough follows the product routes, uses real compiler and repair outcomes, and visits the research views. The trace screenshot is collected separately with the private development worker. [Homepage motion](../audit/phase14_5/animations/homepage.mp4) · [Workspace motion](../audit/phase14_5/animations/workspaces.mp4) · [Startup fixture](../audit/phase14_5/animations/startup.mp4) · [Worker trace](../audit/phase14_5/screenshots/research/trace.jpg)

The system uses finite transitions and preserves content with reduced motion. Independently timed entrance and exit checks were prioritized for the navigation, Canvas, startup, walkthrough and graph. Some smaller workspace transitions have representative browser observations and recordings without separate timing assertions. [Acceptance matrix](PHASE_14_5_FINAL_REVIEW.md)

## Approved reference refinement

| Interaction | Recorded evidence | Automated check |
| --- | --- | --- |
| Navbar morph and reverse | [Scroll sequence](../audit/phase14_5/refinement/screenshots/navigation) · [Homepage recording](../audit/phase14_5/refinement/animations/homepage.mp4) | Same element and stable content offset. Width, radius and blur at sampled positions. |
| Hero wave, repulsion, ripple, recovery and four shapes | [Particle states](../audit/phase14_5/refinement/screenshots/states) · [Homepage recording](../audit/phase14_5/refinement/animations/homepage.mp4) | Frame change, displacement, ripple, shape labels, visibility and scroll dispersion. |
| Landing reveals, chapter progression and demo | [Homepage recording](../audit/phase14_5/refinement/animations/homepage.mp4) | Reveal completion, sticky positioning, chapter selection, playback and explicit approval. |
| Startup | [Stages](../audit/phase14_5/refinement/screenshots/startup) · [Recording](../audit/phase14_5/refinement/animations/startup.mp4) | The capture waits for the rendered brace and wordmark while the requested module is held. The browser test checks pending, release and navigation. |
| Compiler, Intention, Research and Learn | [Recording](../audit/phase14_5/refinement/animations/workspaces.mp4) · [Workspaces](../audit/phase14_5/refinement/screenshots/desktop) | Inspector indicator, real analysis and review, graph edges and selection, zoom and pan, research sections, accessible lesson exits and filter results. |

The captures sample actual motion. Individual transitions such as a test row’s entrance and active underline easing have representative coverage in the source and browser flows. Their durations are not independently asserted.

The restricted development capture follows a supplied-test repair into Research Lab and plays the worker’s source events. Run the capture script against `http://127.0.0.1:5173` with `--trace` and the approved local worker running. [Trace recording](../audit/phase14_5/refinement/animations/restricted-trace.mp4) · [Verified candidate](../audit/phase14_5/refinement/screenshots/desktop/intention-verified.jpg)

## Final-polish recordings

Timestamped Chromium frames show the adjusted wave, four settled morphs, navbar reversal, workspace entrances and existing homepage walkthrough. Additional recordings exercise workspace controls, inspector changes, research sections, graph focus, startup with a delayed module and a genuine restricted-worker trace. [Recordings](../audit/phase14_5/final_polish/animations)

The focused browser regressions exercise actual divider width and persistence, Monaco identity while focused, keyboard focus restoration, command search, graph fit and navigation, unified diff and clipboard content. The prior motion suite continues to check frame updates, visibility pausing, reduced motion and graph stability. [New tests](../frontend/tests/final-polish.spec.ts) · [Motion tests](../frontend/tests/phase145.spec.ts)
