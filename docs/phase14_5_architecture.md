# Phase 14.5 architecture

Phase 14.5 starts at PR #25 head `fb4d6328f3b20ad833368f3e31fabce660f914e8` on `phase-14-product-unification-ux-redesign`. The stacked PR targets that branch. The baseline passed its five GitHub workflows. The local analysis-only baseline passed 856 Python tests and seven focused browser cases, with worker-dependent tests skipped. [Baseline PR](https://github.com/now1die/IntentForge/pull/25) · [Phase 14 captures](../audit/phase14)

## Routes and shared state

| Path | Workspace |
| --- | --- |
| `/` | Landing and illustrative workflow |
| `/compiler` and `/workbench` | Compiler source, results and six inspectors |
| `/intention` | Typed expectations and source-bound repair |
| `/research` | Program analysis, runtime evidence and archived benchmark comparisons |
| `/learn` | Filterable lessons and guided learning |
| `/classic` | Historical workbench |

The route helper updates the browser history without remounting the shell. Native back and forward trigger the same reader. Local Vite handles SPA fallback. The hosted configuration explicitly rewrites the known workspace paths to `index.html` and keeps the API rewrite first. The React shell displays a 404 for unknown paths it receives. Existing home hash links for the four Phase 14 workspaces still resolve.

App owns the source, language, current compiler evidence and analysis identity. A single Monaco instance stays mounted between the working editor routes. Learn and the homepage release it, preserving source and the last view in the app. Intention and Research retain local draft and selection state while rendering no hidden UI. Source changes and expectation edits abort or invalidate stale work. Example loading asks before replacing edited source. [App](../frontend/src/App.tsx) · [Routing](../frontend/src/product/routes.tsx) · [Vercel config](../vercel.json)

## Presentation and motion

Geist and Geist Mono anchor the black, white and electric-blue visual system. Shared tokens cover semantic color, motion duration, easing and surfaces. The real top bar computes normalized scroll progress over 120 pixels in one scheduled update per frame. It changes the geometry of the same element while reserving a stable header slot. CSS governs workspace reveals, graph styling, form changes and reduced motion. The lesson grid uses the Web Animations API to move cards from their previous grid positions. [Design tokens](../frontend/src/product/product.css) · [Motion utilities](../frontend/src/product/motion.ts)

The lazily loaded Canvas renderer uses deterministic particle initialization, four point-cloud structures, bounded pointer forces, a soft ripple and scroll-dependent dispersion. Running frames stop when the field leaves the viewport or the document becomes hidden. Cleanup cancels the frame and removes observers and listeners. The homepage demo uses its own values and approval state. The editor and particle renderer load in separate chunks. [Particles](../frontend/src/product/Particles.tsx) · [Landing](../frontend/src/product/Landing.tsx)

## Research and safety

The SVG graph draws edges and source spans from the existing Mini-C CFG. Its stable layout is memoized and does not reflow on selection. Source markers, connected-node styling and trace playback set visual state without mutating topology. Trace playback uses returned worker events for the original function and maps them to source lines. Benchmarks and ablations read their tracked reports directly. [Graph](../frontend/src/product/Graph.tsx) · [Research](../frontend/src/product/Research.tsx)

The API contracts, compiler, Clang adapter, repair engine, workload limits and private worker are the Phase 14 implementations. Production preview supports static analysis. Development accesses runtime evidence only through the restricted worker and existing origin policy. Full C stays analysis-only. Repair application compares current source with the reviewed source and applies the candidate as one replacement after the user's approval. [Worker boundary](phase4_5_execution_isolation.md)

## Phase 14.5 refinement

The five workspaces adopt near-black actions, white surfaces, restrained status accents and the heavier Geist weight. The shared workspace header renders a cached static projection with a finite entrance. The home canvas uses the same wave equation with sampled depth bands, layered timing and anchored controls. Only the visible homepage runs the continuous particle renderer. The navbar keeps one persistent element and its existing interpolation. [Header](../frontend/src/product/WorkspaceHeader.tsx) · [Wave projection](../frontend/src/product/wave.ts) · [Navigation](../frontend/src/product/Shell.tsx)

The compiler commands share the editor’s language and action handlers. The token insight computes classifications from the real token stream and lists functions from the parsed AST. Intention diff cards use original source context and the engine’s edit spans. Candidate evidence uses returned facts and runtime outcomes. Research styles semantic block types separately from selection, and adds source and adjacency metadata from the same graph. Learn renders lightweight code previews and uses inert visual copies for short filter exits while the live results update immediately. [Compiler](../frontend/src/product/compiler.tsx) · [Intention](../frontend/src/product/Intention.tsx) · [CFG](../frontend/src/product/Graph.tsx) · [Learn](../frontend/src/product/Examples.tsx)

Intention can publish static analysis while worker capability discovery is pending. A case-backed analysis waits for the current discovery request before starting runtime verification. Discovery has a bounded timeout, and edits can still cancel the pending analysis. [App](../frontend/src/App.tsx) · [Intention](../frontend/src/product/Intention.tsx)

## Final-polish workspace controls

Desktop dividers constrain proportions and store only numeric layout preferences. Focus mode promotes the existing region to the native dialog top layer. Monaco and the CFG stay mounted while opening or closing it. The command palette handles Ctrl+K or Cmd+K before Monaco's shortcut handlers and checks for an active modal. It offers available actions, including source focus and analysis, and can transfer focus to the lazy Learn search field. [Workspace controls](../frontend/src/product/WorkspaceControls.tsx) · [Commands](../frontend/src/product/Commands.tsx)

Research and its versioned reports load on first visit. The shared app retains the workspace state across subsequent navigation. CFG paths use memoized ranked geometry and separated attachment points. Runtime trace decorations use the worker's recorded source locations. Editor state, approval checks and all execution decisions retain the existing API paths. [Research](../frontend/src/product/Research.tsx) · [Graph](../frontend/src/product/Graph.tsx)
