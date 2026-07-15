import type { Finding, StaticRule } from "./types.js";

/** The model uses tool descriptions to decide when to call a tool. */
export const toolHasDescription: StaticRule = {
  name: "tool-has-description",
  check({ tools }) {
    const findings: Finding[] = [];
    for (const t of tools) {
      if (!t.description || t.description.trim().length === 0) {
        findings.push({
          rule: "tool-has-description",
          severity: "warning",
          target: t.name,
          message: `Tool "${t.name}" has no description. The model relies on it to decide when to call the tool.`,
        });
      }
    }
    return findings;
  },
};

/** MCP requires a JSON Schema object for a tool's arguments. */
export const toolSchemaValid: StaticRule = {
  name: "tool-schema-valid",
  check({ tools }) {
    const findings: Finding[] = [];
    for (const t of tools) {
      const schema = t.inputSchema as { type?: unknown } | undefined;
      if (!schema || typeof schema !== "object") {
        findings.push({
          rule: "tool-schema-valid",
          severity: "error",
          target: t.name,
          message: `Tool "${t.name}" has no inputSchema object. MCP requires a JSON Schema for arguments.`,
        });
        continue;
      }
      if (schema.type !== "object") {
        findings.push({
          rule: "tool-schema-valid",
          severity: "error",
          target: t.name,
          message: `Tool "${t.name}" inputSchema.type must be "object" (got ${JSON.stringify(schema.type)}).`,
        });
      }
    }
    return findings;
  },
};

export const staticRules: StaticRule[] = [toolHasDescription, toolSchemaValid];
