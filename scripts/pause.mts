import { store } from "../lib/store.ts";

const USAGE = "usage: node scripts/pause.mts on|off";

async function main(): Promise<void> {
  const [mode, ...rest] = process.argv.slice(2);
  if (rest.length > 0 || (mode !== "on" && mode !== "off")) throw new Error(USAGE);
  if (process.env.AGENT_STORE === "memory") throw new Error("AGENT_STORE=memory: a script cannot reach the memory of a running server");
  const changed = await store().setPaused(mode === "on");
  if (mode === "on") console.log(changed ? "the assistant is paused" : "the assistant was already paused");
  else console.log(changed ? "the assistant is running again" : "the assistant was not paused");
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
