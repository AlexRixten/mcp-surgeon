#!/usr/bin/env node
import { withServer } from "./client.js";
import { runStaticRules } from "./runner.js";
import { formatReport, exitCode } from "./report.js";

function usage(): never {
  console.error(
    [
      "mcp-surgeon — lint your MCP server",
      "",
      "Usage:",
      "  mcp-surgeon lint -- <command> [args...]",
      "",
      "Examples:",
      "  mcp-surgeon lint -- node dist/index.js",
      "  mcp-surgeon lint -- npx -y some-mcp-server",
    ].join("\n"),
  );
  process.exit(2);
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv[0] !== "lint") usage();

  const sep = argv.indexOf("--");
  if (sep === -1 || sep === argv.length - 1) usage();
  const [command, ...args] = argv.slice(sep + 1);

  const findings = await withServer({ command, args }, async (api) => {
    const tools = await api.listTools();
    return runStaticRules(tools);
  });

  console.log(formatReport(findings));
  process.exit(exitCode(findings));
}

main().catch((err) => {
  console.error("mcp-surgeon: failed to run —", err?.message ?? err);
  process.exit(2);
});
