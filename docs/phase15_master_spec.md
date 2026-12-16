# IntentForge Phase 15 — Unified Program Intelligence, Developer Experience & v1.0 Readiness

## 1. PRIMARY OBJECTIVE

Implement the complete next-generation IntentForge experience by combining the original nine development areas with four additional engine, ML, evaluation and production-release modules. This is one master assignment, one feature branch and one final pull request, with independently tested internal checkpoints.

Repository:
https://github.com/now1die/IntentForge

Current default branch:
phase-1-intention-benchmarking

Previous completed milestone:
Phase 14.5 — Optimus Product Experience

Previous frontend PR:
https://github.com/now1die/IntentForge/pull/28

Previously verified Phase 14.5 commit:
75c09eae727735542a02ad80f4e04d86bbb0c72b

Previously verified merged default-branch head (November 30, 2026):
efdd44952a54ccb5bfcaf7942100d0aea76d1c83

Fetch and record the actual current HEAD; the historical hashes above are reference points, not instructions to reset the branch. All five post-merge workflows passed on the recorded merged head.

PR #25 and PR #28 have been merged.

Start from the latest merged default branch, not the historical feature branches.

This phase must transform IntentForge from a compiler and repair workbench into an interactive program-intelligence platform.

The central product identity remains:

**Understand what a programmer intends, inspect the available evidence, identify supported discrepancies, propose repairs and verify behavior when possible.**

Do not turn IntentForge into a generic AI chatbot or a generic online IDE.

Implement ALL thirteen development areas:

1. Interactive Program Execution Visualizer.
2. Advanced Research Lab.
3. Visual Intention Reasoning.
4. Intelligent Code Editor.
5. Interactive Repair Timeline.
6. Complete Light/Dark/System Theme.
7. Interactive Learning Platform.
8. Advanced Research Dashboard.
9. Complete Advanced Motion System.
10. Unified Program Understanding and Intention Engine.
11. ML Generalization, Hybrid Ranking and Uncertainty.
12. Independent Research Evaluation and Reproducibility.
13. Production Engineering, Deployment and v1.0 Readiness.

Every subsection is part of the requested scope, including every animation in Section 9 of the original development proposal.

Where a feature requires additional backend capabilities, implement the necessary bounded, tested backend support rather than fabricating frontend results.

---

## 2. BRANCH, CHECKPOINT AND DELIVERY REQUIREMENTS

Create a new branch:

phase-15-interactive-program-intelligence

Before implementation:

1. Fetch the latest default branch.
2. Verify that the merged Phase 14 and Phase 14.5 implementation is present.
3. Read repository instructions and existing architecture documentation.
4. Inspect existing compiler, semantic-analysis, intention, worker and frontend APIs.
5. Record the starting commit.
6. Run baseline regression tests.
7. Capture the existing frontend.
8. Identify existing reusable functionality.
9. Establish an implementation and acceptance matrix.

Do not:

- Work from obsolete PR #26 or PR #27.
- Revert to the old Burgundy Cream frontend.
- Rebuild the entire React application.
- Replace the existing compiler with another compiler.
- Replace the restricted Mini-C worker with an unrestricted execution mechanism.
- Remove existing supported functionality.
- Modify unrelated projects.
- Merge changes automatically.

Use incremental commits for each implementation milestone.

Deliver everything through one comprehensive Phase 15 pull request.

Do not stop after creating the first few features.

Do not provide only a roadmap or mock implementation.

Continue through all thirteen development areas, including their backend dependencies, frontend implementations, tests and visual evidence.

If a particular feature cannot be implemented correctly, explicitly identify the technical blocker and its effect on acceptance. Do not silently mark it complete.

---

# 3. PRESERVE THE EXISTING PHASE 14.5 EXPERIENCE

The latest IntentForge frontend is the visual and architectural foundation.

Preserve the five primary routes:

- `/` — Homepage.
- `/compiler` — Compiler.
- `/intention` — Intention.
- `/research` — Research Lab.
- `/learn` — Examples & Learning.

Preserve compatibility routes:

- `/workbench`.
- `/classic`.

Do not add an unnecessary sixth global navigation destination.

Integrate the new functionality through the existing workspaces, contextual controls and technical inspector tabs.

Preserve:

- One shared global top navigation bar.
- Scroll-responsive floating navbar.
- Existing particle wave.
- All four technical particle transformations.
- Startup animation.
- Route transitions.
- Homepage storytelling.
- Six capability animations.
- Interactive homepage repair demonstration.
- Shared source and workspace state.
- Actual Monaco editor.
- Lazy-loading architecture.
- Resizable panels.
- Focus modes.
- Command palette.
- Existing keyboard interactions.
- Source-copy controls.
- All six Compiler inspectors.
- All nine Research Lab sections.
- Existing Learn examples.
- Contextual repair diffs.
- Explicit repair approval.
- Source-bound candidate validation.
- Stale-result invalidation.
- Versioned research datasets.
- Restricted execution-worker architecture.

Use the established Optimus visual identity:

- Strong editorial typography.
- Monochrome surfaces.
- Near-black primary actions in light mode.
- Selective electric-blue accents.
- Semantic graph colors.
- Dark technical code editors.
- Fine grids.
- Technical particle artwork.
- Restrained borders.
- Consistent spacing.
- Professional developer-tool interactions.

Do not introduce a global sidebar.

Local inspector panels and workspace-specific technical navigation are allowed.

The new features must look like a natural extension of the existing application.

---

# MODULE 01 — INTERACTIVE PROGRAM EXECUTION VISUALIZER

## 4.1 Objective

Create a comprehensive, synchronized visual program-execution environment.

Integrate it primarily into Research Lab, with relevant entry points in Compiler and Intention.

Use genuine recorded execution from the existing restricted Mini-C worker.

The environment should let users understand:

- Which instruction executed.
- Which function was active.
- Which control-flow block was visited.
- Which branch was selected.
- How variables changed.
- How arrays changed.
- How functions called and returned.
- Where execution completed or failed.
- Whether observed behavior matches supplied expectations.

Do not simulate execution results using arbitrary frontend animations.

## 4.2 Execution workspace

Build a coordinated execution interface containing:

### Source editor

- Highlight the active recorded source location.
- Show previously visited locations where useful.
- Distinguish current execution position from diagnostics.
- Preserve manual source inspection.
- Provide a follow-execution toggle.
- Allow navigation to recorded source spans.

### Control-flow visualization

- Show the actual compiler-derived CFG.
- Highlight the current mapped block.
- Highlight genuinely traversed edges when exact mapping exists.
- Display branch outcomes.
- Highlight relevant loop transitions.
- Distinguish previously visited and current blocks.

### Variable inspector

Display available recorded variables with:

- Name.
- Type.
- Scope.
- Current recorded value.
- Previous recorded value.
- Changed-value indication.
- Initialization state.
- Function-frame identity where applicable.

Represent unavailable, uninitialized and out-of-scope values accurately.

### Execution timeline

Provide:

- Current event number.
- Total recorded events.
- Event type.
- Relevant source location.
- Function context.
- Recorded branch outcome.
- Relevant state changes.
- Execution completion status.

All displayed information must come from actual recorded evidence.

## 4.3 Playback controls

Implement:

- Play.
- Pause.
- Replay.
- Restart.
- Step forward.
- Step backward through recorded events.
- Jump to first recorded event.
- Jump to last recorded event.
- Timeline scrubbing.
- Playback speed selection.
- Optional playback shortcuts.

Suggested playback speeds:

- 0.25×.
- 0.5×.
- 1×.
- 2×.
- 4×.

Stepping backward means inspecting a previously recorded state.

Do not claim to reverse arbitrary program execution.

Scrubbing must not rerun code or modify program state.

Playback should remain responsive and deterministic.

## 4.4 Exact CFG event mapping

The Phase 14.5 implementation maps execution events primarily to source locations.

Multiple CFG blocks can share the same source line.

Implement proper event-to-CFG mapping for supported Mini-C constructs.

Investigate stable identifiers shared between:

- Parsed AST nodes.
- CFG blocks.
- Branch edges.
- Interpreter operations.
- Recorded runtime events.

Where supported, extend the trace representation with stable identifiers for:

- Relevant AST node.
- CFG block.
- Traversed edge.
- Function.
- Call frame.
- Branch outcome.
- Loop iteration context.

Use compiler-derived identifiers and validated mappings.

Do not infer exact traversed edges merely because two consecutive events occur on particular source lines.

Add tests covering:

- Multiple statements on one source line.
- Nested conditions.
- Short-circuit expressions.
- For loops.
- While loops.
- Do-while loops where supported.
- Nested loops.
- Break.
- Continue.
- Early returns.
- Recursive calls.
- Function-call boundaries.

If an event cannot be mapped exactly, expose it as unmapped or source-only.

Never fabricate a block or edge assignment.

## 4.5 Variable history

Create an expandable variable-history interface.

For supported variables, show:

- Recorded assignments.
- Value changes over time.
- Relevant event numbers.
- Source locations.
- Scope or frame boundaries.

Allow clicking a variable-history entry to move the execution timeline to the associated event.

Use compact charts where they help, but retain exact values and event details.

Do not treat values from different recursive call frames as a single variable history.

## 4.6 Array visualization

Implement visual inspection of supported Mini-C arrays.

Display:

- Array name.
- Element type.
- Declared size.
- Available recorded values.
- Element index.
- Last modified position.
- Relevant read or write event.
- Supported initialization information.

Highlight changed elements during playback.

For array accesses, identify the observed index when available.

Display out-of-bounds diagnostics accurately.

Use virtualization, paging or bounded previews for larger arrays.

Do not introduce unbounded trace payloads.

## 4.7 Function calls and recursion

Add:

- Call-stack panel.
- Active function.
- Function arguments.
- Available local variables.
- Return value where recorded.
- Call and return events.
- Frame depth.
- Frame identity.

For supported recursion, visualize call-stack growth and unwinding.

Allow users to inspect an earlier recorded frame.

Distinguish function arguments, local variables and global state.

Handle bounded recursion limits honestly.

## 4.8 Runtime diagnostic visualization

Improve presentation of genuine runtime diagnostics, including supported:

- Division by zero.
- Arithmetic overflow.
- Uninitialized-value use.
- Out-of-bounds access.
- Execution limits.
- Unsupported execution.
- Runtime resource limits.

Provide relevant source location and recorded execution context.

Do not confuse runtime diagnostics with compiler diagnostics.

## 4.9 Backend trace architecture

Extend existing interfaces conservatively.

Use a versioned trace schema or additive backward-compatible fields.

Consider checkpointed state snapshots plus bounded state deltas rather than duplicating entire program state at every event.

Preserve existing trace consumers where practical.

Ensure:

- Bounded event count.
- Bounded array-state representation.
- Bounded call-stack capture.
- Bounded response size.
- Existing interpreter workload limits.
- Existing worker CPU and memory limits.
- Deterministic trace serialization.
- Clear indication when trace recording is truncated.

Do not introduce a second independent interpreter merely to serve frontend visualizations.

Use the existing restricted execution service.

Hosted/public profiles must remain analysis-only.

Full C must remain analysis-only.

Unavailable execution must produce a useful explanatory state.

## 4.10 Acceptance criteria

Demonstrate actual playback using:

- Arithmetic functions.
- Conditional branches.
- Loops.
- Supported arrays.
- Function calls.
- Recursion.
- At least one genuine runtime diagnostic.

