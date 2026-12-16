# Phase 15 model and data card

The packaged syntax classifier uses 2,400 generated correction records and a separate 640-record synthetic scenario file. The original label and correction are carried as supervision fields. These historical synthetic counts do not provide an independent product accuracy estimate. Historical intention rankers are separately versioned. Their training recipes and previous duplicate controls are under `benchmarks/phase2_data.py`, `benchmarks/phase25_data.py`, `benchmarks/ml_v3_data.py`, `benchmarks/ml_v3_audit.py` and `benchmarks/phase35_data.py`. Stored models remain constrained to the repository trust manifest.

The Phase 15 model uses four authored development structures and two disjoint selection structures, with structural overlap checked before fitting. Development yielded six candidates and four exact positive labels. `benchmarks/reports/phase15-training-v1.json` contains data provenance, source and references, examples, counts, seed 15, library versions and raw model coefficients. Reproduce with `python -m benchmarks.phase15_training`. The report SHA-256 is `60c1f0fecd0bb481509e85d29cb88d394a1141d274df7c223fdbbf5f307d248c`.

The six modeled features are edit site count, token cost, direct helper count, operation edit count, literal edit count and count of available supplied examples. Expected labels and hidden inputs never enter the feature vector. Exact references define training labels. Rank margins are not calibrated probabilities. The small, authored corpus is suitable for exercising the evaluation pipeline, with insufficient evidence for calibration or promotion. Availability of optional Ollama is a separate gate.

## Semantic v2 authored development and selection

The v2 fixtures contain 22 authored programs across separate development and selection groups, with paired correct controls and distinct supplied and held-out vectors. The fixture module records the exact source, mutation target, group, partition and vectors. Its hash is included in the report. The runner rejects structural overlap between partitions. This corpus is project-authored diagnostic material. Earlier documented pilots retain separate files and results.

The v2 logistic ranker fits 22 candidate rows with 18 positives on development only. Labels require supplied and held-out behavior on the authored reference vectors. Inference features contain edit cost, changed-site count, example count, reachable helper count, touched function count, edit category and lexical-binding count. Labels and held-out outcomes are absent from inference features. The semantic order, logistic order and cost-first hybrid share one candidate pool. Pair-disabled semantic generation, archived arithmetic and shipped profile 13 use separate pools.

In selection, 7 of the 8 mutation rows differ from the reference on the supplied or held-out vectors. On those seven rows, v2 produced a held-out-compatible candidate for 4/7. Each v2 ranking placed a compatible candidate first for 3/7. Shipped 13 and arithmetic v1 recovered 3/7 at rank one. The logistic fit demonstrated no top-ranked gain on this selection set. The behaviorally equivalent mutation belongs with matching controls when scoring false alerts. Calibration and promotion remain pending for the registered independent cohorts.

Reproduce with `python -m benchmarks.phase15_semantic_evaluate --check`. The optional `--latency` flag emits separate environment-sensitive timing observations. The dashboard lists this dataset separately from archived diagnostics, documented pilot and historical replays.

## Archived classifier audit

The classifier uses a sparse dictionary vectorizer and class-weighted logistic regression over compiler-derived context features. Its labels are correction categories, not programmer intent. The two archived generators yield 2,400 syntax records across 21 labels with 100 or 200 records per label, plus 640 adversarial scenarios across four further labels of 160 each. The reconstructed training split uses seed 42 and stratified 80/20 row selection. Of the 608 held-out rows, 588 share a normalized broken template with training, all 608 share a corrected template, and zero repeat an exact broken source. A deterministic pattern feature equalled the label in all 1,956 rows where that feature fired. The audit reconstructs current stored rows and code, leaving the exact archived fitting environment and any unrecorded source lineage unknown. The four intention rankers retain their separate training reports, source generators and gates. All five packaged model digests matched the trust manifest. [Reconstruction](../benchmarks/audit_training.py) · [Classifier recipe](../ai/error_predictor.py) · [Artifact hashes](../models/trusted_artifacts.json)

## Contractual v3 authored development and selection

The project-authored manifest contains 18 groups, 10 development and eight selection. Each group records its actual original and corrected source, mutation and disjoint supplied and held-out vectors. Corrected variants serve as matched controls. The runner rejects exact and normalized AST overlap across splits, also checking the exposed v2 authored groups. The initial shape check removed an accidental cross-split match before model fitting. Related authored sources remain in the same partition. This corpus has no independently sourced cases. [Fixtures](../benchmarks/phase15_contractual_data.py)

