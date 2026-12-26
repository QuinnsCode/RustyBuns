// #8441: the queue looks before it takes a finished worker's desk (live/seat.ts, built to server/rb-seat.js).
import { once } from "./once.ts";

const IMPORT = (rel: string) => `import * as __rbSeat from '${rel}rb-seat.js';\n`;

/** server/queue.js: a worker with work to lose, a job running or a PR still owed keeps its desk; one that goes is said in one line. */
export function seatQueue(js: string) {
  const rel = "queue.js";
  js = once(js, rel, "            .sort((a, b) => Number(!!b.t.pr) - Number(!!a.t.pr)", "            .filter(({ t, w }) => this.__rbSeats.free(w, t))\n            .sort((a, b) => Number(!!b.t.pr) - Number(!!a.t.pr)");
  js = once(js, rel, "        this.statePath = path.join(dataDir, 'queue.json');\n",
    "        this.statePath = path.join(dataDir, 'queue.json');\n" +
    "        this.__rbSeats = new __rbSeat.Seats({\n" +
    "            look: (w, t) => __rbSeat.keeps(this.workers, w, t, this.events.landed?.(w), __rbDescribe),\n" +
    "            say: (line) => this.events.toast(line, 'info'),\n" +
    "            again: () => this.pump(),\n" +
    "        });\n");
  js = once(js, rel, "        this.lastStatus.set(info.id, info.status);\n", "        this.lastStatus.set(info.id, info.status);\n        this.__rbSeats.forget(info.id);\n");
  js = once(js, rel, "        this.lastStatus.delete(workerId);\n", "        this.lastStatus.delete(workerId);\n        this.__rbSeats.forget(workerId);\n");
  js = once(js, rel, "        const done = this.workers.kill(pick.w.id);\n        this.events.toast(`📋 ${pick.w.name} went home after ${label(pick.t)} to make room for the next task`, 'info');\n" +
    "        void done.then(({ note, error }) => {\n            if (note)\n                this.events.toast(note, 'info');\n            if (error)\n                this.events.toast(error, 'warn');\n        });\n",
    "        const landed = this.events.landed?.(pick.w);\n        const done = this.workers.kill(pick.w.id, undefined, landed?.head, landed?.heads);\n" +
    "        void done.then((r) => this.events.toast(__rbSeat.wentHome(pick.w, pick.t, label(pick.t), r), r.error ? 'warn' : 'info'));\n");
  return IMPORT("./") + "import { describeWork as __rbDescribe } from './worktrees.js';\n" + js;
}

/** server/floor.js: the queue can ask what a worker's merged pull request delivered. */
export function seatFloor(js: string) {
  const from = "            claimIssue: (issue, owner) => {\n";
  return once(js, "floor.js", from, "            landed: (w) => this.landed(w),\n" + from);
}

/** server/providers/claude.js: the end of a turn says what still runs in the background. */
export function seatClaude(js: string) {
  const from = "        case 'Stop':\n            h.setStatus('done');\n";
  return IMPORT("../") + once(js, "providers/claude.js", from, "        case 'Stop':\n            h.__rbBg = __rbSeat.backgroundOf(payload);\n            h.setStatus('done');\n");
}
