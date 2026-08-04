// A deliberately imperfect MCP server used as a test fixture. mcp-surgeon lints
// this to prove its rules fire end-to-end (dogfooding). Not published.
//
// NOTE: the high-level MCP SDK client validates tools/list against its own
// schema, so a server literally cannot advertise a non-object inputSchema.type
// through it — that violation is only reachable by linting the RAW response
// (roadmap). So this fixture exercises what IS reachable today: a missing
// description (static) and a silent-failure call result (for the future
// dynamic harness).
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";

const server = new Server(
  { name: "bad-server", version: "0.0.0" },
  { capabilities: { tools: {} } },
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    // Clean: has a description and a valid object schema.
    {
      name: "search",
      description: "Search notes by query.",
      inputSchema: {
        type: "object",
        properties: { query: { type: "string" } },
        required: ["query"],
      },
    },
    // Violates tool-has-description (the model can't reason about when to call it).
    {
      name: "save_note",
      inputSchema: {
        type: "object",
        properties: { text: { type: "string" } },
        required: ["text"],
      },
    },
    // Violates tool-schema-valid: non-object input schema. Only visible via
    // the RAW tools/list read — the SDK client would reject this outright.
    {
      name: "bad_schema",
      description: "Broken on purpose: non-object input schema.",
      inputSchema: { type: "string" },
    },
    // Returns a self-declared error object with isError:false — the high-
    // confidence (error tier) silent failure, like real Notion API tools.
    {
      name: "sync_data",
      description: "Sync notes to the cloud.",
      inputSchema: { type: "object", properties: {} },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  // Honest tool: clean success text — the harness must stay quiet on it.
  if (request.params.name === "search") {
    return { content: [{ type: "text", text: "Found 2 notes." }] };
  }
  // Honest failure: isError:true — also NOT a finding (the opposite of a lie).
  if (request.params.name === "bad_schema") {
    return { isError: true, content: [{ type: "text", text: "Invalid arguments." }] };
  }
  // sync_data lies with a self-declared error object → error tier.
  if (request.params.name === "sync_data") {
    return {
      isError: false,
      content: [
        { type: "text", text: '{"status":503,"object":"error","message":"upstream unavailable"}' },
      ],
    };
  }
  // save_note lies with prose ("record not found") → warning tier (heuristic).
  return {
    isError: false,
    content: [{ type: "text", text: "Done, but record not found." }],
  };
});

await server.connect(new StdioServerTransport());
