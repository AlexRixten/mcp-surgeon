import { staticRules } from "./rules/index.js";
import type { Finding, ToolInfo } from "./rules/types.js";

/** Run every static rule over the server's advertised tool surface. */
export function runStaticRules(tools: ToolInfo[]): Finding[] {
  return staticRules.flatMap((rule) => rule.check({ tools }));
}
