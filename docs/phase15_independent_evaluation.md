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

## Documented Guava extension

After the semantic configuration and authored ranking comparison were frozen at `6b7e46f`, this extension pinned the [Guava ASCII lookup fix](https://github.com/google/guava/commit/682a25ff8761619736b7ef594de596fc6328b226), its parent and Apache 2.0 archive at `9acfa63`. The adaptation retains the pre/post behavior across all 128 ASCII values. It maps the two letter ranges to one local table and implements decimal digit offsets directly. The runner compiles the original Java excerpts using Java source-file mode and executes the adapted code against the same values with the trusted offline Mini-C oracle. Two separate ASCII reference implementations agree. Five supplied and twelve held-out values are disjoint, with one changed input in each.

| Profile | Guided top-ranked behavior | Guided exact | Code-only repair | Guided control suggestions |
| --- | ---: | ---: | ---: | ---: |
| Shipped 13 | 1/1 | 1/1 | 0/1 | 0/1 |
| Semantic v2 | 1/1 | 1/1 | 0/1 | 0/1 |
| V2 logistic and hybrid | 1/1 each | 1/1 each | 0/1 each | 0/1 each |
| V2 single-site | 1/1 | 1/1 | 0/1 | 0/1 |
| Archived arithmetic v1 | 0/1 | 0/1 | 0/1 | 0/1 |

The result matches shipped 13. This extension contains one defect and one matched control from one project and one family. The earlier two-project documented pilot remains a separate exposed cohort.

Recruitment screened the OpenGenus quicksort change, which involves C++ vectors and undefined behavior in the earlier build. TheAlgorithms Java binary-search case already appears in the Phase 9.5 evaluation and is ineligible for the fresh cohort. Apache Commons Math parsing and angle fixes depend on strings or floating-point semantics. Boost's accumulator change concerns generic numeric types. The replay excludes these cases. [Phase 9.5 evaluation](phase9_5_external_defect_validation.md) · [Manifest](../benchmarks/phase15_data/documented-extension-v2.json) · [Report](../benchmarks/reports/phase15-documented-extension-v2.json)

## Documented SymPy extension

SymPy corrected the number of cached primes requested before looking up the nth prime. The frozen artifacts pin both upstream revisions, the BSD-3-Clause notice and the supplied and held-out inputs in `79de49b`, before executing the ranking replay. The local runner evaluates the archived Sieve class with the standard Python 3 runtime and the legacy `xrange` alias. Each fixture starts with a fresh, reachable cache prefix. The bounded Mini-C adaptation preserves the growth threshold, new cache length, returned prime and error category across all 84 combinations of cache size 6 through 12 and rank 1 through 12. Trial division and a sieve independently supply the prime sequence. The 14 behavioral differences include two supplied inputs and seven held-out inputs, out of five and twelve respectively. [Upstream fix](https://github.com/sympy/sympy/commit/139a4acc021280bfd09ce549b412195ece5def5f) · [Manifest](../benchmarks/phase15_data/documented-prime-cache-v2.json)

All six profiles recovered 0/1 guided and 0/1 code-only and made 0/1 suggestions on the matched clean control. Semantic v2 rejected the documented case as outside the checked projection domain. The defect stays in the independent denominator and the dashboard exposes the coverage reason. Reproduce with `python -m benchmarks.phase15_prime_cache --check`. [Report](../benchmarks/reports/phase15-documented-prime-cache-v2.json)

## Documented Boltons extension

Boltons corrected the first integer rejected at the upper limit of an explicitly supplied bit width. The BSD-3-Clause archive, both revisions, declared domain, and supplied and held-out partitions were pinned at `38c12e3`. Every native and Mini-C pair agreed over the 483 declared combinations. The fixed constructor also agrees with two independent specifications, integer bit length and numeric interval membership. The seven boundary differences include two of five supplied and five of twelve held-out combinations. Accepted native inputs also preserve the requested value and width. [Upstream fix](https://github.com/mahmoud/boltons/commit/c1c25da365cf14878cf5317147e7a09b5d124df5) · [Manifest](../benchmarks/phase15_data/documented-bit-width-v2.json)

Every profile recovered 0/1 guided and code-only and made 0/1 suggestions on the matched control. Frozen semantic v2 recorded that its generated edits did not satisfy the supplied examples. Reproduce with `python -m benchmarks.phase15_bit_width --check`. [Report](../benchmarks/reports/phase15-documented-bit-width-v2.json)

The three fresh extensions cover **3 documented defects, 3 unrelated projects, 3 families and 3 matched controls**. Guided top-ranked behavioral and exact recovery each reached 1/3 for shipped 13 and semantic v2, with zero paired disagreements. Code-only recovery and guided control suggestions were 0/3 for each. The two-sided exact paired comparison gives p=1, and the descriptive Wilson 95% interval for 1/3 is approximately 6.1% to 79.2%. The earlier exposed pilot stays outside these denominators. The project-diversity threshold is met. The registered targets of 20 defects, four families and 20 controls, calibration and actual human review remain open. Shipped profile 13 remains the default.

## Documented MicroPython extension for frozen v3

The MicroPython fix extends the period used for signed differences between ordinary 32-bit software-timer ticks. Scope is the clock arithmetic extracted from the two pinned revisions. The manifest and both MIT-licensed source excerpts were committed at `4dfc75c` after the authored v3 freeze and before the replay. The native harness compiled the reviewed definitions with C17 and compared both versions with the bounded Mini-C adaptation. The tested timestamps are multiples of 65,536 ticks. Circular distance and signed conversion independently define the corrected expected output. Native and adapted behavior agreed over all 324 declared pairs, with 160 changed between the revisions. The five supplied and twelve held-out pairs are disjoint and include two and five changed pairs respectively. This run used GCC 14.2.0. [Upstream fix](https://github.com/micropython/micropython/commit/b1cdb205ec42181434b2b3699dabd72dc8834e3c) · [Manifest](../benchmarks/phase15_data/documented-tick-difference-v3.json)

The offline bounded Mini-C oracle confirmed the supplied mismatch. Contractual v3, frozen semantic v2 and shipped profile 13 each emitted zero candidates and recorded 0/1 guided recovery, 0/1 code-only recovery and 0/1 guided suggestions on the clean control. The checked profiles returned no compatible edit. The fresh v3 denominator contains one defect, one control, one family and one project. Reproduce with `python -m benchmarks.phase15_tick_difference --check`. [Report](../benchmarks/reports/phase15-documented-tick-difference-v3.json)

For frozen v2, the same case adds a fourth distinct project, family, defect and matched control. The v2 combined result is 1/4 guided behavioral and exact, 0/4 code-only and 0/4 guided control suggestions, identical to shipped profile 13. Both project and family diversity thresholds are now met for v2. The v2 cohort still needs 16 eligible defects and 16 matched controls. The v3 study keeps Guava, SymPy and Boltons outside its fresh denominator because their outcomes were available during v3 development.

## Reproducible paired summary

Run `python -m benchmarks.phase15_paired_review --check`. The command authenticates the tracked manifest hashes, rejects incomplete pairings and computes exact paired comparisons for candidate recall, top-ranked and exact recovery, abstention and control alerts. It preserves six fresh v2 pairs and the complete 20-pair v3 cohort as separate cohorts.

For guided top-ranked recovery, V2 recovered 1/6 and profile 13 recovered 2/6. In the separate v3 cohort, v3 recovered 5/20 and shipped recovered 3/20, with two discordant pairs in favor of v3. The exact paired p-value is 0.5 for v3 and 1 for v2. Neither experiment produced additional guided control alerts. The guided v3 Wilson 95% intervals are 11.2–46.9% for 5/20 and 5.2–36.0% for shipped 3/20. The derived report also records guided and code-only family counts for recovery and false alerts. V3 has reached the registered pair, project and family thresholds. Its guided gain is 10 percentage points and its exact paired p-value of 0.5 misses the promotion gate. Both profiles recovered one exact reference and neither recovered a code-only defect. V2 needs 14 more eligible pairs. Bounded v4 has its own separately frozen cohort. [Paired counts](../benchmarks/reports/phase15-paired-review.json)

The four native/adapted replays for Guava, SymPy, Boltons and MicroPython reproduced their frozen reports after the compiler optimizations. The local resource probe used five guided generations for each profile/case pair, for 220 timed calls before the mathjs extension, and measured peak traced Python allocations in separate calls. Run `python -m benchmarks.phase15_paired_review --resources`. The timings cover candidate generation with already exposed supplied inputs. They do not measure held-out oracle execution, complete process memory, or the independent promotion gate. [Resource observations](../audit/phase15/performance/exposed-paired-resources.json)

Additional screening excluded Rust's signed midpoint rounding change from the defect denominator. The tracking issue records the old rounding direction as an unresolved API design choice before stabilization. Apache Commons Numbers' Fraction construction issue NUMBERS-147 remains outside the checked integer subset because its observed change depends on conversion from a double. [Rust tracking issue](https://github.com/rust-lang/rust/issues/110840) · [Apache Commons Numbers release notes](https://github.com/apache/commons-numbers/blob/master/RELEASE-NOTES.txt)


## Documented CyberChef median extension for frozen v3

The upstream fix moved sorting ahead of the nonempty odd-length median return. The pinned adaptation preserves both sorting guards on a declared domain of three small integers. The archived JavaScript operations and both Mini-C variants agreed on 125 triples. The old and fixed results differ on 60 triples, including two of three supplied and three of six held-out inputs. Case provenance, code, license, partitions, and the existing v3 freeze were committed before engine replay.

V3 returned five candidates before its search limit. Its first candidate passed both partitions, and none matched the exact edited reference. Shipped produced no candidate. Both profiles abstained on the code-only defect and emitted no candidates for the clean control. This pair increases v3 coverage to two projects and two families. The statistical, diversity, sample-size and latency promotion gates remain open. [Upstream fix](https://github.com/gchq/CyberChef/pull/2284) · [Pinned manifest](../benchmarks/phase15_data/documented-cyberchef-median-v3.json) · [Frozen replay](../benchmarks/reports/phase15-documented-cyberchef-median-v3.json)


## Documented negative slice extension for frozen v3

The upstream fix restored explicit start and stop bounds for a negative slice step. The declared domain covers six-element sequences, explicit bounded indices and three negative steps. The pinned Mini-C adaptation encodes the selected subsequence as nonzero decimal digits. Both upstream C++ revisions agreed with their Mini-C adaptations across 216 triples. The results differed on 195 triples, including three of four supplied and five of six held-out inputs. The fixed native result also matched the independent Python slice reference across the declared domain.

Both profiles emitted no repair in either mode and neither flagged the matched clean control. V3 reported a bounded analysis limit in the guided defect case. This brings the separate v3 cohort to three projects and three families. The remaining registered thresholds require 17 eligible pairs and at least one additional family. [Issue](https://github.com/ggml-org/llama.cpp/issues/24556) · [Pinned manifest](../benchmarks/phase15_data/documented-llama-cpp-slice-v3.json) · [Replay](../benchmarks/reports/phase15-documented-llama-cpp-slice-v3.json)

The iCal.NET unmatched-increment limit patch remains a screened lead. A native replay needs a C# runtime and must preserve the recurrence iterator's ordering, including whether the limit is checked before or after advancing. It has no denominator entry. [Upstream fix](https://github.com/ical-org/ical.net/pull/775)

### Additional recruitment screening

- Fable's MIT-licensed signed BigInteger GCD fix at `f3cb7f2bfc9e46e558763867d6c1ba323bcf281c` changes how the Euclidean loop normalizes its arguments. The prior QuixBugs diagnostic already exposes the GCD program family, so this lead stays outside the fresh cohort. [Fable patch](https://github.com/fable-compiler/Fable/pull/4743) · [Prior diagnostic](../benchmarks/phase15_data/manifest-v1.json)
- TheAlgorithms' GPL-3.0 JavaScript date-difference fix at `f13eec1bbb94484912d10a4e5376aacf533b3de6` changes ordinal rounding and input validation. The prior dateutil pilot already exposes calendar ordinal calculations. The mean validation fix at `19ecb18f0af35a83542410e59c16975bd8ddd4c3` changes handling of empty or heterogeneous arrays. Its exception and value-type behavior falls outside the checked typed-integer subset. [Date patch](https://github.com/TheAlgorithms/JavaScript/pull/1629) · [Mean patch](https://github.com/TheAlgorithms/JavaScript/pull/1785)
- Apache Commons Numbers' Apache-2.0 `ArithmeticUtils.pow` fix at `8cfc04e8719d00bde40b3faba19180cc92e20f9e` admits the signed minimum for `(-2)^31` and `(-2)^63`. The 32-bit interface has only one distinct changed input, which cannot provide disjoint affected supplied and held-out cases. Mini-C cannot represent the 64-bit result. [Upstream issue](https://issues.apache.org/jira/browse/NUMBERS-218) · [Native patch](https://github.com/apache/commons-numbers/commit/8cfc04e8719d00bde40b3faba19180cc92e20f9e)

## Documented Apache Commons Numbers signed Fraction evaluation

The fixture and excerpts were pinned at `a4eb7b9` before replay. The native Java comparison reversed the order of two unequal negative fractions by comparing their absolute magnitudes directly. The repaired Java method reverses the magnitude comparison when both inputs are negative. The Mini-C adapters keep the left denominator at 3 and admit only small reduced fractions with positive denominators. Both native/adapted variants agreed across all 312 declared triples. Python rational comparison and direct signed cross multiplication independently agreed with the repaired results. The declared inputs included 72 upstream mismatches, two in the supplied set and four in the separate held-out set. [Upstream patch](https://github.com/apache/commons-numbers/commit/e429d6378ca4070623c3abe147b96d0e7e577f70) · [Pinned manifest](../benchmarks/phase15_data/documented-commons-numbers-fraction-v3.json)

Frozen v3 reached its analysis limit in guided mode. Neither v3 nor shipped 13 recovered a candidate repair or flagged the clean control. The new comparison supplies the fourth distinct v3 family and project. Run `python -m benchmarks.phase15_signed_fraction --check`. [Frozen report](../benchmarks/reports/phase15-documented-commons-numbers-fraction-v3.json)

## Documented Go binomial lower-bound evaluation

The archive and input partitions were pinned at `edb1245` before candidate replay. Before the fix, a negative selection count fell through the multiplicative recurrence and returned 1. The fix returns 0. Both native Go versions agreed with their Mini-C adapters on all 247 bounded integer pairs, with 52 original mismatches. The repaired results agreed with Pascal's recurrence and Python's binomial function. Both ranked engines recovered held-out behavior and neither exact patch. Both abstained without examples and left the clean control unflagged. Reproduce with `python -m benchmarks.phase15_go_binomial --check` with a Go compiler on PATH. [Pinned patch](https://github.com/golang/go/commit/e3b3216242691ab0e02164458bda98346ce36adf) · [Frozen replay](../benchmarks/reports/phase15-documented-go-binomial-v3.json)

## Separately frozen v4 iterator padding evaluation

The deterministic v4 configuration was pinned at `d218019`, and the Rust itertools source and partitions were then pinned at `9447280`. The bounded adapter covers one front read followed by one back read, including empty and already-consumed inputs. Both native Rust revisions agreed with their Mini-C counterparts on 64 input pairs. The buggy behavior differed on eight inputs. Native repaired results also matched both a deque oracle and an independent length formula. Bounded v4 and shipped 13 abstained on the defect and the clean control. This contributes one defect and one control to v4 only. Run `python -m benchmarks.phase15_v4_independent --check` with Rust installed. [Upstream report](https://github.com/rust-itertools/itertools/issues/1065) · [Frozen replay](../benchmarks/reports/phase15-documented-itertools-pad-v4.json)

## Documented Julia one-based signed modulo evaluation

The upstream methods and partitions were pinned at `faaef36` before candidate replay. Both Julia revisions agreed with their Mini-C adapters on 190 signed-integer pairs. The old integer specialization differed on 64 inputs, with differences in both the supplied and held-out sets. The repaired results matched a Python floor-remainder reference and independent congruence enumeration. Frozen v3 emitted one candidate that passed supplied examples and failed held-out inputs. Shipped 13 abstained, and both left the clean control unflagged. Two local replays with Julia 1.10.10 produced the same report. Run `python -m benchmarks.phase15_julia_mod1 --check` with Julia installed. [Upstream issue](https://github.com/JuliaLang/julia/issues/20355) · [Frozen replay](../benchmarks/reports/phase15-documented-julia-mod1-v3.json)

## Documented pandas inclusive calendar window evaluation

The archive and partitions were pinned at `ccf8cd9` before replay. The pinned pandas methods call the original NumPy insertion routines. The bounded adapter represents whole days around the end of 2005 as small signed offsets and returns the cardinality of the selected window. Both method revisions agreed with their Mini-C adapters on 84 sorted triples, including 53 mismatches between original and fixed behavior. Direct counting and right insertion independently confirmed the reference results. Both profiles abstained in both modes and left the matched control unflagged. Reproduce with `python -m benchmarks.phase15_pandas_year_range --check`. [Upstream issue](https://github.com/pandas-dev/pandas/issues/1068) · [Frozen replay](../benchmarks/reports/phase15-documented-pandas-year-range-v3.json)

### Further screening exclusions

- OpenJDK's `floorMod` logic alignment replaces a nonzero remainder's sign with the dividend sign. Those signs coincide on every supported nonzero remainder, leaving no bounded behavior difference. [Upstream change](https://github.com/openjdk/jdk/commit/66d1faa78)
- Ruby's integer square-root fix corrects floating-point approximation on a trigger above the Mini-C range. Its historical integer rounding fix changes the arbitrary-precision branch, leaving the ordinary small integer path unchanged. [Square-root change](https://github.com/ruby/ruby/commit/3a7b9ca93) · [Rounding change](https://github.com/ruby/ruby/commit/85e24491a)
- D's clamp change addresses mixed signed and unsigned comparisons, and Boost gather changes range iterator constness. The current Mini-C scalar types cannot preserve these triggering distinctions. [Clamp change](https://github.com/dlang/phobos/pull/2348) · [Gather change](https://github.com/boostorg/algorithm/commit/3401f0398)

## Documented mathjs sparse-cell GCD extension for frozen v3

The upstream defect copied a negative entry unchanged when the other sparse operand represented zero. The archive and partitions were pinned at `854c56b` before outcomes were run. The harness executes both native sparse-matrix implementations over one-cell signed integer matrices with lockfile verification and npm lifecycle scripts disabled. The Mini-C adapter preserves the only cell result on all 169 declared pairs. Native fixed outputs also agree with Python's integer GCD. The revisions differed on 12 pairs, including two of six supplied and three of eight held-out cases. [Issue](https://github.com/josdejong/mathjs/issues/3758) · [Manifest](../benchmarks/phase15_data/documented-mathjs-sparse-gcd-v3.json)

V3 reached its bounded analysis limit on the guided defect, and both profiles abstained in both modes and on the control. This is the eighth V3 project, family, defect and control. Reproduce with `python -m benchmarks.phase15_mathjs_sparse_gcd --check`. [Frozen replay](../benchmarks/reports/phase15-documented-mathjs-sparse-gcd-v3.json)

## SecondOrderRicci signed parity in frozen V4

Pinned the NCSA-licensed C++ helper and disjoint input partitions at `2f2150e` before replay. The documented defect misclassified negative odd integers. Both native helpers matched their Mini-C variants on 97 signed inputs. The fixed result also agreed with an independent integer-quotient reference. The revisions differed on 24 inputs, including two supplied and four held-out values. Both engines abstained in both modes and emitted no control alert. The separate V4 cohort now has two pairs from different projects and families, with 0/2 guided recoveries for both profiles. The registered sample still needs 18 pairs. [Pinned manifest](../benchmarks/phase15_data/documented-ricci-signed-parity-v4.json) · [Replay](../benchmarks/reports/phase15-documented-ricci-signed-parity-v4.json)

## Documented dart-more signed LCM extension for frozen V3

Pinned the scalar integer LCM methods and input partitions at `69fa4df` before replay. The bounded adapter targets the negative-output regression over 288 signed pairs. The separately documented exception on two zero inputs is outside this successful-return domain. Both Dart revisions agreed with the respective Mini-C variants, with 128 differences between revisions. The fixed output also agreed with Python's integer LCM. The six supplied and eight held-out pairs have two and three upstream mismatches respectively.

Frozen V3 reached a bounded analysis limit on the guided defect. Both profiles abstained in both modes and produced no control alert. This adds the ninth independent V3 defect, control, project and family. No prior individual outcome changed. [Manifest](../benchmarks/phase15_data/documented-dart-more-lcm-v3.json) · [Replay](../benchmarks/reports/phase15-documented-dart-more-lcm-v3.json)

## Documented Ray bisect index bounds extension for frozen V3

The recorded Ray fix avoids scheduling revisions at either already-tested endpoint. The archived method and input partitions were pinned at `8db001a` before replay. The harness records the first-round indices and stops before a test job can start. Both Python revisions and their respective Mini-C variants agreed on the exact index mask for all 63 declared input pairs. A separate interval calculation agreed with the corrected outputs. Thirty-five pairs differed, including three supplied and six held-out inputs.

Both profiles abstained in both modes and raised no control alert. V3's guided replay reached its bounded analysis limit. This adds the tenth independent V3 pair from a tenth project and family. [Upstream fix](https://github.com/ray-project/ray/pull/34686) · [Manifest](../benchmarks/phase15_data/documented-ray-bisect-indices-v3.json) · [Replay](../benchmarks/reports/phase15-documented-ray-bisect-indices-v3.json)

## CPython tier-up thresholds in frozen V2

Pinned the two PSF-licensed C headers and input partitions at `f441095`. The local harness directly calls the initial countdown, trigger and advance helpers for loop-jump and side-exit events. It records the first trigger within the declared budget. Both native revisions matched their Mini-C versions over 114 inputs, and the fixed output matched the documented power-of-two schedule. The revisions differed on 58 inputs, including four supplied and five held-out examples.

All six evaluated profiles abstained, including semantic V2 and shipped 13. Neither produced a control alert. The separate V2 cohort now has five pairs and a 1/5 guided top-ranked recovery for both profiles. The archives remain outside V3, V4 and ML selection. [Upstream fix](https://github.com/python/cpython/commit/26a74203f08c59922b4889931c108b34c4ee8e72) · [Manifest](../benchmarks/phase15_data/documented-cpython-tier-thresholds-v2.json) · [Replay](../benchmarks/reports/phase15-documented-cpython-tier-thresholds-v2.json)

The two V4 reports now reproduce a separate aggregate with per-family counts and Wilson intervals. Both profiles recorded 0/2 guided top-ranked recoveries with a 95% interval from 0% to 65.8% and no discordant pairs. No control alerts were observed. Reproduce with `python -m benchmarks.phase15_paired_review --v4 --check`. [Separate V4 paired summary](../benchmarks/reports/phase15-paired-v4-review.json)

### SDL inclusive viewport scissor edges

Both pinned native viewport functions matched their Mini-C adapters on all 144 nonempty rectangles. The fixed coordinates agreed with the maximum occupied pixel on each axis. The harness observes register operands on a desktop without rendering or using a PlayStation 2. All six supplied and eight held-out rectangles distinguish the revisions. Both profiles abstained with and without examples. Neither emitted a control alert. [Upstream fix](https://github.com/libsdl-org/SDL/commit/6dc2b2c866ee926bed6cfda891dcdee62dd81bc4) · [Replay](../benchmarks/reports/phase15-documented-sdl-scissor-edges-v3.json)

### Phaser integer value preservation

Pinned the MIT-licensed selection method at `8d1f065`. On a bounded integer array, the documented bug turned a present zero into a missing value. Both JavaScript revisions matched their corresponding Mini-C programs over 40 inputs. The independent index map matched the fix on every input. Five inputs distinguished the revisions, including one supplied input and four held-out inputs. Both profiles abstained in both modes and neither raised a control alert. Guided top-ranked recovery is 0/3 for both profiles in the separate V4 cohort. Seventeen pairs remain. [Upstream fix](https://github.com/phaserjs/phaser/commit/bdacef8170d9d5ab592dd3ba281ccc8015ba2f7c) · [Replay](../benchmarks/reports/phase15-documented-phaser-zero-selection-v4.json)

### qutebrowser tab palette, petgraph node bound and htop UID width

The native and Mini-C outputs matched on 42 tab selections, 192 graph occupancy inputs and 27 UID inputs. Both profiles recovered qutebrowser behavior. Only V3 recovered petgraph behavior. Both abstained on htop. None produced an exact top-ranked edit or an extra clean-control alert. The shared replay command checks every registered report. [qutebrowser replay](../benchmarks/reports/phase15-documented-qutebrowser-tab-parity-v3.json) · [petgraph replay](../benchmarks/reports/phase15-documented-petgraph-node-bound-v3.json) · [htop replay](../benchmarks/reports/phase15-documented-htop-uid-width-v3.json)

### Frozen V3 recruitment complete

The final six paired replays matched both native and Mini-C revisions on all 843 declared inputs. Both profiles recovered the exact Matplotlib terminal-glyph repair. Both abstained on GnuCash, Dask, Three.js and Processing. For OpenTTD, profile 13 emitted a supplied-compatible candidate that failed the holdout. V3 abstained. No clean control in the full cohort was flagged. The cohorts remain externally sourced and pending independent human adaptation review. [Paired report](../benchmarks/reports/phase15-paired-review.json)

| Upstream case | Declared inputs | Upstream changes | Archived result |
| --- | ---: | ---: | --- |
| matplotlib terminal glyph | 81 | 80 | [Replay](../benchmarks/reports/phase15-documented-matplotlib-terminal-glyph-v3.json) |
| gnucash fiscal quarter | 288 | 116 | [Replay](../benchmarks/reports/phase15-documented-gnucash-fiscal-quarter-v3.json) |
| dask rolling lookback | 150 | 25 | [Replay](../benchmarks/reports/phase15-documented-dask-rolling-lookback-v3.json) |
| three keyframe origin | 60 | 53 | [Replay](../benchmarks/reports/phase15-documented-three-keyframe-origin-v3.json) |
| openttd road snow | 120 | 5 | [Replay](../benchmarks/reports/phase15-documented-openttd-road-snow-v3.json) |
| processing stack lines | 144 | 108 | [Replay](../benchmarks/reports/phase15-documented-processing-stack-lines-v3.json) |

### Separate GoogleTest V2 and Luanti V4 pairs

The GoogleTest shard display replay agreed with Mini-C on 28 valid inputs. Profile 13 recovered the held-out behavior and all frozen V2 variants abstained. Luanti's default split limit behaved differently from the independent reference on leading empty fields. The harness pinned a nonbinding explicit limit before scoring, and both native Lua versions then matched their Mini-C sources on all 128 inputs. Three V4 candidates and one profile 13 candidate passed supplied examples and failed held-out checks. Neither cohort added clean-control alerts. [GoogleTest replay](../benchmarks/reports/phase15-documented-googletest-shard-display-v2.json) · [Luanti replay](../benchmarks/reports/phase15-documented-luanti-trailing-split-v4.json)

## Relational mathematics development

Two upstream defect/control pairs were pinned before scoring. The weather-display excerpt uses MIT and the Fortio counter excerpt uses Apache 2.0. Both historical revisions agreed with their Mini-C projections across 38 and 135 inputs, respectively. The pinned native JavaScript and Go replays, the isolated Mini-C worker and separate formula checks covered the declared mathematical outputs. The scopes are the current-temperature binding and the sum of squares for small integer samples and positive repetition counts. [Weather manifest](../benchmarks/phase15_data/development-dank-weather-display.json) · [Fortio manifest](../benchmarks/phase15_data/development-fortio-recordn.json)

Each engine received the same supplied examples and was scored against disjoint holdouts. Pool recall and top-ranked held-out recovery coincided in these runs.

| Development cohort | Engine | Pool recall and top-ranked recovery | Defect abstentions | Control alerts |
| --- | --- | ---: | ---: | ---: |
| Authored | Relational solver | 3/4 | 1/4 | 0/4 |
| Authored | Profile 13 | 2/4 | 2/4 | 0/4 |
| Authored | Frozen V2, V3, V4 | 1/4 each | 3/4 each | 0/4 each |
| Independently sourced | Relational solver and frozen V2 | 0/2 each | 2/2 each | 0/2 each |
| Independently sourced | Profile 13, frozen V3 and frozen V4 | 1/2 each | 1/2 each | 0/2 each |

The independent gains came from the existing engines on the weather case. Every engine abstained on Fortio, where the upstream fix changes an operand. The independent development partition is excluded from selection, calibration, final scoring and promotion. Reproduce with `python -m benchmarks.phase15_relational_math --check`. [Development report](../benchmarks/reports/phase15-relational-math-development-v1.json)

## Follow-up recruitment for V2 and V4

In the pinned Narwhals V2 pair, DuckDB and Mini-C agreed on 72 whole-second duration inputs per revision. Frozen V2 and profile 13 abstained in both evidence modes. Across seven guided pairs, V2 recovered one and profile 13 recovered two. The exact paired p-value was 1.0. [Narwhals pair](../benchmarks/reports/phase15-documented-narwhals-duration-seconds-v2.json) · [V2 and V3 paired results](../benchmarks/reports/phase15-paired-review.json)

In the pinned tennis scheduler V4 pair, Python and Mini-C agreed on 94 ordered pairings per revision. The fixed program scheduled every unordered pair exactly once. Profile 13 recovered held-out behavior on the defect, and V4 abstained. Across five guided pairs, V4 recovered zero and profile 13 recovered one. The exact paired p-value was 1.0. [Tennis pair](../benchmarks/reports/phase15-documented-tennis-round-robin-v4.json) · [V4 paired results](../benchmarks/reports/phase15-paired-v4-review.json)

## Final frozen comparisons

Each profile was evaluated on 20 externally sourced defects and 20 matched controls from 20 projects and 20 families. The two entries in each cell are the frozen profile and profile 13, respectively. Exact counts are top-ranked exact repairs. Recall denotes any emitted candidate that passes the holdout.

| Frozen profile | Guided top-one | Candidate recall | Exact repairs | Abstentions | Clean-control alerts | Two-sided paired p | Top-one Wilson 95% intervals |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| V2 | 2/20 vs 3/20 | 2/20 vs 4/20 | 1/20 vs 2/20 | 18/20 vs 16/20 | 0/20 vs 0/20 | 1.0 | 2.8–30.1% vs 5.2–36.0% |
| V3 | 5/20 vs 3/20 | 5/20 vs 3/20 | 1/20 vs 1/20 | 14/20 vs 16/20 | 0/20 vs 0/20 | 0.5 | 11.2–46.9% vs 5.2–36.0% |
| V4 | 1/20 vs 2/20 | 1/20 vs 2/20 | 1/20 vs 2/20 | 18/20 vs 15/20 | 0/20 vs 0/20 | 1.0 | 0.9–23.6% vs 2.8–30.1% |

All profiles abstained on all code-only defects, with zero code-only recoveries and zero clean-control alerts. Guided wins unique to the experimental profile and to profile 13 were 1 and 2 in V2, 2 and 0 in V3, and 1 and 2 in V4. The final Numeral.js case added one guided behavioral recovery for profile 13. The other three new cases produced only abstentions. Independent human adaptation review is pending.

V2 and V4 fell five percentage points below profile 13. V3 met the ten-point gain threshold and missed statistical significance. All comparisons met the no-additional-alert gate. Focused source-bound and approval regressions passed, and the frozen authored reports reproduced. This evaluation did not establish zero regressions across every historical supported case. Profile 13 remains the default. [Registered protocol](phase15_dataset_and_evaluation_protocol.md)

The serial guided probes measured 200 calls per comparator in each cohort. Each comparison used the same machine and cases within its probe. V3 retains its archived complete-cohort measurements.

| Frozen profile | Median ms, frozen vs profile 13 | p95 ms, frozen vs profile 13 | p95 ratio |
| --- | ---: | ---: | ---: |
| V2 | 2.638 vs 6.993 | 161.262 vs 37.168 | 4.34× |
| V3 | 3.406 vs 6.505 | 215.307 vs 17.571 | 12.25× |
| V4 | 2.508 vs 7.471 | 207.354 vs 21.548 | 9.62× |

All three passed the median ratio gate and exceeded the 1.5× p95 ceiling. The timing archives also record process CPU time and peak traced Python allocations. [V2 measurements](../audit/phase15/performance/frozen-v2-complete-cohort-resources.json) · [V3 measurements](../audit/phase15/performance/frozen-v3-complete-cohort-resources.json) · [V4 measurements](../audit/phase15/performance/frozen-v4-complete-cohort-resources.json)

Separate reviews include all raw denominators, unsupported outcomes, uncertainty and performance gate decisions. Reproduce them with `python -m benchmarks.phase15_final_review --check`. [V2 final review](../benchmarks/reports/phase15-final-semantic-v2.json) · [V3 final review](../benchmarks/reports/phase15-final-contractual-v3.json) · [V4 final review](../benchmarks/reports/phase15-final-bounded-v4.json)
