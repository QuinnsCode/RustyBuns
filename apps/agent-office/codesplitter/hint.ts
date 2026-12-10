// codeSplitter's dispatch hint (#1187), the pure part: which socket message queues a task, and the text codeSplitter
// guesses its files from. The card is in index.ts.

import { arr, check, int, isRecord, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";

/** The office client's message putting a task on the queue (📋 Add to queue, or an issue dropped on the queue). */
export type QueueAdd = Of<typeof QueueHead> & { [k: string]: unknown };
/** The fields of a queue.add the hint reads; the rest of the message goes on to the office as it came. */
const QueueHead = obj({ t: oneOf(["queue.add"]), prompt: str(Infinity, { min: 0 }), title: opt(str(Infinity, { min: 0 })), issue: opt(int(1, 1e9)) });
/** codeSplitter's GET .../dispatch-hint, its guard shared with the scripts that read it while GitHub is down (#7067). */
export { Hint } from "@rustybuns/util/codesplitter";

export function queueAdd(data: unknown): QueueAdd | undefined {
  if (typeof data !== "string" || !data.startsWith('{"t":"queue.add"')) return;
  try {
    const msg: unknown = JSON.parse(data), head = check(QueueHead, msg);
    return head && isRecord(msg) ? { ...msg, ...head } : undefined;
  } catch {
    return;
  }
}

/** What the hint reads: the task's prompt and title, plus its issue's title, body and labels when the page has them
 * (an issue's prompt only says "Work on GitHub issue #N"). Capped, as a query string. */
export function taskText(msg: QueueAdd, issue?: string, max = 4000): string {
  return [msg.title, msg.prompt, issue].filter(Boolean).join("\n").slice(0, max);
}

/** A task the card's Wait is holding on the office server (#1287): the message to send, and the branches it waits on. */
export interface Held { id: string; msg: QueueAdd; branches: string[]; at: number }
/** GET /__rb/codesplitter/hold?repo=, the part the page reads: the held tasks whose branches have all merged. */
export const HoldReady = obj({ ready: arr(str(100), 1000) });

/** Which of the held task's branches are still open, by codeSplitter's branch list. A branch it no longer lists has
 * merged and gone. Null when codeSplitter can't say, so the task keeps waiting. */
export function stillBusy(held: Held, branches: { name: string; status: string }[] | null): string[] | null {
  if (!branches) return null;
  const open = new Set(branches.filter((b) => b.status === "open").map((b) => b.name));
  return held.branches.filter((b) => open.has(b));
}
