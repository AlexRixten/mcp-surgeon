export type Severity = "error" | "warning";

export interface Finding {
  rule: string;
  severity: Severity;
  /** Human-readable, actionable message naming the fix. */
  message: string;
  /** What the problem is attached to: a tool name, a resource uri, or "server". */
  target: string;
}

/** A `tools/call` result, narrowed to what rules inspect. */
export interface ToolResult {
  isError?: boolean;
  content?: Array<{ type: string; text?: string }>;
}

/** MCP tool behavior hints (all optional; a server may set none). */
export interface ToolAnnotations {
  /** The tool does not modify its environment. */
  readOnlyHint?: boolean;
  /** The tool may perform destructive updates (only meaningful if not read-only). */
  destructiveHint?: boolean;
}

/** Minimal shape of a tool as returned by `tools/list`. */
export interface ToolInfo {
  name: string;
  description?: string;
  inputSchema?: unknown;
  annotations?: ToolAnnotations;
}

/** A static rule inspects the server's advertised surface (tools/resources/prompts). */
export interface StaticRule {
  name: string;
  check(ctx: { tools: ToolInfo[] }): Finding[];
}
