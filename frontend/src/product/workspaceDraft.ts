import type { IntentionMode } from "../types/compiler";

export type AuthoredIntention = {
  entry: string;
  mode: IntentionMode;
  rows: {args:string[];expected:string}[];
  fields: Record<string,string>;
};
export type WorkspaceDraft = {schema:1;code:string;language:"mini"|"clang";intention?:AuthoredIntention};
const fieldNames = ["description","returnExpression","condition","returnLocation","conditionLocation","domain","partial"];
const storageKey = "intentforge.source-draft.v1";
const consentKey = "intentforge.source-draft-consent.v1";
const maxBytes = 65_536;

export function authoredIntention(value: AuthoredIntention): AuthoredIntention {
  return {entry:value.entry.slice(0,80),mode:value.mode,rows:value.rows.slice(0,12).map(row=>({
    args:row.args.slice(0,16).map(arg=>arg.slice(0,32)),expected:row.expected.slice(0,32),
  })),fields:Object.fromEntries(fieldNames.flatMap(name=>typeof value.fields[name]==="string" ?
    [[name,value.fields[name].slice(0,2048)]] : []))};
}

export function draftConsent() {
  try {return localStorage.getItem(consentKey)==="true";} catch {return false;}
}
export function setDraftConsent(enabled:boolean) {
  try {
    if (enabled) localStorage.setItem(consentKey,"true");
    else {localStorage.removeItem(consentKey);localStorage.removeItem(storageKey);}
    return true;
  } catch {return false;}
}
export function readWorkspaceDraft(): WorkspaceDraft | null {
  if (!draftConsent()) return null;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw || raw.length>maxBytes) return null;
    const value = JSON.parse(raw) as WorkspaceDraft;
    if (value.schema!==1 || typeof value.code!=="string" || value.code.length>24_000
      || !["mini","clang"].includes(value.language)) return null;
    const authored=value.intention;
    if (authored) {
      if (typeof authored.entry!=="string" || !["code_only","examples","explicit","natural_language"].includes(authored.mode)
        || !authored.fields || typeof authored.fields!=="object" || !Array.isArray(authored.rows) || authored.rows.length>12
        || authored.rows.some(row=>!row || typeof row.expected!=="string" || !Array.isArray(row.args)
          || row.args.length>16 || row.args.some(arg=>typeof arg!=="string"))) return null;
    }
    return {schema:1,code:value.code,language:value.language,intention:authored ? authoredIntention(authored) : undefined};
  } catch {return null;}
}
export function writeWorkspaceDraft(value:WorkspaceDraft) {
  if (!draftConsent() || value.code.length>24_000) return false;
  try {
    const raw=JSON.stringify({schema:1,code:value.code,language:value.language,
      ...(value.intention ? {intention:authoredIntention(value.intention)} : {})});
    if (new TextEncoder().encode(raw).length>maxBytes) return false;
    localStorage.setItem(storageKey,raw);
    return true;
  } catch {return false;}
}
export function clearWorkspaceDraft() {
  try {localStorage.removeItem(storageKey);} catch { /* Storage may be unavailable. */ }
}
