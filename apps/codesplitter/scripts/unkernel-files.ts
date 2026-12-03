#!/usr/bin/env bun
// The Terminal tab's files (#6887): fill a folder with `<version>/` and the pinned unkernel build in it, the
// unmodified kernel from the npm package, the Alpine image from the matching upstream release (fetchDistro checks
// its size and hash against the release's distros.json), the license texts and a SOURCE.md naming the source tag.
// The folder is a bucket: by default the desktop's local twin, which `bun run desktop` serves at /unkernel/.
// For the live site the owner uploads the same files to the real R2 bucket (a manual run); this never does.
//
//   bun scripts/unkernel-files.ts                 into ~/.codesplitters/r2/codesplitter-unkernel
//   bun scripts/unkernel-files.ts --into <dir>    into another folder (the tests' own)
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { obj, str } from "@rustybuns/util/guard";
import { fetchDistro } from "unkernel/node";
import { help } from "../../../scripts/help.ts";

/** The installed unkernel package's folder. */
export const UNKERNEL_DIR = dirname(require.resolve("unkernel/package.json"));
/** The pinned version: package.json's exact pin of unkernel. */
export const UNKERNEL_VERSION = obj({ version: str(100) })(await Bun.file(join(UNKERNEL_DIR, "package.json")).json()).version;
/** The upstream source of this exact build: its release tag, with the kernel patches and setup. */
export const SOURCE_URL = `https://github.com/pithings/unkernel/tree/v${UNKERNEL_VERSION}`;

/** Fill `<into>/<version>/` (skipping what is there) and give the version folder back. */
export async function unkernelFiles(into: string): Promise<string> {
  const dir = join(into, UNKERNEL_VERSION);
  mkdirSync(dir, { recursive: true });
  for (const [from, to] of [["dist/unkernel.wasm", "unkernel.wasm"], ["LICENSE", "LICENSE"], ["LICENSE-MIT", "LICENSE-MIT"], ["THIRD-PARTY.md", "THIRD-PARTY.md"]])
    copyFileSync(join(UNKERNEL_DIR, from!), join(dir, to!));
  writeFileSync(join(dir, "SOURCE.md"), `# unkernel ${UNKERNEL_VERSION}\n\nThese files are the unmodified upstream build of unkernel ${UNKERNEL_VERSION}: \`unkernel.wasm\` from its npm package, \`alpine.erofs\` from its GitHub release.\nThe kernel (Linux) and BusyBox in them are GPL-2.0 (LICENSE); the SDK is MIT (LICENSE-MIT); THIRD-PARTY.md lists the rest.\n\nSource, with the kernel patches and how it is built: ${SOURCE_URL}\n`);
  if (!existsSync(join(dir, "alpine.erofs"))) copyFileSync(await fetchDistro("alpine", { local: false }), join(dir, "alpine.erofs"));
  return dir;
}

if (import.meta.main) {
  help(import.meta.path);
  const i = process.argv.indexOf("--into");
  const into = i > 0 ? process.argv[i + 1]! : join(homedir(), ".codesplitters", "r2", "codesplitter-unkernel");
  console.log(`unkernel ${UNKERNEL_VERSION}: ${await unkernelFiles(into)}`);
}
