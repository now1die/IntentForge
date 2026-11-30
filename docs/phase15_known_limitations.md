# Known Phase 15 limits

- Execution requires the restricted Mini-C subset and a direct local Linux worker. Full C stays analysis-only. Exact CFG mapping is statement-level. Some expression events provide only a source range. Truncated traces preserve the verified outcome separately.
- Research graphs and reports are bounded. Array dependencies conservatively merge cells. Loop collapse summarizes a connected loop region. Reports may omit information and flag a partial analysis.
- Experimental two-site arithmetic supports a narrow integer domain. Evidence on supplied examples does not establish general correctness. The small authored training set yields no meaningful calibration, and neither the two external injected cases nor the two documented pilot cases show guided or code-only improvement.
- Two documented defects from different projects have a reproducible pilot. The preregistered cohort size, external adaptation adjudication and developer usability sessions remain pending.
- Local production preview and private worker evidence are distinct. Hosted verification and a rollback drill require maintainer authorization and provider access.
