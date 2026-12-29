import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const root = join(import.meta.dirname, "..");

/** Installs the packages of the lockfile, unless `node_modules` already holds exactly those. */
export function installPackages() {
  const mark = join(root, "node_modules", ".check-lock");
  const wanted = createHash("sha256").update(readFileSync(join(root, "package-lock.json"))).digest("hex");
  if (existsSync(mark) && readFileSync(mark, "utf8") === wanted) return;

  // Removed first, so the mark never outlives an install that broke off.
  rmSync(mark, { force: true });
  // One constant string through a shell: on Windows npm is a .cmd file, which cannot be started without one.
  const { status, error } = spawnSync("npm ci --prefer-offline --no-audit --no-fund", {
    cwd: root,
    stdio: "inherit",
    shell: true,
  });
  if (error) throw error;
  if (status !== 0) throw new Error(`npm ci ended with ${status}`);
  writeFileSync(mark, wanted);
}
