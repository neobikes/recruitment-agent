import { parseArgs } from "node:util";
import { candidate } from "../candidate/index.ts";
import { requiredEnv } from "../lib/env.ts";
import { newViewId, signViewCode } from "../lib/tokens.ts";
import { endOf, handOver } from "./issue-link.mts";

const USAGE = "usage: node scripts/issue-view.mts <id> [--out <file>]";

/** Makes the link that opens the conversations of one recipient for reading. */
function main(): void {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: "string" } } });
  if (positionals.length !== 1) throw new Error(USAGE);
  const { siteUrl, accessEndsAt } = candidate.profile;
  const viewId = newViewId();
  const code = signViewCode(requiredEnv("AGENT_TOKEN_SECRET"), {
    viewId,
    recipient: positionals[0],
    exp: accessEndsAt,
  });
  handOver(`${siteUrl}/start#${code}`, accessEndsAt, values.out);
  if (values.out === undefined) console.log(endOf(accessEndsAt));
  // It opens nothing, and `revoke.mts` needs it.
  console.log(`id ${viewId}`);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
