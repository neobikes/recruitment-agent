import { parseArgs } from "node:util";
import { store } from "../lib/store.ts";

const USAGE = "usage: node scripts/revoke.mts <id> [--undo]";
const ID_PATTERN = /^[a-z0-9-]{1,32}$/;

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { undo: { type: "boolean", default: false } },
  });
  if (positionals.length !== 1 || !ID_PATTERN.test(positionals[0])) throw new Error(USAGE);
  if (process.env.AGENT_STORE === "memory") throw new Error("AGENT_STORE=memory: a script cannot reach the memory of a running server");
  const [id] = positionals;
  const changed = await store().setRevoked(id, !values.undo);
  if (values.undo) console.log(changed ? `${id}: no longer revoked` : `${id}: was not revoked`);
  else console.log(changed ? `${id}: revoked` : `${id}: was already revoked`);
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
