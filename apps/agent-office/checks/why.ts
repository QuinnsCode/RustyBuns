// Why the page can't hear the checks watch, from how GET /__rb/checks answered (checks/alarms.ts asks it when the
// event stream fails or goes quiet). Each cause gets its own fix: "restart the office" only when restarting helps.
import { check } from "@rustybuns/util/guard";
import { ChecksReply } from "../live/replies.ts";

/** How /__rb/checks answered: a status (0 with `redirected` for a sign-in bounce), or null when nothing came back. */
export interface Answer { status: number; redirected?: boolean; body?: unknown }

/** The watch's own reply when the plain route works (the stream alone was the trouble), else one alarm saying why. */
export function whyNoWatch(a: Answer | null): ChecksReply {
  const one = (key: string, text: string): ChecksReply => ({ running: false, alarms: [{ key, text, since: 0 }] });
  if (!a) return one("no-office", "Can't reach the office: red and green PRs may go unsaid until it answers again.");
  if (a.redirected || a.status === 401) return one("signed-out", "Signed out of the office: sign in again to see the checks watch.");
  if (a.status === 404) return one("no-watch", "This office started before the checks watch: red and green PRs may go unsaid. Restart it (bun run office:update).");
  const r = a.status >= 200 && a.status < 300 ? check(ChecksReply, a.body) : null;
  return r ?? one("bad-answer", `The checks watch answered ${a.status || "oddly"}: red and green PRs may go unsaid.`);
}
