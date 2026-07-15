import { describe, expect, it } from "vitest";
import { toToolInfos, withServer } from "../src/client.js";
import { runStaticRules } from "../src/runner.js";

describe("raw tools/list read", () => {
  it("sees the invalid inputSchema the SDK client would have rejected", async () => {
    const findings = await withServer(
      { transport: "stdio", command: "node", args: ["test/fixtures/bad-server.mjs"] },
      async (api) => runStaticRules(toToolInfos(await api.listToolsRaw())),
    );
    expect(findings).toContainEqual(
      expect.objectContaining({
        rule: "tool-schema-valid",
        severity: "error",
        target: "bad_schema",
      }),
    );
  });

  it("drops entries a finding cannot attach to, keeps the rest", () => {
    expect(
      toToolInfos([
        { name: "ok", description: 42, inputSchema: { type: "object" } },
        { description: "no name" },
        "not an object",
      ]),
    ).toEqual([{ name: "ok", description: undefined, inputSchema: { type: "object" } }]);
  });
});
