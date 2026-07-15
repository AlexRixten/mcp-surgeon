# mcp-surgeon

> **eslint + vitest for your MCP server.** Catches silent failures before your users do.

MCP servers fail quietly. A tool returns `isError: false` with a body that says
`"Context added"` — but nothing was written. The model believes it succeeded.
The user believes it succeeded. Nobody finds out until the data is missing.

Anthropic's Inspector is a great manual debugger, but it can't catch this: it
transports the response, it doesn't read intent out of it. `mcp-surgeon` does —
in your terminal, in CI, in seconds.

## Quick start

```bash
npx mcp-surgeon lint -- node dist/index.js
```

```
  ⚠ [tool-has-description] no_desc: Tool "no_desc" has no description. ...
  ✖ [tool-schema-valid] bad_schema: inputSchema.type must be "object" ...

mcp-surgeon: 1 error(s), 1 warning(s).
```

No Docker. No service. Just Node.

## Rules (v0)

| Rule | Severity | Catches |
|---|---|---|
| `error-semantics` | error | `isError:false` on a response that describes a failure (the silent lie) |
| `tool-schema-valid` | error | Missing / non-object `inputSchema` |
| `tool-has-description` | warning | Tools the model can't reason about |

## Use it from your AI agent

`mcp-surgeon` ships Claude Code skills — `mcp-audit` (lint a server + interpret)
and `mcp-fix` (apply the fixes + re-verify). Install the package and just ask
your agent to audit your MCP server.

## Status

Early. `error-semantics` + static rules + stdio transport work today. Dynamic
call harness, `mcp-surgeon test` snapshots, and a GitHub Action are next.

MIT.
