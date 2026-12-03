# Phase 15 continuation

The latest locally verified code commit is `c8d86398ac1dbd9def5a867cd013fd8f5ab53eb8`. Continue on [draft PR #29](https://github.com/now1die/IntentForge/pull/29), branch `phase-15-interactive-program-intelligence`, based on `phase-1-intention-benchmarking`. Confirm the current remote head before editing. The [original specification](phase15_master_spec.md) is archived verbatim. Use the [acceptance matrix](phase15_acceptance.md) and [progress ledger](phase15_progress.md) as the verification record.

## Batch A complete

The last checkpoint closed 7.11, 7.12, 10.7, 10.8 and 10.10. Earlier checkpoints verified the other Batch A requirements. Local browser runs covered keyboard commands in analysis-only and private-worker modes and all eight Learning categories.

## Batch B

Close 5.7 using the existing argument bindings, callee return dependencies and source spans. Test a callee that returns its first argument and a call whose return value is unused. Then close 8.2, 8.3, 8.5, 8.8 and 8.9 in `RepairTimeline.tsx`, `App.tsx` and `Intention.tsx`. Exercise approval and rejection, multiple requirement sets, recorded candidate outcomes, snapshot comparison or restoration, and clearing history. Preserve current-source approval and keep history in the tab.

## Outstanding rows after Batch A

The original 111 rows currently include 69 verified, 14 awaiting verification, 27 partial and one externally blocked. The additional 12 rows include two verified, three awaiting verification and seven partial. The rows below include the current batch as well as later work.

| Module | Outstanding IDs |
| --- | --- |
| 02 | 5.7 |
| 05 | 8.2, 8.3, 8.5, 8.8, 8.9 |
| 06 | 9.1, 9.4, 9.5, 9.7, 9.8 |
| 08 | 11.4, 11.7, 11.9, 11.10 |
| 09 | 12.1–12.11, 12.13, 12.14 |
| 10 | 12A.1, 12A.3–12A.5 |
| 11 | 12B.2, 12B.3 |
| 12 | 12C.2–12C.4 |
| 13 | 12D.1–12D.5 |
| Cross-cutting | §13–§17, §19–§23 |

Batch B covers cross-function value relationships and repair history. Batch C covers themes, dashboard and motion. Keep the ordered engine, ML, independent evaluation, production and integration batches scheduled after them. [Requirement-level closure evidence](phase15_closure_backlog.md)

Profile 13 remains the default. Frozen v2 has four eligible defect/control pairs and v3 has one. Keep exposed cases separate and archive every new candidate profile before evaluating unseen cases. Independent reviewer recruitment, distribution licensing, approved hosting access and release authorization remain external gates. [Independent review packet](phase15_independent_review_packet.md) · [Hosted preview procedure](phase15_deployment_and_rollback.md)
