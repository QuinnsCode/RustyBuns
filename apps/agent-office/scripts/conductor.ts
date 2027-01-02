// #6882: the conductor flag (live/conductor.ts, built to server/rb-conductor.js) through the office. The owner sets it on
// a worker's card (a `worker.conduct` socket message, admins only), it rides on the worker's info and workers.json, and
// every blanket that sends workers home (`home --merged`, go home once merged, the queue taking a desk, and so the PR
// agent's sweep, which is `send_home`) passes it by and says so. An agent's `home <conductor>` is turned away.
import { once } from "./once.ts";

const IMPORT = (rel: string) => `import * as __rbC from '${rel}rb-conductor.js';\n`;

/** server/leave-on-merge.js: the one place every "merged, so it can go" asks why a worker stays. */
export function conductorLeave(js: string) {
  const from = "export function notLeaving(w) {\n";
  return once(js, "leave-on-merge.js", from, `${from}    if (w.conductor)\n        return 'conducting';\n`);
}

/** server/hooks/office-workers.js: what an agent's `office-workers` and MCP tools reach. */
export function conductorHooks(js: string) {
  const rel = "hooks/office-workers.js";
  // home --merged (and send_home merged: true): kept, said as such
  const skipped = "                if (staying)\n                    results.push({ worker: w.name, id: w.id, skipped: `${why}, but it's ${staying}` });\n";
  js = once(js, rel, skipped,
    "                if (staying === 'conducting')\n                    results.push({ worker: w.name, id: w.id, skipped: __rbC.kept(w.name, why), kept: true });\n                else " + skipped.trimStart());
  // home <name>: a conductor is the owner's to send home
  const you = "                    results.push({ worker: w.name, id: w.id, error: \"That's you: someone else has to send you home\" });\n";
  js = once(js, rel, you, you + "                else if (w.conductor)\n                    results.push({ worker: w.name, id: w.id, error: __rbC.notYours(w.name) });\n");
  // the list's rows see the floor's workers, for what a conductor oversees
  const view = "    const view = { pulls: floor.github.pulls.items, tasks: floor.queue.state().tasks, pullsOf: (id) => ctx.floors.get(id)?.github.pulls.items };\n";
  js = once(js, rel, view, view.replace(" };\n", ", workers: floor.workers.list() };\n"));
  // the hire limit says which desks could be freed. floorGuardHooks ran first and ends both refusals with the kept task
  // (#8686), so only the message itself is the anchor (#8705)
  const desks = "__rbC.deskLine(floor.workers.list(), (x) => floor.landed(x), notLeaving)";
  const full = "'Every desk and bean bag is taken: send someone home first'";
  js = once(js, rel, full, `\`Every desk and bean bag is taken: send someone home first. \${${desks}}\``);
  const spawned = "    if (typeof r === 'string')\n        return send(res, 400, { error: r";
  js = once(js, rel, spawned, `    if (typeof r === 'string')\n        return send(res, 400, { error: (floor.workers.capacity?.full() ? \`\${r}. \${${desks}}\` : r)`);
  return IMPORT("../") + js;
}

/** server/office-workers.js: a row says it conducts, and whom it oversees. */
export function conductorRow(js: string) {
  const from = "        merged: !!landed,\n        ...(staying ? { staying } : {}),\n";
  js = once(js, "office-workers.js", from, from +
    "        ...(w.conductor ? { conductor: true, oversees: __rbC.oversees(w, view.workers ?? [], (x) => workerPr(x, view.pulls, view.tasks)) } : {}),\n");
  return IMPORT("./") + js;
}

/** bin/office-workers.js: `list` labels it, `home` says who was kept. */
export function conductorBin(js: string) {
  const rel = "bin/office-workers.js";
  js = once(js, rel, "const tags = [w.you ? 'you' : '',", "const tags = [w.you ? 'you' : '', w.conductor ? 'conductor' : '',");
  js = once(js, rel, "  if (w.task) parts.push(w.task);\n  return `${w.id}  ${parts.join(' · ')}`;\n",
    "  if (w.conductor) parts.push(w.oversees?.length ? `oversees ${w.oversees.map((o) => `${o.name}${o.pr ? ` (PR #${o.pr.number} ${o.pr.state})` : ''}`).join(', ')}` : 'oversees nobody yet');\n" +
    "  if (w.task) parts.push(w.task);\n  return `${w.id}  ${parts.join(' · ')}`;\n");
  js = once(js, rel, "      if (r.skipped) return `– ${r.worker} stayed: ${r.skipped}`;\n",
    "      if (r.kept) return `– ${r.skipped}`;\n      if (r.skipped) return `– ${r.worker} stayed: ${r.skipped}`;\n");
  return once(js, rel, "the result lists who stayed and why. ",
    "the result lists who stayed and why. A conductor (list_workers says conductor: true) is the owner's: merged: true keeps it, and naming it is refused. ");
}

