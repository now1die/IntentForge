# Optimus appearance

Settings offers Light, Dark and System. The only stored appearance value is the selected preference. The document head resolves it before rendering and responds to OS changes in System mode. Theme changes update product tokens and the canvas palette in place, preserving source, analysis, graph and editor state. Color transitions respect the operating system's reduced-motion setting.

The Home particle renderer interpolates its three pigment colors for 170 ms during a visible theme change, using the current blend when a change interrupts it. Graph, chart and illustration color changes use the same duration. A reduced-motion theme change uses the final palette immediately. Chromium sampled intermediate particle frames and checked the selected evidence, current repair view, analysis history, graph zoom and selection, recorded trace position and Learning answer after theme changes. [Theme transition recording](../audit/phase15/animations/02b-theme-transitions.mp4)

The targeted semantic audit uses live compiler, graph and repair data in Light and Dark. It checks error text, condition and loop-update outlines, selected-block outline, the unverified badge, and changed diff text. Diagnostic rows include severity text. Classic preserves its legacy Dark palette and shares Light, Dark and System settings with Optimus. The populated Classic compiler and token inspector passed separate audits in both palettes. [Semantic contrast results](../audit/phase15/verification/theme-semantics.json)

Light keeps the approved Optimus palette. Dark uses graphite surfaces with blue focus accents, distinct success/warning/error tones and semantic CFG colors. The workbench source editor keeps a dark code palette in both modes. Appearance applies to startup, navigation, inspector surfaces, evidence, comparison, charts and workspace controls.

Classic compilation, selected tokens and source were preserved across live Light, Dark and System changes. The editor retains its established dark syntax palette. [Classic audit](../audit/phase15/verification/classic-theme.json)

A printable benchmark report uses a light paper surface even when the workspace is in Dark mode. Chromium produced two populated A4 pages at both desktop and mobile viewport widths and matched all 18 family rows against the frozen report. [Dark workspace print verification](../audit/phase15/performance/dashboard-family-dark.json)

Manual inspection of the archived populated Dark graph and repair review and Light array history and runtime fault frames identified a bright outline around the Dark graph labels. Dark node labels now use the normal light foreground without that outline. A production Chromium check measured the change on an actual return node while exercising theme switching. Archive inspection does not establish physical-device or live touch coverage.
