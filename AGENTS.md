# Agent guidance

Read [CLAUDE.md](CLAUDE.md) before working in this repository. It is the shared
source of truth for commands, architecture, conventions, and known pitfalls.
Keep shared guidance there rather than duplicating it here.

<!-- CODEGRAPH_START -->
## CodeGraph

If `.codegraph/` exists at the repository root, use CodeGraph before text searches
or file reads to locate or understand code:

- Use the `codegraph_explore` MCP tool when available; name a file or symbol to
  request its current source and call paths.
- Otherwise run `codegraph explore "<symbol names or question>"`.

If `.codegraph/` is absent, skip CodeGraph. Indexing is the user's decision.
<!-- CODEGRAPH_END -->
