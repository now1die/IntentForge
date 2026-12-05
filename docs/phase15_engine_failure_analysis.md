# Exposed failure analysis

This checkpoint uses the existing Phase 15 diagnostic, pilot and extension reports. The cases are exposed to Phase 15 development and are ineligible for a subsequent experiment's independent cohort. The extra v2 diagnostic replay was run locally with the original guided examples and the frozen selector.

| Exposed case | Observation | Failure classification and limit |
| --- | --- | --- |
| QuixBugs recursive GCD | The trusted runtime reached its resource limit on the buggy source. Semantic v2 reported unsupported structure with zero trials. | Unsupported recursive semantic representation. Same-callee calls with remainder-based descent are outside v2's admitted direct scalar countdown. This is a generator admission failure. |
| QuixBugs maximum prefix | The trusted runtime showed a mismatch. Semantic v2 returned analysis limited, 34 trials and zero candidates. | The run reached a projection work limit while exploring candidates. The reference also contains a state update absent from the one- or two-site local substitutions; this run cannot isolate the effect of each limit. |
| dateutil leap-ordinal boundary | The guided pilot had no candidates. V2 tested one edit and emitted none. An explicit ordinal expression had behaviorally compatible output under shipped 13, which also emitted on the clean control. | Missing compound condition synthesis under the supplied examples. Explicit contract information changes the question. The clean control prevents a precision claim. |
| more-itertools reverse range | V2 tested 13 proposals with zero compatible candidates. The checked reference changes both the loop initialization and guard. | Missing coordinated repair for a signed stride and its logical range. The observed result rules out a pure ordering failure. |
| SymPy cache growth | Both native and adapted sources agree on all 84 declared pairs. V2 rejected the structure before trying edits. | Unsupported semantic representation for nested state-driven while loops with mutable indexed bounds. |
| Boltons bit-width boundary | Native and adapted sources agree on all 483 declared pairs. V2 proposed seven hypotheses and emitted no compatible candidate. | Missing returned Boolean comparison synthesis. The earlier generic comparison sites cover branches and loop guards. No learned ordering had a candidate to rescue. |
| Historical Phase 13 external defects | The historical report retains its original 2/5 guided behavioral and 1/5 exact result. Some controls and unsupported cases have distinct source domains. | A single failure label for all remaining historical cases would require an individual replay. The frozen reports retain the observed outcomes. |

There was no observed ranking failure in these six named guided cases because no compatible candidate reached ordering. Compiler-validated proposals and finite observations answer different questions. Code-only behavior remains tentative when the supplied source does not settle the intended result.

[Diagnostic report](../benchmarks/reports/phase15-external-diagnostic-v1.json) · [Pilot report](../benchmarks/reports/phase15-documented-pilot-v1.json) · [Independent reports](phase15_independent_evaluation.md)
