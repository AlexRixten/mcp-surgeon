import { describe, expect, it } from "vitest";
import { runStaticRules } from "../src/runner.js";

describe("static rules", () => {
  it("flags a missing description and an invalid schema, leaves good tools clean", () => {
    const tools = [
      {
        name: "good_tool",
        description: "Does a thing.",
        inputSchema: { type: "object", properties: {} },
      },
      { name: "no_desc", inputSchema: { type: "object" } },
      { name: "bad_schema", description: "x", inputSchema: { type: "string" } },
    ];

    const keys = runStaticRules(tools).map((f) => `${f.rule}:${f.target}`);

    expect(keys).toContain("tool-has-description:no_desc");
    expect(keys).toContain("tool-schema-valid:bad_schema");
    expect(keys.some((k) => k.endsWith(":good_tool"))).toBe(false);
  });
});
