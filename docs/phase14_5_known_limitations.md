# Known limitations

- The public Optimus preview was available. The linked v0 session displayed a private-chat page, and the new IntentForge design and navbar images were absent. Visual inspection used the public reference, the written design and Phase 14 browser captures for functional comparison.
- Research trace playback reflects recorded source events and source lines. Multiple blocks can share a line. The existing API supplies no exact event-to-edge mapping, so the UI does not infer traversed edges.
- The existing engine limits CFGs, program-state facts, traced events and admitted execution. Static program relationships use recorded calls and signatures. Dataflow describes available reaching definitions for returns rather than a whole-program def-use graph.
- Local development is the supported runtime demo origin. Production preview and typical hosted installations use analysis only. Live Ollama inference and a Vercel deployment were outside this verification.
- Browser timing describes a single Chromium environment. It cannot establish hardware-wide frame rates, memory stability, or idle CPU costs.
- Source and workbench drafts survive route changes in the open page. A hard refresh starts a new workbench session.
