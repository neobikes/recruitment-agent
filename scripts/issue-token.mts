import { parseArgs } from "node:util";
import { candidate } from "../candidate/index.ts";
import { requiredEnv } from "../lib/env.ts";
import { signToken } from "../lib/tokens.ts";
import { handOver } from "./issue-link.mts";

const USAGE = "usage: node scripts/issue-token.mts <id> [--owner [--link]] [--out <file>]";

function main(): void {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { owner: { type: "boolean", default: false }, link: { type: "boolean", default: false }, out: { type: "string" } },
  });
  if (positionals.length !== 1 || (values.link && !values.owner)) throw new Error(USAGE);
  const { siteUrl, accessEndsAt, ownerAccessEndsAt } = candidate.profile;
  const endS = values.owner ? ownerAccessEndsAt : accessEndsAt;
  const kind = values.owner ? "owner" : "recipient";
  const token = signToken(requiredEnv("AGENT_TOKEN_SECRET"), kind, positionals[0], endS);
  // An owner's link signs in a browser where a token is hard to paste, as on a phone.
  handOver(values.link ? `${siteUrl}/start#${token}` : token, endS, values.out);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