Training fit 29 candidates, 12 with both supplied and held-out agreement. Inference uses source edit cost and category, lexical evidence, reachability structure, outgoing edges, reaching definitions, supported initialization and call summaries. Hidden expectations and reference patches stay in the evaluation path. The two logistic fits, shallow tree, hybrid, frozen v2 logistic margin and deterministic order share the same v3 candidate pools. The single-site, semantic v2 and shipped comparisons generate their own pools.

| Authored selection, seven divergent mutants | Any compatible candidate | Top-ranked behavioral | Top-ranked exact |
| --- | ---: | ---: | ---: |
| Contractual v3 deterministic | 6/7 | 5/7 | 5/7 |
| Shallow tree on v3 pool | 6/7 | 5/7 | 5/7 |
| Each logistic and hybrid order on v3 pool | 6/7 | 4/7 | 4/7 |
| Contractual v3 single-site | 6/7 | 5/7 | 5/7 |
| Semantic v2 | 1/7 | 1/7 | 1/7 |
| Shipped profile 13 | 3/7 | 3/7 | 3/7 |

None of the profiles surfaced a candidate on the nine guided matching controls. One v3 selection program was outside the allowed structure, and one emitted candidates whose first result passed the supplied tests but failed a held-out check. All guided models expose raw counts and abstentions. Code-only produced no accepted v3 candidates. No learned ordering improved on deterministic v3. There are no qualifying independent selection labels for calibration. Reproduce with `python -m benchmarks.phase15_contractual_evaluate --check`. [Frozen report](../benchmarks/reports/phase15-contractual-development-v3.json) · [Research screenshot](../audit/phase15/screenshots/research/contractual-v3-selection.jpg)

The new paired summary is derived from previously exposed report rows. Those rows remain excluded from fresh calibration and from promotion evidence for new profiles. The registered threshold remains at least 100 independently labelled comparable selection examples across at least five groups with adequate score-range coverage. Qualitative uncertainty and deterministic ranking remain in place. [Paired counts](../benchmarks/reports/phase15-paired-review.json)

## Bounded v4 authored ranking follow-up

The separate v4 experiment extracts candidate-level lexical binding counts, shared bindings across edits and explicit contract provenance from the same source-bound candidate pools used by the deterministic baseline. It fits on 30 authored development candidates, of which 13 passed the original supplied and held-out checks. It scores the pre-existing grouped authored selection set without supplying selection labels as features.

Candidate recall was 6/7 for the shared selection pool, with 0/9 guided control alerts. Deterministic, lexical logistic, shallow tree and hybrid ordering each reached 5/7 at rank one. Logistic ordering using CFG features reached 4/7. Deterministic ordering remains the default within v4. No independent evidence or calibration was gained. After the while-loop extension, the same frozen authored selection and training results reproduced. The versioned replay captures the three relevant engine source digests. Reproduce with `python -m benchmarks.phase15_bounded_ranking --check`. [Current report](../benchmarks/reports/phase15-bounded-authored-ranking-v2.json) · [Initial report](../benchmarks/reports/phase15-bounded-authored-ranking-v1.json)

## External selection seed

The Apache Commons Lang range endpoint defect and matched control were pinned at `41d9586` for selection only. Exact native Java revisions matched both Mini-C adapters on 66 ordered input pairs. V4 generated one top candidate on the defect. Its proposed source exactly matched the reference and passed separate labelled vectors. The matched control produced no candidates. This is one positive top-candidate label from one group. It cannot estimate calibration, learned ranking quality or independent final recovery. Neither reported ranker has been fitted on it. The repository, family and structural exclusion also keep this seed out of future fresh evaluation. [Pinned manifest](../benchmarks/phase15_data/external-selection-commons-lang-range.json) · [Selection replay](../benchmarks/reports/phase15-external-selection-v1.json)

