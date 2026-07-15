import { describe, expect, it } from "vitest";
import { isUrl } from "../src/client.js";

describe("isUrl (transport selection)", () => {
  it("treats http(s) targets as URLs", () => {
    expect(isUrl("https://host/mcp")).toBe(true);
    expect(isUrl("http://localhost:3000/mcp")).toBe(true);
  });

  it("treats commands and paths as non-URLs", () => {
    expect(isUrl("node")).toBe(false);
    expect(isUrl("npx")).toBe(false);
    expect(isUrl("dist/index.js")).toBe(false);
    expect(isUrl("./server")).toBe(false);
  });
});
