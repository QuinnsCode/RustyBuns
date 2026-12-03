// What landing a push reads of a repo's git (#5699): its tip, whether a commit builds on another, the paths
// two commits differ in, a file's text at a commit and a commit's subject. The desktop answers from its own
// bare repo (mirror.ts dirRead); Cloudflare from the Artifacts handle (here), so a push over ssh:// lands in
// the files through the one landNow whichever door it came in by.

import type { ArtifactsRepo, TreeEntry } from "./env.ts";

export interface GitRead {
  /** The branch's tip, or null for a git with nothing on it. */
  tip(branch: string): Promise<string | null>;
  /** Whether `from` is `tip` or one of its ancestors. */
  descends(from: string, tip: string): Promise<boolean>;
  /** The paths that differ from `from` (null: from nothing) to `to`. */
  changed(from: string | null, to: string): Promise<string[]>;
  /** A file's text at a commit (null: from nothing), or null when it isn't there. */
  show(commit: string | null, path: string): Promise<string | null>;
  /** A commit's first line, "" when it has none. */
  subject(commit: string): Promise<string>;
}

/** How far back `descends` walks an Artifacts history before it says no: a push of more commits than this lands as a fresh baseline. */
export const WALK = 500;

/** The Artifacts handle as a GitRead: log, commit, tree and blob reads only. */
export function handleRead(h: Pick<ArtifactsRepo, "log" | "readCommit" | "readTree" | "readBlob">): GitRead {
  const treeOf = async (c: string | null) => c ? (await h.readCommit(c))?.treeHash ?? null : null;
  return {
    tip: async (branch) => (await h.log({ ref: branch, limit: 1 }))[0]?.hash ?? null,
    async descends(from, tip) {
      const seen = new Set<string>(), queue = [tip];
      for (let c = queue.shift(); c !== undefined && seen.size < WALK; c = queue.shift()) {
        if (c === from) return true;
        if (seen.has(c)) continue;
        seen.add(c);
        queue.push(...(await h.readCommit(c))?.parents ?? []);
      }
      return false;
    },
    async changed(from, to) {
      const out: string[] = [];
      const walk = async (a: string | null, b: string | null, dir: string): Promise<void> => {
        const [ea, eb] = await Promise.all([a ? h.readTree(a) : null, b ? h.readTree(b) : null]);
        const left = new Map<string, TreeEntry>((ea ?? []).map((e) => [e.name, e])), right = new Map<string, TreeEntry>((eb ?? []).map((e) => [e.name, e]));
        for (const name of [...new Set([...left.keys(), ...right.keys()])].sort()) {
          const x = left.get(name), y = right.get(name), path = dir ? `${dir}/${name}` : name;
          if (x?.hash === y?.hash && x?.mode === y?.mode) continue;
          const xt = x?.type === "tree" ? x.hash : null, yt = y?.type === "tree" ? y.hash : null;
          if (xt || yt) await walk(xt, yt, path);
          // A file on either side (a folder can turn into a file, or the other way round).
          if ((x && !xt) || (y && !yt)) out.push(path);
        }
      };
      await walk(await treeOf(from), await treeOf(to), "");
      return out;
    },
    // By hashes only (commit, trees, blob): what every Artifacts read here takes, branch names aside.
    async show(commit, path) {
      let at = await treeOf(commit);
      const parts = path.split("/");
      for (const [i, name] of parts.entries()) {
        const e = at ? (await h.readTree(at))?.find((x) => x.name === name) : undefined;
        if (!e) return null;
        if (i === parts.length - 1) return e.type === "tree" || e.type === "gitlink" ? null : (await h.readBlob(e.hash))?.text() ?? null;
        at = e.type === "tree" ? e.hash : null;
      }
      return null;
    },
    subject: async (commit) => (await h.readCommit(commit))?.message.split("\n")[0]?.trim() ?? "",
  };
}
