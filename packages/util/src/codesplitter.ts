// The shapes of codeSplitter's replies the office reads, one guard each, for the office's page, its server and the
// scripts that read codeSplitter while GitHub is out of reach (scripts/preflight.ts, scripts/pr.ts, #7067).
// Where codeSplitter is and how to ask it: codesplitter-site.ts (server side).

import { arr, bool, num, obj, opt, str, type Of } from "./guard.ts";

const at = num(0, Number.MAX_SAFE_INTEGER), name = str(500), names = arr(name, 10_000);

/** GET /api/repos/:o/:r/dispatch-hint?task=&paths=: the task's likely files and the open branches already changing them, most first. */
export const Hint = obj({ files: arr(str(1000), 1000), busy: arr(obj({ branch: name, files: arr(str(1000), 1000) }), 1000) });
export type Hint = Of<typeof Hint>;

/** GET /api/repos/:o/:r/merge-plan: the open branches in merge waves, `order` the order they merge in. */
export const MergePlan = obj({
  order: names, held: names,
  waves: arr(arr(obj({ branch: name, after: arr(obj({ branch: name, files: arr(str(1000), 1000), stacked: opt(bool()) }), 1000) }), 10_000), 1000),
});
export type MergePlan = Of<typeof MergePlan>;

/** GET /api/repos/:o/:r/branches/:b/hooks: each pipeline hook that's on and its verdict on the branch as it is. */
export const BranchHooks = obj({ hash: str(200, { min: 0 }), hooks: arr(obj({ at: name, mode: name, say: name, by: opt(name), reason: opt(str(4000, { min: 0 })) }), 100) });
export type BranchHooks = Of<typeof BranchHooks>;

/** GET /api/repos/:o/:r/branches/:b: the review, of which the branch row's own fields. */
export const BranchRow = obj({ name, status: name, by: opt(name) });
export type BranchRow = Of<typeof BranchRow>;

/** GET /api/repos/:o/:r/checks?ref=: a ref's newest run of each name, and the merge gate. */
export const Checks = obj({
  sha: opt(str(64)), stale: opt(bool()),
  runs: arr(obj({ id: at, name, status: name, started_at: opt(at), finished_at: opt(at), created_at: at, url: opt(str(2000)) }), 10_000),
  gate: opt(obj({ required: names, ok: bool(), passed: names, waiting: names, failed: names, deferred: opt(names), skipped: opt(names) })),
});
export type Checks = Of<typeof Checks>;
export type CheckRun = Checks["runs"][number];
