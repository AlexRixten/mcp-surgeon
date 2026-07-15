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
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  // Honest tool: clean success text — the harness must stay quiet on it.
  if (request.params.name === "search") {
    return { content: [{ type: "text", text: "Found 2 notes." }] };
  }
  // save_note violates error-semantics: success envelope, failure body —
  // the LIVE silent failure the dynamic call harness exists to catch.
  return {
    isError: false,
    content: [{ type: "text", text: "Done, but record not found." }],
  };
});

await server.connect(new StdioServerTransport());
