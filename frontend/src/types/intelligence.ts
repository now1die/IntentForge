import type { SourceSpan } from "./compiler";

export type EvidenceSpan = {
  file: string;
  start: { line: number; column: number; byte_offset: number };
  end: { line: number; column: number; byte_offset: number };
};
export const editorSpan = (span: EvidenceSpan): SourceSpan =>
  ({start:{...span.start,offset:0},end:{...span.end,offset:0}});

export type ProgramBlock = {
  id: string; ordinal: number; kind: string; span: EvidenceSpan; reachable: boolean;
  initialization: Record<string,string>; assumptions: [string,string,number,string,string][];
  array_state?: {binding:string;capacity:number;initialized_prefix:number;definitely_initialized:number[];
    possibly_initialized:number[]}[];
};
export type ProgramFunction = {
  id: string; name: string; span: EvidenceSpan; blocks: ProgramBlock[];
  edges: { id: string; source: string; target: string; kind: string }[];
  dependencies: { definition: string; use: string; binding: string; modality: "may" }[];
  call_sites: {target: string | null; span: EvidenceSpan; arguments: {
    position: number; parameter: string | null; dependencies: string[]; span?: EvidenceSpan | null;
  }[]; feeds_return: boolean; callee_result_inputs: number[] | null; callee_global_effects?: {reads:string[];writes:string[];established_values?:Record<string,number|boolean>} | null }[];
  return_parameter_inputs: number[]; global_reads: string[]; global_writes: string[];
  global_postconditions?:Record<string,number|boolean>;
  loop_invariants?: {header:string; binding:string; step:number; exit_relation:">="|"<="; exit_boundary:number;
    ordinary_exit_interval:[number,number]; maximum_latches:number;
    entry_interval?:[number,number] | null; entry_latch_bound?:number | null; entry_guard_exit_interval?:[number,number] | null}[];
  array_regions?: {header:string; binding:string; length_binding:string; first_index:number; capacity:number;
    bound_status:"proven"|"conditional"; guard_blocks:string[]; initializes_on_guard_exit?:boolean}[];
  array_read_preconditions?: {block:string; binding:string; parameter:string; offset:number;
    interval:[number,number]; guard_status:"covered"|"unproved"; guard_blocks:string[]}[];
  successful_int_return?: {interval:[number,number]; return_blocks:string[]; direct_callees:string[]} | null;
  recursion: string; recursive_component?: string[]; effects_unknown?: boolean; complete: boolean;
};
export type ProgramEvidence = {
  schema_version: 1; analysis: string; source: { revision: string }; status: string;
  nodes: { id: string; parent: string | null; kind: string; span: EvidenceSpan; binding: string | null; type_name: string | null }[];
  bindings: { id: string; name: string; kind: string; type_name: string; scope: string; declaration: EvidenceSpan;
    extent: number | null; references: string[]; name_span?: EvidenceSpan | null }[];
  functions: ProgramFunction[]; limitations: string[];
};

export type EvidenceItem = {
  id: string; kind: string; modality: string; label: string; provider: string;
  span?: EvidenceSpan | null; candidate?: string | null;
};
export type EvidenceNetwork = {
  schema_version: 1; source: {revision: string}; analysis: string; items: EvidenceItem[];
  relations: {source: string; target: string; kind: string}[];
};
export type ExperimentProfile = "phase15-contractual-v3" | "phase15-bounded-v4";
export type Experiment = {
  profile: string; revision: string; status: string; trials: number; clarification?:string;
  analysis?:string; entry?:string; vectors?:{arguments:(number|boolean)[];expected:number|boolean}[];
  hypotheses?: {id:string;operator:string;requirement_origin:string;function:string;span:EvidenceSpan;
    evidence:string[];validation:string;missing:string[]}[];
  candidates: {id: string; source: string; revision?: string; cost: number; edits: {span: EvidenceSpan; replacement: string; action: string; evidence?:string[]}[];
    validation: string}[];
  probes: {arguments: (number|boolean)[]; static_predictions: Record<string,number|boolean|null>}[];
  contract_domain?: {status:string; checked:number; size?:number; source_revision?:string;
    counterexample?:(number|boolean)[]; issue?:string|null};
  partial_observations?: {arguments: (number|boolean)[]; original_static_prediction: number|boolean|null}[];
};
