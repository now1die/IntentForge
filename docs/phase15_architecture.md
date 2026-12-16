# IntentForge Phase 15 architecture

```mermaid
flowchart LR
    A["Optimus workspaces and Monaco"] --> B["Same-origin /api"]
    A --> C["Session history and consent-based local draft"]
    B --> D["FastAPI compiler and intention routes"]
    D --> E["Mini-C compiler, scoped AST, CFG and program evidence"]
    D --> F["Optional Clang analysis"]
    D --> G["Direct-local verification gateway"]
    G --> H["Owner-private Unix socket"]
    H --> I["Restricted Mini-C worker"]
    I --> A
    E --> A
    J["Frozen benchmark reports"] --> A
```

All five primary workspaces share the same source. Compiler markers, graph positions, evidence and worker traces link to source ranges and versioned identities. Source and requirement changes invalidate affected results. Repair review requires a compiler-valid candidate on the current source and the existing approval decision. Historical records may be inspected but must be restored as drafts before they can be analyzed again.

Source revisions hash the exact UTF-8 input, and analysis identity additionally hashes the profile and request requirements. Graph and AST identities are scoped to the revision. Runtime frame and instance IDs are local to one recording, while bindings have stable IDs across static and runtime evidence for that revision.

Interactive work is lazy. Monaco initializes on source pages or editable exercises, while the expanded Research dashboard, evidence diagrams, exported assets and playback controls load when used. Local storage distinguishes appearance preferences, anonymous exercise IDs and opted-in source drafts.
