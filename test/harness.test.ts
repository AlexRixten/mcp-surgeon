import { describe, expect, it } from "vitest";
import { toToolInfos, withServer } from "../src/client.js";
import { parseArgsOverrides, probeTools, scaffoldArgs } from "../src/harness.js";

describe("dynamic call harness", () => {
  it("probes live tools: error tier on a self-declared error, warning tier on prose, quiet on honest tools", async () => {
    const findings = await withServer(
      { transport: "stdio", command: "node", args: ["test/fixtures/bad-server.mjs"] },
      async (api) => probeTools(api, toToolInfos(await api.listToolsRaw())),
    );

    // sync_data returns a self-declared error object with isError:false → error.
    // No required args → the probe input is recorded as {}.
    expect(findings).toContainEqual(
      expect.objectContaining({
        rule: "error-semantics",
        severity: "error",
        target: "sync_data",
        probeArgs: {},
      }),
    );
    // save_note lies in prose → warning. Its required `text` was filled with
    // the placeholder, and the finding carries that exact input.
    expect(findings).toContainEqual(
      expect.objectContaining({
        rule: "error-semantics",
        severity: "warning",
        target: "save_note",
        probeArgs: { text: "probe" },
      }),
    );
    // search (clean) and bad_schema (isError:true) must not produce findings.
    expect(findings).toHaveLength(2);
  });

  it("probes with real args from overrides; unlisted tools keep placeholders", async () => {
    const findings = await withServer(
      { transport: "stdio", command: "node", args: ["test/fixtures/bad-server.mjs"] },
      async (api) =>
        probeTools(api, toToolInfos(await api.listToolsRaw()), {
          save_note: { text: "a real grocery list" },
        }),
    );

    // The listed tool was invoked with OUR data, and the finding records it.
    expect(findings).toContainEqual(
      expect.objectContaining({
        target: "save_note",
        probeArgs: { text: "a real grocery list" },
      }),
    );
    // A tool absent from the overrides still derives placeholder args.
    expect(findings).toContainEqual(
      expect.objectContaining({ target: "sync_data", probeArgs: {} }),
    );
  });
});

describe("scaffoldArgs (--init-args-file template)", () => {
  it("maps every tool to the placeholder args the probe would use", () => {
    const template = scaffoldArgs([
      {
        name: "get_page",
        inputSchema: {
          type: "object",
          properties: { page_id: { type: "string" }, depth: { type: "integer" } },
          required: ["page_id", "depth"],
        },
      },
      { name: "list_all", inputSchema: { type: "object", properties: {} } },
    ]);
    expect(template).toEqual({
      get_page: { page_id: "probe", depth: 0 },
      list_all: {},
    });
    // The template round-trips through the --args-file parser unchanged.
    expect(parseArgsOverrides(JSON.stringify(template))).toEqual(template);
  });
});

describe("parseArgsOverrides (--args-file content)", () => {
  it("accepts a tool -> args-object map", () => {
    expect(parseArgsOverrides('{"get_page":{"page_id":"123"}}')).toEqual({
      get_page: { page_id: "123" },
    });
  });

  it("rejects invalid JSON and non-object shapes with a clear error", () => {
    expect(() => parseArgsOverrides("not json")).toThrow("not valid JSON");
    expect(() => parseArgsOverrides('["a"]')).toThrow("JSON object mapping");
    expect(() => parseArgsOverrides('{"tool":"probe"}')).toThrow(
      'value for "tool" must be an object',
    );
  });
});
