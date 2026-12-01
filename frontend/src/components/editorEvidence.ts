import * as monaco from "monaco-editor/editor/editor.api";
import type { ProgramEvidence } from "../types/intelligence";
import type { IntentionCandidate } from "../types/compiler";

export type EditorEvidence = {code:string;program:ProgramEvidence};
export type InlinePreview = Pick<IntentionCandidate,"id"|"edits"|"evidence"> & {source:string};

export function registerEvidence(editor:monaco.editor.IStandaloneCodeEditor, evidence:EditorEvidence, command:string) {
  const model=editor.getModel();
  if (!model) return () => {};
  const {code,program}=evidence;
  const nodes=new Map(program.nodes.map(node=>[node.id,node]));
  const symbols=new Map(program.bindings.map(symbol=>[symbol.id,symbol]));
  const range=(span:typeof program.nodes[number]["span"])=>new monaco.Range(
    span.start.line,span.start.column,span.end.line,span.end.column);
  const active=(target:monaco.editor.ITextModel)=>target===model && model.getValue()===code;
  const bindingAt=(position:monaco.Position)=>{
    const matches=program.nodes.filter(node=>node.binding && range(node.span).containsPosition(position))
      .sort((a,b)=>(a.span.end.byte_offset-a.span.start.byte_offset)-(b.span.end.byte_offset-b.span.start.byte_offset));
    return symbols.get(matches[0]?.binding ?? "");
  };
  const commandRegistration=monaco.editor.registerCommand(command,(_accessor,line:number,column:number)=>{
    if (active(model)) {
      editor.setPosition({lineNumber:line,column});
      editor.revealLineInCenter(line);
      editor.focus();
    }
  });
  const registrations=[
    commandRegistration,
    monaco.languages.registerHoverProvider("cpp",{provideHover(target,position){
      const symbol=active(target) ? bindingAt(position) : undefined;
      if (!symbol) return null;
      const location=symbol.declaration.start;
      return {contents:[{value:`**${symbol.name}** · ${symbol.type_name}\n\nScope ${symbol.scope} · declared at line ${location.line} · ${symbol.references.length} scoped references`,
        isTrusted:false,supportHtml:false}]};
    }}),
    monaco.languages.registerDefinitionProvider("cpp",{provideDefinition(target,position){
      const symbol=active(target) ? bindingAt(position) : undefined;
      return symbol ? {uri:model.uri,range:range(symbol.declaration)} : null;
    }}),
    monaco.languages.registerReferenceProvider("cpp",{provideReferences(target,position,context){
      const symbol=active(target) ? bindingAt(position) : undefined;
      if (!symbol) return [];
      return [...(context.includeDeclaration ? [{uri:model.uri,range:range(symbol.declaration)}] : []),
        ...symbol.references.flatMap(ref=>{
          const node=nodes.get(ref);
          return node ? [{uri:model.uri,range:range(node.span)}] : [];
        })];
    }}),
    monaco.languages.registerCodeLensProvider("cpp",{provideCodeLenses(target){
      const lenses=active(target) ? program.bindings.filter(symbol=>symbol.references.length>0).slice(0,40).map(symbol=>{
        const first=nodes.get(symbol.references[0])?.span.start ?? symbol.declaration.start;
        return {range:range(symbol.declaration),command:{id:command,title:
          `${symbol.references.length} scoped reference${symbol.references.length===1?"":"s"} · first use`,
          arguments:[first.line,first.column]}};
      }) : [];
      return {lenses,dispose(){}};
    }}),
  ];
  return ()=>registrations.forEach(item=>item.dispose());
}
