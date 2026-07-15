import { describe, expect, it } from "vitest";
import { deriveArgs } from "../src/harness.js";

describe("deriveArgs", () => {
  it("fills only required properties with typed placeholders", () => {
    expect(
      deriveArgs({
        type: "object",
        properties: {
          q: { type: "string" },
          limit: { type: "number" },
          strict: { type: "boolean" },
          mode: { type: "string", enum: ["fast", "slow"] },
          note: { type: "string" }, // optional — must not be sent
        },
        required: ["q", "limit", "strict", "mode"],
      }),
    ).toEqual({ q: "probe", limit: 0, strict: false, mode: "fast" });
  });

  it("sends no args when nothing is required", () => {
    expect(
      deriveArgs({ type: "object", properties: { q: { type: "string" } } }),
    ).toEqual({});
    expect(deriveArgs(undefined)).toEqual({});
  });

  it("recurses into required nested objects and prefers declared defaults", () => {
    expect(
      deriveArgs({
        type: "object",
        properties: {
          filter: {
            type: "object",
            properties: {
              tag: { type: "string" },
              depth: { type: "number", default: 3 },
            },
            required: ["tag", "depth"],
          },
        },
        required: ["filter"],
      }),
    ).toEqual({ filter: { tag: "probe", depth: 3 } });
  });
});
