# IntentForge

IntentForge is a Mini-C compiler front end and code-repair workbench. It generates
source-located diagnostics, ASTs and symbol tables, and offers repairs using
compiler rules, a bundled scikit-learn classifier and optional local Ollama.
It also provides scoped program evidence, recorded private Mini-C playback, interactive exercises, and frozen benchmark comparisons. General detection of specification-level logic errors remains unsupported.

## Workspaces

- **Home** at `/` describes the product and includes an illustrative repair walkthrough.
- **Compiler** at `/compiler` analyzes Mini-C and optional Full C with Clang. It provides diagnostics, tokens, an AST, symbols and compiler fixes. `/workbench` also opens Compiler.
- **Intention** at `/intention` accepts typed examples and supported specifications. Review and explicitly approve source changes.
- **Research Lab** at `/research` shows real Mini-C control flow, program evidence, recorded traces and versioned benchmarks. The historical workbench is available at `/classic`.
- **Learn** at `/learn` offers eight checked exercises, hints, explanations and prefilled workspace examples.

![IntentForge homepage in Chromium](audit/phase15/screenshots/light/1440/home.jpg)

[Phase 15 review](docs/PHASE_15_FINAL_REVIEW.md) · [Proposed 1.0.0-rc.1](docs/phase15_release_readiness.md) · [Visual validation](docs/phase14_5_visual_validation.md) · [Motion evidence](docs/phase15_motion_validation.md)

## Demonstrate IntentForge

Open **Examples & Learning** to load a prefilled lesson. For the earlier demonstration workflow, open the historical workbench from Research Lab. The [five-minute walkthrough](docs/phase13_demo_guide.md) covers compiler evidence, a confirmed mismatch with a private worker, source review, approval, and abstention. Mini-C supports signed integers, booleans, scoped variables, checked one-dimensional arrays, loops and bounded calls. Full C uses optional Clang analysis. [Language reference](docs/phase4_supported_language.md)

The compiler builds a syntax tree and resolves types and names. The selected intention profile uses that evidence and supplied expectations to propose source changes. Interactive execution runs through a private Linux worker. Public analysis uses the compiler with execution disabled. [Architecture](docs/phase15_architecture.md) · [Security](docs/phase15_security_review.md)

![Reviewed source change in the production preview](audit/phase15/screenshots/intention/repair-review.jpg)

Research Lab compares profiles on frozen input sets and reports exact and behavioral agreement separately. Profile 13 remains the default. Phase 15 experimental results are versioned and report their input partitions and sample sizes. [Evaluation](docs/phase15_independent_evaluation.md) · [Model card](docs/phase15_ml_audit_and_model_card.md) · [Known limitations](docs/phase15_known_limitations.md)

For private execution, open Intention with typed examples, enable runtime trace in Advanced Settings, and open the Research CFG after verification. Use Settings for Light, Dark, System or optional browser-local recovery. Learn includes interactive compiler, evidence and worker-backed exercises. Research Lab → Benchmarks exports filtered reports locally.

[Playback](docs/phase15_execution_visualization.md) · [Draft recovery](docs/phase15_intelligent_editor.md) · [Learning](docs/phase15_interactive_learning.md) · [Research exports](docs/phase15_research_dashboard.md) · [Deployment and rollback](docs/phase15_deployment_and_rollback.md)

## Run locally

From the repository root with Python 3.12 and Node 20.19 through 24:

```sh
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000
```

On Windows PowerShell, activate with the
relative path `./.venv/Scripts/Activate.ps1`. Start the frontend in a second terminal:

```sh
npm --prefix frontend ci
npm --prefix frontend run dev
```

Open <http://127.0.0.1:5173>. The browser uses the frontend's same-origin
`/api` route. In development and preview, Vite forwards it to FastAPI on port
8000. Use `INTENTFORGE_BACKEND_PORT` in the Vite terminal to change that port.
Set `VITE_API_BASE_URL` only when intentionally using a different API origin.

