// Where `bun run screens` saves: a pull request, never the checkout it runs in. The first Save of a session fetches
// origin/main and puts the new words on a fresh branch (`screens/words-<time>`) as one commit, pushes it and opens a
// PR; each later Save adds a commit to that branch. The page reads the words from that branch (or origin/main before
// the first save), so the boxes show what the PR holds.
//
// Like `bun run kick`, nothing is checked out: the commit is built with a throwaway index (`git read-tree`,
// `update-index`, `write-tree`, `commit-tree`) and pushed by sha. The working files, index and HEAD stay as they were,
// so the owner's `git pull` never meets an editor save. A dirty checkout doesn't matter either. Needs only the git and
// gh logins the owner already has; no secret.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import type { Screen, ScreenStore } from "../packages/cms/src/screens.ts";

export interface PrStoreOptions {
  /** The checkout the editor runs from; only its .git is used. */
  root: string;
  remote?: string;
  base?: string;
  /** Opens the PR for a pushed branch and answers its link. Default: `gh pr create`. */
  openPr?: (branch: string, title: string, body: string) => Promise<string>;
  /** The branch for this session. Default: `screens/words-<UTC time>`. */
  branch?: string;
}

const ghPr = (root: string, base: string) => async (branch: string, title: string, body: string) =>
  execFileSync("gh", ["pr", "create", "--head", branch, "--base", base, "--body", body, "--title", title], { cwd: root, encoding: "utf8" }).trim().split("\n").pop()!;

export function prStore({ root, remote = "origin", base = "main", openPr = ghPr(root, base), branch }: PrStoreOptions): ScreenStore & { branch: string } {
  const name = branch ?? `screens/words-${new Date().toISOString().slice(0, 19).replace(/[-:]/g, "").replace("T", "-")}`;
  if (name === base || name === "main") throw new Error(`screens saves never go to ${name}`);
  const git = (args: string[], opts: { env?: Record<string, string>; input?: string } = {}) =>
    execFileSync("git", args, { cwd: root, encoding: "utf8", input: opts.input, env: opts.env ? { ...process.env, ...opts.env } : undefined, stdio: ["pipe", "pipe", "pipe"] }).trim();
  const tracking = `refs/remotes/${remote}/${base}`;
  let head: string | undefined, pr: string | null = null;
  const saved: string[] = [];
  const path = (s: Screen) => relative(root, s.file).split("\\").join("/");

  return {
    branch: name,
    async read(s) {
      try { return JSON.parse(git(["show", `${head ?? tracking}:${path(s)}`])); }
      catch { return JSON.parse(readFileSync(s.file, "utf8")); } // no origin/main yet: the file as it is here
    },
    async save(s, json) {
      if (!head) {
        git(["fetch", "-q", "--no-tags", remote, `+refs/heads/${base}:${tracking}`]);
        head = git(["rev-parse", tracking]);
      }
      const tmp = mkdtempSync(join(tmpdir(), "screens-save-"));
      try {
        const env = { GIT_INDEX_FILE: join(tmp, "index") };
        git(["read-tree", head], { env });
        const blob = git(["hash-object", "-w", "--stdin"], { input: `${JSON.stringify(json, null, 2)}\n` });
        git(["update-index", "--add", "--cacheinfo", `100644,${blob},${path(s)}`], { env });
        const tree = git(["write-tree"], { env });
        if (tree === git(["rev-parse", `${head}^{tree}`])) return pr; // same words: nothing to commit
        const next = git(["commit-tree", tree, "-p", head, "-m", `First screens: new words on ${s.name}`]);
        git(["push", "-q", remote, `${next}:refs/heads/${name}`]); // a fast-forward of this session's own branch
        head = next;
      } finally {
        rmSync(tmp, { recursive: true, force: true });
      }
      if (!saved.includes(s.name)) saved.push(s.name);
      pr ??= await openPr(name, "First screens: new words from the editor", `Words changed in \`bun run screens\`. Each save in the session adds a commit here.\n\nScreens: ${saved.join("; ")}`);
      return pr;
    },
  };
}
