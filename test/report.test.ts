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

describe("formatReport — probe call in the finding header", () => {
  const finding = {
    rule: "error-semantics",
    severity: "error" as const,
    target: "get_page",
    message: "returned isError=false but its body declares an error.",
  };

  it("renders the exact probe call BEFORE the message, stack-frame style", () => {
    const out = formatReport([{ ...finding, probeArgs: { page_id: "probe" } }]);
    // The input comes first so it is read before the error and never lost
    // after a long wrapped message.
    expect(out).toContain(
      '[error-semantics] get_page({"page_id":"probe"}): returned isError=false',
    );
  });

  it("keeps the bare target on a static finding (no probe happened)", () => {
    expect(formatReport([finding])).toContain("[error-semantics] get_page: ");
  });

  it("caps huge probe args so a deep schema can't flood the header", () => {
    const out = formatReport([
      { ...finding, probeArgs: { blob: "x".repeat(500) } },
    ]);
    const header = out.split("\n")[0]!;
    expect(header).toContain("…");
    expect(header.indexOf("):")).toBeLessThan(200);
  });
});
