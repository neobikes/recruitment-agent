// The one check of this folder: node scripts/check.mjs [--build] [--all] [<test file> …]
//   no argument     the types and every test
//   <test file> …   the types and these tests; the paths are relative to this folder
//   --build         the types and the build, with the named tests only
//   --all           the types, every test and the build
import { spawnSync } from "node:child_process";
import { existsSync, globSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { installPackages, root } from "./install.mjs";

const NEXT = "node_modules/next/dist/bin/next";
const TSC = "node_modules/typescript/bin/tsc";

/** The files of this folder that match, without what is installed or built. */
function filesOf(pattern) {
  return globSync(pattern, { cwd: root, exclude: (name) => /(?:^|[\\/])(?:node_modules|\.next)$/.test(name) }).sort();
}

function node(...args) {
  const { status, signal, error } = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
  if (error) throw error;
  if (status !== 0) throw new Error(`ended with ${status ?? signal}`);
}

function runTests(named) {
  const missing = named.filter((file) => !existsSync(join(root, file)));
  if (missing.length > 0) throw new Error(`no such file: ${missing.join(", ")}`);
  const files = named.length > 0 ? named : filesOf("**/*.test.ts");
  // Without a file `node --test` would look for tests by its own patterns.
  if (files.length === 0) throw new Error("no *.test.ts in this folder");
  // The condition lets a test import a module that has `server-only`.
  node("--conditions=react-server", "--test", ...files);
}

function step(name, run) {
  try {
    run();
  } catch (error) {
    console.error(`check failed at: ${name} (${error.message})`);
    process.exit(1);
  }
}

let options;
step("arguments", () => {
  const { values, positionals } = parseArgs({
    options: { build: { type: "boolean", default: false }, all: { type: "boolean", default: false } },
    allowPositionals: true,
  });
  options = { ...values, files: positionals };
});
const { build, all, files } = options;

step("install", installPackages);
step("next typegen", () => node(NEXT, "typegen"));
for (const config of filesOf("**/tsconfig.json")) step(`tsc -p ${config}`, () => node(TSC, "--noEmit", "-p", config));
if (all) step("tests", () => runTests([]));
else if (files.length > 0 || !build) step("tests", () => runTests(files));
if (build || all) step("next build", () => node(NEXT, "build"));
console.log("check passed");
