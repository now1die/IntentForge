# Phase 15 evaluation protocol

This protocol is registered against merged default revision `efdd44952a54ccb5bfcaf7942100d0aea76d1c83`, before Phase 15 inference changes. Shipped profile 13 remains the default until an independent holdout passes the promotion gate.

## Research question

Can a bounded experiment improve top-ranked behavioral recovery on unseen, documented Mini-C-compatible defects with the same supplied evidence, while preserving existing behavior, control precision and explicit review? Evaluate code-only, typed examples and explicit contracts separately. An input probe without an authored expected result can distinguish candidates but cannot confirm intent.

## Cohorts and isolation

- Preserve the existing Phase 13 frozen static and worker replays. These are historical regressions.
- Recruit an externally sourced final cohort across unrelated repositories and distinct defect families. Record every considered upstream revision, license, issue or patch, adaptation decision, and exclusion. Target at least 20 eligible defects across at least three projects and four defect families. Record unmet targets and disable promotion if the final defect cohort misses them.
- Maintain separate manifests for development, selection and final evaluation with pinned source and fixture digests. Group by upstream repository, program family and normalized AST structure. Use exact hashes first and inspect structural matches before assigning groups. Keep sibling variants in their parent partition. A case exposed to candidate development or debugging moves to diagnostic replay, including its relatives.
- Keep authored controls, ambiguity cases, partial specifications and prior unresolved cases as distinct cohorts. Require at least 20 clean controls to consider promotion. Structural transformations diagnose robustness and do not increase the independent denominator.
- A feasible adaptation preserves the original defect and repair on declared inputs. Check pinned buggy and fixed upstream implementations against their respective adaptations. Exclude incompatible language features, missing permission or provenance, ambiguous oracles, or semantic drift; report the reason. Two independently derived expected-result paths and an auditable fixture record are required for a final case. Record human adjudication separately if available.
- Store only supplied cases with generator inputs. Run held-out cases after candidate generation. Preserve initial frozen results and log every exclusion; do not select or reconfigure on them. Every final group remains disjoint from development and selection. The final run records source, corpus and configuration digests, software versions and seeds.

## Measurement and promotion

Compare profiles on identical evidence and vectors. For rankers share the candidate list, separately measuring generator recall. Primary metric is paired top-1 held-out behavioral recovery for guided eligible defects. Report candidate/compiler validity, any and top-k supplied and held-out pass, exact recovery, measured confirmation and false alerts, abstention and coverage, unsupported, timeout and mismatch outcomes. Runtime-unavailable cases are separately reported and have no observed label. Include raw counts and denominators, paired discordances, per-family counts and Wilson 95% intervals when meaningful. Separate timing and resource measurements from deterministic report hashes.

Promotion requires at least a 10-percentage-point absolute improvement in the primary metric and a two-sided exact paired test at p < 0.05, zero additional flagged clean controls, zero historical supported regressions, unchanged source binding and explicit review, and median/p95 latency within 1.25×/1.5× of shipped on the same machine and cases. The gates apply jointly. Insufficient cases or evidence retain the shipped default. Calibration requires at least 100 independently labeled comparable selection examples across at least five groups and adequate coverage across the score range; otherwise describe uncertainty qualitatively. Freeze the experimental profile and command line in a separate checkpoint before any final outcomes are run.

## Bounded v4 independent freeze

The bounded v4 configuration and deterministic order were pinned at `d218019` before evaluating a separate fresh cohort. The same shipped comparator, evidence partitions and registered promotion thresholds apply. Previously exposed v2, v3 and external selection programs are excluded. Unsupported, abstained and negative cases remain in the cohort. [Freeze manifest](../benchmarks/phase15_data/bounded-v4-freeze.json)
