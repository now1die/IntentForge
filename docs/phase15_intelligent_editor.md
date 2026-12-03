# Intelligent editor

Analyze valid Mini-C to enable scoped Monaco navigation. F12 jumps to a backend binding declaration, Shift+F12 shows its references, and CodeLens links to a recorded use. Hover shows binding type, lexical scope and declaration location. Compiler markers still come directly from the C or Mini-C checker. The editor invalidates source-linked intelligence on edits.

Mini-C hover and navigation use the exact lexer token for each declaration name and the recorded AST spans for references. The command palette opens Monaco's reference viewer for the binding at the cursor or navigates directly to its declaration. When bookmarks exist, it offers a command for each line. [Scoped hover](../audit/phase15/screenshots/compiler/scoped-hover.jpg)

Editor tools includes a minimap, up to 20 line bookmarks, source import/export, and an opt-in decoration for an active Intention candidate. Preview cannot apply an edit. Source import accepts UTF-8 .c, .mc and .txt files of at most 48 KB and 24,000 characters. An import confirms dirty-source replacement. Bookmarks follow line insertions and deletions where their location survives. Ambiguous anchors are cleared with a status message. Import does not compile, apply or execute the source. The command palette exposes common editor actions.

Local recovery is off until enabled in Settings. A bounded snapshot stores source, language and user-authored expectation fields only. Restore is explicit and requires fresh analysis. Clearing recovery removes source and the consent preference. Workbench verification and approvals are session evidence and are never serialized in draft storage.

Quota or storage failures are reported while the current editor stays usable. When clearing an opted-in draft fails, Settings preserves the active preference and exposes the failure.

To inspect the active Intention candidate in the editor, open Editor tools and enable Inline repair preview. Removed text is struck through and proposed text appears next to it. Long or multiline insertions show a shortened first line. The candidate ID and its evidence link to the complete diff. Leaving the analysis source or updating the requirements clears the stale preview, and applying a repair still requires explicit approval. [Browser capture](../audit/phase15/screenshots/intention/inline-repair-preview.jpg)
