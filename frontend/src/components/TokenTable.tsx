import type { Token } from "../types/compiler";
const keywords = new Set("INT FLOAT CHAR BOOL VOID IF ELSE WHILE FOR BREAK CONTINUE RETURN TRUE FALSE".split(" "));
const punctuation = new Set("SEMICOLON COMMA DOT LPAREN RPAREN LBRACE RBRACE LBRACKET RBRACKET".split(" "));

export function tokenClass(type: string) {
  if (keywords.has(type)) return "Keyword";
  if (type === "IDENTIFIER") return "Identifier";
  if (type.endsWith("_LITERAL")) return "Literal";
  if (punctuation.has(type)) return "Punctuation";
  return "Operator";
}

export function TokenTable({ tokens, product = false }: { tokens: Token[] | null; product?: boolean }) {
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
          <tr key={i}>
            <td className="muted">{i + 1}</td>
            <td className="accent">{t.type}</td>
            <td>{product ? <code className="token-lexeme" data-class={tokenClass(t.type)}>{t.lexeme}</code> : t.lexeme}</td>
            <td>{t.line}</td>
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
