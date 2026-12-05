# Known Phase 15 limits

- Execution requires the restricted Mini-C subset and a direct local Linux worker. Full C stays analysis-only. Exact CFG mapping is statement-level. Some expression events provide only a source range. Truncated traces preserve the verified outcome separately.
- Research graphs and reports are bounded. Array dependencies conservatively merge cells. Loop collapse summarizes a connected loop region. Reports may omit information and flag a partial analysis.
- Contractual v3 supports selected source expressions, bounded CFG projections and at most two source-local edits. The checked domain excludes general recursive proofs, broad invariants and transitive state synthesis. Unlabelled inputs show static predictions. Private comparisons require supplied expected outputs and preserve the review boundary.
- The v3 authored test measured 5/7 top-ranked recoveries, with no learned ranking gain and a slower measured tail than shipped. Its fresh cohort has one defect and one control, with 0/1 guided recovery. V2 and shipped 13 reached 1/4 on v2's four-case cohort. Independent evaluation, external adaptation adjudication, calibration and usability sessions remain open.
- Local production preview and private worker evidence are distinct. Hosted verification and a rollback drill require maintainer authorization and provider access.