Provide actual browser recordings showing synchronized source, CFG, variable state, call frames, array values and timeline controls.

Verify that stepping backward and scrubbing inspect recorded data without executing code again.

---

# MODULE 02 — ADVANCED RESEARCH LAB

## 5.1 Objective

Transform the existing Research Lab into a professional program-analysis environment.

Retain all nine existing sections:

1. Control-flow Graph.
2. AST.
3. Program State.
4. Dataflow.
5. Program Relationships.
6. Candidate Evidence.
7. Verification Results.
8. Benchmarks.
9. Ablation Studies.

Do not remove any existing research capability.

Integrate execution visualization contextually into the relevant existing sections.

## 5.2 Graph exploration

Improve the shared graph interaction system.

Implement:

- Node search.
- Search-result navigation.
- Node-type filtering.
- Function-level graph filtering.
- Selected-node focus.
- Connected-node highlighting.
- Predecessor exploration.
- Successor exploration.
- Dependency exploration.
- Keyboard navigation.
- Pointer panning.
- Zoom controls.
- Fit-to-view.
- Reset view.
- Focus/fullscreen mode.

Preserve stable graph positioning during selection.

Do not rebuild the graph unnecessarily on hover.

## 5.3 Graph minimap

Implement a genuine minimap for larger graphs.

The minimap must display:

- Overview of the actual graph.
- Current viewport rectangle.
- Relevant selected-node indication.
- Graph orientation.

Support:

- Clicking to navigate.
- Dragging the viewport.
- Updating the viewport when the main graph moves.
- Hiding the minimap.

Avoid unnecessary minimap clutter on small graphs.

Do not introduce a second expensive independent layout engine.

## 5.4 Graph layout options

Support meaningful layout modes where appropriate:

- Top-to-bottom.
- Left-to-right.
- Hierarchical tree.
- Suitable dependency layout.

Use graph-appropriate options rather than forcing every graph into the same structure.

Preserve node identity across layout changes.

Animate layout transitions.

Keep actual graph topology unchanged.

Improve edge routing and branch-label placement.

Handle dense graphs without promising that every crossing can be eliminated.

## 5.5 Collapsible subgraphs

Implement collapsible graph groups where meaningful.

Potential grouping:

- Function.
- Supported loop region.
- AST subtree.
- Dependency component.
- Related program structure.

Collapsed groups must retain their external relationships.

Represent collapsed information clearly.

Allow users to expand groups again.

Do not permanently hide genuine graph connectivity.

## 5.6 Advanced dataflow exploration

Improve existing dataflow analysis presentation.

Support exploration of available:

- Variable definitions.
- Uses.
- Reaching definitions.
- Return dependencies.
- Function-level dependencies.
- Source-linked relationships.

Where necessary, extend bounded Mini-C analysis to provide genuinely supported def-use information.

Distinguish:

- Complete results within a supported analysis domain.
- Partial results.
- Conservative approximations.
- Unsupported constructs.

Do not describe incomplete reaching-definition evidence as complete whole-program dataflow.

## 5.7 Program relationship graphs

Improve actual supported relationships between:

- Functions.
- Calls.
- Arguments.
- Returned values.
- Variables.
- Global state.
- Program dependencies.

Extend backend analysis where needed and technically justified.

Do not invent aliases, call targets or dependencies.

Support clicking relationships to inspect their underlying evidence.

## 5.8 Graph exports

Implement export to:

- SVG.
- PNG.

Exports must include the actual selected visualization and its visible graph information.

Provide appropriate:

- Labels.
- Semantic colors.
- Legend.
- Graph title.
- Layout.
- Theme treatment.

Allow exporting the complete graph or current view where practical.

Handle export failures accurately.

Do not send source code or graphs to third-party image services.

## 5.9 Research workspace organization

Maintain the improved Phase 14.5 three-column layout.

Improve:

- Toolbar grouping.
- Search access.
- Graph controls.
- Evidence inspector.
- Resizable regions.
- Focus mode.
- Responsive behavior.

Use compact context-aware controls.

Do not add a global sidebar.

Avoid displaying every possible control simultaneously.

## 5.10 Acceptance criteria

Demonstrate:

- Searching for an actual graph node.
- Navigating through predecessors and successors.
- Using the minimap.
- Changing graph layout.
- Collapsing and expanding supported groups.
- Switching functions.
- Inspecting a dependency.
- Exporting SVG and PNG.
- Inspecting genuine source-linked evidence.

Test small and larger supported graphs.

---

# MODULE 03 — VISUAL INTENTION REASONING

## 6.1 Objective

This is the most important product-differentiation module.

Create an interactive intention-evidence graph that explains why IntentForge generated a particular hypothesis or repair.

The graph must expose genuine structured reasoning evidence, not fabricated AI thoughts or hidden model reasoning.

Represent the engine's actual observations, assumptions, supported hypotheses, validation results and uncertainties.

Integrate this into Intention and Research Lab's Candidate Evidence section.

## 6.2 Intention-evidence graph

Design a visual network that can represent:

- User-supplied intention.
- Typed requirements.
- Natural-language requirements where supported.
- Expected input/output examples.
- Inferred hypotheses.
- Compiler observations.
- Control-flow evidence.
- Dataflow evidence.
- Program-state evidence.
- Supporting evidence.
- Contradicting evidence.
- Missing requirements.
- Candidate repairs.
- Compiler validation.
- Behavioral verification.
- Review decision.

Only render categories containing real relevant information.

Do not create a fixed diagram that always claims the same reasoning occurred.

## 6.3 Evidence provenance

Each supported evidence node should carry available provenance:

- Evidence identifier.
- Evidence category.
- Source location.
- Originating analyzer.
- Associated candidate.
- Applicable assumption.
- Related requirement or test.
- Relevant analysis identity.

Define explicit relationship types where supported, such as:

- Supports.
- Contradicts.
- Depends on.
- Observed from.
- Proposes.
- Validates.
- Disproves.
- Requires clarification.

Use explicit structured relationships from actual analysis.

If a relationship is a presentation-level grouping rather than a proven semantic relation, make that distinction clear.

## 6.4 Semantic visual language

Use consistent colors and shapes.

Blue:
Intention, requirements and selected evidence.

Green:
Supporting evidence and actual successful validation.

Red:
Contradictions, mismatches and failed checks.

Amber:
Assumptions, uncertainty and missing requirements.

Neutral:
Program facts and ordinary source observations.

Violet:
Candidate repair hypotheses where appropriate.

Do not rely on color alone.

Provide icons, labels and accessible descriptions.

## 6.5 Interactive evidence inspection

Clicking an evidence node should provide relevant available:

- Explanation.
- Source snippet.
- Source location.
- Associated requirement.
- Supporting or contradicting evidence.
- Related candidate.
- Relevant compiler analysis.
- Relevant test result.
- Limitations.

Highlight the relevant source in Monaco.

Allow navigating between connected evidence nodes.

Maintain selection across appropriate view changes.

## 6.6 Multiple candidate comparison

Support visual comparison between genuine candidate repairs.

Show:

- Candidate identity.
- Proposed changes.
- Shared supporting evidence.
- Candidate-specific evidence.
- Contradicting observations.
- Compiler-validation status.
- Behavioral verification status.
- Relevant ranking information if actually provided by the engine.

Do not fabricate confidence percentages.

A candidate's rank is not proof of correctness.

Allow filtering the graph by candidate.

## 6.7 Uncertainty and abstention

Represent uncertainty as a first-class part of the interface.

Clearly distinguish:

- Explicit user requirement.
- Inferred intention.
- Plausible hypothesis.
- Confirmed mismatch.
- Compiler-valid candidate.
- Candidate passing supplied tests.
- Missing specification.
- Contradictory requirements.
- Abstention.

Do not imply that the programmer's true intention is known when the program and supplied evidence are insufficient.

Present useful clarification guidance where supported.

## 6.8 Graph and list views

Provide:

- Visual evidence graph.
- Structured evidence-list view.

Both must use the same underlying evidence.

Allow switching without losing context.

Use the graph for exploration and the list for dense technical inspection.

## 6.9 Backend evidence representation

Inspect the current intention engine's structured evidence.

Introduce a stable evidence graph representation if required.

Reuse actual:

- Compiler diagnostics.
- Candidate-generation metadata.
- Semantic-analysis observations.
- Specification parsing.
- Test expectations.
- Runtime observations.
- Ranking provenance.
- Abstention reasons.

Do not expose private model chain-of-thought.

Expose only auditable program-analysis evidence and concise supported explanations.

Version or extend API contracts safely.

Preserve existing frontend and historical profile compatibility.

## 6.10 Acceptance criteria

Demonstrate actual evidence graphs for:

- A supported arithmetic repair.
- A supported loop-boundary repair.
- A supported branch-related repair.
- Multiple competing candidates.
- An ambiguous intention.
- A correct program.
- An abstention case.
- A candidate with runtime verification.
- An analysis-only case without runtime verification.

Ensure graph nodes and evidence links are traceable to actual engine outputs.

---

# MODULE 04 — INTELLIGENT CODE EDITOR

## 7.1 Objective

Extend the existing Monaco integration into a professional source-analysis environment.

Do not replace Monaco.

Preserve the shared editor architecture and lazy loading.

## 7.2 Inline diagnostics

Improve source annotations for:

- Lexical diagnostics.
- Syntax diagnostics.
- Semantic diagnostics.
- Relevant compiler warnings.
- Confirmed behavioral discrepancies where supported.
- Relevant intention evidence.

Use Monaco markers and decorations appropriately.

Clearly distinguish diagnostic categories.

Remove stale decorations when source changes.

Avoid displaying old analysis against newly edited source.

## 7.3 Evidence hover

Implement contextual hover information.

Hovering over a relevant analyzed source location may display:

- Compiler evidence.
- Symbol information.
- Available type information.
- Associated intention observation.
- Relevant candidate change.
- Related runtime observation.

Use actual current analysis.

Do not fabricate evidence for unanalyzed source.

Keep tooltip content concise and allow deeper inspection through the relevant workspace.

## 7.4 CodeLens

Implement useful supported CodeLens actions.

Possible actions:

- Inspect function AST.
- Open function CFG.
- Inspect symbol.
- Inspect related evidence.
- Open associated diagnostics.
- View relevant repair candidates.
- Analyze supported function context.

Only show working actions.

Do not imply unsupported function-isolated analysis.

Ensure decorations do not make the editor excessively crowded.

## 7.5 Symbol navigation

Implement supported:

- Go to definition.
- Find references.
- Navigate declarations.
- Navigate relevant function calls.
- Inspect symbol scope.
- Inspect symbol type.

Use actual compiler symbol identities and source ranges.

Handle shadowed variables correctly.

Do not rely on textual name matching when scoped identities are available.

Support appropriate empty states for unsupported navigation.

## 7.6 Editor minimap

Add a configurable Monaco minimap.

Support:

- Enable.
- Disable.
- Appropriate responsive defaults.
- Relevant supported source markers.

Preserve editor readability.

Avoid unnecessary performance overhead.

## 7.7 Inline repair previews

Allow users to inspect proposed changes directly in source context.

Provide:

- Added-token preview.
- Removed-token preview.
- Relevant changed lines.
- Candidate identity.
- Associated evidence.
- Open full diff action.

Inline preview must not modify the source.

Applying any proposed change must retain the explicit existing repair-approval process.

