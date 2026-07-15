---
name: mcp-spec-expert
description: Deep reference for the Model Context Protocol (MCP) spec — tools/resources/prompts shapes, tools/list and tools/call semantics, isError vs content, capability negotiation on initialize, stdio and Streamable HTTP transports, and differences between protocol versions. Load before writing or changing any mcp-surgeon lint rule, or when reasoning about what an MCP server is *supposed* to do. The spec is version-sensitive; recall is unreliable — ground rules in the spec, not memory.
---

# MCP Spec Expert

Ground every mcp-surgeon rule in the actual Model Context Protocol spec, not
recollection. A rule that lints against a misremembered spec produces false
findings and erodes trust in the tool.

## Use this skill

Consult it **before** authoring or editing a rule, and when a rule's correctness
depends on precise protocol semantics. Pull only what the current rule needs.

## Core semantics to get right

- **`tools/call` result envelope.** `content: Array<{type, ...}>` carries the
  payload; `isError: boolean` signals a tool-level (not protocol-level) error.
  The distinction between a protocol error (JSON-RPC error object) and a
  tool-execution error (`isError: true` in a normal result) is the crux of the
  `error-semantics` rule.
- **`tools/list`.** Each tool: `name`, optional `description`, `inputSchema`
  (JSON Schema, `type: "object"`). Optional `annotations` (readOnlyHint, etc.).
- **Capabilities.** `initialize` negotiates `capabilities`; a server advertising
  `tools` should actually list tools. Declared-but-empty is a smell.
- **Resources & prompts.** `resources/list` + `resources/read` (uri-addressed);
  `prompts/list` + `prompts/get`. Future rule surface.
- **Transports.** stdio (what mcp-surgeon uses today) and Streamable HTTP.

## Before shipping a rule

- Confirm the field names and shapes against the current spec version.
- Note any version differences the rule must tolerate.
- Prefer checks that are unambiguous per the spec; leave heuristics (like
  `error-semantics`) clearly labeled as heuristics with a low false-positive bar.

## References

Add spec excerpts under `references/` as rules grow (e.g. `references/tools.md`,
`references/transports.md`) so future rule work loads only the relevant slice.
