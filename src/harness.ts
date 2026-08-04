import type { Finding, ToolInfo, ToolResult } from "./rules/types.js";
import type { ServerApi } from "./client.js";
import { detectErrorSemantics } from "./rules/error-semantics.js";

/** Verbs that name a read action. Used only as a fallback (no annotations). */
const READ_VERB = new Set([
  "list", "get", "search", "read", "find", "query",
  "describe", "fetch", "count", "lookup", "ping", "status", "check",
]);

/**
 * Verbs that name a write action. A tool whose name contains any of these is
 * never treated as read-only, whatever else the name says — this is what keeps
 * `mark_read`, `set_status`, `search_and_replace`, and `get_and_delete` out of
 * a read-only probe even though each also carries a read-ish word.
 */
const MUTATING_VERB = new Set([
  "create", "update", "delete", "remove", "set", "mark", "add", "patch",
  "post", "put", "write", "send", "move", "rename", "archive", "insert",
  "drop", "reset", "clear", "edit", "upsert", "replace", "cancel", "revoke",
  "disable", "enable", "toggle", "publish", "sync", "purge",
]);

/**
 * Name heuristic (fallback when the tool declares no annotations). Conservative:
 * a tool is read-only only with positive evidence; anything ambiguous is skipped.
 *
 *   1. Any mutating verb anywhere disqualifies the tool outright.
 *   2. A read verb as the FIRST segment is the action (`get_user`, `list_items`).
 *   3. A read verb as the SECOND of exactly two segments is the vendor-prefix
 *      shape (`tavily_search`, `db_query`) — the namespace leads, the verb
 *      follows. Restricted to two segments on purpose: in longer names a
 *      trailing object can turn a read word into a write (`search_feedback`),
 *      so those stay skipped rather than risk a side effect.
 *
 * Split on `_` and `-` so both common separators are handled.
 */
function nameLooksReadOnly(name: string): boolean {
  const segs = name.split(/[_-]/).filter(Boolean).map((s) => s.toLowerCase());
  if (segs.length === 0) return false;
  if (segs.some((s) => MUTATING_VERB.has(s))) return false;
  if (READ_VERB.has(segs[0])) return true;
  if (segs.length === 2 && READ_VERB.has(segs[1])) return true;
  return false;
}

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
  return nameLooksReadOnly(tool.name); // heuristic fallback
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

/** Per-tool probe arguments, as supplied via `--args-file`. */
export type ArgsOverrides = Record<string, Record<string, unknown>>;

/**
 * Parse and validate the content of an `--args-file`: a JSON object mapping
 * tool name → arguments object. Real arguments let the probe hit a tool's
 * happy path instead of the not-found/invalid-input branch that schema-derived
 * placeholders usually land in.
 */
export function parseArgsOverrides(json: string): ArgsOverrides {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    throw new Error("--args-file is not valid JSON");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(
      '--args-file must be a JSON object mapping tool name -> args, e.g. {"get_page":{"page_id":"123"}}',
    );
  }
  for (const [tool, args] of Object.entries(parsed)) {
    if (!args || typeof args !== "object" || Array.isArray(args)) {
      throw new Error(
        `--args-file: value for "${tool}" must be an object of arguments`,
      );
    }
  }
  return parsed as ArgsOverrides;
}

/**
 * Template for an `--args-file`: every advertised tool mapped to the args the
 * probe would use today (schema-derived placeholders). Written out by
 * `--init-args-file`, then the user replaces placeholders with real values and
 * re-runs with `--args-file`.
 */
export function scaffoldArgs(tools: ToolInfo[]): ArgsOverrides {
  const out: ArgsOverrides = {};
  for (const tool of tools) out[tool.name] = deriveArgs(tool.inputSchema);
  return out;
}

/**
 * Call every advertised tool once and run response rules on the LIVE result.
 * Args come from `overrides` when the tool is listed there (real data, real
 * branches), else are derived from the schema (placeholders). Opt-in via
 * `lint --call`: invoking tools can have side effects on a real server, so the
 * static pass never does this implicitly.
 */
export async function probeTools(
  api: ServerApi,
  tools: ToolInfo[],
  overrides?: ArgsOverrides,
): Promise<Finding[]> {
  const findings: Finding[] = [];
  for (const tool of tools) {
    const args = overrides?.[tool.name] ?? deriveArgs(tool.inputSchema);
    let result: ToolResult;
    try {
      result = await api.callTool(tool.name, args);
    } catch {
      // A protocol-level failure (JSON-RPC error) is an HONEST signal — the
      // opposite of the silent lie error-semantics hunts. Not a finding.
      continue;
    }
    // Attach the probe input to each finding so it can be judged in context
    // (placeholder args often exercise a not-found/invalid-input branch).
    findings.push(
      ...detectErrorSemantics(tool.name, result).map((f) => ({
        ...f,
        probeArgs: args,
      })),
    );
  }
  return findings;
}
