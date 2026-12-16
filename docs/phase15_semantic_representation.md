# Program evidence schema 1

Send `{"language":"mini-c","code":"..."}` to `POST /api/v1/program-evidence`. The endpoint is analysis-only and uses the existing bounded Mini-C parser, checker, statement CFG, reaching definitions, state propagation and interprocedural summaries. Source revisions are SHA-256 over the exact UTF-8 source. AST and CFG ordinals are stable within a revision and schema. Scope-bound bindings are distinct even when names appear identical. Source positions carry UTF-16 line/column and UTF-8 byte offsets.

Definition-to-use edges are conservative may facts. The entry block can represent a parameter, a global, or an unknown reaching definition. Array extents describe physical allocation, and dependency analysis conservatively merges cells. Initialization state distinguishes must, may and uninitialized for supported bindings within completed state propagation. Path assumptions identify a binding, predicate and source block. Unknown effects and exceeded budgets produce partial analysis. Existing versioned profiles and research artifacts keep their original schemas.

Call summaries include direct sites, actual-to-formal argument dependencies, may-return dependencies, recursion classification and transitive possible global effects. Call summaries and path facts inherit their existing bounded fixed-point implementations. This schema does not imply whole-program proof, inferred intent, or observed execution.

The additive schema 1 fields preserve existing stable IDs. A function's `recursive_component` lists mutually reachable functions in the admitted direct call graph. A direct self-call can produce a one-member component. `effects_unknown` identifies a partial transitive effect summary. The array state at block entry exposes the physical capacity, definite initialization indices, possible initialization indices and the length of the consecutive definitely initialized prefix. It tracks local fixed arrays up to 32 cells and emits up to 96 block-and-binding observations per report. Branch joins intersect definite facts and union possible facts. This initialized prefix carries no assumption about the programmer's logical length. The separate Phase 12 logical-array evidence remains available in Program State.

## Inductive loop evidence

A function's additive `loop_invariants` field reports source-linked facts for initialized local integers in `for` loops whose body preserves the counter and in `while` loops with one unconditional constant-stride update. The checked comparison must be monotone along the update. The interval applies when the guard becomes false after at least one latch. The maximum latch count is a conservative signed 32-bit bound, and the analysis omits a fact if a possible latch can overflow. The Research Program State view links each fact to the associated CFG header.

## Logical array scan regions

The additive `array_regions` field identifies scoped fixed-array accesses indexed by an unmodified unit-stride induction variable under an unmodified integer length parameter. Each row links the loop header and the array and length bindings. A proven capacity bound records the source guards carried to the loop header. A conditional bound requires a length within physical capacity. The region describes the indexed scan, and its cells may still require initialization.

## Successful integer return bounds

The optional `successful_int_return` contract combines every reachable explicit integer return. It uses checked literals, local constants, retained integer guards and known intervals from direct forwarded returns. Three rounds allow up to two call levels. Checked addition, subtraction and multiplication compose narrower bounds. Expressions that change caller-local state during evaluation are omitted. A missing bound means the analysis established no narrower interval. The contract includes returns and direct callees for source navigation. The bound concerns successful return values and leaves termination and runtime faults unverified.

A guarded zero-based scan with one unconditional plain store to the indexed array sets `initializes_on_guard_exit`. This certifies the active prefix when the loop finishes through its guard. The conditional capacity, early break and compound-store cases leave the flag false.

Call sites expose optional `callee_global_effects` with possible read and write bindings for admitted transitive summaries. These sets describe the callee. Caller argument writes remain in the caller summary. A missing summary is shown as unknown, and Research links reported bindings to their declarations.

A loop invariant also exposes `entry_interval` and `entry_latch_bound` when every reachable non-back predecessor establishes a signed constant for the counter. The interval covers all those entry constants. The latch bound uses the farthest endpoint and includes zero when the guard is already false. Unknown entry values preserve the signed-domain bound.

The optional `array_read_preconditions` field describes direct returns from a local fixed-size array indexed by an unchanged integer parameter with a constant offset. It identifies the parameter interval necessary for that access to fit capacity. The analysis links source guards when they prove the range on the read path. Initialization retains its separate evidence, and the range applies only to paths that reach the read.

A straight-line function can also report `global_postconditions`. Its direct calls can import established global values through two call levels. Assigning a literal to a scalar global establishes its value. An intervening may-write drops the old fact, and an unconditional later assignment can reestablish it. Call-site values describe the callee boundary. The function values describe successful return after subsequent caller statements. Unsupported control flow leaves the evidence unavailable.

## Experimental response compatibility

The opt-in intention response uses a typed shared profile, source revision, status and candidate envelope. The legacy arithmetic profile retains its original fields and omission rules. The backend recomputes candidate digests against the report's original revision. The workbench accepts a private comparison only when both reported revisions, the selected entry point and the supplied vector values match the request. Applying a repair still follows the existing explicit approval workflow.