For diagnostics, run `python -m scripts.doctor`. To verify the production
build locally, keep FastAPI running, run `npm --prefix frontend run build`,
then `npm --prefix frontend run preview` and open <http://127.0.0.1:4173>.
For private forwarded ports and asset troubleshooting, see the
[Codespaces guide](docs/phase11_5_codespaces_setup.md). Hosted preview checks and private-worker setup are covered in [deployment](docs/phase15_deployment_and_rollback.md) and [worker isolation](docs/phase4_5_execution_isolation.md).

```sh
python main.py --ast examples/valid/demo.mc
python main.py --semantic-errors examples/invalid/semantic_errors.mc
python main.py --correct examples/invalid/broken_if.mc
python main.py --suggest-corrections examples/invalid/missing_semicolon.mc
```

The workbench keeps source in the editor until you select and apply a repair.
`POST /correct` returns safe automatic edits and review metadata for other
proposals. `POST /correction-options` returns ranked choices.
`POST /validate-correction` checks user-written corrections. Compiler validation
covers syntax and supported semantic checks. Behavioral correctness depends on
the intended program.

## Verify locally

```sh
python -m pytest -q
python -m benchmarks.run
python -m benchmarks.phase15_contractual_evaluate --check
python -m benchmarks.phase15_paired_review --check
npm --prefix frontend run build
npm --prefix frontend exec -- playwright install chromium
npm --prefix frontend test
```

Run `python -m scripts.verify_ollama` to check the optional Ollama integration.
It exits with status 1 when the service, configured model, or a valid inference result is unavailable. The benchmark keeps that mode optional.
Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to use an installed Chromium binary.
Keep the virtual environment active when running Playwright so it can launch
the backend.

The bundled classifier has 25 classes. Its historical report records 2,560 train
rows and 640 test rows from a controlled synthetic split. The archived source
corpora contain 3,040 rows, so the original 3,200-record run is not fully
reconstructible from the archive. Phase 1 preserves the shipped model and
evaluates a separate frozen corpus.

- [Architecture audit](docs/phase1_architecture_audit.md)
- [Model generalization analysis](docs/ml_generalization_analysis.md)
- [Verification and Phase 1 results](docs/phase1_results.md)
- [Benchmark methodology](benchmarks/README.md)
- [Historical verification](FINAL_VERIFICATION.md)

## Configuration

Ollama is optional. It defaults to `http://127.0.0.1:11434` and
`llama3.2:3b`. Export `OLLAMA_HOST`, `OLLAMA_MODEL`, and `OLLAMA_ENABLED`,
or put them in a root `.env` copied from `.env.example`. Leave Ollama on
loopback or a trusted private network. The application never downloads a model.