Never silently apply a candidate.

## 7.8 Source bookmarks

Implement source bookmarks.

Support:

- Add bookmark.
- Remove bookmark.
- Navigate to bookmark.
- List bookmarked locations.

Associate bookmarks with the current source document.

Handle edits and line shifts appropriately.

Clearly invalidate bookmarks that can no longer be mapped reliably.

Do not treat bookmarks as trusted diagnostic or evidence locations.

## 7.9 Import and export source

Support local import of appropriate source files.

Include:

- Mini-C source.
- Supported C source for analysis.

Validate file type and practical size.

Provide understandable errors for unsupported files.

Preserve dirty-source confirmation before replacing current content.

Do not execute imported source automatically.

Support downloading current source with an appropriate filename.

Use browser-native local file operations where possible.

Do not add unnecessary cloud-storage infrastructure.

## 7.10 Opt-in draft recovery

Implement safe local draft recovery.

Support:

- Recover source after reload.
- Recover user-authored expected behavior.
- Recover user-authored test cases.
- Clear saved draft.
- Disable local draft recovery.
- Explain local storage behavior.

Source code may contain confidential information.

Draft recovery must be explicitly enabled by the user.

Store drafts locally in the browser.

Do not upload drafts to external services.

Do not store:

- Approval tokens.
- Authentication credentials.
- Trusted verification status.
- Unnecessary backend responses.
- Private worker capability credentials.

After recovery, create a fresh analysis identity.

Require reanalysis and reapproval.

Handle storage failures and quota limits.

## 7.11 Keyboard shortcuts and command palette

Extend the existing command palette.

Add working contextual commands for:

- Import source.
- Export source.
- Toggle editor minimap.
- Open symbol navigation.
- Find references.
- Add or navigate bookmarks.
- Open graph focus mode.
- Open intention-evidence graph.
- Open repair history.
- Open execution visualization.
- Change theme.

Avoid shortcut conflicts with:

- Browser navigation.
- Operating-system commands.
- Monaco editing.
- Assistive technologies.

Never add a shortcut that bypasses explicit repair approval.

## 7.12 Acceptance criteria

Demonstrate:

- Inline diagnostics.
- Evidence hover.
- CodeLens.
- Scoped symbol navigation.
- Minimap.
- Inline candidate preview.
- Bookmarks.
- Import and export.
- Draft restoration after refresh.
- Clearing locally saved source.
- Stale-decoration invalidation.

Preserve the original editor and source-review guarantees.

---

# MODULE 05 — INTERACTIVE REPAIR TIMELINE

## 8.1 Objective

Create an auditable visual history of the actual analysis and repair workflow.

Integrate it into Intention.

Make relevant history accessible from Research Lab.

Do not introduce an unnecessary new global route.

## 8.2 Timeline stages

Represent actual events associated with:

1. Original program snapshot.
2. Intention analysis.
3. Candidate generation.
4. Compiler validation.
5. Behavioral verification.
6. User decision.

Additional actual events may include:

- Requirement changes.
- Test-case changes.
- Reanalysis.
- Candidate selection.
- Analysis failure.
- Runtime diagnostic.
- Abstention.
- Repair rejection.
- Explicit approval.
- Source restoration.

Do not simulate stages that the backend has not actually completed.

If the API returns several completed stages together, present them as recorded results rather than inventing live progress.

## 8.3 History data model

Use a bounded, versioned representation containing relevant:

- Analysis identifier.
- Source snapshot identifier.
- Source revision.
- Event type.
- Timestamp where meaningful.
- Candidate identifier.
- Validation result.
- Verification result.
- User decision.
- Related requirement revision.
- Evidence references.

Keep source identities explicit.

A previous result must never be mistaken for a result applicable to the current source.

## 8.4 Session history

Allow users to inspect:

- Previous analyses.
- Previous source snapshots.
- Different candidate repairs.
- Changed requirements.
- Previous test results.
- Approved repairs.
- Rejected proposals.
- Abstention events.

Provide a clear chronological presentation.

Support relevant filtering.

Use bounded storage and avoid unbounded source duplication.

## 8.5 Snapshot comparisons

Allow comparing:

- Current source versus earlier source.
- Original source versus proposed repair.
- Original source versus approved repair.
- Two genuine candidate repairs.

Use existing unified and side-by-side diff infrastructure.

Preserve source context and changed-token emphasis.

## 8.6 Snapshot restoration

Allow explicitly restoring an earlier source snapshot.

Before restoration:

- Display what will be replaced.
- Preserve dirty-source confirmation.
- Explain that previous analysis becomes historical.
- Invalidate current repair approval.
- Create a fresh source revision.

Do not restore expired approval tokens.

Do not treat historical verification as proof about restored current source.

Require fresh analysis when appropriate.

## 8.7 Persistence and privacy

Default to bounded in-session history.

If persistent history is offered, integrate it with explicit local-storage consent.

Provide:

- Clear history.
- Disable persistent history.
- Storage limits.
- Local-only storage disclosure.

Do not create a remote history service unnecessarily.

## 8.8 Timeline motion

Animate actual event additions and stage transitions.

Use a moving current-stage indicator.

Provide expandable event details.

Keep historical events stable during inspection.

Do not delay analysis results merely to complete an animation.

## 8.9 Acceptance criteria

Demonstrate:

- Multiple analyses.
- Candidate comparison.
- Requirement change.
- Repair rejection.
- Explicit repair approval.
- Source restoration.
- Stale-result invalidation.
- Clearing history.

Verify that historical state cannot bypass current-source validation.

---

# MODULE 06 — COMPLETE LIGHT, DARK AND SYSTEM THEMES

## 9.1 Objective

Implement a complete theme system for every IntentForge page and visualization.

Preserve the approved Phase 14.5 light theme.

Create a genuinely designed dark counterpart rather than applying CSS inversion.

Support:

- Light.
- Dark.
- System.

## 9.2 Light theme

Preserve the existing direction:

- White and near-white backgrounds.
- Near-black text.
- Near-black primary actions.
- Selective electric-blue accents.
- Dark charcoal editor.
- Subtle neutral borders.
- Semantic graph and status colors.

Do not degrade the existing light theme.

## 9.3 Dark theme

Recommended initial palette:

- Main background: #0D0F12.
- Main surface: #14171C.
- Raised surface: #1B1F26.
- Editor: #191C22 or an appropriate coordinated darker tone.
- Primary text: #F1F5F9.
- Secondary text: #A0AAB8.
- Border: #292F39.
- Accent: #60A5FA or an accessible equivalent.
- Primary action: high-contrast light surface or suitable controlled accent.

Adjust exact values according to actual contrast and visual inspection.

Use depth, subtle borders and restrained surfaces.

Avoid excessive gradients, glowing borders and neon effects.

Dark mode should feel like a professional programming environment.

## 9.4 Theme coverage

Every element must support all applicable themes:

- Homepage.
- Navbar.
- Particle wave.
- Technical artwork.
- Capability strip.
- Product demonstrations.
- Compiler.
- Monaco editor.
- Intention.
- Evidence graph.
- Repair diffs.
- Review dialog.
- Repair timeline.
- Research Lab.
- CFG.
- AST.
- Dataflow graphs.
- Minimap.
- Program-state panels.
- Execution timeline.
- Variable inspector.
- Array visualization.
- Call stack.
- Benchmark charts.
- Ablation charts.
- Learn.
- Exercise interface.
- Command palette.
- Tooltips.
- Notifications.
- Skeletons.
- Loading screen.
- Error states.
- Empty states.
- Offline states.
- Focus dialogs.
- Export previews.

Do not leave isolated white containers in dark mode.

## 9.5 Semantic colors

Maintain consistent meaning across themes.

Adapt:

- Success.
- Failure.
- Warning.
- Uncertainty.
- Selection.
- Condition nodes.
- Loop-update nodes.
- Added and removed code.

Check text and non-text contrast.

Preserve icons, labels and shape differences so meaning does not depend exclusively on color.

## 9.6 Theme selection

Add a compact theme control to the existing shared navigation or relevant settings menu.

Do not add another navigation bar.

Persist only the selected theme preference.

Respect the operating-system preference in System mode.

Handle operating-system theme changes while the application is open.

Avoid a flash of the incorrect theme during startup.

## 9.7 Theme-switching animation

Implement a restrained coordinated transition.

Animate appropriate:

- Surface colors.
- Borders.
- Text colors.
- Graph styling.
- Particle appearance.

Avoid unnecessarily animating every DOM property.

Do not allow theme switching to reset:

- Source.
- Analysis results.
- Candidate selection.
- Graph position.
- Execution playback.
- Repair timeline.
- Learning exercise progress.

Respect reduced-motion preferences.

## 9.8 Acceptance criteria

Capture all five pages in Light and Dark themes at desktop, tablet and mobile sizes.

Verify System mode.

Verify theme switching while:

- Editing source.
- Inspecting a CFG.
- Playing recorded execution.
- Viewing an evidence graph.
- Reviewing a repair.
- Completing an exercise.

Confirm that no analysis or source state is lost.

---

# MODULE 07 — INTERACTIVE LEARNING PLATFORM

## 10.1 Objective

Transform the existing Examples & Learning page into an interactive educational environment.

Preserve the existing example library and all existing example-transfer behavior.

Extend Learn with genuine exercises that use IntentForge's compiler and analysis capabilities.

Maintain the Optimus visual design.

## 10.2 Learning structure

Organize exercises into meaningful topics.

### Foundations

- Mini-C syntax.
- Variables and types.
- Expressions.
- Functions.
- Conditions.
- Loops.
- Arrays.

### Compiler analysis

- Lexical errors.
- Tokens.
- Syntax errors.
- AST structure.
- Semantic errors.
- Symbol tables.

### Program analysis

- Control-flow graphs.
- Branches.
- Loops.
- Variable dependencies.
- Function relationships.

### Intention detection

- Missing requirements.
- Ambiguous intentions.
- Incorrect arithmetic.
- Incorrect loop boundaries.
- Supported logic discrepancies.
- Competing repair hypotheses.

### Verification and repair

- Expected versus observed results.
- Compiler validity versus behavioral correctness.
- Test-case interpretation.
- Candidate comparison.
- Explicit repair review.

## 10.3 Exercise types

Implement interactive exercises covering:

### Identify lexical errors

Present actual source and ask the learner to locate or identify the issue.

Use genuine compiler diagnostics for feedback.

### Explore syntax trees

Ask learners to identify supported AST relationships.

Reveal the actual AST.

### Understand semantic errors

Use supported type and scope errors.

Connect explanations to real compiler evidence.

### Predict control-flow graphs

Allow learners to inspect code and predict supported flow relationships.

Compare with the genuine generated CFG.

Use structured questions or meaningful interactive graph tasks rather than arbitrary graphical matching.

### Detect incorrect loop boundaries

Present supported examples.

Let learners inspect intended behavior, source and available evidence.

### Identify ambiguous intentions

Show examples where more than one interpretation is possible.

Teach the importance of supplied requirements.

Do not pretend every ambiguity has a unique answer.

### Repair logical errors

Let learners edit source and inspect actual compiler and intention results.

Use explicit repair review.

### Compare expected and observed outputs

Use actual recorded verification when available.

In hosted analysis-only mode, clearly identify any authored reference output as expected or illustrative.

Do not label a static authored example as a newly executed result.

## 10.4 Exercise interface

