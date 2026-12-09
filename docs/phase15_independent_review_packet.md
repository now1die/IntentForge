# Phase 15 independent review packet

Maintainers can give this packet to consenting reviewers who did not develop the profiles or author their adaptations. Agree on the session scope before starting. Use an anonymous participant code and record the browser, operating system, revision and whether a restricted worker was available. Use the provided examples. Keep personal source, credentials, account names and screen recordings outside the shared packet.

## Adaptation review

1. Check out the exact review revision and run the commands below in the project environment.
2. Open the pinned manifests and compare each excerpt with its documented upstream revision. Verify the original fault, corrected behavior, license, reproduction domain and distinct supplied and held-out fixtures.
3. Independently choose at least one expected result near a boundary in each case and compute it before opening the replay outputs.
4. Record each decision as consistent, inconsistent or unresolved. Include a counterexample or documentation reference when the adaptation differs. Record any earlier exposure to a fixture.

```sh
python -m benchmarks.phase15_extension --check
python -m benchmarks.phase15_prime_cache --check
python -m benchmarks.phase15_bit_width --check
python -m benchmarks.phase15_tick_difference --check
```

The Guava runner needs a JDK with Java source-file mode. The MicroPython runner needs a C17 compiler under `cc`. Run these pinned fixture replays in the local research environment. [Research methods and frozen cohorts](phase15_independent_evaluation.md)

For the follow-up cases, use Go for etxt and DuckDB 1.4.3 in the local research environment for Narwhals. The tennis and pagination replays use Python. Review the unchanged outcomes alongside the new groups.

```sh
python -m benchmarks.phase15_etxt_selection --check
python -m benchmarks.phase15_narwhals_v2 --check
python -m benchmarks.phase15_later_cohorts tennis-round-robin --check
python -m benchmarks.phase15_fresh_math_development --check
python -m benchmarks.phase15_screening
```

## Developer usability

Give the participant the tasks without demonstrating their solution. Record completed, completed with help or blocked. Ask what the interface establishes before providing hints.

1. Open Compiler, load a syntax-error lesson and locate the reported source span using only the keyboard.
2. Open the addition example in Intention, add an authored input and expected output, then identify whether the page shows an inference or an observed result.
3. Review the proposed edit and decline it. Verify that the code is unchanged. Use history to restore a draft and explain what previous verification means after restoration.
4. Open Research Lab, follow one CFG edge from block to block and locate the corresponding source. If the authorized private worker is running, scrub a saved array or recursion trace and identify the selected frame.
5. Inspect a failed benchmark and explain which evaluations share the same cases. Switch to Dark or System and repeat the selected navigation with keyboard or assistive technology.
6. In the analysis-only setting, explain which claims lack a current runtime observation and find the route back to the source.

Record each task's observed outcome, assistance, unclear labels, or any correction. Report sample size and limitations. Record the optional assistive technology or actual touch device when used. Keep authors' adaptation decisions and participant outcomes separately identified. No human findings have been collected for this packet.
