import { describe, expect, it } from "vitest";
import { toToolInfos, withServer } from "../src/client.js";
import { probeTools } from "../src/harness.js";

describe("dynamic call harness", () => {
  it("fires error-semantics on a live silent failure, stays quiet on honest tools", async () => {
    const findings = await withServer(
      { command: "node", args: ["test/fixtures/bad-server.mjs"] },
      async (api) => probeTools(api, toToolInfos(await api.listToolsRaw())),
    );
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      rule: "error-semantics",
      severity: "error",
      target: "save_note",
    });
  });
});
