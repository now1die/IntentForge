# Research graph exploration

Run Research Analysis, select a function, and use Find node to search block names or source excerpts. Next match centers the next result. Node type dims nonmatches while retaining graph connections. The graph supports top-to-bottom and left-to-right layouts, tab/arrow navigation, zoom, pan and focus. Larger graphs include an interactive minimap derived from the same coordinates.

Collapse a loop to its strongly connected block region. The collapsed graph retains and deduplicates incoming and outgoing transfers. Expand it to see the individual blocks and recorded execution edges. The SVG and PNG controls export the selected orientation in either the complete layout or current viewport. Exports use the visible graph's label text and semantic colors.

The Dataflow and Program Relationships sections expose lexical binding filters, source-linked may-dependencies, call arguments and global effects from the versioned Mini-C program evidence report. Historical profiles still retain their original evidence and interpretation.

The syntax, dependency and call graphs also provide local SVG and PNG downloads. Use Evidence layout to switch between directions, Find evidence node to locate the next label match, and a node's relationship buttons to follow adjacent evidence. The minimap and scroll pane show the same bounded layout. Visible viewport exports follow the scroll position. Complete layout exports include the bounded graph as displayed, including collapsed subtrees, and the original report remains available in the inspector.

Program State shows source-linked array initialization at block entry for supported local fixed arrays. Choose a function when the program contains multiple functions. Program Relationships identifies recursive components and flags incomplete transitive effects.

Select a call node to collapse or expand its arguments. The graph still shows the caller-to-call relationship and the number of hidden arguments. Selecting an expanded argument links to its expression in the compiler AST, including arguments written on a different line from the call. The keyboard walkthrough includes the original edge both before and after collapsing. [Walkthrough](../audit/phase15/animations/04b-call-argument-groups.mp4) · [Argument source](../audit/phase15/screenshots/research/argument-source.jpg)

In Program Relationships, follow a compiler-known call to its callee and switch to Dataflow for that function. The call graph shows possible global reads and writes from the compiler summary and links to declarations. Dataflow groups connected definition/use roles, including both roles of the same CFG block. Selecting a component collapses it to a labelled node, remaps any visible boundary links and leaves unrelated components available. Expanding restores the original nodes and links. [Dependency walkthrough](../audit/phase15/animations/04c-dependency-components.mp4)
