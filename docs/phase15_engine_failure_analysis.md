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

## Quotient and remainder selection diagnostics

The four exposed selection defects stay diagnostic. Their supplied and held-out vectors were replayed unchanged. All four have supported scalar signatures and checked projections. The frozen generator had no compatible edits on two and exhausted its trial budget on two.

| Exposed case | Frozen result | Coverage gap in the previous development search | Development quotient result |
|---|---|---|---|
| ts-proto timestamp | 2 trials, empty pool | Arithmetic edits lacked a coordinated adjustment of the quotient and remainder from the same reaching operands. | A guarded normalization candidate passed the holdout. |
| Babel fractional seconds | 0 trials, empty pool | The nested numerator bias was outside the synthesis grammar for a truncated quotient. | The pool contained a holdout-passing bias edit. |
| Vega degenerate arc | 64 trials, trial cap | The previous development search tried eight edits. Its mixed-outcome guard alternatives supplied no new constant result on the consistently wrong exit. | The pool stayed empty. |
| Big.js round-down | 64 trials, seed and trial caps | Development stopped at eight supplied-compatible candidates. All failed the holdout. The desired change preserves an explicit zero-valued mode across a conditional reassignment. | The pool still lacked a holdout-passing repair. |

The opt-in synthesis follows definitely initialized returns, single reaching scalar declarations and pairs with unchanged lexical operands. It checks common floor and ceiling policies using a remainder guard. An inferred numerator bias moves towards zero within a feasible interval, preserving the original addition's defined range. Signed quotient/remainder normalization handles either divisor sign. The shared two-edit cap, compiler admission, checked projection, source binding and explicit review apply. Supplied agreement may leave multiple candidates and separating probes. [Diagnostic replay](../benchmarks/reports/phase15-quotient-development-v1.json)

Four new authored defects and their controls were evaluated with separate holdouts. Recall rose from 2/4 to 4/4 and top-ranked recovery from 1/4 to 4/4. Separately, the pinned AliceVision mask-grid case reproduced the native horizontal sample counts on 704 inputs per revision. Its pool rose from empty to a holdout-passing top candidate, with no exact source match. Across the five new defects, empty pools fell from two to zero and there were zero alerts on five correct controls. The isolated worker reproduced the top candidates and controls on all 32 held-out inputs. [Development replay](../benchmarks/reports/phase15-quotient-development-v1.json)

In 60 alternating calls per variant over the new defects and their controls, the baseline median and p95 were 4.203 and 94.147 ms. The quotient variant measured 4.886 and 125.997 ms. The higher tail and single independent development case leave broad generalization and promotion open. Reproduce with `python -m benchmarks.phase15_quotient_development --check` and measure locally with `--latency`. [Latency samples](../audit/phase15/performance/quotient-development-v1.json)