/** server/floor.js: go home once merged keeps a conductor, and says so once per PR. */
export function conductorFloor(js: string) {
  const from = "            const pullsOf = (id) => this.ctx.floor(id)?.github.pulls.items;\n            for (const landed of landedWorkers(";
  js = once(js, "floor.js", from,
    "            for (const w of this.workers.list()) {\n" +
    "                const l = w.conductor && this.landed(w);\n" +
    "                if (l && __rbC.sayOnce(this.__rbKept ??= new Set(), w.id, l.pr))\n" +
    "                    this.ctx.toast(this, `🏠 ${__rbC.kept(w.name, `PR #${l.pr} merged`)}`);\n" +
    "            }\n" + from);
  return IMPORT("./") + js;
}

/** server/queue.js: the queue never takes a conductor's desk for its next task. */
export function conductorQueue(js: string) {
  const from = "            .filter(({ w }) => FINISHED.has(w.status) && w.viewers.length === 0)\n";
  js = once(js, "queue.js", from, from +
    "            .filter(({ w }) => __rbC.passOver(this.__rbKept ??= new Set(), w, 'queue', (line) => this.events.toast(`📋 ${line}: its desk stays`, 'info')))\n");
  return IMPORT("./") + js;
}

/** server/workers/manager.js: set or clear the flag, broadcast it and save it. */
export function conductorManager(js: string) {
  const from = "    emitUpdate(w) {\n";
  return once(js, "workers/manager.js", from,
    "    /** #6882: the owner elects a conductor, or stands one down (`on` false). Why it can't, if it can't. */\n" +
    "    __rbConduct(id, on, by) {\n" +
    "        const w = this.workers.get(id);\n" +
    "        if (!w)\n            return 'No such worker';\n" +
    "        if (w.info.kind !== 'agent')\n            return 'Only an agent conducts';\n" +
    "        w.info.conductor = on ? { by, at: Date.now() } : undefined;\n" +
    "        this.emitUpdate(w);\n        this.persist();\n        return undefined;\n    }\n" + from);
}

/** server/workers/persist.js: workers.json keeps it, read back through its guard. */
export function conductorPersist(js: string) {
  const rel = "workers/persist.js";
  js = once(js, rel, "        pastPrs: info.pastPrs,\n", "        pastPrs: info.pastPrs,\n        conductor: info.conductor,\n");
  js = once(js, rel, "                pastPrs: Array.isArray(s.pastPrs)", "                conductor: __rbC.conductorOf(s.conductor),\n                pastPrs: Array.isArray(s.pastPrs)");
  return IMPORT("../") + js;
}

/**
 * server/ws/upgrade.js and ws/connection.js (#6906): a socket knows whether it comes from the office's own computer, and
 * the welcome says why its card switch is off, if it is.
 */
export function conductorSocket(upgrade: string, connection: string) {
  const call = "wss.handleUpgrade(req, socket, head, (ws) => onConnection(ctx, ws, url, session));";
  upgrade = once(upgrade, "ws/upgrade.js", call,
    "wss.handleUpgrade(req, socket, head, (ws) => { ws.__rbHere = __rbC.fromHere(req.socket.remoteAddress, req.headers); onConnection(ctx, ws, url, session); });");
  const me = "        me,\n        notify: webhook.state(),\n";
  connection = once(connection, "ws/connection.js", me,
    "        me,\n        conductWhy: __rbC.whyNot(!!account, me.admin, ws.__rbHere === true),\n        notify: webhook.state(),\n");
  return { upgrade: IMPORT("../") + upgrade, connection: IMPORT("../") + connection };
}

/**
 * server/ws/handlers/workers.js: the card's switch, for the owner only (an admin account, or on the shared password the
 * office's own computer, #6906); a person sending one home is told it conducted.
 */
export function conductorClicks(js: string) {
  const rel = "ws/handlers/workers.js";
  const from = "    'worker.resume'(ctx, c, msg) {\n";
  js = once(js, rel, from,
    "    'worker.conduct'(ctx, c, msg) {\n" +
    "        const who = c.peer.name;\n" +
    "        const w = workerOf(ctx, msg.workerId);\n" +
    "        if (!w?.info)\n            return;\n" +
    "        const why = __rbC.whyNot(!!c.accountId, ctx.meOf(c.accountId).admin, c.ws?.__rbHere === true);\n" +
    "        if (why)\n            return ctx.warn(c, __rbC.refused(why, !!c.accountId));\n" +
    "        const on = msg.on === true;\n" +
    "        const err = w.floor.workers.__rbConduct(w.wid, on, who);\n" +
    "        if (err)\n            return ctx.warn(c, err);\n" +
    "        ctx.toastFloor(w.floor, on ? `⚡ ${who} made ${w.info.name} a conductor: only the owner sends it home` : `${who} stood ${w.info.name} down as conductor`);\n" +
    "    },\n" + from);
  return IMPORT("../../") + once(js, rel, "        ctx.toastFloor(floor, `${who} sent ${info.name} home`);\n",
    "        ctx.toastFloor(floor, `${who} sent ${info.name} home${info.conductor ? ' (it was conducting)' : ''}`);\n");
}
