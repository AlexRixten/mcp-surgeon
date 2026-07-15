---
name: rule-author
description: How to add a new lint rule to mcp-surgeon correctly — the rule interface, the fires/does-not-fire test pattern, the fixture-server pattern, and the registry wiring. Use whenever adding, changing, or reviewing an mcp-surgeon rule. Enforces the "every rule ships with its test in the same change" guardrail.
---

# Rule Author

The repeatable recipe for adding an mcp-surgeon rule. Follow it so the
"AI adds a rule + test + fix" loop stays honest and regression-safe.

## Before you start

Consult **`mcp-spec-expert`** — the rule must reflect the real MCP spec.

## Two kinds of rule

- **Static rule** (`StaticRule` in `src/rules/types.ts`): inspects the advertised
  surface from `tools/list`. Pure, deterministic, no server calls. Examples:
  `tool-has-description`, `tool-schema-valid`. Add to `staticRules` in
  `src/rules/static-rules.ts`.
- **Response rule** (pure function like `detectErrorSemantics`): inspects a
  `tools/call` result. Ships as a pure function so it is unit-testable in
  isolation and can later be wired into the dynamic call harness.

## Steps

1. **Write the rule** in `src/rules/`. Return `Finding[]` with an actionable
   `message` that names the offending `target` and the fix. Pick `severity`
   deliberately — `error` fails CI (exit 1), `warning` does not.
2. **Register it.** Static rules → append to `staticRules`. Response rules →
   export from `src/rules/index.ts` and (later) register in the call harness.
3. **Add BOTH tests in the same change** (guardrail — non-negotiable):
   - a case the rule **fires** on (the bug it exists to catch), and
   - a clean case it **does NOT** fire on (guards against false positives).
   Prefer modeling the firing case on a real bug (e.g. the LinguaLeo
   silent-failure) — authentic and memorable.
4. **Dogfood.** If it's catchable end-to-end, extend
   `test/fixtures/bad-server.mjs` so `npm run doctor:fixture` surfaces it.
5. **Document.** Add a row to the rules table in `README.md`.

## Definition of done

`npm test` green with the new fires/does-not-fire cases, the README rules table
updated, and (for end-to-end-catchable rules) the fixture server updated. A rule
without its tests is not done.
