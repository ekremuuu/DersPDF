# Graphify

Use the local project graph at `graphify-out/graph.json` when investigating DersPDF. Start structural lookups with `graphify def`, `graphify callers`, `graphify callees`, or `graphify outline`. Use `graphify query` for broader architecture questions and inspect the relevant source lines before editing.

After every code change, run `graphify update .` from the repository root, even when the changes have yet to be committed. The update is a local AST pass. Use the installed `/graphify` skill when a full rebuild or detailed graph query is needed.
