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

  it("flags an HTTP-ish status >= 400 as an ERROR even without error words", () => {
    const result = {
      isError: false,
      content: [{ type: "text", text: '{"status":503,"retryAfter":30}' }],
    };
    const findings = detectErrorSemantics("sync_data", result);
    expect(findings[0]?.severity).toBe("error");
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
