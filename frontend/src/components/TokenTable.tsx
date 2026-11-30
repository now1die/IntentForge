import { useState } from "react";
import type { SourceSpan, Token } from "../types/compiler";
const keywords = new Set("INT FLOAT CHAR BOOL VOID IF ELSE WHILE FOR BREAK CONTINUE RETURN TRUE FALSE".split(" "));
const punctuation = new Set("SEMICOLON COMMA DOT LPAREN RPAREN LBRACE RBRACE LBRACKET RBRACKET".split(" "));

export function tokenClass(type: string) {
  if (keywords.has(type)) return "Keyword";
  if (type === "IDENTIFIER") return "Identifier";
  if (type.endsWith("_LITERAL")) return "Literal";
  if (punctuation.has(type)) return "Punctuation";
  return "Operator";
}

export function TokenTable({ tokens, product = false, onLocate }: { tokens: Token[] | null; product?: boolean; onLocate?: (span: SourceSpan)=>void }) {
  const [selected,setSelected]=useState<number | null>(null);
  return tokens ? (
    <table>
      <caption className="sr-only">Compiler token stream</caption>
      <thead>
        <tr>
          <th>#</th>
          <th>TYPE</th>
          <th>LEXEME</th>
          <th>LINE</th>
          <th>COLUMN</th>
        </tr>
      </thead>
      <tbody>
        {tokens.map((t, i) => (
          <tr key={i} data-token-selected={selected===i || undefined}>
            <td className="muted">{i + 1}</td>
            <td className="accent">{t.type}</td>
            <td>{product ? <code className="token-lexeme" data-class={tokenClass(t.type)}>{t.lexeme}</code> : t.lexeme}</td>
            <td>{onLocate ? <button type="button" className="token-location" aria-label={`Locate ${t.type} ${t.lexeme} at line ${t.line}, column ${t.column}`}
              onClick={()=>{setSelected(i); onLocate(t.span);}}>{t.line}</button> : t.line}</td>
            <td>{t.column}</td>
          </tr>
        ))}
      </tbody>
    </table>
  ) : (
    <div className="empty">
      Open this tab to fetch the backend token stream.
    </div>
  );
}
