import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { ResultSchema } from "@modelcontextprotocol/sdk/types.js";
import type { ToolInfo, ToolResult } from "./rules/types.js";

export interface TargetServer {
  /** Executable that launches the server over stdio, e.g. "node". */
  command: string;
  /** Arguments, e.g. ["dist/index.js"]. */
  args: string[];
}

/**
 * The env handed to the target subprocess. The SDK otherwise inherits only a
 * safe allowlist (PATH, HOME, …), so a server that needs a credential from the
 * environment (a TOKEN, an API_KEY, …) would never receive it. A linter is run
 * deliberately against a chosen server, so we forward the caller's full env,
 * exactly as MCP hosts do.
 */
function inheritedEnv(): Record<string, string> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (typeof value === "string") env[key] = value;
  }
  return env;
}

export interface ServerApi {
  /**
   * `tools/list` exactly as the server sent it — NOT validated or coerced by
   * the SDK. A linter must see the raw payload: the high-level client rejects
   * an invalid `inputSchema` outright, so schema rules would never get to
   * report it.
   */
  listToolsRaw(): Promise<unknown[]>;
  callTool(name: string, args: Record<string, unknown>): Promise<ToolResult>;
}

/**
 * Narrow raw `tools/list` entries to the shape rules inspect. Entries without
 * a string `name` are dropped (there is nothing to attach a finding to); a
 * non-string `description` is treated as absent.
 */
export function toToolInfos(raw: unknown[]): ToolInfo[] {
  const infos: ToolInfo[] = [];
  for (const t of raw) {
    if (!t || typeof t !== "object") continue;
    const { name, description, inputSchema } = t as Record<string, unknown>;
    if (typeof name !== "string") continue;
    infos.push({
      name,
      description: typeof description === "string" ? description : undefined,
      inputSchema,
    });
  }
  return infos;
}

/**
 * Connect to a target MCP server over stdio, hand a small API to `fn`, and
 * always close the transport afterwards.
 */
export async function withServer<T>(
  target: TargetServer,
  fn: (api: ServerApi) => Promise<T>,
): Promise<T> {
  const transport = new StdioClientTransport({
    command: target.command,
    args: target.args,
    env: inheritedEnv(),
  });
  const client = new Client(
    { name: "mcp-surgeon", version: "0.0.0" },
    { capabilities: {} },
  );
  await client.connect(transport);
  try {
    return await fn({
      async listToolsRaw() {
        const res = await client.request(
          { method: "tools/list", params: {} },
          ResultSchema,
        );
        const tools = (res as { tools?: unknown }).tools;
        return Array.isArray(tools) ? tools : [];
      },
      async callTool(name, args) {
        const res = await client.callTool({ name, arguments: args });
        return res as ToolResult;
      },
    });
  } finally {
    await client.close();
  }
}
