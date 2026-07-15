---
name: mcp-audit
description: Run mcp-surgeon against a target MCP server and interpret the results. Use when the user asks to audit, check, lint, or "run the surgeon on" an MCP server — theirs or a third party's. Triggers include "проверь мой mcp-сервер", "audit this MCP server", "запусти хирурга на …", "lint my mcp". Locates/launches the target over stdio, runs the lint rules, and reports findings by severity with concrete fixes.
---

# mcp-audit

Operate mcp-surgeon on a target MCP server and turn raw findings into a clear,
prioritized report.

## Steps

1. **Identify the target.** Ask for (or infer) how the server launches over
   stdio — e.g. `node dist/index.js`, `npx -y some-mcp-server`, or a path in the
   repo. If it's a local project, prefer its built entry point.
2. **Run the surgeon:**
   ```bash
   npx mcp-surgeon lint -- <command> [args...]
   # from this repo during dev:
   npx tsx src/index.ts lint -- <command> [args...]
   ```
3. **Interpret.** Group findings by severity. For each:
   - what the rule caught, in one line,
   - why it bites (silent success, model can't call the tool, invalid schema),
   - the concrete fix.
4. **Prioritize.** `error` first (these fail CI and mislead callers), then
   `warning`. Call out `error-semantics` hits loudly — they are the silent lies.
5. **Offer the next step.** If the user owns the server, offer to run `mcp-fix`
   to apply the fixes and re-verify.

## Notes

- Read-only: auditing never edits the target. Fixing is a separate, explicit step
  (`mcp-fix`).
- If the server won't start over stdio, surface the launch error verbatim — a
  server that can't `initialize` is finding #1.
