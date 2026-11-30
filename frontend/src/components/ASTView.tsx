import type { AstNode, SourceSpan } from "../types/compiler";
function Branch({ name, value, onLocate }: { name: string; value: unknown; onLocate?: (span:SourceSpan)=>void }) {
  if (name === "span" || value === null) return null;
  if (typeof value !== "object")
    return (
      <div className="tree-value">
        <span>{name}</span>
        <code>{String(value)}</code>
      </div>
    );
  const entries = Array.isArray(value)
    ? value.map((item, i) => [String(i), item] as const)
    : Object.entries(value);
  const nodeName =
    !Array.isArray(value) && "node" in value ? String(value.node) : name;
  const span = "span" in value ? value.span as SourceSpan : null;
  return (
    <details
      open={name === "root" || name === "functions"}
      className="tree-branch"
    >
      <summary>
        {nodeName}{" "}
        <span>
          {Array.isArray(value)
            ? `${value.length} items`
            : name === "root"
              ? "AST"
              : name}
        </span>
      </summary>
      <div>
        {onLocate && span?.start && <button type="button" onClick={()=>onLocate(span)}>Go to line {span.start.line}</button>}
        {entries
          .filter(([key]) => key !== "node")
          .map(([key, item]) => (
            <Branch key={key} name={key} value={item} onLocate={onLocate} />
          ))}
      </div>
    </details>
  );
}
export function ASTView({ ast, onLocate }: { ast: AstNode | null; onLocate?: (span:SourceSpan)=>void }) {
  return ast ? (
    <div className="tree">
      <Branch name="root" value={ast} onLocate={onLocate} />
    </div>
  ) : (
    <div className="empty">
      AST unavailable. Analyze syntactically valid source to build the tree.
    </div>
  );
}
