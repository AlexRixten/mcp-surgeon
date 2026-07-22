import { describe, expect, it } from "vitest";
import { formatReport } from "../src/report.js";

describe("formatReport — probe coverage", () => {
  it("does NOT vouch for a server when every tool was skipped", () => {
    // Regression: `--read-only` against a server whose tools are all
    // vendor-prefixed and unannotated (e.g. tavily-mcp) skips everything, and
    // the report claimed "no issues found" without running a single call.
    const out = formatReport([], { probed: 0, skipped: 5 });
    expect(out).not.toContain("no issues found");
    expect(out).toContain("NO tool was probed live");
    expect(out).toContain("5");
  });

  it("says so when the server exposes nothing to probe", () => {
    expect(formatReport([], { probed: 0, skipped: 0 })).toContain(
      "no tools to probe",
    );
  });

  it("still reports a clean bill when tools were actually probed", () => {
    expect(formatReport([], { probed: 3, skipped: 2 })).toBe(
      "✓ mcp-surgeon: no issues found.",
    );
  });

  it("reports clean without coverage when --call was not used", () => {
    expect(formatReport([])).toBe("✓ mcp-surgeon: no issues found.");
  });
});
