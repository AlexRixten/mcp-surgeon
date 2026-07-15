# Agent & session guardrails

Apply-always rules for any AI agent working in this repo. Read before acting.

## Product invariant — zero friction (do not break)

- **The tool must run with `npx mcp-surgeon` and nothing but Node.** NEVER make using mcp-surgeon require Docker, a container, a service, or a daemon — that is the whole value proposition of a linter. A container here adds friction and kills adoption.
- **No new runtime dependencies beyond `@modelcontextprotocol/sdk` without sign-off.** Dev deps (test/build) are fine. Keep the install lean.
- Test fixtures are plain Node subprocesses over stdio — never containers.

## Every rule ships WITH its test — same change

- A new lint rule is not done until it has: (1) a fixture or sample input it **fires** on, and (2) a clean case it **does not** fire on. A rule without a test is invisible to every future "tests pass" claim.
- **Dogfooding:** `test/fixtures/bad-server.mjs` is a deliberately broken MCP server; `npm run doctor:fixture` must surface findings. CI runs `npm test` on Node — no container.
- Findings must be **actionable**: name the offending tool/target and the fix, not just "invalid".

## Spec-first

- **Consult the `mcp-spec-expert` skill before writing or changing any rule.** The MCP spec is version-sensitive; ground rules in the spec, not memory. A rule that lints against a misremembered spec is worse than no rule.
- When adding a rule, follow the `rule-author` skill — it defines the interface, the fixture pattern, and the registry wiring.

## Authorship

- **Commits are authored by the maintainer (Aleksei Kharitonov).** The evidence that matters is the *design* — the rule set, the architecture, the guardrails — owned and reviewed by him. Do not let generated code obscure authorship: every rule is reviewed and owned before it lands.
- Keep the origin story honest and specific (the LinguaLeo silent-failure bug) — it is the authentic thesis behind `error-semantics`.

## Discipline

- **No speculative scaffolding** — no empty "for later" modules or placeholder dirs.
- **Decide, don't ask, on "make it work" tasks** — pick the obvious interpretation of local state and execute.
- **No hooks** — process enforcement lives in this file and the skills, not in git or assistant hooks.
