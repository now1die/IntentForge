# Intelligent editor

Analyze valid Mini-C to enable scoped Monaco navigation. F12 jumps to a backend binding declaration, Shift+F12 shows its references, and CodeLens links to a recorded use. Hover shows binding type, lexical scope and declaration location. Compiler markers still come directly from the C or Mini-C checker. The editor invalidates source-linked intelligence on edits.

Editor tools includes a minimap, up to 20 line bookmarks, source import/export, and an opt-in decoration for an active Intention candidate. Preview cannot apply an edit. Source import accepts UTF-8 .c, .mc and .txt files of at most 48 KB and 24,000 characters. An import confirms dirty-source replacement. Bookmarks follow line insertions and deletions where their location survives. Ambiguous anchors are cleared with a status message. Import does not compile, apply or execute the source. The command palette exposes common editor actions.

Local recovery is off until enabled in Settings. A bounded snapshot stores source, language and user-authored expectation fields only. Restore is explicit and requires fresh analysis. Clearing recovery removes source and the consent preference. Workbench verification and approvals are session evidence and are never serialized in draft storage.