Create a dedicated contextual exercise view within Learn.

Include:

- Exercise title.
- Difficulty.
- Learning objective.
- Instructions.
- Source editor.
- User answer or proposed source.
- Analyze or Check action.
- Hint controls.
- Explanation reveal.
- Relevant compiler or intention evidence.
- Navigation to next exercise.
- Open in Compiler.
- Open in Intention.
- Open relevant Research Lab view.

Load Monaco only when the user enters an exercise requiring an editor.

Do not mount Monaco for the entire lesson library.

Preserve lazy loading.

## 10.5 Hints and explanations

Provide structured progressive hints.

Where appropriate:

1. Identify the relevant concept.
2. Point toward a relevant source region.
3. Explain the relevant compiler observation.
4. Reveal an explanation or supported reference solution.

Keep authored instructional explanations distinguishable from live analyzer results.

Do not automatically reveal solutions before the learner requests them.

## 10.6 Exercise checking

Use appropriate verification for each exercise type.

Examples:

- Authored answer keys for conceptual questions.
- Actual compiler diagnostics for compiler exercises.
- Actual AST/CFG comparisons for structural questions.
- Typed requirements for intention exercises.
- Restricted-worker results for supported behavioral exercises.

If runtime verification is unavailable:

- Allow supported static analysis.
- Clearly state what cannot be evaluated.
- Do not mark behavioral correctness as verified.

Keep authored educational checks separate from the research benchmark.

## 10.7 Learning progress

Implement bounded local progress tracking.

Support:

- Not started.
- In progress.
- Completed under the exercise's defined criteria.
- Previously attempted.
- Available hints.

Store non-sensitive progress locally.

Treat persisted user source drafts according to the separate opt-in draft policy.

Allow resetting learning progress.

Do not invent progress or completion.

## 10.8 Learning library improvements

Preserve:

- Search.
- Topic filtering.
- Difficulty filtering.
- Sorting.
- Code previews.
- Full source inspection.
- Supplied examples.
- Existing guided-learning path.

Add genuine categories for the new exercises.

Clearly differentiate:

- Example.
- Guided lesson.
- Exercise.
- Challenge.

Use actual item counts.

## 10.9 Content quality

Include meaningful authored exercises covering every requested exercise category.

Include correct controls, ambiguous cases and abstention cases.

Do not restrict exercises to simple syntax errors.

Verify all supplied source and expectations against the supported language and actual tools where applicable.

## 10.10 Acceptance criteria

Demonstrate completing:

- A lexical exercise.
- A syntax-tree exercise.
- A semantic exercise.
- A CFG exercise.
- A loop-boundary exercise.
- An ambiguity exercise.
- A logical-repair exercise.
- An expected-versus-observed exercise.

Verify progress, hints, actual analysis integration, theme support and workspace transfers.

---

# MODULE 08 — ADVANCED RESEARCH DASHBOARD

## 11.1 Objective

Turn the existing Benchmarks and Ablation Studies sections into a complete interactive research-analysis environment.

Use actual versioned IntentForge research results.

Do not generate placeholder benchmark numbers.

Preserve original datasets and evaluation provenance.

## 11.2 Research overview

Present relevant available metrics, such as:

- Exact repair accuracy.
- Behavioral agreement.
- Candidate recall.
- Top-ranked candidate accuracy.
- Confirmed fault detection.
- False alerts.
- Abstention rate.
- Correct-program controls.
- Evaluation coverage.

Only display metrics supported by the selected dataset.

Display:

- Numerator.
- Denominator.
- Cohort.
- Evaluation version.
- Engine profile.
- Relevant limitations.

Clearly distinguish exact source repair from behavioral equivalence.

## 11.3 Interactive engine comparison

Allow comparing actual available historical engine profiles.

Support relevant views for:

- Deterministic rules.
- Learned ranking.
- Hybrid approaches.
- Semantic-analysis profiles.
- Specification-guided profiles.
- Behavioral-verification configurations.

Do not imply that all historical profiles were tested on identical datasets.

Compare only compatible cohorts directly.

For incompatible cohorts, show separate results and explain the distinction.

## 11.4 Interactive charts

Implement appropriate visualizations:

- Grouped bar charts.
- Precision and recall comparisons where available.
- Candidate-recall comparisons.
- Exact-versus-behavioral results.
- False-alert comparisons.
- Defect-family breakdowns.
- Abstention breakdowns.
- Ablation comparisons.
- Longitudinal comparisons only for compatible data.

Avoid fabricated trends.

Do not connect unrelated phase results with a line chart merely to suggest continuous improvement.

Use accessible legends, exact values and accompanying data tables.

## 11.5 Dataset and defect-family filtering

Provide filters based on genuine available metadata.

Possible filters:

- Engine profile.
- Evaluation dataset.
- Fault family.
- Correct controls.
- Injected faults.
- Documented upstream defects.
- Supported repair category.
- Exact repair outcome.
- Behavioral outcome.
- Abstention.
- False alert.

Do not create fake categories.

Ensure chart values and displayed denominators update correctly.

## 11.6 Failed-case inspection

Allow inspecting recorded benchmark failures where source artifacts and permissions permit.

Show available:

- Case identifier.
- Dataset.
- Defect category.
- Original source.
- Intended behavior.
- Expected result.
- Candidate repair.
- Actual recorded outcome.
- Failure category.
- Relevant limitations.

Distinguish recorded historical results from newly executed analysis.

Allow opening a supported case in Compiler or Intention with explicit source-replacement confirmation.

Do not modify frozen datasets.

## 11.7 Ablation studies

Improve comparison of existing ablation configurations.

Show:

- Enabled components.
- Disabled components.
- Actual metrics.
- Relevant denominators.
- Evaluation cohort.
- Differences between configurations.

Make it easy to inspect the contribution of individual components where the existing experimental design supports that conclusion.

Do not claim causality beyond what the ablation experiment establishes.

## 11.8 Research exports

Implement export of available research information.

Required formats:

- CSV for tabular results.
- JSON for structured results and metadata.
- SVG or PNG for supported charts.

Also implement a printable research-report view suitable for browser Save as PDF.

Include:

- Selected engine profiles.
- Dataset information.
- Selected filters.
- Actual metrics.
- Numerators and denominators.
- Chart legends.
- Evaluation provenance.
- Relevant limitations.

Do not add an expensive PDF-generation dependency if a reliable printable view is sufficient.

Do not fabricate publication-ready findings.

## 11.9 Research performance

Keep large datasets lazily loaded.

Use efficient filtering and memoization.

Virtualize longer tables where justified.

Avoid unnecessarily loading historical research reports on the homepage.

Do not mount every chart when its section is inactive.

## 11.10 Acceptance criteria

Demonstrate:

- Selecting a real dataset.
- Comparing compatible engine profiles.
- Filtering by defect family.
- Inspecting actual failure cases.
- Comparing exact and behavioral results.
- Viewing ablation differences.
- Exporting CSV and JSON.
- Exporting charts.
- Opening a printable report.

Validate all displayed metrics and denominators against tracked research artifacts.

---

# MODULE 09 — COMPLETE ADVANCED MOTION SYSTEM

## 12.1 Objective

Implement every animation improvement requested in the original development proposal.

Preserve all existing Phase 14.5 animations.

Do not replace existing working motion with simpler static components.

Extend the motion system to support the new program-intelligence features.

Animations must serve comprehension, continuity and product identity.

Do not introduce arbitrary delays or misleading progress.

## 12.2 Hero particles — improved perspective and depth

Further refine the existing particle wave.

Improve:

- Three-dimensional perspective.
- Foreground and background depth.
- Layered surface geometry.
- Particle-size variation.
- Appropriate opacity variation.
- Structured density.
- Smooth wave movement.
- Controlled blue highlights.
- Depth-aware pointer interaction.
- Repulsion.
- Ripple effects.
- Spring-like recovery.
- Scroll-driven dispersion.

Preserve the four technical transformations:

- AST.
- CFG.
- Intention.
- Repair.

Make each transformation visually distinct.

Support both Light and Dark themes.

Keep adaptive particle counts and performance controls.

Pause when offscreen or when the document is hidden.

## 12.3 Coordinated route transitions

Implement coherent route transitions across all five pages.

Use shared-element-style transitions where appropriate for:

- Global brand.
- Workspace titles.
- Relevant technical illustrations.
- Product-preview transitions into actual workspaces.
- Example-to-workspace navigation.

Use native View Transition APIs where supported and appropriate, with reliable fallbacks.

Do not make application navigation depend on experimental browser functionality.

Keep the global navbar stable.

Preserve shared editor state.

Avoid screenshotting sensitive editor contents into unnecessary external resources.

Ensure route changes remain accessible and immediately functional.

## 12.4 Progressive graph construction

Implement progressive construction animations for appropriate graphs:

- CFG.
- AST.
- Dataflow.
- Program Relationships.
- Intention Evidence Graph.
- Supported function-call visualizations.

Animate:

- Node entrances.
- Edge drawing.
- Branch labels.
- Graph-group expansion.
- Layout changes.
- Fit transitions.

Use actual available graph topology.

Animation order may reflect structural hierarchy or layout, but do not imply runtime execution order unless it is supported by actual trace data.

For large graphs, use bounded or grouped animation rather than animating thousands of elements individually.

Do not move settled nodes continuously.

## 12.5 Animated intention-evidence relationships

Animate the introduction of genuine evidence relationships.

Potential interactions:

- Requirement selection.
- Supporting evidence emphasis.
- Contradicting evidence emphasis.
- Candidate hypothesis reveal.
- Validation-status update.
- Connected-source highlighting.
- Candidate switching.
- Evidence filtering.

Distinguish positive and negative relationships through actual labels and semantics.

Do not present an invented step-by-step internal reasoning process.

Animate the display of recorded engine evidence only.

## 12.6 Synchronized execution animations

Animate recorded execution across:

- Source editor.
- CFG.
- Variable state.
- Array state.
- Call stack.
- Execution timeline.
- Runtime diagnostics.

When playback advances:

- Update the current recorded source location.
- Emphasize the mapped graph block.
- Emphasize an exact traversed edge only when available.
- Highlight changed variable values.
- Highlight changed array cells.
- Animate call-stack frame entry or return.
- Update the timeline.

Every visual update must derive from the same playback cursor.

No independent animation timer may cause the views to display different execution states.

Handle play, pause, scrubbing and speed changes correctly.

Avoid animation queues accumulating during high-speed playback.

## 12.7 Animated repair differences

Improve repair presentation with:

- Changed-token reveal.
- Added-line highlighting.
- Removed-line highlighting.
- Candidate-switch transitions.
- Inline preview transitions.
- Side-by-side to unified-view transitions.
- Expanded-context transitions.
- Source highlight after explicit approval.

Preserve code readability.

Do not animate away relevant source before it can be inspected.

Do not execute or apply a repair as part of a visual transition.

## 12.8 Theme-switching animation

Implement coordinated Light/Dark/System transitions.

Animate suitable:

- Surfaces.
- Typography colors.
- Borders.
- Graph styling.
- Charts.
- Particle appearance.
- Technical illustrations.

Ensure semantic statuses remain understandable throughout the transition.

Avoid flashing the wrong theme.

Do not reset application state.

Respect reduced motion.

## 12.9 Research chart animations

Implement meaningful chart transitions for:

- Dataset selection.
- Compatible engine comparisons.
- Defect-family filtering.
- Metric changes.
- Ablation comparisons.
- Research-tab transitions.

