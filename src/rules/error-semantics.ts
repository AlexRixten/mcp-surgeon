import type { Finding, ToolResult } from "./types.js";

/**
 * The silent-failure detector — mcp-surgeon's flagship rule.
 *
 * Motivating bug (LinguaLeo MCP): a tool returned `isError: false` with body
 * text like "Context added", but nothing was actually written. The model — and
 * the user — believe the call succeeded. This is the class of failure that
 * Anthropic's Inspector cannot catch, because it requires reading intent out of
 * the response, not just transporting it.
 *
 * A finding needs two things: the server signalled success (`isError` is not
 * `true`) AND the body describes a failure. How confidently we can claim the
 * body is a failure sets the severity:
 *
 *   error   — the body STRUCTURALLY declares itself an error (a JSON object with
 *             `object: "error"`, a truthy `error` field, or an HTTP-ish status/
 *             code >= 400). No guessing: the payload names itself an error while
 *             the envelope says success. This is the Notion / GraphQL-200 shape.
 *   warning — a NON-JSON body only READS like a failure (failure words in free
 *             text). Could be a genuine silent failure, could be legitimate
 *             output like "no results found". Surfaced, does not fail CI alone.
 *
 * A JSON body is judged ONLY by its structure — never by keyword-scanning it.
 * A structured envelope has an explicit error channel (`error: null | {...}`,
 * `isError`), so matching the literal word "error" inside `"error":null` — a
 * field that means NO error — would be a false positive. The prose heuristic is
 * for free text that has no such channel.
 *
 * Severity tracks detection confidence, not how bad a silent failure can be — a
 * keyword match has no business failing a build; a self-declared error does.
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
  if (!text) return [];

  const obj = parseFirstObject(text);
  if (obj) {
    // Structured body: trust its explicit error channel; never keyword-scan it.
    const reason = structuralErrorReason(obj);
    if (!reason) return [];
    return [
      {
        rule: "error-semantics",
        severity: "error",
        target: toolName,
        message:
          `Tool "${toolName}" returned isError=false but its body declares an error ` +
          `(${reason}). Programmatic callers will treat this as success. ` +
          `Set isError:true when the operation fails.`,
      },
    ];
  }

  // Free text (not JSON): the crude prose heuristic is all we have → warning.
  if (FAILURE_LANGUAGE.test(text)) {
    return [
      {
        rule: "error-semantics",
        severity: "warning",
        target: toolName,
        message:
          `Tool "${toolName}" returned isError=false but its text reads like a failure ` +
          `("${snippet(text)}"). If this is an error, set isError:true; if it is normal ` +
          `output (e.g. "no results found"), make the success text unambiguous.`,
      },
    ];
  }
  return [];
}

/**
 * If a parsed JSON object names ITSELF an error, return a short, human-readable
 * reason naming the exact evidence (never a blindly-sliced snippet); otherwise
 * null. Note `error: null` (an explicit "no error") is falsy and does NOT match.
 */
function structuralErrorReason(obj: Record<string, unknown>): string | null {
  // GraphQL / Ornament shape: an `error` channel alongside the data.
  if ("error" in obj && obj.error) {
    const e = obj.error;
    if (e && typeof e === "object") {
      const code = (e as Record<string, unknown>).code;
      if (code !== undefined) return `error.code: ${JSON.stringify(code)}`;
      return `error: ${truncate(JSON.stringify(e))}`;
    }
    return `error: ${truncate(JSON.stringify(e))}`;
  }
  // Notion / Stripe shape: the object declares itself an error.
  if (obj.object === "error") {
    return obj.code !== undefined
      ? `object: "error", code: ${JSON.stringify(obj.code)}`
      : `object: "error"`;
  }
  // HTTP-ish status embedded in the body.
  for (const key of ["status", "statusCode", "code"]) {
    const v = obj[key];
    if (typeof v === "number" && v >= 400) return `${key}: ${v}`;
  }
  return null;
}

function truncate(s: string, max = 60): string {
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

function parseFirstObject(text: string): Record<string, unknown> | null {
  const candidates = [text.trim()];
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end > start) candidates.push(text.slice(start, end + 1));
  for (const c of candidates) {
    try {
      const parsed = JSON.parse(c);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      /* not JSON — no structural signal */
    }
  }
  return null;
}

function snippet(text: string): string {
  const m = text.match(FAILURE_LANGUAGE);
  const start = Math.max(0, (m?.index ?? 0) - 12);
  return text
    .slice(start, start + 48)
    .replace(/\s+/g, " ")
    .trim();
}
