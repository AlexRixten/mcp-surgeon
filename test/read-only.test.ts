import { describe, expect, it } from "vitest";
import { toToolInfos, withServer } from "../src/client.js";
import { isReadOnly, probeTools } from "../src/harness.js";

describe("isReadOnly", () => {
  it("trusts the spec annotation when present", () => {
    expect(isReadOnly({ name: "send_thing", annotations: { readOnlyHint: true } })).toBe(true);
    // Explicit annotation overrides a read-only-looking name.
    expect(isReadOnly({ name: "get_thing", annotations: { readOnlyHint: false } })).toBe(false);
    expect(isReadOnly({ name: "get_thing", annotations: { destructiveHint: true } })).toBe(false);
  });

  it("falls back to a conservative name heuristic when unannotated", () => {
    for (const name of ["ping", "list_profiles", "get_biomarker_history", "search_x"]) {
      expect(isReadOnly({ name })).toBe(true);
    }
    for (const name of ["send_push_notification", "create_digest_view", "set_active_profile", "delete_x", "sync_data"]) {
      expect(isReadOnly({ name })).toBe(false);
    }
  });

  it("treats unknown verbs as unsafe (skip by default)", () => {
    expect(isReadOnly({ name: "frobnicate_widget" })).toBe(false);
  });

  it("recognizes a read verb after a vendor/namespace prefix", () => {
    // Regression: `tavily_search` and friends were skipped because the verb
    // wasn't the leading segment, so `--read-only` degenerated to static-only
    // on any server that namespaces its tools.
    for (const name of ["tavily_search", "db_query", "notion-get", "firecrawl-search"]) {
      expect(isReadOnly({ name })).toBe(true);
    }
  });

  it("still skips writes that merely contain a read-ish word", () => {
    // A mutating verb anywhere disqualifies the tool, and the vendor-prefix rule
    // is limited to two segments — so trailing-object writes stay skipped.
    for (const name of [
      "mark_read", // seg0 is a write verb
      "set_status", // seg0 is a write verb
      "search_and_replace", // contains `replace`
      "get_and_delete", // leads with `get` but deletes
      "firecrawl_search_feedback", // 3 segs: trailing object hides a submit
    ]) {
      expect(isReadOnly({ name })).toBe(false);
    }
  });
});

describe("read-only filtering over the fixture", () => {
  it("probes only read-only tools, skipping the lying write tools", async () => {
    const findings = await withServer(
      { transport: "stdio", command: "node", args: ["test/fixtures/bad-server.mjs"] },
      async (api) => {
        const tools = toToolInfos(await api.listToolsRaw()).filter(isReadOnly);
        return probeTools(api, tools);
      },
    );
    // save_note (prose lie) and sync_data (structured lie) are writes → skipped.
    // Only `search` runs, and it is honest → no findings.
    expect(findings).toHaveLength(0);
  });
});
