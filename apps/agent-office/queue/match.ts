// What the queue's search box matches on. Pure, so it's tested without a DOM.

import { arr, check, field, int, maybe, obj, opt, str, type Of } from "@rustybuns/util/guard";

// the bits of a GitHub issue the office sends its pages (the Issues board's own list)
// (the office trims each body to 4000 characters and sends no comments)
const text = opt(str(Infinity, { min: 0 }));
export const Issue = obj({ number: int(1, 1e9), title: text, body: text, labels: opt(arr(obj({ name: str(Infinity, { min: 0 }) }), 1000, { drop: true })) });
export type Issue = Of<typeof Issue>;
// a list, or none (a board still loading); a wrong-shaped issue in it is left out
const Items = obj({ items: arr(maybe(Issue), 100_000) });

// one issue's searchable text: its title, body and labels
export function issueText(i: Issue): string {
  return [i.title, i.body, ...(i.labels ?? []).map(l => l.name)].filter(Boolean).join("\n");
}

// the issue number a task's title links to, e.g. https://github.com/o/r/issues/42
export function issueNumber(href: string | null | undefined): number | undefined {
  const m = href?.match(/\/issues\/(\d+)(?:[/?#]|$)/);
  return m ? Number(m[1]) : undefined;
}

// every word of the query shows up somewhere, ignoring case; an empty query matches everything
export function matches(query: string, text: string): boolean {
  const hay = text.toLowerCase();
  return query.toLowerCase().split(/\s+/).filter(Boolean).every(w => hay.includes(w));
}

// the issues in a socket message the office's own client reads them from: the snapshot on connecting and on
// entering a floor, and every refresh of the board. Only those are parsed, so the terminal frames streaming past
// cost a regex.
const ISSUES_MSG = /^\{"t":"(?:welcome|floor\.enter|gh\.issues)"/;
export function issuesIn(data: unknown): Issue[] | undefined {
  if (typeof data !== "string" || !ISSUES_MSG.test(data)) return;
  try {
    const msg: unknown = JSON.parse(data);
    return check(Items, field(msg, field(msg, "t") === "gh.issues" ? "state" : "issues"))?.items.filter((i) => i !== undefined);
  } catch {
    return;
  }
}

// a finished task that never ran: the office files a failed start (e.g. "couldn't start: Could not create a git
// worktree") under Finished, beside the real finishes, with only grey text to tell it apart
export function didntStart(text: string): boolean {
  return /couldn['’]t start:/i.test(text);
}