Use correct scales and actual values.

Avoid animations that imply an unsupported increase or decrease.

Keep labels and denominators synchronized with the displayed dataset.

Provide immediate access to exact tabular results.

## 12.10 Destination-specific loading skeletons

Implement refined loading states for:

### Homepage

Existing startup particle formation and product reveal.

### Compiler

Source editor and compiler-result skeletons.

### Intention

Editor, requirements, workflow and evidence-result skeletons.

### Research Lab

Graph, source and research metadata skeletons appropriate to the active section.

### Learn

Example cards, code-preview areas and lesson skeletons.

### Execution visualization

Recorded-trace loading and unavailable states.

### Research dashboard

Dataset and chart loading states.

Skeletons must match destination layout closely enough to prevent unnecessary layout shift.

Do not show fake technical values.

Do not invent progress percentages.

Do not enforce artificial minimum loading delays.

Keep navigation available during route loading.

## 12.11 Interactive learning animations

Implement meaningful learning feedback.

Animate:

- Lesson-card entrances.
- Search and filter changes.
- Exercise transitions.
- Hint expansion.
- Explanation reveal.
- Answer checking.
- Correct-answer feedback.
- Incorrect-answer feedback.
- Source-linked feedback.
- Learning progress updates.
- Navigation between exercise and workspaces.

Feedback must remain accessible without animation or color.

Avoid excessive confetti, distracting celebrations or unnecessary game-like effects.

Maintain a professional educational interface.

## 12.12 Preserve all existing animations

Retain and verify:

- Navbar morph and reversal.
- Startup particle formation.
- Route loading.
- Page transitions.
- Existing hover interactions.
- Pressed states.
- Active-tab indicators.
- Expandable panels.
- Dropdowns.
- Dialogs.
- Notifications.
- Homepage typography reveals.
- Section entrances.
- Animated dividers.
- Six feature illustrations.
- Sticky product storytelling.
- Four workspace previews.
- Interactive homepage demonstration.
- Compiler loading and result reveals.
- Diagnostic source highlighting.
- Intention workflow transitions.
- Test-case row animations.
- Candidate switching.
- Existing verification transitions.
- Research node entrances.
- Existing edge drawing.
- Related-node highlighting.
- Graph zoom and pan.
- Source synchronization.
- Existing trace playback.
- Learn card entrances.
- Learn card exits.
- Filtering transitions.
- Example transfers.

The new implementation must not regress the approved Phase 14.5 motion experience.

## 12.13 Centralized motion architecture

Extend the existing motion utilities.

Use consistent duration and easing tokens.

Choose suitable durations for:

- Micro-interactions.
- Tab transitions.
- Panel expansion.
- Route transitions.
- Graph construction.
- Particle transformations.
- Evidence relationships.
- Theme transitions.
- Learning feedback.

Use frame-aware animation scheduling for canvas and execution playback.

Prefer transform and opacity where appropriate.

Avoid unnecessary layout recalculation.

Ensure animation cleanup during component unmounting.

Pause inactive workspaces and hidden visualizations.

Respect:

- prefers-reduced-motion.
- Document visibility.
- Offscreen visibility.
- User playback controls.
- Keyboard accessibility.
- Touch interaction.

Reduced-motion mode must preserve all functional information.

## 12.14 Motion acceptance

Provide actual browser recordings of every new animation category.

Inspect the recorded output.

Verify actual visual movement or relevant measurable state changes.

Do not mark animations complete based only on the presence of CSS classes.

Test:

- Interrupted transitions.
- Rapid route switching.
- Repeated theme changes.
- Rapid candidate selection.
- Fast timeline scrubbing.
- Playback-speed changes.
- Reduced motion.
- Background-tab behavior.
- Offscreen cleanup.

---

# MODULE 10 — UNIFIED PROGRAM UNDERSTANDING AND INTENTION ENGINE

## 12A.1 Objective and scope

Modules 01–09 improve the product and the visibility of existing evidence. They are not, by themselves, improvements in intention inference. This module must advance the actual engine behind the unified customer-facing IntentForge Engine. Preserve the current Mini-C compiler, deterministic fallback, historical profiles, explicit review, and worker boundary. Full C remains analysis-only. Do not promise unrestricted natural-language understanding or arbitrary program repair.

Begin by reproducing the latest shipped profile on its frozen cohorts. Record the existing candidate generator, ranking, abstention, compiler validation and behavioral verification contracts. The Phase 13 fresh cohort historically reported 2/5 guided behavioral recoveries, 1/5 exact documented recoveries and 0/6 code-only recoveries across documented and authored faults. These are small historical results, not a current independent accuracy estimate. Reproduce from artifacts and document any discrepancies.

## 12A.2 Unified semantic representation

Build or extend a versioned shared intermediate program-evidence representation from actual AST, CFG, lexical binding identities, types, source spans, reaching definitions, use-def/def-use relationships, return dependencies, call summaries, state initialization, supported array extents and logical regions, and available path assumptions. Reuse the existing compiler and analyses rather than creating a duplicate compiler or independent interpreter. Integrate the stable identities and trace mapping from Modules 01–04.

Extend bounded interprocedural reasoning: scoped parameter-to-argument mappings, return dependencies, direct call targets, transitive effects where supported, conservative global read/write summaries, recursive strongly connected components with explicit iteration limits, and function-level contracts. Represent unknown effects and incomplete fixed points explicitly. Provide source-linked dependence graphs in Research Lab using actual results. Distinguish must facts, may facts, observations, assumptions and unsupported domains. Add tests for shadowing, branch joins, loops, helper functions, recursion, early returns, arrays, initialization and equivalent transformations.

## 12A.3 Intention hypotheses and contracts

Create a unified hypothesis schema with a stable identity, source revision, evidence references, requirement origin, scope, assumptions, contradictions, missing information, candidate edits and validation status. Support separate modes: code only, typed examples, explicit supported expressions/contracts, and existing bounded natural-language interpretation if available. A user note is not an executable specification. Keep the observed behavior distinct from the intended behavior.

Investigate evidence-driven hypotheses for arithmetic and relational expressions, initialization and accumulator patterns, bounds, loop progress, branch conditions, scalar helper dependencies, return selection and recursion. Prefer reusable semantic repair operators over defect-specific matching. Preserve existing supported mechanisms. Avoid assuming that a function name or a conventional idiom proves programmer intent. Code-only hypotheses must remain tentative when evidence is insufficient; no fabricated expected outputs, certainty percentages or confirmed behavioral mismatches. Where competing hypotheses remain, present the distinctions and ask for a minimal useful input/output example or clarification. Where appropriate, generate bounded differentiating probes without pretending their expected result is known.

## 12A.4 Bounded constraint-based repair

Investigate typed constraints, bounded symbolic reasoning, and finite candidate search for a well-defined subset of Mini-C. Consider a lightweight solver only if it fits the dependency, licensing, runtime, hosting and security budgets. Compare against existing deterministic search on development data before adoption. Encode signed arithmetic, overflow, division behavior, short-circuiting, array bounds, scopes and other supported semantics faithfully; explicitly reject or abstain on unsupported domains rather than silently approximating them. Bound search, solver time, candidate count, changed locations and memory. Distinguish satisfiable on supplied constraints from proved correctness on a declared domain; a timeout or unknown result is not a proof.

Generate type-correct, source-located, minimal candidate edits with provenance. Deduplicate equivalent candidates where justified. Check every candidate through existing compiler validation. When the private worker is available, compare original and candidate against supplied tests and authorized bounded probes. Never treat static agreement as executed behavior. Use separately held-out tests for research; do not expose them to the repair generator. Review multi-site changes atomically and retain source-bound explicit approval and stale-result rejection.

## 12A.5 Integration and promotion gate

Expose the new approach through the existing Intention and Research interfaces, not a new global route. Keep historical engine profile identifiers available for reproducibility in Research Lab. The normal product still offers one IntentForge Engine. Implement a versioned experimental profile and a measured promotion gate. Do not change the default just to make the new phase appear successful. If the new system is weaker or less reliable on independent evaluation, retain the previous default and report the experimental approach and failure categories. Do not tune on the final cohort. Use the evidence graph to expose real supported facts, not private model reasoning.

Acceptance: reproducible baseline, versioned semantic/evidence contracts, bounded implemented candidate reasoning, explicit unsupported cases, regression tests for supported constructs, code-only and guided evaluation separately, and documented comparison against the existing engine. Investigate the previously unresolved documented defect families without including their results as fresh independent successes.

---

# MODULE 11 — ML GENERALIZATION, HYBRID RANKING AND UNCERTAINTY

## 12B.1 Audit before training

Inspect the bundled classifier, intention rankers, feature extractors, stored training data and model artifacts. Reconstruct actual dataset lineage, class balance, labels, preprocessing, duplicate and near-duplicate templates, program families, generator provenance, and reproducibility. Historical synthetic splits and template overlap are not independent real-program evidence. Do not discard existing deterministic ranking or historical artifacts. Document what cannot be reconstructed.

## 12B.2 Data and features

Prepare a versioned training/development corpus separated from final evaluation. Include valid controls, ambiguous programs, unsupported constructs, diverse program structures and verified documented or authored defects with appropriate permissions. Keep source provenance, license, defect family, expected behavior, edits, adaptation rationale and split membership. Deduplicate exact and normalized/structural near-duplicates before splitting. Group by upstream repository, program family and template where practical; never leak sibling variants or final holdout outcomes into training.

Investigate semantic features such as AST/CFG structure, lexical binding identity, data dependencies, types, candidate edit categories, supported invariants, requirements and evidence consistency. Do not include labels, reference repair text, hidden tests or other outcome leakage in inference features. Use interpretable baselines such as logistic ranking and tree-based ranking when justified. Consider more complex models only if data size, inference cost and evaluation support them. No mandatory paid API or GPU infrastructure.

## 12B.3 Experiments and calibration

Compare the shipped deterministic engine, existing learned ranker, new learned ranker, semantic/constraint candidate generation and hybrid ranking using identical candidate sets and cohorts for ranking comparisons; evaluate candidate recall separately for generator comparisons. Include component ablations and a no-specification baseline. Select features, hyperparameters and abstention thresholds on development/selection data only. Freeze code, dataset manifests and selection criteria before final holdout. Preserve model versions, seeds, library versions and reproduction commands. Report candidate recall, top-1/top-k accuracy, exact and behavioral recovery, confirmed mismatch detection, false alerts, abstention, coverage and runtime where supported. Report denominators, uncertainty and per-family results. Avoid misleading percentages on tiny cohorts.

Evaluate confidence calibration only where sample size and labels support it; otherwise communicate qualitative uncertainty based on available evidence. Rank is not probability of correctness. Distinguish no candidate, insufficient evidence, contradictory requirements and runtime-unavailable cases. Measure risk-coverage tradeoffs on selection data. Do not increase repair coverage by weakening safety, review or abstention gates.

## 12B.4 Promotion and reproducibility

Define the promotion criteria before running final holdout: a meaningful improvement in the selected primary metric on a comparable independent cohort, no unacceptable false-alert or safety regression, preserved existing supported behaviors, and bounded resource use. Record the exact thresholds and rationale in the acceptance matrix. If results are inconclusive or the new ML ranker underperforms deterministic ranking, keep deterministic ranking as the product default. A negative research result is acceptable when accurately reported; it is not evidence of improved intelligence. Deliver model/data cards, reproducible training and evaluation, artifact checksums, and integration with Module 08. Optional Ollama remains opt-in and is not a release dependency; test if available, otherwise report as unverified.