This product includes software developed by the Apache Software Foundation (http://www.apache.org/).

## Ethiocal external selection group

The Ethiocal New Year conversion defect was pinned at `ad8d305` for selection only. Both native Go revisions matched their respective Mini-C adaptations on 20 years surrounding Gregorian 2100. The fixed revision also agreed with an independent year-length calculation. The changes cover a duplicated leap-day adjustment and the calendar used for the century correction. The eight bounded V4 suggestions all passed the supplied examples and failed held-out checks. The first suggestion adds a negative top-candidate label, and the matched control produced no suggestions. Two groups and two top-candidate labels remain below the independent calibration gate. Learned weights and deterministic ordering are unchanged. [Manifest](../benchmarks/phase15_data/external-selection-ethiocal-new-year.json) · [Replay](../benchmarks/reports/phase15-external-selection-ethiocal-v1.json)

## OpenImageIO external selection group

The OpenImageIO scalar floor correction was pinned at `a0f2c0b` for selection only. The two native C++ helpers and Mini-C adapters agreed on all 49 signed half-unit inputs. The fixed helper also agreed with exact integer floor division. Bounded V4 abstained on the guided defect and the clean control. This adds a third provenance group and a generator failure. The selection pool still contains two top-candidate labels, and deterministic ordering and qualitative uncertainty remain in place. [Upstream fix](https://github.com/AcademySoftwareFoundation/OpenImageIO/pull/1766) · [Manifest](../benchmarks/phase15_data/external-selection-openimageio-negative-floor.json) · [Replay](../benchmarks/reports/phase15-external-selection-openimageio-v1.json)

The Click ETA correction matched native and Mini-C behavior over 258 inputs. Its top candidate passed held-out checks. The PsychoPy TrialHandler2 correction matched 120 inputs. All four generated candidates passed supplied examples, two passed the holdout, and the top candidate failed the holdout. The matched controls emitted no candidates. Five independent groups now provide four top-candidate labels. The 100-label and score-coverage gates remain open. [Click selection](../benchmarks/reports/phase15-external-selection-click-eta-rounding-v1.json) · [PsychoPy selection](../benchmarks/reports/phase15-external-selection-psychopy-earlier-trial-v1.json)

The independent ranking comparison trained only on 30 labelled authored candidates. It reproduced each external candidate identity before applying the authored-trained rankers to the same archived pools. Both logistic variants recovered 3/5 externally sourced defects at rank one. The deterministic, tree and hybrid orders each recovered 2/5. All five orders recovered three defects in their top three and produced zero control alerts. PsychoPy accounts for the difference. This small selection result leaves deterministic ranking in place. [Reproducible external ranking](../benchmarks/reports/phase15-external-selection-ranking-v1.json)

The etxt follow-up adds a sixth external selection group. Native and Mini-C runs agreed on the two bounds faults and the other eight returned alignments per revision. The frozen V4 generator abstained, so qualifying top-candidate labels remain at four. On the expanded shared pools, lexical and CFG logistic recovered 3/6. Deterministic, shallow tree and hybrid recovered 2/6. All approaches had recall 3/6 and zero control alerts. Retain qualitative uncertainty and deterministic ranking. [Expanded same-pool report](../benchmarks/reports/phase15-external-selection-ranking-etxt.json)

## Five additional independent selection groups

The fixtures were pinned at `3627aab` before candidate generation. Both historical revisions and their Mini-C adaptations agreed on 15,330 bounded inputs per revision. Each case has a separate supplied and held-out partition with an observed upstream mismatch in each. The five repositories and repair families are distinct from the registered development and final partitions. [Fixtures and manifest links](../benchmarks/reports/phase15-external-selection-ranking-v2.json)

| Selection group | Inputs per revision | Candidates | Held-out passing |
|---|---:|---:|---:|
| ts-proto canonical timestamp | 5,001 | 0 | 0 |
| Babel fractional-second formatting | 10,000 | 0 | 0 |
| more-itertools empty-window replacement | 49 | 2 | 2 |
| Vega zero-radius arc | 80 | 0 | 0 |
| Big.js explicit round-down mode | 200 | 0 | 0 |

The like-for-like comparison used the same frozen V4 pool for each ranker and fitted models only on authorized authored training candidates. In the five new groups, every order recovered 1/5 at rank one and rank three. Four generators returned an empty pool. The two distinct more-itertools candidates passed supplied and held-out checks, and the isolated worker confirmed both holdout verdicts. Neither candidate exactly matched the reference. There were no new negative qualifying labels or control alerts. Historical supplied-only failures remain visible.

Across all eleven groups, candidate recall was 4/11. The lexical and CFG logistic orders each recovered 4/11 at rank one. Deterministic, tree and hybrid recovered 3/11. Every order reached 4/11 at rank three, with one exact top-ranked recovery and no alerts across eleven controls. The sole rank-one disagreement was the previously measured PsychoPy selection case. Its two-sided exact paired p-value is 1. There are now six qualifying candidate labels, including the four previously counted top-candidate labels. The 100-label and score-range gates remain open. Keep qualitative uncertainty and deterministic ranking. [Selection comparison and uncertainty](../benchmarks/reports/phase15-external-selection-ranking-v2.json)

Reproduce the native and label replay with `python -m benchmarks.phase15_math_selection_batch --check` and the ranking with `python -m benchmarks.phase15_external_ranking --expanded --check`.
