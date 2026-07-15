#!/usr/bin/env node
import { toToolInfos, withServer } from "./client.js";
import { runStaticRules } from "./runner.js";
import { probeTools } from "./harness.js";
import { formatReport, exitCode } from "./report.js";

function usage(): never {
  console.error(
    [
      "mcp-surgeon — lint your MCP server",
      "",
      "Usage:",
      "  mcp-surgeon lint [--call] -- <command> [args...]",
      "",
      "Options:",
      "  --call   also invoke each tool once (minimal args derived from its",
      "           schema) and lint the live responses. Opt-in: calls can have",
      "           side effects on a real server.",
      "",
      "Examples:",
      "  mcp-surgeon lint -- node dist/index.js",
      "  mcp-surgeon lint --call -- npx -y some-mcp-server",
    ].join("\n"),
  );
  process.exit(2);
}

/**
 * Load a local `.env` (credentials for the server under test) into the
 * environment so it reaches the target subprocess. Uses Node's built-in loader
 * — no dependency — and is a no-op when the file or the API is absent, so real
 * shell env still works and older Node still runs.
 */
function loadDotEnv(): void {
  const load = (process as { loadEnvFile?: (path?: string) => void })
    .loadEnvFile;
  if (typeof load !== "function") return;
  try {
    load(".env");
  } catch {
    /* no .env in cwd — fine, use the shell environment as-is */
  }
}

async function main() {
  loadDotEnv();

  const argv = process.argv.slice(2);
  if (argv[0] !== "lint") usage();

  const sep = argv.indexOf("--");
  if (sep === -1 || sep === argv.length - 1) usage();
  const flags = argv.slice(1, sep);
  const call = flags.includes("--call");
  const [command, ...args] = argv.slice(sep + 1);

  const findings = await withServer({ command, args }, async (api) => {
    const tools = toToolInfos(await api.listToolsRaw());
    const found = runStaticRules(tools);
    if (call) found.push(...(await probeTools(api, tools)));
    return found;
  });

  console.log(formatReport(findings));
  process.exit(exitCode(findings));
}

main().catch((err) => {
  console.error("mcp-surgeon: failed to run —", err?.message ?? err);
  process.exit(2);
});
