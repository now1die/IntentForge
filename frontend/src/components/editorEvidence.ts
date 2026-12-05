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
  const range=(span:typeof program.nodes[number]["span"])=>new monaco.Range(
    span.start.line,span.start.column,span.end.line,span.end.column);
  const active=(target:monaco.editor.ITextModel)=>target===model && model.getValue()===code;
  const tokensByLine=new Map<number,{symbol:typeof program.bindings[number]; span:monaco.Range}[]>();
  for (const symbol of program.bindings) {
    const spans=symbol.references.flatMap(ref=>{
      const node=nodes.get(ref);
      return node ? [node.span] : [];
    });
    if (symbol.name_span) spans.push(symbol.name_span);
    for (const source of spans) {
      const span=range(source);
      const row=tokensByLine.get(span.startLineNumber) ?? [];
      row.push({symbol,span});
      tokensByLine.set(span.startLineNumber,row);
    }
  }
  const tokenAt=(position:monaco.Position)=>
    tokensByLine.get(position.lineNumber)?.find(({span})=>
      position.column>=span.startColumn && position.column<span.endColumn);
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
      const token=active(target) ? tokenAt(position) : undefined;
      if (!token) return null;
      const {symbol,span}=token;
      const location=symbol.declaration.start;
      return {range:span,contents:[{value:`**${symbol.name}** · ${symbol.type_name}\n\nScope ${symbol.scope} · declared at line ${location.line} · ${symbol.references.length} scoped references`,
        isTrusted:false,supportHtml:false}]};
    }}),
    monaco.languages.registerDefinitionProvider("cpp",{provideDefinition(target,position){
      const symbol=active(target) ? tokenAt(position)?.symbol : undefined;
      return symbol ? {uri:model.uri,range:range(symbol.name_span ?? symbol.declaration)} : null;
    }}),
    monaco.languages.registerReferenceProvider("cpp",{provideReferences(target,position,context){
      const symbol=active(target) ? tokenAt(position)?.symbol : undefined;
      if (!symbol) return [];
      return [...(context.includeDeclaration ? [{uri:model.uri,range:range(symbol.name_span ?? symbol.declaration)}] : []),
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
