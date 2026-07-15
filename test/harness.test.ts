import { describe, expect, it } from "vitest";
import { toToolInfos, withServer } from "../src/client.js";
import { probeTools } from "../src/harness.js";

describe("dynamic call harness", () => {
  it("probes live tools: error tier on a self-declared error, warning tier on prose, quiet on honest tools", async () => {
    const findings = await withServer(
      { transport: "stdio", command: "node", args: ["test/fixtures/bad-server.mjs"] },
      async (api) => probeTools(api, toToolInfos(await api.listToolsRaw())),
    );

    // sync_data returns a self-declared error object with isError:false → error.
    expect(findings).toContainEqual(
      expect.objectContaining({
        rule: "error-semantics",
        severity: "error",
        target: "sync_data",
      }),
    );
    // save_note lies in prose → warning.
    expect(findings).toContainEqual(
      expect.objectContaining({
        rule: "error-semantics",
        severity: "warning",
        target: "save_note",
      }),
    );
    // search (clean) and bad_schema (isError:true) must not produce findings.
    expect(findings).toHaveLength(2);
  });
});
