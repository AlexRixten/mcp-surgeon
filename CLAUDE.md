# CLAUDE.md

Guidance for Claude Code (and any AI runner) working in this repo.

Agent & session guardrails (apply-always):

@AGENTS.md

## What this is

`mcp-surgeon` — **"eslint + vitest for your MCP server."** A zero-config CLI that
connects to a Model Context Protocol server, runs a set of lint rules against
its advertised surface and its responses, and reports problems that Anthropic's
manual Inspector cannot catch — chiefly **silent failures** (a tool returns
`isError: false` with a body that actually describes a failure).

Distribution is `npx mcp-surgeon` / `npm i -D mcp-surgeon`. It is a dev tool: pure
Node/TS, no container, no service. See the product invariant in AGENTS.md.

## Layout

```
src/
  index.ts          # CLI entry — `mcp-surgeon lint -- <command> [args...]`
  client.ts         # connect to a target MCP server over stdio (withServer)
  runner.ts         # run static rules over the tool surface
  harness.ts        # derive probe args + call each tool live (--call)
  report.ts         # format findings + CI exit code
  rules/
    types.ts        # Finding / Severity / ToolInfo / ToolResult / StaticRule
    error-semantics.ts   # FLAGSHIP: silent-failure detector (pure fn)
    static-rules.ts      # tool-has-description, tool-schema-valid
    index.ts        # rule registry / barrel
test/
  fixtures/bad-server.mjs   # deliberately broken MCP server (dogfooding)
  *.test.ts               # every rule has a fires / does-not-fire test
.claude/skills/     # dev skills + operational skills (see below)
```

## How to run

```bash
npm install
npm test                 # vitest — every rule's fires/does-not-fire cases
npm run doctor:fixture   # dogfood: lint the broken fixture server
npm run build            # tsc -> dist/ (publishable bin)
# lint any server:
npx tsx src/index.ts lint --call -- node path/to/server.js
```

## Skills

Two floors of skills live in `.claude/skills/`:

| Skill | Floor | Use when |
|---|---|---|
| `mcp-spec-expert` | dev | Before writing/changing any rule — ground it in the MCP spec |
| `rule-author` | dev | Adding a new rule (interface + fixture + registry + test) |
| `mcp-audit` | operate | "Run the surgeon on this MCP server" — lint a target + interpret |
| `mcp-fix` | operate | "Fix what the surgeon found" — apply minimal fixes + re-verify |

`mcp-audit` + `mcp-fix` are the shipped operational loop (audit → fix → verify)
and are a headline feature: install the package and your AI agent can audit and
repair an MCP server for you.

## Roadmap (short)

- **Now:** static rules + dynamic call harness (`--call`) — `error-semantics` fires live — + stdio transport.
- **Next:**
  - **Lint the RAW `tools/list` response**, not the SDK-parsed one. The
    high-level SDK client validates/coerces the response, so a server cannot
    surface an invalid `inputSchema.type` through it — schema rules are only
    reachable against the raw JSON-RPC payload. Use a low-level transport read.
  - `mcp-surgeon test` snapshot API, GitHub Action.
- **Later:** Streamable HTTP transport, resources/prompts rules, `fixture-server`
  skill for generating bad servers.
