# Proposed IntentForge 1.0.0-rc.1

The proposed version denotes the first integrated compiler, Intention, Research and Learn release candidate. It preserves the supported Mini-C and Full C boundaries and the shipped deterministic engine. The release proposal is pending maintainer review.

## Changelog

- Record private Mini-C execution and inspect earlier frames, arrays, variables, source and CFG together.
- Explore program evidence, compiler-bound symbol references, proposed repairs, session history and opt-in recovery.
- Add Light, Dark and System appearance and eight interactive Learn exercises.
- Compare frozen benchmark cohorts and export scoped reports and graphs.
- Add opt-in checked semantic repair experiments, a bounded countdown solver, an authored ranking comparison and pinned diagnostic replays. The default profile remains 13.

## Release gates

- [x] Define supported domains, API contracts, rollback procedure and user-facing limits.
- [x] Keep public and Full C execution disabled.
- [ ] Review all acceptance rows and approve the proposed release candidate.
- [ ] Verify an authorized analysis-only hosted preview, provider limits and rollback.
- [ ] Arrange independent usability and external adaptation review and record actual observations.
- [ ] Complete the preregistered documented-defect and clean-control cohorts and report calibrated ranking evidence.
- [ ] Approve release publication separately from merging.

## Developer usability protocol

Recruit consenting first-time developers. Ask each to open a code example, find a compiler diagnostic, express an expected result, inspect one mismatch or abstention, review a candidate and explain what was verified. Record task completion, observed confusion and optional feedback. Collect no personal source, credentials or identifiers beyond the minimum needed for consent. Use an authored exercise and separate the private-worker and public analysis-only settings. Participants and measured results are pending.

The maintainer needs to arrange independent adaptation and developer sessions, give each reviewer the pinned revision and record their actual outcomes. The packet provides reproducible commands, task wording and a minimal observation format. [Independent review packet](phase15_independent_review_packet.md)

## Maintainer handoff

- Select independent adaptation reviewers and consenting first-time developers. Record the exact commit, any prior fixture exposure, and observed results in the existing packet. [Independent review packet](phase15_independent_review_packet.md)
- On physical touch hardware, check graph pan and pinch, candidate switching, playback scrubbing, rotation, and returning from the background in both themes. Record the device, browser, viewport, observed focus or animation behavior and any failures.
- With an actual screen reader, complete the keyboard flow from a compiler diagnostic to Research evidence and from repair review to the explicit approval prompt. Record the announcements, focus transitions, and any control without a usable name.
- Approve the root distribution license and review third-party notices for the exact release candidate. [Dependency inventory](../audit/phase15/verification/dependency-licenses.json)
- Verify the privately forwarded Codespaces preview if used. Authorize the provider and analysis-only target, then check provider limits, the built routes and the public execution boundary. Exercise the rollback after separate authorization. [Codespaces setup](phase11_5_codespaces_setup.md) · [Deployment and rollback](phase15_deployment_and_rollback.md)
- Review the original acceptance matrix and research decisions before approving the proposed `1.0.0-rc.1`. Release publication requires separate approval.

## Accessibility evidence

Run the automated check with axe-core 4.14.1 and local production previews of the merged baseline and the candidate.

```sh
node frontend/scripts/audit-phase15-accessibility.mjs /path/to/axe.min.js http://127.0.0.1:4173 http://127.0.0.1:4174 /tmp/phase15-accessibility.json
```

The report covers the five primary routes, populated graph and dashboard views, interactive exercises and mobile Intention in both themes. All 20 Phase 15 samples returned zero automated WCAG 2.0 and 2.1 A/AA violations after the fixes. The report retains items for manual review. Screen-reader and touch verification remain separate release tasks. [Chromium results](../audit/phase15/verification/accessibility.json)

The follow-up covers the populated SymPy failure and collapsed call argument views at 1440, 768 and 390 px, in Light and Dark. It reproduced page overflow and a scroll area that could not receive keyboard focus on mobile, and insufficient contrast on the dark relationship card. After the fixes, all 12 samples fit their viewports and returned zero automated violations. Run the same script with `-` for the baseline argument and `--research-follow-through` as its last argument. [Follow-up scan](../audit/phase15/verification/research-follow-through-accessibility.json)

The scoped Dataflow follow-up exercised a populated reaching-definitions table with a collapsed dependency component, at the same three widths in both themes. The initial automated check exposed a truncated visible component label that disagreed with its accessible name. The updated label passed all six automated checks with no page overflow. The report retains contrast cases for manual review. Reproduce with `--scoped-dataflow` as the script's last argument. [Scoped Dataflow scan](../audit/phase15/verification/scoped-dataflow-accessibility.json)

The Narwhals dashboard's populated abstention view passed the same automated rules at 1440, 768 and 390 px in Light and Dark. Its table stayed within the page and retained horizontal scrolling. Desktop captures show the populated panel in both themes. The automated contrast checks leave manual items unresolved. [Viewport results](../audit/phase15/verification/narwhals-dashboard-accessibility.json) · [Light](../audit/phase15/screenshots/research/narwhals-dashboard-light.jpg) · [Dark](../audit/phase15/screenshots/research/narwhals-dashboard-dark.jpg)

## Current local release verification

At `07d7b3d` a fresh TypeScript/Vite production build and all seven direct routes passed the analysis-only smoke. The test also confirmed guided compiler evidence and disabled public execution. The full private-worker Python suite passed 930 tests after the bounded helper-call extension. The entry, landing and deferred particle scripts total 73.11 kB gzip against the tracked 83.6 kB budget. The separate workbench is 75.48 kB gzip. Vite retains its size warning for the lazy editor. No provider preview or rollback was exercised. [Acceptance matrix](phase15_acceptance.md) · [Distribution inventory](../audit/phase15/verification/dependency-licenses.json)
