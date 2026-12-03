// The commit a CI job diffs against, worked out once for every workflow step that needs it (#6872).
//
//   PR_BASE=<pull_request.base.sha> PR_HEAD=<pull_request.head.sha> bun scripts/ci-base.ts >> "$GITHUB_ENV"
//
// prints BASE=<sha>. On a pull_request run the checkout is the PR's merge commit: the PR head merged into main as it
// is now. The payload's base is the older main the PR last recorded, so diffing against it counts main's own new
// commits as the PR's changes (on #6829 that planned 73 jobs for a one-app PR). The merge commit's first parent is
// main as it sits in this checkout, so that is the base. No PR (a manual run): the root commit, so every app runs.

/** The base to diff HEAD against: HEAD's first parent when HEAD merges the PR head, else the PR's base, else the root. */
export function pickBase(parents: string[], prHead: string, prBase: string, root: string): string {
  if (!prBase) return root;
  return parents.length === 2 && prHead && parents[1] === prHead ? parents[0]! : prBase;
}

if (import.meta.main) {
  const [, ...parents] = (await Bun.$`git rev-list --parents -n 1 HEAD`.text()).trim().split(" ");
  const root = (await Bun.$`git rev-list --max-parents=0 HEAD`.text()).trim().split("\n")[0]!;
  console.log(`BASE=${pickBase(parents, process.env.PR_HEAD ?? "", process.env.PR_BASE ?? "", root)}`);
}
