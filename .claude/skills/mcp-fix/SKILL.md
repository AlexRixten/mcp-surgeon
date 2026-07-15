---
name: mcp-fix
description: Apply minimal fixes for mcp-surgeon findings in a target MCP server's source, then re-run the surgeon to confirm the findings are cleared. Use when the user asks to fix, repair, or "make the surgeon green" for an MCP server they own. Triggers include "почини находки хирурга", "fix the mcp issues", "make mcp-surgeon pass". Closes the audit → fix → verify loop.
---

# mcp-fix

Close the loop: take mcp-surgeon findings, fix them at the source, and prove the
fix by re-running the surgeon. Only for servers the user owns.

## Steps

1. **Start from an audit.** If you don't have current findings, run `mcp-audit`
   first — never fix blind.
2. **Locate the source** of each finding. Findings name the `target` (tool
   name); find where that tool is defined/handled.
3. **Apply the MINIMAL fix** per finding:
   - `tool-has-description` → add a truthful, model-useful description.
   - `tool-schema-valid` → give the tool a proper `inputSchema` (`type:"object"`
     with real properties), never a stub that lies about the args.
   - `error-semantics` → the important one: make the failure honest. Set
     `isError: true` on the failure path, or stop emitting success text when the
     operation didn't succeed. **Do not** just reword the text to dodge the
     heuristic — fix the actual contract.
4. **Re-run the surgeon** against the rebuilt server and confirm the findings are
   gone:
   ```bash
   npx mcp-surgeon lint -- <command> [args...]
   ```
5. **Report** what changed (file + before/after) and the clean re-run output.
   If a finding can't be safely auto-fixed (needs a product decision), say so and
   leave it — don't paper over it.

## Guardrails

- Minimal, security-neutral edits. No behavior changes beyond the finding.
- `error-semantics` fixes must correct the real success/failure signal, not mask
  it. A masked lie is worse than a visible one.
