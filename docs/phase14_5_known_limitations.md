# Known limitations

- The approved IntentForge images were available for the refinement. The original Optimus v0 session remained private. The supplied reference images, fresh baseline captures and refined browser results are documented in the comparison sheets. [Visual validation](phase14_5_visual_validation.md)
- Research trace playback reflects recorded source events and source lines. Multiple blocks can share a line. The existing API supplies no exact event-to-edge mapping, so the UI does not infer traversed edges.
- The existing engine limits CFGs, program-state facts, traced events and admitted execution. Static program relationships use recorded calls and signatures. Dataflow describes available reaching definitions for returns rather than a whole-program def-use graph.
- Local development is the supported runtime demo origin. Production preview and typical hosted installations use analysis only. Live Ollama inference and a Vercel deployment were outside this verification.
- Browser timing describes a single Chromium environment. It cannot establish hardware-wide frame rates, memory stability, or idle CPU costs.
- Source and workbench drafts survive route changes in the open page. A hard refresh starts a new workbench session.
- Dense CFGs can still have intersecting connectors. Inspect individual connections using the selected-block panel and pan or zoom on the graph.
- The original browser and isolated workflows both failed at the stale-source assertion immediately after closing the repair dialog. The browser artifact still showed the original three-line buffer and the candidate. The regression now waits for the modal to close and checks editor focus and the new source before testing invalidation. [Browser failure](https://github.com/now1die/IntentForge/actions/runs/46297201501/job/141453757563) · [Isolated workflow](https://github.com/now1die/IntentForge/actions/runs/46297195954/job/141453739970)
