import type { Finding, ToolInfo, ToolResult } from "./rules/types.js";
import type { ServerApi } from "./client.js";
import { detectErrorSemantics } from "./rules/error-semantics.js";

/**
 * Conservative read-only verb prefixes. Used only as a fallback when the tool
 * declares no annotations. A tool is included only if we have positive evidence
 * it is safe — an unknown verb is treated as unsafe and skipped.
 */
const READ_ONLY_NAME =
  /^(list|get|search|read|find|query|describe|fetch|count|lookup|ping|status|check)(_|$)/i;

/**
 * Is a tool safe to probe in read-only mode? Spec annotations are authoritative
 * when present; otherwise fall back to a conservative name heuristic. Anything
 * we cannot positively vouch for is treated as NOT read-only (skipped).
 */
export function isReadOnly(tool: ToolInfo): boolean {
  const a = tool.annotations;
  if (a?.readOnlyHint === true) return true; // spec: explicitly safe
  if (a?.readOnlyHint === false) return false; // spec: explicitly not
  if (a?.destructiveHint === true) return false; // spec: may destroy
  return READ_ONLY_NAME.test(tool.name); // heuristic fallback
}

/**
 * Derive minimal arguments for a probe call from the tool's declared
 * inputSchema: fill ONLY `required` properties, with typed placeholders.
 * The probe should be the least intrusive call the schema allows.
 */
export function deriveArgs(schema: unknown): Record<string, unknown> {
  if (!schema || typeof schema !== "object") return {};
  const s = schema as {
    properties?: Record<string, unknown>;
    required?: string[];
  };
  const args: Record<string, unknown> = {};
  for (const key of s.required ?? []) {
    args[key] = placeholder(s.properties?.[key]);
  }
  return args;
}

function placeholder(prop: unknown): unknown {
  if (!prop || typeof prop !== "object") return "probe";
  const p = prop as {
    type?: string;
    enum?: unknown[];
    default?: unknown;
  };
  if (p.default !== undefined) return p.default;
  if (Array.isArray(p.enum) && p.enum.length > 0) return p.enum[0];
  switch (p.type) {
    case "string":
      return "probe";
    case "number":
    case "integer":
      return 0;
    case "boolean":
      return false;
    case "array":
      return [];
    case "object":
      return deriveArgs(prop);
    default:
      return "probe";
  }
}

/**
 * Call every advertised tool once with derived args and run response rules on
 * the LIVE result. Opt-in via `lint --call`: invoking tools can have side
 * effects on a real server, so the static pass never does this implicitly.
 */
export async function probeTools(
  api: ServerApi,
  tools: ToolInfo[],
): Promise<Finding[]> {
  const findings: Finding[] = [];
  for (const tool of tools) {
    let result: ToolResult;
    try {
      result = await api.callTool(tool.name, deriveArgs(tool.inputSchema));
    } catch {
      // A protocol-level failure (JSON-RPC error) is an HONEST signal — the
      // opposite of the silent lie error-semantics hunts. Not a finding.
      continue;
    }
    findings.push(...detectErrorSemantics(tool.name, result));
  }
  return findings;
}
