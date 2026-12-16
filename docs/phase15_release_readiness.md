# Proposed IntentForge 1.0.0-rc.1

The proposed version denotes the first integrated compiler, Intention, Research and Learn release candidate. It preserves the supported Mini-C and Full C boundaries and the shipped deterministic engine. Phase 15 merged at `5ee7bc2`. The proposed public research preview still requires maintainer and hosting approval.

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
- [x] Complete the three preregistered 20-pair documented-defect and clean-control cohorts.
- [ ] Gather sufficient independent labels and score coverage for any calibration claim. Calibration remains unfinished research.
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

## Historical local release verification

At `07d7b3d` a fresh TypeScript/Vite production build and all seven direct routes passed the analysis-only smoke. The test also confirmed guided compiler evidence and disabled public execution. The full private-worker Python suite passed 930 tests after the bounded helper-call extension. The entry, landing and deferred particle scripts total 73.11 kB gzip against the tracked 83.6 kB budget. The separate workbench is 75.48 kB gzip. Vite retains its size warning for the lazy editor. No provider preview or rollback was exercised. [Acceptance matrix](phase15_acceptance.md) · [Distribution inventory](../audit/phase15/verification/dependency-licenses.json)


## Post-merge research preview handoff

The Phase 15 acceptance matrix records **102 of 123 implemented and verified**. Nineteen rows are partially supported, one is implemented with verification incomplete, and one is blocked. Release stabilization does not complete the outstanding research, coverage, or human-review tasks. [Acceptance matrix](phase15_acceptance.md) · [Continuation backlog](phase15_next_tasks.md)

Use Python 3.12 and Node 24 from the repository root. Start FastAPI with execution and Ollama disabled:

```sh
python -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
INTENTFORGE_VM_GATEWAY=disabled OLLAMA_ENABLED=false \
  python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

In another terminal, build and serve the website:

```sh
npm --prefix frontend ci
npm --prefix frontend run build
npm --prefix frontend run preview
```

Open <http://127.0.0.1:4173>. In Codespaces, forward port 4173 privately. The separate development entry uses port 5173. The cloud Codespaces session and actual forwarded HTTPS endpoint still need a live check. [Codespaces setup](phase11_5_codespaces_setup.md)

Run the release smoke from a third terminal:

```sh
. .venv/bin/activate
python -m scripts.doctor --frontend-port 4173 --backend-port 8000
python -m scripts.phase15_smoke http://127.0.0.1:4173
```

The merged tree passed clean Python and npm installs, TypeScript and Vite build, the startup doctor, seven direct routes, five production-preview Chromium scenarios and the locally mounted Vercel API capability check. The local development server also passed the startup doctor. Both ports accepted the configured Codespaces host and reached the API bridge in local HTTP checks. Two additional Chromium scenarios verified the isolated worker, explicit approval, and source history. The application dependency audit reported zero known issues in the installed production npm tree. The build retains the existing size warning for the separately loaded editor chunk.

At the post-merge check, Python and Clang Actions passed. Frontend, benchmark and isolated-worker Actions were still running. Use the checked-in `vercel.json` and the authorized preview procedure for hosted verification. [Merged CI checks](https://github.com/now1die/IntentForge/commit/5ee7bc23a2345fe09545014b2af2af5ce4c577d5/checks) The local analysis-only preview is usable. Public hosting remains pending an approved target, measured provider limits, a hosted smoke and rollback check, and the root distribution license decision. The external reviewer and manual accessibility requirements remain open. [Deployment and rollback](phase15_deployment_and_rollback.md)
