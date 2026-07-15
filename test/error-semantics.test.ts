import { describe, expect, it } from "vitest";
import { detectErrorSemantics } from "../src/rules/error-semantics.js";

describe("error-semantics (silent-failure detector)", () => {
  it("flags a result that says it failed but is not flagged as an error", () => {
    // Modeled on the real LinguaLeo bug: success-shaped envelope, failure body.
    const result = {
      isError: false,
      content: [{ type: "text", text: "Context added, but translation not found." }],
    };
    const findings = detectErrorSemantics("add_context", result);
    expect(findings).toHaveLength(1);
    expect(findings[0].rule).toBe("error-semantics");
    expect(findings[0].severity).toBe("error");
    expect(findings[0].target).toBe("add_context");
  });

  it("does not flag honestly-reported errors (isError=true)", () => {
    const result = {
      isError: true,
      content: [{ type: "text", text: "Error: word not found." }],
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
