# Research graph exploration

Run Research Analysis, select a function, and use Find node to search block names or source excerpts. Next match centers the next result. Node type dims nonmatches while retaining graph connections. The graph supports top-to-bottom and left-to-right layouts, tab/arrow navigation, zoom, pan and focus. Larger graphs include an interactive minimap derived from the same coordinates.

Collapse a loop to its strongly connected block region. The collapsed graph retains and deduplicates incoming and outgoing transfers. Expand it to see the individual blocks and recorded execution edges. The SVG and PNG controls export the selected orientation in either the complete layout or current viewport. Exports use the visible graph's label text and semantic colors.

The Dataflow and Program Relationships sections expose lexical binding filters, source-linked may-dependencies, call arguments and global effects from the versioned Mini-C program evidence report. Historical profiles still retain their original evidence and interpretation.

The syntax, dependency and call graphs also provide local SVG and PNG downloads. Use Evidence layout to switch between directions, Find evidence node to locate the next label match, and a node's relationship buttons to follow adjacent evidence. The minimap and scroll pane show the same bounded layout. Visible viewport exports follow the scroll position. Complete layout exports include the bounded graph as displayed, including collapsed subtrees, and the original report remains available in the inspector.

Program State shows source-linked array initialization at block entry for supported local fixed arrays. Choose a function when the program contains multiple functions. Program Relationships identifies recursive components and flags incomplete transitive effects.
