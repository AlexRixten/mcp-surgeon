#!/usr/bin/env node
import { isUrl, toToolInfos, withServer } from "./client.js";
import type { TargetServer } from "./client.js";
import { runStaticRules } from "./runner.js";
import { isReadOnly, probeTools } from "./harness.js";
import { formatReport, exitCode } from "./report.js";

function usage(): never {
  console.error(
    [
      "mcp-surgeon — lint your MCP server",
      "",
      "Usage:",
      "  mcp-surgeon lint [--call] [--header 'Name: Value']... -- <command> [args...]",
      "  mcp-surgeon lint [--call] [--header 'Name: Value']... -- <https url>",
      "",
      "Options:",
      "  --call            also invoke each tool once (minimal args derived from",
      "                    its schema) and lint the live responses. Opt-in: calls",
      "                    can have side effects on a real server.",
      "  --read-only       like --call, but only invoke tools that are safe to",
      "                    call (readOnlyHint, else a read-only name); skip the",
      "                    rest. Implies --call.",
      "  --header 'K: V'   extra request header for an HTTP target (repeatable),",
      "                    e.g. --header 'Authorization: Bearer <token>'. For an",
      "                    HTTP target, MCP_AUTH_TOKEN (from env or .env) is sent",
      "                    as 'Authorization: Bearer <token>' automatically.",
      "  --insecure        skip TLS certificate verification for an HTTP target.",
      "                    INSECURE — only for testing self-signed servers.",
      "",
      "Examples:",
      "  mcp-surgeon lint -- node dist/index.js",
      "  mcp-surgeon lint --call -- npx -y some-mcp-server",
      "  mcp-surgeon lint --read-only -- https://host/mcp",
      "  mcp-surgeon lint --header 'Authorization: Bearer TOKEN' -- https://host/mcp",
    ].join("\n"),
  );
  process.exit(2);
}

/** Parse repeated `--header 'Name: Value'` flags into a header map. */
function parseHeaders(flags: string[]): Record<string, string> {
  const headers: Record<string, string> = {};
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] !== "--header") continue;
    const raw = flags[i + 1];
    const colon = raw?.indexOf(":") ?? -1;
    if (!raw || colon === -1) usage();
    headers[raw.slice(0, colon).trim()] = raw.slice(colon + 1).trim();
  }
  return headers;
}

/**
 * Auth for an HTTP target, sourced from the environment (so it can live in a
 * gitignored `.env`): `MCP_AUTH_TOKEN` becomes `Authorization: Bearer <token>`,
 * or `MCP_AUTHORIZATION` sets the header verbatim (non-Bearer schemes). An
 * explicit `--header 'Authorization: …'` overrides both.
 */
function authHeaderFromEnv(): Record<string, string> {
  if (process.env.MCP_AUTHORIZATION) {
    return { Authorization: process.env.MCP_AUTHORIZATION };
  }
  if (process.env.MCP_AUTH_TOKEN) {
    return { Authorization: `Bearer ${process.env.MCP_AUTH_TOKEN}` };
  }
  return {};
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
  const readOnly = flags.includes("--read-only");
  const call = readOnly || flags.includes("--call"); // --read-only implies --call
  const [command, ...args] = argv.slice(sep + 1);

  // curl-style TLS bypass for testing self-signed HTTP servers. Blunt (affects
  // the whole process) but exactly what a one-shot lint needs; Node's own
  // insecure-TLS warning to stderr is a feature here, not noise.
  if (flags.includes("--insecure")) {
    process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
  }

  // Explicit --header wins over the env-sourced auth header.
  const headers = { ...authHeaderFromEnv(), ...parseHeaders(flags) };
  const target: TargetServer = isUrl(command)
    ? { transport: "http", url: command, headers }
    : { transport: "stdio", command, args };

  let skipped: string[] = [];
  let probed = 0;
  const findings = await withServer(target, async (api) => {
    const tools = toToolInfos(await api.listToolsRaw());
    const found = runStaticRules(tools);
    if (call) {
      const callable = readOnly ? tools.filter(isReadOnly) : tools;
      if (readOnly) {
        skipped = tools.filter((t) => !isReadOnly(t)).map((t) => t.name);
      }
      probed = callable.length;
      found.push(...(await probeTools(api, callable)));
    }
    return found;
  });

  // Coverage only applies when we meant to probe; without --call a clean
  // static report is exactly what it says it is.
  console.log(
    formatReport(findings, call ? { probed, skipped: skipped.length } : undefined),
  );
  if (skipped.length > 0) {
    console.log(
      `\nread-only: skipped ${skipped.length} tool(s) that may have side ` +
        `effects (${skipped.join(", ")}). Use --call to include them.`,
    );
  }
  process.exit(exitCode(findings));
}

main().catch((err) => {
  console.error("mcp-surgeon: failed to run —", err?.message ?? err);
  process.exit(2);
});
