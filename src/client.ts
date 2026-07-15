import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { ResultSchema } from "@modelcontextprotocol/sdk/types.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { ToolInfo, ToolResult } from "./rules/types.js";

/** A server launched as a subprocess and spoken to over stdio. */
export interface StdioTarget {
  transport: "stdio";
  /** Executable that launches the server, e.g. "node". */
  command: string;
  /** Arguments, e.g. ["dist/index.js"]. */
  args: string[];
}

/** A remote server reached over Streamable HTTP at a URL. */
export interface HttpTarget {
  transport: "http";
  url: string;
  /** Extra request headers, e.g. { Authorization: "Bearer …" }. */
  headers?: Record<string, string>;
}

export type TargetServer = StdioTarget | HttpTarget;

/** True when a target string is a URL (→ HTTP transport) rather than a command. */
export function isUrl(target: string): boolean {
  return /^https?:\/\//i.test(target);
}

function buildTransport(target: TargetServer): Transport {
  if (target.transport === "http") {
    return new StreamableHTTPClientTransport(new URL(target.url), {
      requestInit: target.headers ? { headers: target.headers } : undefined,
    });
  }
  return new StdioClientTransport({
    command: target.command,
    args: target.args,
    env: inheritedEnv(),
  });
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
    const { name, description, inputSchema, annotations } = t as Record<
      string,
      unknown
    >;
    if (typeof name !== "string") continue;
    infos.push({
      name,
      description: typeof description === "string" ? description : undefined,
      inputSchema,
      annotations:
        annotations && typeof annotations === "object"
          ? (annotations as ToolInfo["annotations"])
          : undefined,
    });
  }
  return infos;
}

/**
 * Connect to a target MCP server (stdio subprocess or HTTP URL), hand a small
 * API to `fn`, and always close the transport afterwards.
 */
export async function withServer<T>(
  target: TargetServer,
  fn: (api: ServerApi) => Promise<T>,
): Promise<T> {
  const transport = buildTransport(target);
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
