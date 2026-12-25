// One version for the web and the desktop app: package.json's number and the commit it was built from, stamped by both
// vite configs. The page reads it as __QOLLAB_BUILD__ (src/build.ts), and each build carries it as /version.json, so
// anyone can ask the live site what it runs. A release tag must name the same number: fm-daw-v<version> on a commit
// whose package.json says another fails its build here, before a wrongly named app ships.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Plugin } from "vite";
import type { Build } from "./src/build.ts";

const TAG = "fm-daw-v";

/** Throws when `ref` is a release tag for another version than `version`. A prerelease (0.2.0-beta.1) is of its number (0.2.0). */
export function tagMatches(ref: string | undefined, version: string): void {
  if (!ref?.startsWith(TAG)) return;
  const tag = ref.slice(TAG.length);
  if (tag !== version && tag.split("-")[0] !== version) throw new Error(`tag ${ref} is not this commit's version: package.json says ${version}. Tag ${TAG}${version}, or change package.json first.`);
}

const git = (dir: string, ...args: string[]) => {
  try { return execFileSync("git", args, { cwd: dir, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); } catch { return ""; }
};

export function stamp(on: Build["on"], dir = __dirname): Build {
  // vite runs this file under Node, which can't load the TypeScript guards, so the one field is checked by hand
  const pkg: unknown = JSON.parse(readFileSync(resolve(dir, "package.json"), "utf8"));
  const version = pkg !== null && typeof pkg === "object" && "version" in pkg && typeof pkg.version === "string" ? pkg.version : "";
  if (!version) throw new Error("fm-daw's package.json has no version");
  if (process.env.GITHUB_REF_TYPE === "tag") tagMatches(process.env.GITHUB_REF_NAME, version);
  const [commit = "", at = "0"] = git(dir, "log", "-1", "--format=%H %ct").split(" ");
  // changed files the commit doesn't have: say so, or two different builds would claim one commit
  const edited = git(dir, "status", "--porcelain", "--untracked-files=no", "--", dir) !== "";
  return { version, commit: commit ? commit.slice(0, 12) + (edited ? "-edited" : "") : "none", at: Number(at) || 0, on };
}

/** Puts the stamp in the page and beside it as /version.json. */
export function versioned(on: Build["on"]): Plugin {
  const build = stamp(on);
  return {
    name: "qollab-version",
    config: () => ({ define: { __QOLLAB_BUILD__: JSON.stringify(build) } }),
    generateBundle() { this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify(build) + "\n" }); },
  };
}
