import { useEffect, useRef } from "react";
import Editor, { loader, type OnMount } from "@monaco-editor/react";
// Editor core plus a visual colorizer only. No language services are imported.
import * as monaco from "monaco-editor/editor/editor.api";
import "monaco-editor/languages/definitions/cpp/register";
// The hover widget renders messages attached to backend-owned markers. It does
// not register a language service or infer diagnostics in the browser.
import "monaco-editor/editor/contrib/hover/browser/hoverContribution";
import EditorWorker from "monaco-editor/editor/editor.worker?worker";
import type { ClangDiagnostic } from "../types/clang";
import type { Diagnostic } from "../types/compiler";

self.MonacoEnvironment = { getWorker: () => new EditorWorker() };
loader.config({ monaco });
monaco.editor.defineTheme("minic-dark", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "B7A7DC" },
    { token: "number", foreground: "D9B783" },
    { token: "comment", foreground: "72807B" },
  ],
  colors: {
    "editor.background": "#151819",
    "editor.foreground": "#D7DEDB",
    "editorLineNumber.foreground": "#626D69",
    "editorLineNumber.activeForeground": "#B9C6BF",
    "editor.lineHighlightBackground": "#1B2120",
    "editor.selectionBackground": "#314940",
    "editorCursor.foreground": "#97D4B5",
    "editorIndentGuide.background1": "#252D29",
    "editorError.foreground": "#EAA097",
    "editorWarning.foreground": "#DCC58F",
  },
});
monaco.editor.defineTheme("intentforge-dark", {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "keyword", foreground: "A9BFFF" },
    { token: "number", foreground: "E6C689" },
    { token: "comment", foreground: "8C9AB2" },
  ],
  colors: {
    "editor.background": "#191C22",
    "editorGutter.background": "#191C22",
    "editor.foreground": "#E6EDF9",
    "editorLineNumber.foreground": "#a0a7b5",
    "editorLineNumber.activeForeground": "#E6EDF9",
    "editor.lineHighlightBackground": "#23272f",
    "editor.selectionBackground": "#253B66",
    "editorCursor.foreground": "#ABC2FF",
    "editorIndentGuide.background1": "#303B50",
    "editorError.foreground": "#EAA097",
    "editorWarning.foreground": "#DCC58F",
  },
});
export type EditorHandle = monaco.editor.IStandaloneCodeEditor;
export function CodeEditor({
  code,
  onChange,
  diagnostics,
  onReady,
  readOnly = false,
  fullC = false,
  clangDiagnostics,
  editorial = false,
  appliedLines,
  traceLine,
}: {
  code: string;
  onChange?: (value: string) => void;
  diagnostics?: Diagnostic[];
  onReady?: (editor: EditorHandle) => void;
  readOnly?: boolean;
  fullC?: boolean;
  clangDiagnostics?: ClangDiagnostic[];
  editorial?: boolean;
  appliedLines?: number[];
  traceLine?: number;
}) {
  const editorRef = useRef<EditorHandle | null>(null);
  const safeDiagnostics = diagnostics ?? [];
  const markers = (editor: EditorHandle) => {
    const model = editor.getModel();
    if (!model) return;
    monaco.editor.setModelMarkers(
      model,
      "backend",
      fullC ? (clangDiagnostics ?? []).flatMap((d) => {
        if (!d.span || d.span.file !== "main.c") return [];
        const { start, end } = d.span;
        return [{
          severity: d.severity === "warning" ? monaco.MarkerSeverity.Warning : d.severity === "note"
            ? monaco.MarkerSeverity.Info : monaco.MarkerSeverity.Error,
          message: d.message, source: "Clang", code: d.code ?? undefined,
          startLineNumber: start.line, startColumn: start.column,
          endLineNumber: end.line, endColumn: end.line === start.line ? Math.max(end.column, start.column + 1) : end.column,
        }];
      }) : safeDiagnostics.map((d) => ({
        severity:
          d.severity === "warning"
            ? monaco.MarkerSeverity.Warning
            : monaco.MarkerSeverity.Error,
        message: d.message,
        code: d.code,
        source: `Mini-C backend / ${d.phase}`,
        startLineNumber: d.span.start.line,
        startColumn: d.span.start.column,
        endLineNumber: d.span.end.line,
        endColumn:
          d.span.end.line === d.span.start.line
            ? Math.max(d.span.end.column, d.span.start.column + 1)
            : d.span.end.column,
      })),
    );
  };
  useEffect(() => {
    if (editorRef.current) markers(editorRef.current);
  }, [diagnostics, fullC, clangDiagnostics]);
  useEffect(() => {
    if (!appliedLines?.length || !editorRef.current) return;
    const editor = editorRef.current;
    const model = editor.getModel();
    if (!model) return;
    const lines = appliedLines.filter(line=>line<=model.getLineCount());
    if (!lines.length) return;
    const decorations = editor.createDecorationsCollection(lines.map(line => ({
      range: new monaco.Range(line,1,line,1), options:{isWholeLine:true,className:"repair-line-update"},
    })));
    editor.revealLineInCenter(lines[0],matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 0);
    const timer = window.setTimeout(()=>decorations.clear(),1600);
    return ()=>{clearTimeout(timer);decorations.clear();};
  },[code,appliedLines]);
  useEffect(()=>{
    const editor=editorRef.current;
    if (!editor || !traceLine || traceLine<1 || traceLine>(editor.getModel()?.getLineCount() ?? 0)) return;
    const decorations=editor.createDecorationsCollection([{
      range:new monaco.Range(traceLine,1,traceLine,1),
      options:{isWholeLine:true,className:"trace-source-line"},
    }]);
    editor.revealLineInCenterIfOutsideViewport(traceLine,monaco.editor.ScrollType.Immediate);
    return ()=>decorations.clear();
  },[traceLine,code]);
  const onMount: OnMount = (editor) => {
    editorRef.current = editor;
    markers(editor);
    onReady?.(editor);
  };
  return (
    <Editor
      value={code}
      language="cpp"
      theme={editorial ? "intentforge-dark" : "minic-dark"}
      onChange={(value) => onChange?.(value ?? "")}
      onMount={onMount}
      loading={<div className="empty">Loading code editor…</div>}
      options={{
        readOnly,
        ariaLabel: readOnly
          ? "Corrected source preview"
          : fullC ? "C source editor" : "Mini-C source editor",
        automaticLayout: true,
        fontFamily: "Geist Mono, Consolas, monospace",
        fontSize: 14,
        lineHeight: editorial ? 23 : 25,
        padding: editorial ? {top:14,bottom:14} : {top:22,bottom:20},
        tabSize: 4,
        insertSpaces: true,
        lineNumbers: "on",
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        overviewRulerLanes: 0,
        renderLineHighlight: "line",
        folding: false,
        glyphMargin: false,
        quickSuggestions: false,
        suggestOnTriggerCharacters: false,
        wordBasedSuggestions: "off",
        parameterHints: { enabled: false },
        inlineSuggest: { enabled: false },
        lightbulb: { enabled: monaco.editor.ShowLightbulbIconMode.Off },
        codeLens: false,
        autoClosingBrackets: "never",
        autoClosingQuotes: "never",
        autoClosingComments: "never",
        autoSurround: "never",
        autoIndent: "keep",
        formatOnPaste: false,
        formatOnType: false,
        matchBrackets: "never",
        bracketPairColorization: { enabled: false },
        guides: { bracketPairs: false, indentation: true },
        occurrencesHighlight: "off",
        selectionHighlight: false,
        contextmenu: false,
        renderValidationDecorations: "on",
        stickyScroll: { enabled: false },
      }}
    />
  );
}
