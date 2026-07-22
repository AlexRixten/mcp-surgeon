import { describe, expect, it } from "vitest";
import { detectErrorSemantics } from "../src/rules/error-semantics.js";

describe("error-semantics (silent-failure detector)", () => {
  it("flags a self-declared error object as an ERROR (Notion-shaped)", () => {
    const result = {
      isError: false,
      content: [
        {
          type: "text",
          text: '{"status":401,"object":"error","code":"unauthorized","message":"API token is invalid."}',
        },
      ],
    };
    const findings = detectErrorSemantics("API-retrieve-a-data-source", result);
    expect(findings).toHaveLength(1);
    expect(findings[0].rule).toBe("error-semantics");
    expect(findings[0].severity).toBe("error");
    expect(findings[0].target).toBe("API-retrieve-a-data-source");
  });

  it("flags a MISSING isError the same as isError:false", () => {
    // Real capture, notion-mcp-server @ 2026-07-21, authenticated, asking for a
    // syntactically valid but nonexistent page. The envelope omits `isError`
    // entirely — per spec it defaults to false, i.e. success — while the body
    // carries a 404 and names itself an error. Strongest repro we have: no
    // "you sent garbage" defense, and the server clearly knows it failed.
    const result = {
      content: [
        {
          type: "text",
          text: '{"status":404,"object":"error","code":"object_not_found","message":"Could not find page with ID: 00000000-0000-4000-8000-000000000000."}',
        },
      ],
    };
    const findings = detectErrorSemantics("API-retrieve-a-page", result);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe("error");
    expect(findings[0]?.message).toContain("object_not_found");
  });

  it("flags an HTTP-ish status >= 400 as an ERROR even without error words", () => {
    const result = {
      isError: false,
      content: [{ type: "text", text: '{"status":503,"retryAfter":30}' }],
    };
    const findings = detectErrorSemantics("sync_data", result);
    expect(findings[0]?.severity).toBe("error");
  });

  it("does NOT flag a JSON success envelope with an explicit error:null", () => {
    // Regression: a real server envelope `{ ...data, error: null }` was flagged
    // because the crude prose scan matched the literal word "error".
    for (const text of [
      '{"matches":[],"error":null}',
      '{"count":390,"error":null}',
      '{"history":[{"unit":"cm"}],"error":null}',
    ]) {
      expect(
        detectErrorSemantics("list_food_entries", { isError: false, content: [{ type: "text", text }] }),
      ).toHaveLength(0);
    }
  });

  it("still flags a JSON envelope whose error field is a real object", () => {
    const result = {
      isError: false,
      content: [{ type: "text", text: '{"history":null,"error":{"code":"biomarker_not_resolved"}}' }],
    };
    const findings = detectErrorSemantics("get_biomarker_history", result);
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe("error");
    // Message names the exact code in full — no mid-word snippet truncation.
    expect(findings[0].message).toContain('error.code: "biomarker_not_resolved"');
  });

  it("flags failure-sounding PROSE as a WARNING, not an error", () => {
    // The real LinguaLeo bug: success envelope, prose failure body. We can only
    // guess from words here, so it is a warning — not a CI-failing error.
    const result = {
      isError: false,
      content: [{ type: "text", text: "Context added, but translation not found." }],
    };
    const findings = detectErrorSemantics("add_context", result);
    expect(findings).toHaveLength(1);
    expect(findings[0].severity).toBe("warning");
  });

  it("does not flag honestly-reported errors (isError=true)", () => {
    const result = {
      isError: true,
      content: [{ type: "text", text: '{"object":"error","code":"not_found"}' }],
    };
    expect(detectErrorSemantics("delete_word", result)).toHaveLength(0);
  });

  it("does not flag clean successes", () => {
    const result = {
      isError: false,
      content: [{ type: "text", text: "Word added to your dictionary." }],
    };
    expect(detectErrorSemantics("add_word", result)).toHaveLength(0);
  });
});