Vercel serves the Vite build and mounts FastAPI under `/api`. The public research preview uses `INTENTFORGE_VM_GATEWAY=disabled` and `OLLAMA_ENABLED=false`. The V1 handoff records the launch commands, acceptance score and remaining gates. [V1 preview handoff](docs/phase15_release_readiness.md#post-merge-research-preview-handoff) · [Deployment and rollback](docs/phase15_deployment_and_rollback.md)

## Phase 1.5 verification

The [final review](docs/PHASE_1_FINAL_REVIEW.md) records the 111-case corpus,
safety decisions, hosted CI, and live Ollama status. The
[workbench evidence](audit/ui-ux-polish/) contains fresh screenshots and
reproduction commands. To validate corpus references and reproduce decisions:

```sh
python -m benchmarks.review_corpus
python -m benchmarks.run --no-ollama --check
python -m test_suite.run_keyboard_and_array_regression --verify
```

## Phase 2 intention analysis

Use the **Intention** tab or `POST /v1/intention-analysis` to inspect scoped,
compiler-validated alternatives and supply a return or condition requirement.
Apply any proposed change explicitly. See the [usage guide](docs/phase2_intention_detection.md),
[model card](docs/phase2_model_card.md), [evaluation](docs/phase2_evaluation.md),
and [final review](docs/PHASE_2_FINAL_REVIEW.md).

```sh
python -m benchmarks.phase2_audit
python -m benchmarks.phase2_evaluate --check
```

## Phase 2.5 evaluation and intention modes

The Intention tab exposes code-only, natural-language and explicit
specification analysis. Reports compare these evidence inputs separately.
See the [final review](docs/PHASE_2_5_FINAL_REVIEW.md), [training and data](docs/phase2_5_training.md),
and [mode usage](docs/phase2_5_intention_analysis.md).

```sh
python -m benchmarks.phase25_audit
python -m benchmarks.phase25_evaluate --check
```

## Phase 3.5 evidence and verification

Choose **Intention engine → Phase 3.5 evidence** in Mini-C to try the
new bounded candidate recovery and review guidance. **Inspect compiler
evidence** uses the shared versioned endpoint in Mini-C and C / Clang.
Clang remains opt-in on a supported isolated Linux deployment.

The v4 ranking artifact includes experimental models. The held-out
selection gate kept deterministic ordering active. Live Ollama and
public Clang deployment are unverified. The behavioral oracle is shared by
the Mini-C interpreter and the repair review.

[Phase 3.5 final review](docs/PHASE_3_5_FINAL_REVIEW.md) ·
[Phase 4 readiness](docs/PHASE_4_READINESS.md)

## Mini-C behavioral verification

The bounded Mini-C VM interprets compiler-validated integer and Boolean
programs. The workbench includes recorded evidence and, in a verified local
Linux deployment, an interactive mode for running the current source against
typed tests. It shows per-vector observations, runtime diagnostics and
optional traces. Repairs can be compared with the original, and generated
probe inputs can help distinguish candidates. Expected outputs come from
the reviewer, and every edit requires explicit approval.

The default hosted profile disables interactive execution. C/Clang mode
provides analysis only. Public execution awaits an independent assessment
of the target deployment.

[Local setup](docs/phase4_5_execution_isolation.md) ·
[API reference](docs/phase4_5_interactive_api.md) ·
[Phase 4.5 final review](docs/PHASE_4_5_FINAL_REVIEW.md) ·
[Supported Mini-C](docs/phase4_supported_language.md)

## Phase 5 intention recovery

The Mini-C Intention tab now offers opt-in structural evidence for loop
progress, fixed array boundaries, argument permutations and accumulator
consistency. The review shows the evidence, assumptions and validated edit
spans. In the verified local profile, Phase 5 also supports observational
probes without expected values and an independent behavior-guided review
order once you supply tests. Default engine versions and hosted execution
settings retain their existing behavior.

[Phase 5 review](docs/PHASE_5_FINAL_REVIEW.md) ·
[Frozen evaluation](docs/phase5_generalization_evaluation.md) ·
[Workbench screenshots](docs/phase5_workbench.md)

## Phase 5.5 precision and independent evaluation

Select **Phase 5.5 precision gates** to review supporting evidence alongside
counter-evidence and missing requirements. The gates remain opt-in. On the
frozen cohort they reduced some false alerts and missed additional defects.
The live option uses the same restricted local Mini-C worker and explicit
approval path as Phase 5.

[Phase 5.5 technical review](docs/PHASE_5_5_FINAL_REVIEW.md) ·
[Corpus and provenance](docs/phase5_5_dataset_provenance.md) ·
[Workbench screenshots](docs/phase5_5_workbench.md)

## Phase 6 program reasoning

The opt-in Phase 6 engine adds bounded control-flow, lexical reaching
definitions, return slices and recursion summaries. It can propose
review-only repairs for direct recursive progress, specified base cases and
a narrow class of stale return dependencies. Pure integer comparison
orientation is normalized for loop analysis. Isolated local verification
keeps the existing resource and approval controls.

[Phase 6 review](docs/PHASE_6_FINAL_REVIEW.md) ·
[Evaluation provenance](docs/phase6_dataset_provenance.md) ·
[Workbench screenshots](docs/phase6_workbench.md)

## Phase 6.5 interprocedural reasoning

Select Phase 6.5 in the Mini-C workbench or send `engine_version: 65`
to opt in. The profile adds bounded branch facts, per-path reaching
definitions, call parameter mappings and transitive global effects. It can
propose a one-argument recursive progress edit or compare supported
recurrence operators when expectations are supplied. The same restricted
local worker verifies candidate behavior. Repairs require manual approval.

[Phase 6.5 review](docs/PHASE_6_5_FINAL_REVIEW.md) ·
[Independent evaluation](docs/phase6_5_generalization_evaluation.md) ·
[Workbench screenshots](docs/phase6_5_workbench.md)

## Phase 7 guided repair precision

Opt in to engine 7 in the Mini-C workbench or API. Phase 7 shows
compiler-valid repair hypotheses separately from confirmed mismatches on
supplied tests. It recognizes equivalent guarded recursion layouts and
a bounded set of scalar helper calls. Optional input-only probes can
help distinguish candidate behavior. Local execution retains the existing
isolated worker and every applied edit requires manual approval.

[Phase 7 review](docs/PHASE_7_FINAL_REVIEW.md) ·
[Evaluation](docs/phase7_generalization_evaluation.md) ·
[Workbench screenshots](docs/phase7_workbench.md)

## Phase 7.5 generalized repair recovery

Opt in to engine 75 in the Mini-C workbench or API. It adds bounded
nonunit recursion, repair hypotheses for helper and temporary
dependencies, and quotient/radix recovery. The Phase 7 policy keeps
speculative suggestions separate from verified original mismatches.
Local execution uses the same restricted worker and source edits
require explicit approval.

[Phase 7.5 review](docs/PHASE_7_5_FINAL_REVIEW.md) ·
[Evaluation](docs/phase7_5_generalization_evaluation.md) ·
[Workbench screenshots](docs/phase7_5_workbench.md)

## Phase 8 specification-guided arithmetic

Opt in to engine 8 in the Mini-C workbench or API. Use typed examples and
optional input domains to guide bounded coefficient, predecessor and
scalar dependency repairs. The local worker supplies observed outcomes.
When the original matches all supplied tests, optional suggestions start
collapsed and remain available for manual review.

[Phase 8 review](docs/PHASE_8_FINAL_REVIEW.md) ·
[Holdout validation](docs/phase8_holdout_validation.md) ·
[Workbench screenshots](docs/phase8_workbench.md)

## Phase 8.5 branch-aware repair

Opt in to engine 85 in the Mini-C workbench or API. Trusted examples can guide
conditional arithmetic, integer interval guards, coordinated two-site
coefficient edits, and bounded affine counting repairs. The workbench shows
sampled branch paths, loop counts, and the source locations of coordinated
edits. Local verification and explicit approval use the existing isolated
worker and review flow.

[Phase 8.5 review](docs/PHASE_8_5_FINAL_REVIEW.md) ·
[Holdout validation](docs/phase8_5_holdout_validation.md) ·
[Workbench screenshots](docs/phase8_5_workbench.md)

## Phase 9 semantic robustness

Opt in to engine 9 in Mini-C analysis and local behavioral verification.
It recognizes equivalent loop layouts, summarizes invariant variable
steps and bounded scalar updates, and can propose two coordinated branch
edits. Static arithmetic failure hypotheses use trusted expected outputs.
Observed runtime context comes from the existing isolated worker. Review
and approval remain explicit and tied to the current source snapshot.

[Phase 9 review](docs/PHASE_9_FINAL_REVIEW.md) ·
[Independent defect provenance](docs/phase9_external_defect_review.md) ·
[Workbench captures](docs/phase9_workbench.md)

## Phase 9.5 control-flow repair

Opt in to engine 95 for evidence-backed entry guards, sampled window bounds,
lexical range starts and bounded pure helper or early-exit paths. The
workbench shows projected evidence and separately displays the restricted
worker's observed outcomes. Repairs require approval against the current source.

[Phase 9.5 review](docs/PHASE_9_5_FINAL_REVIEW.md) ·
[Upstream defect validation](docs/phase9_5_external_defect_validation.md) ·
[Workbench captures](docs/phase9_5_workbench.md)

## Phase 10 search repair

Select **Phase 10 search repair** to analyze fixed-array indexes, recursive and iterative intervals, expanding windows, derived origins and pure remainder helpers against supplied typed examples. The workbench shows source-located evidence and requires explicit approval of the complete repair. Isolated verification checks candidate behavior and reports original runtime failures separately from wrong outputs.

The frozen cohort includes four documented upstream defects, five injected faults and thirteen correct controls. [Final review](docs/PHASE_10_FINAL_REVIEW.md) · [Workbench screenshots](docs/phase10_workbench.md) · [Phase 10.5 readiness](docs/PHASE_10_5_READINESS.md)

## Phase 10.5 endpoint and array repair

Select **Phase 10.5 endpoint repair** for checked duplicate-aware search contracts, adjacent cells, distinctly ordered rotations, zero-input guards and derived aggregate ranges. The workbench shows source-located observations and applies a complete candidate only after explicit review.

Independent held-out worker tests accepted one of three adapted documented defects and all five injected faults. [Final review and reproductions](docs/PHASE_10_5_FINAL_REVIEW.md) · [Workbench screenshots](docs/phase10_5_workbench.md) · [Phase 11 readiness](docs/PHASE_11_READINESS.md)

## Phase 11 relational repair

Select **Phase 11 relational repair** for compiler-backed interpolation, bounded helper, cyclic-array and coordinated range reasoning over supplied typed examples. The workbench shows the underlying relations and a source diff. Runtime verification uses the private worker and the complete candidate requires explicit approval.

The evaluation separates fresh upstream defects, injected faults and historical diagnostics. [Final review](docs/PHASE_11_FINAL_REVIEW.md) · [Workbench screenshots](docs/phase11_workbench.md) · [Phase 11.5 readiness](docs/PHASE_11_5_READINESS.md)


## Phase 11.5 repair reliability

Select **Phase 11.5 repair reliability** for checked explicit endpoints, first minima in cyclic prefixes and coordinated range seed edits. Interpolation candidates can be compared through expectation-free worker probes and still require complete, source-bound approval.

[Final review](docs/PHASE_11_5_FINAL_REVIEW.md) · [Workbench](docs/phase11_5_workbench.md) · [Phase 12 readiness](docs/PHASE_12_READINESS.md)

## Phase 12 semantic state

Opt in to **Phase 12 semantic state** in the workbench. IntentForge builds on the Mini-C parser, binder, control-flow and reaching-definition analysis to show when a local value is initialized, which fixed-array cells are logically active, and which coordinate checks are established. Supported scalar and fixed-array Mini-C programs can produce bounded source edits backed by supplied examples. Full C uses Clang for static analysis. Interactive Mini-C execution requires the private worker. Ollama is optional.

Open **Phase 12 demo examples** for authored sources, expected results, a source-bound review and an abstention example. [Demo guide](docs/phase12_demo_guide.md) · [Workbench screenshots](docs/phase12_workbench.md) · [Startup and private Codespaces verification](docs/phase12_codespaces_validation.md)

```sh
python -m benchmarks.phase12_audit
python -m benchmarks.phase12_upstream --check
python -m benchmarks.phase12_evaluate --check
python -m benchmarks.phase12_evaluate --live --check  # private worker required
```

Phase 12 recovered three authored faults and an archived logical-empty case. Both fresh documented defects remained unresolved. [Measured results and release checklist](docs/PHASE_12_FINAL_REVIEW.md) · [Execution boundary](docs/phase12_security.md)
