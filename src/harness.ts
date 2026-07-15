import type { Finding, ToolInfo, ToolResult } from "./rules/types.js";
import type { ServerApi } from "./client.js";
import { detectErrorSemantics } from "./rules/error-semantics.js";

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
