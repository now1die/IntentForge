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
};
export type ProgramFunction = {
  id: string; name: string; span: EvidenceSpan; blocks: ProgramBlock[];
  edges: { id: string; source: string; target: string; kind: string }[];
  dependencies: { definition: string; use: string; binding: string; modality: "may" }[];
  call_sites: {target: string | null; span: EvidenceSpan; arguments: {
    position: number; parameter: string | null; dependencies: string[];
  }[]; feeds_return: boolean; callee_result_inputs: number[] | null }[];
  return_parameter_inputs: number[]; global_reads: string[]; global_writes: string[];
  recursion: string; complete: boolean;
};
export type ProgramEvidence = {
  schema_version: 1; analysis: string; source: { revision: string }; status: string;
  nodes: { id: string; parent: string | null; kind: string; span: EvidenceSpan; binding: string | null; type_name: string | null }[];
  bindings: { id: string; name: string; kind: string; type_name: string; scope: string; declaration: EvidenceSpan;
    extent: number | null; references: string[] }[];
  functions: ProgramFunction[]; limitations: string[];
};
