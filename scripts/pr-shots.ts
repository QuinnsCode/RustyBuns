// Where a PR's before/after pictures live (#5951, the owner's pick): a `shots` branch of the private manual-run
// repo. `bun run probe <app> --before-after <dir> --push` pushes the two PNGs there and prints the markdown for the
// PR body. Free, and `gh` can't upload attachments; the catch is that the pictures load only for people who can
// read that repo (anyone else sees the alt text).
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, extname, join } from "node:path";
import { MANUAL_REPO } from "./manual-runs-lib.ts";

const BRANCH = "shots";

/** Commit `files` into `folder` on the `shots` branch of `remote` and push, starting the branch if there is none.
 *  Several agents push at once (#7450): a push that loses the race fetches the new tip, puts the folder on top of
 *  it and tries again after a short random wait that grows, so everyone lands. Never a force-push. */
export function pushShots(files: string[], folder: string, remote = `https://github.com/${MANUAL_REPO}.git`, tries = 12) {
  const dir = mkdtempSync(join(tmpdir(), "shots-"));
  const git = (...args: string[]) => {
    const run = Bun.spawnSync(["git", "-C", dir, "-c", "user.name=probe", "-c", "user.email=probe@localhost", "-c", "commit.gpgsign=false", ...args],
      { env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }, stdout: "pipe", stderr: "pipe" });
    return { ok: run.exitCode === 0, said: run.stderr.toString().trim() };
  };
  try {
    git("init", "-q");
    for (let left = tries; ; left--) {
      // Start from the remote's tip as it is now (or a fresh branch), then lay our folder on top.
      const tip = git("fetch", "-q", "--depth", "1", remote, BRANCH).ok;
      if (tip) git("checkout", "-qf", "--detach", "FETCH_HEAD");
      else { git("checkout", "-qf", "--orphan", `start-${left}`); git("read-tree", "--empty"); }
      git("clean", "-fdqx");
      mkdirSync(join(dir, folder), { recursive: true });
      for (const f of files) copyFileSync(f, join(dir, folder, basename(f)));
      git("add", "--", folder);
      git("commit", "-q", "-m", folder);
      const push = git("push", "-q", remote, `HEAD:refs/heads/${BRANCH}`);
      if (push.ok) return;
      const lostRace = /fetch first|non-fast-forward|rejected|cannot lock ref|failed to update ref/i.test(push.said);
      if (!lostRace || left <= 1) throw new Error(`could not push the shots to ${remote}: ${push.said}`);
      Bun.sleepSync(100 + Math.random() * 300 * (tries - left + 1));
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

/** The PR body's lines for the pictures pushed to `folder`, each linked by its own name and extension (#7597);
 *  a new app has no before.png. */
export function shotsMarkdown(folder: string, files: string[]) {
  const names = files.map((f) => basename(f, extname(f)));
  const img = (f: string, i: number) => `![${names[i]}](https://github.com/${MANUAL_REPO}/blob/${BRANCH}/${folder}/${basename(f)}?raw=true)`;
  const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
  return ["## Before / after", "", row(names), row(names.map(() => "---")), row(files.map(img)), "",
    `These load only for people who can read \`${MANUAL_REPO}\`.`].join("\n");
}