---

# MODULE 12 — INDEPENDENT RESEARCH EVALUATION AND REPRODUCIBILITY

## 12C.1 Freeze a credible evaluation plan

Before implementing or tuning new inference mechanisms, define the primary research question: can the unified engine infer supported intentions and recover correct behavior on unseen documented defects, with and without explicit requirements, without increasing false alerts? Pre-register cohorts, split/grouping policy, primary and secondary metrics, baseline profiles, selection criteria and exclusion rules in tracked documentation. Keep final evaluation inaccessible to training and candidate selection as far as the development workflow allows; do not repeatedly inspect final results and tune against them. If a final case has been exposed for debugging, quarantine it from future fresh evaluation and report it as diagnostic replay.

## 12C.2 Independent defects and controls

Seek a substantially larger, diverse, feasible cohort of documented upstream defects from unrelated projects and organizations, not only the previously used algorithm collections. Preserve pinned before/after revisions, upstream issue or patch reference, relevant license notices, adaptation scope and independently derived intended outputs. Where adapting to Mini-C, verify that original buggy/fixed programs and their adaptations agree on declared inputs. Document semantic mismatches and exclusions. Keep authored injected faults, documented adaptations, archived diagnostics, ambiguous cases, partial specifications, and correct controls separate. Do not count metamorphic variants as independent defects.

Aim for a meaningful sample across several unrelated repositories and defect families rather than a cosmetic increase in sample count. Record actual recruitment, overlap exclusions, feasibility and remaining coverage. Do not invent defects, claim external review that did not occur, or quietly reduce the evaluation to handpicked successes. Request independent human review of adaptation fidelity and test expectations if a reviewer is available. If unavailable, label the cohort as externally sourced but not independently human-adjudicated; the maintainer may arrange review separately.

## 12C.3 Like-for-like measurement

Run frozen historical regression checks unchanged. Compare the shipped default, new experimental profile, deterministic/ML/hybrid configurations and supported constraint ablations on the same new cohorts with the same evidence budget. Separate code-only from guided and explicit-contract modes. Separate compiler validity, candidate recall, confirmed fault detection, any candidate satisfying supplied tests, any candidate passing independent holdout, top-ranked passing repair, exact reference recovery, recommendation safety, correct-control false alerts and abstention. Measure latency, timeouts, unsupported outcomes and resource limits. Exact repair is different from behavioral agreement; behavior on finite inputs is not proof of universal equivalence.

Use held-out input vectors, correct controls, ambiguity tests and semantics-preserving transformations. Check recommendation precision and candidate holdout failures. Include negative outcomes, counterexamples, unsupported domains and limitations. Report raw numerator/denominator, cohort sizes, per-family counts and appropriate uncertainty estimates; do not connect incompatible phase scores into a false trend. Do not retrospectively alter old reports or train on the final cohort. Publish versioned reports and reproducible scripts, and connect real results to the existing dashboard, exports and printable report.

## 12C.4 Independent developer evaluation

Prepare a short task-based usability protocol for first-time developers: load and compile source, supply expectations, inspect a mismatch or uncertainty, review a candidate, and understand what was or was not verified. Include privacy-aware feedback collection, completion criteria and known limitations. Conduct with consenting independent users if available and authorized. Do not fabricate participants, feedback, completion times, or usability results. If no independent testers are available, deliver the protocol and mark this gate pending maintainer follow-up.

---

# MODULE 13 — PRODUCTION ENGINEERING, DEPLOYMENT AND V1.0 READINESS

## 12D.1 Production readiness audit

Inspect the current merged `vercel.json`, Python entry point, API dependencies, Vite proxy, worker configuration, environment defaults and deployment documentation. Determine whether the existing Vercel analysis-only configuration can reliably host the compiler and intention API within the actual provider limits. Prefer the existing architecture when it works; consider a separate Python backend (such as a free-tier Render service) only if measured limitations justify it. Do not provision paid services or change billing. Do not assume a free tier is permanent or that a provider supports the private worker. Keep the publicly reachable application analysis-only, with private runtime demonstrations separately configured. Full C remains analysis-only and optional when the target environment supports Clang.

## 12D.2 Reliability, privacy and security

Combine with Module 04 opt-in browser-local draft recovery and Module 05 bounded local history; never persist approval tokens or trusted verification state, and require fresh analysis after recovery. Verify all five route deep links, compatibility routes, asset loading, frontend/backend errors, health checks, timeouts, cancellation, offline editing, unsupported inputs, worker unavailable, and safe retry semantics. No automatic duplicate repair actions. Provide clear connectivity and execution capability indicators. Add privacy-conscious diagnostics and correlation IDs where justified; never log user source or sensitive inputs by default. Audit dependency vulnerabilities, licenses and transitive packages using actual tool output; distinguish actionable production exposure from development-only findings. Resolve relevant issues without forced dependency upgrades that break behavior. Validate request size, rate/resource bounds, origin policy, untrusted input handling, worker isolation, and source-bound approval. Do not weaken existing security tests.

## 12D.3 Deployment and performance verification

Use local development and production preview first, with real API online/offline, disabled runtime, private-worker mode where available and all supported deep links. Run the existing startup diagnostics and validate real private Codespaces access if available; distinguish simulated forwarded-host tests from actual hosted validation. Inspect the existing lazy Monaco and research chunks and measure cold load, API latency, sustained idle CPU/memory, typing, large graph interaction, repeated route/theme changes and animation behavior using a documented reproducible environment. Define explicit regression budgets from the measured baseline before optimization. Avoid expensive persistent animations and unrelated redesigns. Verify accessible desktop/tablet/mobile operation.

Prepare reproducible hosted configuration, environment variable template, deployment checklist, analysis-only smoke-test script, rollback instructions and operational limitations. Deploy a preview only if authorized, credentials and a suitable free environment are available, and deployment does not expose the private worker. Never automatically promote to production, buy a domain, create paid resources, or publish a release. If hosted access or authorization is unavailable, deliver deployment-ready configuration and instructions and mark live verification blocked. If a preview is deployed, test the actual public/preview URL, deep links, API connectivity, valid and invalid Mini-C, guided repair, offline/error behavior, and disabled public runtime. Record the deployed revision and real evidence. A passing local build is not proof of successful hosting.

## 12D.4 Versioned release preparation

Prepare IntentForge v1.0 release candidate materials: concise product README with accurate capability boundaries, supported language/reference, five-minute demo, architecture diagram, API contracts, model/data cards, benchmark methodology and results, installation and hosting instructions, security/privacy notes, changelog, license/provenance review, troubleshooting, rollback and known limitations. Keep historical research docs intact but move phase-by-phase instructions out of the normal user workflow where appropriate. Include actual browser screenshots, deployment evidence if available and clear private-worker requirements. Choose a proposed version with rationale; do not tag, publish, merge or promote automatically. The maintainer must approve the final PR and release separately.

## 12D.5 Final decision gates

A v1.0 first-generation product may be ready with explicitly bounded intention inference, but only if its promised user-facing features work, security and regression checks pass, and real hosted operation is verified for a public-release claim. A better inference engine requires actual independent evidence; if the promotion gate fails, keep the proven default and accurately describe the research outcome. Independent developer testing and adaptation review may require human participation. Mark those gates pending rather than substituting synthetic claims. Distinguish "release candidate ready", "public release ready", and "research improvement demonstrated"; none implies that general programmer intention inference has been solved.

---

# 13. UNIFIED APPLICATION ARCHITECTURE

Avoid implementing the thirteen modules as isolated mini-applications. Share semantic, trace, evidence, candidate and evaluation contracts across the engine and frontend.

Create a coherent shared architecture.

Review and extend shared models for:

- Source document identity.
- Source revision.
- Analysis identity.
- AST node identity.
- CFG block and edge identity.
- Symbol identity.
- Evidence identity.
- Candidate identity.
- Recorded execution event.
- Function-frame identity.
- Source snapshot.
- Repair decision.
- User-authored expectations.
- Theme preference.
- Local draft preference.
- Learning progress.

Use stable identifiers where possible.

Maintain explicit relationships between source, analysis, evidence, graphs and recorded execution.

For example:

Selecting a source location should allow relevant supported inspection in:

- Compiler.
- AST.
- CFG.
- Dataflow.
- Intention Evidence Graph.
- Recorded execution.
- Repair timeline.

Do not invent relationships simply to make the interface look connected.

## Shared-state rules

When source changes:

- Invalidate stale diagnostics as appropriate.
- Invalidate stale source-linked evidence.
- Invalidate applicable graph results.
- Cancel obsolete requests.
- Invalidate pending repair approval.
- Preserve historical records as historical.
- Require fresh verification.

When expectations change:

- Invalidate affected intention results.
- Invalidate affected behavioral conclusions.
- Preserve source analysis only where it remains valid.

When switching routes:

- Preserve shared source.
- Preserve user-authored expectations.
- Preserve relevant valid analysis state.
- Preserve appropriate selections.
- Pause hidden animations.

When switching themes:

- Preserve all functional state.

Use bounded memory and explicit lifecycle cleanup.

---

# 14. BACKEND DEVELOPMENT REQUIREMENTS

This phase contains legitimate backend work.

Do not treat every requirement as achievable through frontend styling.

Investigate and implement necessary support for:

- Exact trace-to-CFG mapping.
- Stable AST and CFG identities.
- Bounded variable-state history.
- Array-state observations.
- Function-frame identity.
- Call and return events.
- Scoped symbol navigation.
- Genuine def-use evidence within supported Mini-C domains.
- Structured intention-evidence relationships.
- Candidate provenance.
- Versioned analysis-event records.
- Relevant research-data adapters.

Prefer additive changes.

Maintain compatibility with existing endpoints and historical research profiles.

Add new versioned fields or endpoints only where justified.

Use typed request and response models.

Validate source ranges and identifiers.

Keep backend authority over actual:

- Compiler outcomes.
- Candidate generation.
- Validation.
- Behavioral observations.
- Runtime diagnostics.

Do not move technical truth into arbitrary frontend assumptions.

Preserve existing frozen benchmarks.

If additional engine capabilities are introduced, evaluate them separately.

Do not change historical evaluation outputs to make Phase 15 appear stronger.

---

# 15. SECURITY, PRIVACY AND EXECUTION BOUNDARIES

These are mandatory non-negotiable requirements.

Preserve:

- Existing restricted Mini-C worker.
- Private local execution capability.
- Public analysis-only defaults.
- Full C analysis-only behavior.
- Existing origin validation.
- Existing resource limits.
- Existing source and request limits.
- Explicit repair approval.
- Source-bound review validation.
- Stale-result protections.

Do not:

- Enable unrestricted execution.
- Execute imported source automatically.
- Expose the private worker publicly.
- Replace worker isolation with a weaker mechanism.
- Execute arbitrary host commands from user source.
- Introduce automatic repair approval.
- Reuse historical approval tokens.
- Treat source-line approximations as exact execution edges.
- Expose private credentials in traces.
- Send user source to unnecessary third-party services.

Local storage must be bounded and privacy-aware.

Persistent source drafts and persistent source history require explicit user consent.

Non-sensitive settings may be persisted separately.

