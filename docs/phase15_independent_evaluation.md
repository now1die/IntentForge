# Phase 15 external diagnostic replay

The candidate, model and decision policy were frozen before replay. Two pinned QuixBugs defects were adapted within explicit input domains. The benchmark authors injected these mutations, so this is an external diagnostic cohort from one project. It is separate from the required cohort of documented defects from unrelated projects. See the manifest for screened projects, exclusions, pinned archive hashes, license and adaptation limits.

The evaluator compares the pinned Python functions, two independently implemented expectations (`math.gcd` and exhaustive slice sums), and both Mini-C adaptations on every supplied and held-out input. With positive divisors the faulty recursive case reaches a recursion limit in both environments. Correct controls are the two matched reference programs. Control families correlate with the faults.

| Cohort | Evidence | Shipped profile 13 | Experimental baseline, single, existing ranker, logistic and hybrid |
| --- | --- | --- | --- |
| External injected faults | Supplied examples | 0/2 top-ranked held-out, 0/2 exact | 0/2 top-ranked held-out, 0/2 exact for each |
| External injected faults | Code only | 0/2 top-ranked held-out, 0/2 exact | 0/2 top-ranked held-out, 0/2 exact for each |
| Correct controls | Supplied examples | 0/2 false alerts | 0/2 false alerts for each |
| Correct controls | Code only | 0/2 false alerts | 0/2 false alerts for each |

Both fault families abstained in the finite arithmetic experiment. Recursion and variable accumulation are outside its projection domain. No ranking method had an emitted candidate to reorder in this diagnostic cohort. The report therefore does not establish any relative ranking advantage. The 0/2 Wilson 95% interval is approximately 0–66%. Explicit-contract replay is reported separately for the documented pilot below.

Reproduce with `python -m benchmarks.phase15_evaluate --check`. This replay uses the trusted offline Mini-C oracle for authored benchmark fixtures. Normal browser execution still goes through the private worker. Independent adaptation adjudication and developer usability remain pending.


## Documented-defect pilot

An additional pilot evaluates two actual upstream fixes from unrelated projects. The [manifest](../benchmarks/phase15_data/documented-v1.json) pins dateutil's leap-year ordinal boundary and more-itertools' reversed numeric range. The evaluator loads the pinned upstream class excerpts, checks each adapter against both upstream versions over supplied and hidden inputs, and cross-checks the fixed result with independent calendar and sequence projections. Controls are paired references from the same families.

| Evidence | Shipped profile 13 | Experimental ranker variants | Control suggestions |
| --- | --- | --- | --- |
| Supplied examples | 0/2 top-ranked held-out behavior, 0/2 exact | 0/2 top-ranked held-out behavior, 0/2 exact for each | 0/2 for every profile |
| Code only | 0/2 top-ranked held-out behavior, 0/2 exact | 0/2 top-ranked held-out behavior, 0/2 exact for each | 0/2 for every profile |
| Explicit contract, dateutil only | 1/1 top-ranked behavior, 0/1 exact | Explicit contracts outside the experimental profile | 1/1 static suggestions on the paired shipped control |

The explicit suggestion returned the authored ordinal directly. It also appeared for the reference control, which already met the contract. That counts as a static control suggestion and does not mean the original was confirmed faulty. The dateutil held-out set checks nearby behavior and excludes the supplied trigger. Candidate recovery in guided and explicit modes requires both supplied and held-out agreement. Reproduce with `python -m benchmarks.phase15_documented --check`.

The sample does not meet the registered documented-defect and control thresholds. Profile 13 remains the default. The result establishes neither a general recovery advantage nor calibrated rank confidence.
