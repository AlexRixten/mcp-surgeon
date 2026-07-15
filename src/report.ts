import type { Finding } from "./rules/types.js";

const ICON: Record<Finding["severity"], string> = {
  error: "✖", // ✖
  warning: "⚠", // ⚠
};

export function formatReport(findings: Finding[]): string {
  if (findings.length === 0) {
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
