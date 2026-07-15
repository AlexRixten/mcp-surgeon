import type { Finding, ToolResult } from "./types.js";

/**
 * The silent-failure detector — mcp-doctor's flagship rule.
 *
 * Motivating bug (LinguaLeo MCP): a tool returned `isError: false` with body
 * text like "Context added", but nothing was actually written. The model — and
 * the user — believe the call succeeded. This is the class of failure that
 * Anthropic's Inspector cannot catch, because it requires reading intent out of
 * the response, not just transporting it.
 *
 * Heuristic: if a result is NOT flagged as an error, but its text content reads
 * like a failure, that is a contract smell worth surfacing. Kept as a pure
 * function so it is trivially unit-testable and can later be wired into a
 * dynamic call harness.
 */
const FAILURE_LANGUAGE =
  /\b(error|errored|failed|failure|not found|unable to|could not|couldn'?t|cannot|can'?t|invalid|denied|unauthori[sz]ed|forbidden|tim(?:ed)? ?out|exception|rejected)\b/i;

export function detectErrorSemantics(
  toolName: string,
  result: ToolResult,
): Finding[] {
  if (result.isError === true) return []; // honestly flagged — nothing to see

  const text = (result.content ?? [])
    .filter((c) => c.type === "text" && typeof c.text === "string")
    .map((c) => c.text as string)
    .join("\n");

  if (text && FAILURE_LANGUAGE.test(text)) {
    return [
      {
        rule: "error-semantics",
        severity: "error",
        target: toolName,
        message:
          `Tool "${toolName}" returned isError=false but its text reads like a failure ` +
          `("${snippet(text)}"). Callers will treat this as success. ` +
          `Set isError:true on failure, or make the success text unambiguous.`,
      },
    ];
  }
  return [];
}

function snippet(text: string): string {
  const m = text.match(FAILURE_LANGUAGE);
  const start = Math.max(0, (m?.index ?? 0) - 12);
  return text
    .slice(start, start + 48)
    .replace(/\s+/g, " ")
    .trim();
}
