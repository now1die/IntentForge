# Product motion

The existing Optimus route, navbar, particle morph, startup and example-library animations remain the foundation. Phase 15 adds wave perspective, destination-shaped loading, progressive graph layout changes, animated evidence connections, recorded cursor activity, repair diff feedback, theme transitions, chart transitions and exercise feedback. CSS animation and transitions honor reduced motion. The particle field disconnects observers and listeners when unmounted, and pauses when offscreen. The execution player also pauses when hidden and cancels timers when closed.

See the Phase 15 capture scripts and audit directory for browser evidence. Each recording demonstrates the steps listed in its capture manifest. Interactions not present in recordings should be verified separately through the Playwright suite or a follow-up capture.

The archive includes 23 original Chromium walkthroughs. The execution walkthroughs show scrubbing and source and CFG focus, array history, a recorded bounds fault and recursive call frames. The Research Lab walkthroughs show dense CFG routing, collapsed arguments and dependency components, and scoped reaching definitions. The Intention walkthrough follows a requirement to a proposed edit and its source. The new System theme recording shows the particle palette and a zoomed graph transitioning in place. The experimental research walkthrough shows authored and fresh documented reports. The complete animation and interruption checklist remains open. [Recordings](../audit/phase15/animations/) · [Dark captures](../audit/phase15/screenshots/dark-states/)

The interruption walkthrough records fast workspace navigation and actual Learning feedback. The active destination received focus with the navbar and source preserved. Targeted Chromium also checked reduced motion, private playback speed and scrubbing, and pausing on a simulated hidden document. [Interruption recording](../audit/phase15/animations/02c-interrupted-navigation-and-learning.mp4)

The advanced interruption recording adds actual graph fit and zoom interruption, chart metrics and pagination-scale bars, source-bound comparison changes, and Learning diagnostic navigation. Six focused browser checks measured motion or verified the resulting real state. A gated trace module showed a skeleton only until the genuine private playback loaded. [Advanced interruption recording](../audit/phase15/animations/13-motion-interruptions.mp4)

The graph fit animation cancels when the document becomes hidden. The Chromium regression starts an actual fit, checks that it is active, dispatches a simulated visibility change, and verifies cancellation.

A manual visual sample of the existing interruption recording checked the startup-to-workspace presentation, the retained navigation shell, the Intention diff and Learning layout. This review used the recorded browser session. A separate headed Chromium check used native X11 keyboard input to switch tabs. Home entered the foreground and its particle frames advanced, then Chromium hid the tab and the application held frame 119 for the one-second observation window. Physical touch and broader live timing remain open. [Native tab evidence](../audit/phase15/verification/native-tab-visibility.json)

### Interrupted candidate selection

Built Chromium exercised six rapid switches between genuine competing Intention candidates, then confirmed the selected evidence and the absence of a repair approval dialog. The same run passed rapid route switching and interruption of a pending benchmark cohort. It used the analysis-only preview and exercised emulated layout widths. Physical touch and remaining motion categories are tracked in the acceptance matrix.


### Backgrounding Research Lab

Headed Chromium switched from a real restricted-worker trace to another tab in the same window. Chromium reported the trace tab hidden. Playback held slider position 1 for 1.1 seconds and stayed paused on return. The Right Arrow then moved to position 2. A separate tab switch interrupted an active CFG fit and its animation list was empty on the browser visibility event. Actual frames of tab switching, playback and graph controls were inspected. The test used a virtual Linux display. [Recording](../audit/phase15/animations/14-research-background-tab.mp4) · [Tab observations](../audit/phase15/verification/research-native-tab-visibility.json)
