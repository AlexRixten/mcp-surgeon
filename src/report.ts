import type { Finding } from "./rules/types.js";

const ICON: Record<Finding["severity"], string> = {
  error: "✖", // ✖
  warning: "⚠", // ⚠
};

/**
 * How much of the tool surface was actually probed live (`--call` /
 * `--read-only`). A clean report only means something if something was probed:
 * when every tool is skipped as potentially mutating, "no issues found" would
 * vouch for a server nothing was ever run against.
 */
export interface ProbeCoverage {
  probed: number;
  skipped: number;
}

export function formatReport(
  findings: Finding[],
  coverage?: ProbeCoverage,
): string {
  if (findings.length === 0) {
    if (coverage && coverage.probed === 0) {
      return coverage.skipped > 0
        ? `! mcp-surgeon: static rules passed, but NO tool was probed live — ` +
            `all ${coverage.skipped} were skipped as potentially mutating. ` +
            `Response-level rules never ran; re-run with --call to include them.`
        : "! mcp-surgeon: static rules passed; the server exposes no tools to probe.";
    }
    return "✓ mcp-surgeon: no issues found.";
  }
  const lines = findings.map(
    (f) => `  ${ICON[f.severity]} [${f.rule}] ${f.target}: ${f.message}`,
  );
  const errors = findings.filter((f) => f.severity === "error").length;
  const warnings = findings.length - errors;
  lines.push("");
  lines.push(`mcp-surgeon: ${errors} error(s), ${warnings} warning(s).`);
  return lines.join("\n");
}

/** Non-zero when any error-severity finding exists — CI-friendly. */
export function exitCode(findings: Finding[]): number {
  return findings.some((f) => f.severity === "error") ? 1 : 0;
}
