import { lazy, Suspense, type ComponentProps } from "react";

const Editor = lazy(() => import("./CodeEditor").then(module => ({ default:module.CodeEditor })));

export function CodeEditor(props: ComponentProps<typeof Editor>) {
  return <Suspense fallback={<div className="editor-loading" role="status">Loading source editor…</div>}>
    <Editor {...props}/>
  </Suspense>;
}