Use appropriate output escaping for code, graph labels and imported data.

Treat imported source, research artifacts and user-authored text as untrusted input.

Test the new trace and visualization interfaces against oversized and malformed requests.

---

# 16. PERFORMANCE REQUIREMENTS

The application is becoming substantially more capable.

Do not allow the new features to make the existing website unnecessarily slow.

Preserve:

- Lazy Monaco loading.
- Lazy Research Lab loading.
- Lazy research-report loading.
- Lightweight example previews.
- Offscreen animation pausing.

Add code splitting for:

- Execution visualizer.
- Intention-evidence graph.
- Advanced research graphs.
- Interactive exercises.
- Research charts.
- Export functionality.

Measure before and after:

- Initial homepage loading.
- JavaScript bundle sizes.
- Loaded resources.
- Time to usable interface.
- Route transition latency.
- Monaco typing responsiveness.
- Graph rendering.
- Large supported graph inspection.
- Trace playback.
- Timeline scrubbing.
- Chart filtering.
- Repeated route navigation.
- Repeated theme switching.
- Memory growth.
- CPU activity.
- Active animation frame intervals.
- Offscreen animation activity.

Use appropriate:

- Memoization.
- Virtualization.
- Bounded state histories.
- Incremental rendering.
- Batched state updates.
- Adaptive animation quality.

Avoid adding large dependencies without evaluating alternatives.

Explain significant regressions and resolve them where feasible.

Do not claim universal hardware performance from one Chromium environment.

---

# 17. ACCESSIBILITY AND RESPONSIVE DESIGN

Support actual use on desktop, tablet and mobile.

Test at minimum:

- 1920 × 1080.
- 1440 × 900.
- 1280 × 800.
- 768 × 1024.
- 390 × 844.

Inspect:

- Global navigation.
- Workspace controls.
- Graph panels.
- Minimap.
- Editor.
- Evidence network.
- Repair timeline.
- Execution controls.
- Array visualization.
- Call stack.
- Benchmark charts.
- Learning exercises.
- Dialogs.
- Theme controls.

Maintain:

- Readable labels.
- Accessible keyboard navigation.
- Visible focus.
- Accessible splitters.
- Screen-reader announcements.
- Appropriate dialog focus.
- Touch alternatives.
- Non-color status indicators.
- Reduced-motion support.

Provide contained scrolling for inherently wide technical tables and code.

Avoid entire-page horizontal overflow.

On mobile, prioritize relevant panels and provide useful focus views.

Do not simply shrink the desktop workspace.

---

# 18. REQUIRED IMPLEMENTATION ORDER

Implement every requested module using coherent checkpoints. The original A–K checkpoints below remain mandatory. Integrate the following research and release work into the order, not as an optional appendix:

- Before A: freeze the independent evaluation protocol and split policy (Module 12); establish current inference baselines, dependency/hosting audit and performance budgets (Modules 10, 11, 13).
- During A: define unified program evidence, trace/candidate identities and theme tokens. Write a persistent milestone ledger in `docs/phase15_progress.md` with baseline SHA, decisions, scope, tests, actual status, blockers and exact next action. Keep an acceptance matrix with all original and added subrequirements.
- After A and alongside B/C: implement bounded semantic and interprocedural foundations, def-use information and trace identities (Modules 01, 02, 10). Independently test the backend contracts before expanding their UI.
- After semantic foundations and before D: develop bounded intention hypotheses, candidate search, constraint reasoning and ML experiments (Modules 10, 11). Freeze experimental configuration and promotion policy before opening final evaluation. The evidence graph must consume genuine structured evidence from the selected profile.
- Complete B through J, retaining all original subfeatures, themes and animations. Integrate the editor draft policy and repair history rather than building competing storage systems.
- After the experimental configuration is frozen: run Module 12 independent evaluation and historical regression checks; report all outcomes and promote a new default only if the predeclared gate passes. Connect actual results to Module 08. Do not tune against final holdout failures.
- During K: complete Module 13 security, deployment preparation/authorized preview, user testing protocol, release documentation, and final integration. Run final local and hosted checks where available.

Commit each coherent checkpoint with relevant tests and update the ledger. If context or execution limits interrupt the assignment, resume from the ledger, verify the recorded commit, and continue the same branch and scope; do not create extra phases or declare remaining work complete. Do not wait for routine approval between safe local milestones. External human review, live deployment authorization, credentials and release approval remain explicit maintainer gates. Never bypass them. The final report must distinguish verified, partial, blocked and not attempted work.

## Milestone A — Foundation

- Inspect latest merged code.
- Record baseline.
- Extend shared identities.
- Define trace and evidence contracts.
- Establish theme tokens.
- Define acceptance matrix.

## Milestone B — Execution intelligence

- Exact supported event mapping.
- Bounded trace improvements.
- Execution timeline.
- Variable inspector and history.
- Array visualization.
- Call-stack visualization.
- Synchronized playback.

## Milestone C — Advanced Research Lab

- Graph search.
- Filtering.
- Layout options.
- Minimap.
- Collapsible groups.
- Dependency exploration.
- Exports.

## Milestone D — Visual Intention Intelligence

- Structured evidence relationships.
- Intention-evidence graph.
- Evidence-list view.
- Candidate comparison.
- Source-linked inspection.
- Uncertainty and abstention.

## Milestone E — Intelligent Editor

- Inline diagnostics.
- Evidence hover.
- CodeLens.
- Symbol navigation.
- Minimap.
- Inline repair previews.
- Bookmarks.
- Import/export.
- Opt-in local draft recovery.

## Milestone F — Repair timeline

- Actual analysis history.
- Source snapshots.
- Candidate comparison.
- Decision records.
- Safe restoration.
- History privacy.

## Milestone G — Complete themes

- Light.
- Dark.
- System.
- Theme-aware graphs, particles, dialogs, editors and charts.

## Milestone H — Interactive learning

- All eight requested exercise categories.
- Hints.
- Explanations.
- Actual checking.
- Local progress.
- Workspace transfers.

## Milestone I — Research dashboard

- Real metrics.
- Compatible profile comparisons.
- Defect filtering.
- Failure inspection.
- Ablation visualization.
- Research exports.

## Milestone J — Complete motion system

- All ten requested animation categories.
- Preservation of existing motion.
- Cross-feature synchronization.
- Reduced-motion behavior.

## Milestone K — Final quality

- Responsive design.
- Accessibility.
- Security regression testing.
- Performance validation.
- Visual inspection.
- Documentation.
- Final PR.

Do not stop after Milestone A or after one module.

All milestones belong to the same requested Phase 15 scope.

Commit and verify coherent checkpoints throughout implementation.

---

# 19. COMPREHENSIVE AUTOMATED TESTING

Preserve all existing tests.

The previous verified Phase 14.5 implementation reported:

- 871 passing Python tests.
- 98 passing browser tests.
- Passing applicable GitHub workflows.
- Optional Ollama job skipped.

Use the current actual baseline rather than assuming those counts remain unchanged.

Run all applicable:

- Python regression tests.
- Compiler tests.
- Clang tests.
- Existing intention-engine tests.
- Research corpus checks.
- Existing browser tests.
- Restricted-worker tests.
- Public execution-boundary tests.
- TypeScript checks.
- Vite production build.
- Production preview tests.
- Online/offline API tests.

Add substantial focused tests for every new module.

## Execution tests

- Trace schema compatibility.
- Stable identifiers.
- Exact supported CFG mapping.
- Unmapped-event handling.
- Multiple statements per line.
- Loop and branch behavior.
- Call-frame identity.
- Recursive variables.
- Array state.
- Bounded trace size.
- Playback.
- Backward recorded-state inspection.
- Scrubbing.
- Synchronized source and graph state.

## Graph tests

- Search.
- Filtering.
- Minimap navigation.
- Layout switching.
- Group collapsing.
- Function filtering.
- Dependency inspection.
- Graph exports.
- Graph stability.

## Intention evidence tests

- Evidence provenance.
- Supporting relationships.
- Contradicting relationships.
- Candidate filtering.
- Actual validation statuses.
- Ambiguity.
- Abstention.
- Correct-program controls.
- Source linkage.

## Editor tests

- Inline diagnostics.
- Evidence hover.
- CodeLens.
- Scoped definition and reference navigation.
- Shadowing.
- Editor minimap.
- Bookmarks.
- Inline repair preview.
- Source import/export.
- Draft recovery.
- Storage consent.
- Stale-decoration invalidation.

## Timeline tests

- Historical records.
- Snapshot comparison.
- Approval and rejection.
- Restoration.
- Requirement changes.
- Bounded history.
- Clearing history.
- Stale approval rejection.

## Theme tests

- Light.
- Dark.
- System.
- Persistence.
- System preference changes.
- No incorrect-theme flash where practical.
- Graph and chart readability.
- Source and analysis preservation.

## Learning tests

- Every exercise category.
- Hints.
- Authored explanations.
- Actual compiler checking.
- Supported runtime checking.
- Analysis-only fallback.
- Progress.
- Workspace transfers.

## Research dashboard tests

- Accurate metric calculations.
- Correct denominators.
- Compatible cohort comparisons.
- Filtering.
- Failure inspection.
- Ablation presentation.
- CSV export.
- JSON export.
- Chart export.
- Printable report.

## Motion tests

- Graph entrances.
- Evidence relationships.
- Route transitions.
- Trace synchronization.
- Theme transitions.
- Repair differences.
- Chart filtering.
- Learning feedback.
- Reduced motion.
- Offscreen cleanup.
- Rapid interaction.
- Animation interruption.

## Additional engine, research and production tests

Add tests for shared semantic identities, sound scoped dependencies, bounded call summaries, unsupported semantic domains, constraint outcomes and resource limits, candidate provenance, code-only uncertainty, contradictory requirements, differentiating probes, candidate compiler validation, ranker fallback, data leakage checks, deterministic training/evaluation, frozen corpus integrity, independent holdout replay and promotion-gate behavior. Test privacy-aware local recovery/history, security and dependency findings, malformed and oversized inputs, hosted analysis-only boundaries, route rewrites and preview smoke scenarios. Keep offline and private-worker tests distinct from public deployment evidence.

Do not weaken existing assertions.

Do not skip genuine regressions.

Clearly distinguish optional-service skips from failed tests.

---

# 20. VISUAL EVIDENCE REQUIREMENTS

Create a new evidence directory:

audit/phase15/

Organize it into:

- baseline/
- screenshots/
- comparisons/
- animations/
- performance/
- verification/
- research-exports/

Capture the existing baseline before modifications.

After implementation, capture actual Chromium screenshots.

## Five primary pages

Capture:

1. Homepage.
2. Compiler.
3. Intention.
4. Research Lab.
5. Learn.

Capture all five in:

- Light theme.
- Dark theme.

Capture desktop, tablet and mobile layouts.

## Module-specific screenshots

### Execution visualizer

- Active execution.
- Variable history.
- Array visualization.
- Call stack.
- Loop playback.
- Recursive playback.
- Runtime diagnostic.
- Timeline scrubbing.

### Advanced Research Lab

- Graph search.
- Minimap.
- Horizontal layout.
- Vertical layout.
- Collapsed groups.
- Dependency inspection.
- Graph focus mode.

### Visual intention intelligence

- Supporting evidence.
- Contradicting evidence.
- Candidate comparison.
- Ambiguous intention.
- Abstention.
- Verified and unverified states.

### Intelligent editor

