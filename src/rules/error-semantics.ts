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
 *   warning — the body only READS like a failure (failure words in free text).
 *             Could be a genuine silent failure, could be legitimate output like
 *             "no results found". Surfaced, but does not fail CI on its own.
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

  if (declaresErrorStructurally(text)) {
    return [
      {
        rule: "error-semantics",
        severity: "error",
        target: toolName,
        message:
          `Tool "${toolName}" returned isError=false but its body is a self-declared ` +
          `error object ("${snippet(text)}"). Programmatic callers will treat this as ` +
          `success. Set isError:true when the operation fails.`,
      },
    ];
  }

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
 * True when the text contains a JSON object that names ITSELF an error —
 * `object: "error"`, a truthy `error` field, or an HTTP-ish status/code >= 400.
 * Parses the whole text, then the first `{...}` slice; anything unparseable is
 * not a structural signal (we do not infer structure from prose).
 */
function declaresErrorStructurally(text: string): boolean {
  const obj = parseFirstObject(text);
  if (!obj) return false;
  if (obj.object === "error") return true;
  if ("error" in obj && obj.error) return true;
  for (const key of ["status", "statusCode", "code"]) {
    const v = obj[key];
    if (typeof v === "number" && v >= 400) return true;
  }
  return false;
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
