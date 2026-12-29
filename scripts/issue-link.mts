import { existsSync, realpathSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { candidate } from "../candidate/index.ts";
import { requiredEnv } from "../lib/env.ts";
import { newLinkId, signHandoverCode } from "../lib/tokens.ts";

const USAGE = "usage: node scripts/issue-link.mts --api <id> --web <id> [--reveals 30] [--out <file>]";

/** The nearest folder, from this one upwards, that holds `name`. */
function nearestWith(name: string): string | null {
  let folder = realpathSync.native(import.meta.dirname);
  while (!existsSync(join(folder, name))) {
    if (dirname(folder) === folder) return null;
    folder = dirname(folder);
  }
  return folder;
}

function isInside(folder: string, repository: string): boolean {
  const path = relative(repository, folder);
  return path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path);
}

/**
 * Prints a link or a token; with `out` writes it into that new file and prints only when it ends. A file inside the
 * repository is refused, because it could be committed.
 */
export function handOver(credential: string, endS: number, out: string | undefined): void {
  if (out === undefined) {
    console.log(credential);
    return;
  }
  const repository = nearestWith(".git") ?? nearestWith("package.json");
  if (repository === null) throw new Error("neither .git nor package.json stands above this script");
  // The real folder, so that a link to a folder does not lead into the repository.
  const folder = realpathSync.native(dirname(resolve(out)));
  if (isInside(folder, repository)) throw new Error(`${out} is inside the repository`);
  try {
    writeFileSync(join(folder, basename(out)), `${credential}\n`, { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new Error(`${out} already exists`);
    throw error;
  }
  console.log(endOf(endS));
}

export function endOf(endS: number): string {
  return `ends ${new Date(endS * 1000).toLocaleString("pl-PL", { timeZone: "Europe/Warsaw" })} (Warsaw)`;
}

function main(): void {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      api: { type: "string" },
      web: { type: "string" },
      reveals: { type: "string", default: "30" },
      out: { type: "string" },
    },
  });
  const { api, web, reveals, out } = values;
  if (positionals.length > 0 || !api || !web || !/^\d+$/.test(reveals)) throw new Error(USAGE);
  const { siteUrl, accessEndsAt } = candidate.profile;
  const code = signHandoverCode(requiredEnv("AGENT_TOKEN_SECRET"), {
    linkId: newLinkId(),
    apiRecipient: api,
    webRecipient: web,
    reveals: Number(reveals),
    exp: accessEndsAt,
  });
  handOver(`${siteUrl}/start#${code}`, accessEndsAt, out);
  if (out === undefined) console.log(endOf(accessEndsAt));
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