- Inline diagnostics.
- Evidence hover.
- CodeLens.
- Symbol navigation.
- Bookmarks.
- Inline repair preview.
- Draft recovery controls.

### Repair timeline

- Multiple analysis records.
- Candidate comparison.
- Approved repair.
- Rejected repair.
- Snapshot restoration.

### Themes

- Light and Dark comparisons.
- Theme selection.
- Dark graphs.
- Dark editor.
- Dark charts.
- Dark repair dialog.

### Learning

- Exercise library.
- Compiler exercise.
- CFG exercise.
- Intention exercise.
- Hints.
- Feedback.
- Learning progress.

### Research dashboard

- Engine comparison.
- Defect-family filter.
- Failed-case inspection.
- Ablation chart.
- Metric table.
- Export preview.

Create before-and-after comparison sheets for major applicable workspaces.

Open and inspect the screenshots.

Fix visual problems and recapture.

Do not fabricate application screenshots or backend data.

---

# 21. ACTUAL ANIMATION RECORDINGS

Create browser recordings for at least the following complete walkthroughs:

## Recording 1 — Homepage

- Startup.
- Particle wave.
- Cursor interaction.
- Four particle morphs.
- Scroll storytelling.
- Navbar transformation.
- Product demonstration.

## Recording 2 — Navigation and themes

- All five routes.
- Shared-element-style transitions.
- Light/Dark/System switching.
- State preservation.

## Recording 3 — Execution visualization

- Real restricted-worker analysis.
- Playback.
- Step forward.
- Step backward.
- Scrubbing.
- Speed controls.
- Variable changes.
- Array changes.
- Function calls.
- Genuine diagnostic.

## Recording 4 — Research graph exploration

- Graph construction.
- Search.
- Minimap.
- Pan and zoom.
- Layout switching.
- Group expansion.
- Dependency exploration.
- Focus mode.

## Recording 5 — Visual intention reasoning

- Actual intention analysis.
- Evidence graph.
- Supporting and contradicting evidence.
- Source synchronization.
- Candidate comparison.
- Verification state.
- Abstention.

## Recording 6 — Intelligent editor

- Diagnostics.
- Hover evidence.
- CodeLens.
- Symbol navigation.
- Bookmarks.
- Repair preview.
- Import/export.
- Draft recovery.

## Recording 7 — Repair history

- Multiple analyses.
- Timeline events.
- Candidate comparison.
- Approval or rejection.
- Snapshot restoration.
- Fresh analysis after restoration.

## Recording 8 — Interactive learning

- Exercise navigation.
- Hints.
- Actual checking.
- Feedback.
- Explanation.
- Progress.
- Workspace transfer.

## Recording 9 — Research dashboard

- Dataset selection.
- Chart transitions.
- Filters.
- Compatible engine comparison.
- Ablation comparison.
- Failure inspection.
- Research export.

## Recording 10 — Accessibility and loading

- Reduced-motion mode.
- Keyboard interaction.
- Destination skeletons.
- Offline state.
- Unavailable-worker state.
- Responsive mobile controls.

Inspect all recordings.

Verify every required animation category using actual frames or measured state changes.

Do not use static screenshots as proof of continuous animation.

---

# 22. DOCUMENTATION

Create:

docs/PHASE_15_FINAL_REVIEW.md

docs/phase15_architecture.md

docs/phase15_execution_visualization.md

docs/phase15_research_graphs.md

docs/phase15_intention_evidence.md

docs/phase15_intelligent_editor.md

docs/phase15_repair_timeline.md

docs/phase15_theme_system.md

docs/phase15_interactive_learning.md

docs/phase15_research_dashboard.md

docs/phase15_motion_validation.md

docs/phase15_security_review.md

docs/phase15_performance.md

docs/phase15_known_limitations.md

docs/phase15_progress.md

docs/phase15_unified_engine.md

docs/phase15_semantic_representation.md

docs/phase15_ml_audit_and_model_card.md

docs/phase15_dataset_and_evaluation_protocol.md

docs/phase15_independent_evaluation.md

docs/phase15_deployment_and_rollback.md

docs/phase15_release_readiness.md

Add versioned benchmark reports, corpus manifests, model/data artifacts and reproduction scripts in the existing repository conventions. Keep final holdout provenance and exclusions auditable. Prepare a proposed v1.0 changelog and release checklist; do not publish automatically.

Update the README.

Document new usage instructions for:

- Local development.
- GitHub Codespaces.
- Analysis-only mode.
- Supported private-worker setup.
- Execution visualization.
- Theme switching.
- Draft recovery.
- Learning exercises.
- Research exports.

Document any new API schemas.

Explain:

- Source identity.
- Trace identity.
- Exact versus approximate mappings.
- Evidence provenance.
- Supported analysis domains.
- Historical result handling.
- Privacy controls.
- Runtime limitations.

Include a feature-by-feature acceptance matrix.

Each requirement must have:

- Implementation location.
- Actual supported behavior.
- Automated test reference.
- Screenshot or recording where relevant.
- Known limitation if applicable.
- Status.

Use accurate status classifications:

- Implemented and verified.
- Implemented, verification incomplete.
- Partially supported.
- Blocked.

Do not mark a feature complete merely because a UI control exists.

---

# 23. FINAL ACCEPTANCE REQUIREMENTS

Phase 15 should not be described as fully complete unless every requested module has been implemented and verified within its documented supported domain.

Confirm:

### Module 01

- Interactive execution debugger.
- Playback controls.
- Backward recorded-state inspection.
- Variable history.
- Function-call visualization.
- Array visualization.
- Execution timeline.
- Exact supported CFG mapping.
- Actual synchronized execution views.

### Module 02

- Advanced graph search.
- Graph minimap.
- Function filtering.
- Collapsible subgraphs.
- Dependency exploration.
- Horizontal and vertical graph layouts.
- SVG export.
- PNG export.

### Module 03

- Interactive intention-evidence graph.
- Real supporting evidence.
- Real contradicting evidence.
- Candidate-specific relationships.
- Source-linked inspection.
- Verification distinction.
- Ambiguity and abstention.

### Module 04

- Inline diagnostics.
- Evidence hover.
- CodeLens.
- Symbol navigation.
- Editor minimap.
- Inline repair preview.
- Source bookmarks.
- Opt-in draft recovery.
- Import/export.

### Module 05

- Original source snapshots.
- Analysis history.
- Candidate-generation records.
- Compiler-validation records.
- Behavioral-verification records.
- User decisions.
- Candidate comparison.
- Safe snapshot restoration.

### Module 06

- Light theme.
- Dark theme.
- System theme.
- Complete component coverage.
- Persistent theme preference.
- Theme switching without state loss.

### Module 07

- Lexical exercises.
- Syntax-tree exercises.
- Semantic exercises.
- CFG prediction exercises.
- Loop-boundary exercises.
- Ambiguous-intention exercises.
- Logical-repair exercises.
- Expected-versus-observed exercises.
- Hints.
- Explanations.
- Actual supported checking.
- Local learning progress.

### Module 08

- Genuine benchmark overview.
- Compatible engine comparisons.
- Precision and recall where supported.
- Defect-family filters.
- Failure inspection.
- Ablation comparisons.
- Research data exports.
- Chart exports.
- Printable research reports.

### Module 09

- Improved hero perspective and depth.
- Coordinated shared-element-style route transitions.
- Progressive graph construction.
- Animated intention-evidence relationships.
- Synchronized execution animations.
- Animated repair differences.
- Theme-switching animations.
- Research-chart transitions.
- Destination-specific loading skeletons.
- Interactive learning feedback.
- All previous Phase 14.5 animations preserved.

### Module 10

- Actual unified semantic representation and bounded advanced program understanding.
- Source-linked hypotheses with explicit provenance, uncertainty and limitations.
- Implemented and evaluated reusable candidate mechanisms and constraint-based reasoning within a declared domain.
- Existing deterministic fallback and explicit approval preserved.

### Module 11

- Reproducible model and training-data audit, leakage controls and versioned experiments.
- Like-for-like deterministic, ML and hybrid comparisons and component ablations.
- Predeclared promotion gate enforced; retain current default if evidence is insufficient.

### Module 12

- Frozen independent evaluation protocol, documented defects from unrelated projects where feasible, controls and separated cohorts.
- Held-out evaluation with raw counts, failures, uncertainty and provenance.
- Independent human adaptation review and developer usability testing completed if available; otherwise explicitly pending, not fabricated.

### Module 13

- Opt-in workspace recovery, production security audit, reliability and performance checks.
- Deployment-ready configuration, rollback instructions and actual preview/hosted verification if authorized and available.
- Versioned release candidate materials and clear public-release gates.

In addition:

- Existing compiler functionality remains intact.
- Existing intention engine remains functional.
- Existing evaluation provenance is preserved.
- All applicable security boundaries are preserved.
- All applicable tests pass.
- Actual visual evidence is supplied.
- Performance is measured.
- Accessibility is verified.
- One coherent Phase 15 PR is created.

---

# 24. FINAL PULL REQUEST

Create one new pull request titled:

Phase 15 — Unified Program Intelligence, Developer Experience & v1.0 Readiness

Target the current default branch.

Include:

1. Executive implementation summary.
2. All thirteen module summaries.
3. Backend architecture changes.
4. Frontend architecture changes.
5. Five current actual screenshots.
6. Light and Dark theme comparisons.
7. Execution visualizer screenshots.
8. Intention-evidence graph screenshots.
9. Advanced Research Lab screenshots.
10. Intelligent editor screenshots.
11. Repair timeline screenshots.
12. Interactive learning screenshots.
13. Research dashboard screenshots.
14. Actual animation recording links.
15. Research export examples.
16. Performance measurements.
17. Test results.
18. GitHub CI status.
19. Security review.
20. Known limitations.
21. Feature acceptance matrix.
22. Unified engine architecture and candidate-generation results.
23. ML/data audit, frozen experiments, ablations, promotion decision and artifact provenance.
24. Independent evaluation protocol, exact and behavioral metrics, code-only versus guided results, correct controls, failures and limitations.
25. Deployment configuration, authorized hosted verification (or explicit blocker), security/dependency results and rollback plan.
26. v1.0 release candidate readiness, human-review gates and maintainer actions.
27. Final checkpoint ledger and the remaining unimplemented or unverified requirements.

Wait for the applicable GitHub workflows to complete while carrying out the development task, inspect actual failures, and correct genuine regressions.

Do not merge the PR automatically.

Do not delete the previous stable development history.

Do not declare completion if major requested features are merely placeholders.

The delivered product should be a complete, cohesive extension of the merged Phase 14.5 implementation.

The final goal is not simply a more animated website.

The goal is an interactive program-intelligence environment that combines compiler analysis, visual execution, intention evidence, repair review, research experimentation and practical learning.

Implement all thirteen modules, including every original requested subfeature and animation, with real backend support wherever required.

FINAL DELIVERY STATUS: report separately (1) implementation completeness, (2) regression/security status, (3) independent research outcome and engine promotion decision, (4) hosted deployment verification, and (5) v1.0 release readiness. Use COMPLETE, COMPLETE WITH LIMITATIONS, or INCOMPLETE for implementation, with per-requirement evidence. A successful frontend build, a passing CI suite, or a negative ML result alone does not establish every gate. Do not automatically merge, publish or deploy to production. Do not promise that general intention inference is solved. The maintainer makes the release decision.
