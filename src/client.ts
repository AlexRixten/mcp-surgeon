import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { ToolInfo, ToolResult } from "./rules/types.js";

export interface TargetServer {
  /** Executable that launches the server over stdio, e.g. "node". */
  command: string;
  /** Arguments, e.g. ["dist/index.js"]. */
  args: string[];
}

export interface ServerApi {
  listTools(): Promise<ToolInfo[]>;
  callTool(name: string, args: Record<string, unknown>): Promise<ToolResult>;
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
  });
  const client = new Client(
    { name: "mcp-surgeon", version: "0.0.0" },
    { capabilities: {} },
  );
  await client.connect(transport);
  try {
    return await fn({
      async listTools() {
        const res = await client.listTools();
        return res.tools as ToolInfo[];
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
