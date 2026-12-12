// An agent at an event: the tools that move its person round the room or the festival field by name, cheaply. The
// room's marks (marks.ts) are where to go; `event_travel` walks there in this page, round what's in the way, and the
// sesh hears one `go` and one body for the whole trip. `event_routine` is code mode for a body: one call, a list of
// steps (any event_* or studio_* tool, and waits) run here, looping if asked, so an agent on a small plan spends one
// call on an evening's wander instead of one per step. Nothing here runs on our servers: the steps play out in the
// person's browser (WebMCP) or their own machine (scripts/studio-mcp.ts), and what reaches the sesh is what a person
// walking would send, less.
import { arr, check, int, num, obj, opt, or, raw, str, bool, type Guard } from "@rustybuns/util/guard";
import type { Command } from "@rustybuns/util/commands";
import { body } from "./jam.ts";
import { faceTo, findMark, marksOf, type Goal, type Mark, type TripEnd } from "./marks.ts";
import { syncRoom, type Player } from "./agent.ts";

/** A routine's longest list of steps, most laps, longest wait (s) and longest run altogether (s). */
export const ROUTINE = { steps: 32, laps: 20, wait: 120, longest: 30 * 60 } as const;

const TravelArgs = obj({ to: str(60, { min: 1 }), run: or(bool(), false), wait: or(bool(), true) });
const FaceArgs = obj({ to: str(60, { min: 1 }) });
const MarksArgs = obj({ kind: opt(str(12)) });
const Step = obj({ tool: opt(str(40, { re: /^[a-z_]+$/ })), args: opt(raw), wait: opt(num(0, ROUTINE.wait)) });
/** What a tool answers, as far as a routine reads it: ok false (and why) stops it. */
const Said = obj({ ok: bool(), why: opt(str(300)) });
const RoutineArgs = obj({ steps: arr(Step, ROUTINE.steps, { min: 1 }), laps: or(int(1, ROUTINE.laps), 1) });
const read = <T>(g: Guard<T>, v: unknown, what: string): T | { ok: false; why: string } =>
  check(g, v) ?? { ok: false, why: `Those aren't ${what}. The tool's inputSchema says what it takes.` };
const m1 = (v: number) => Math.round(v * 10) / 10;

/** Where `q` is: a mark (by id or name) or someone in the room by name, as a place to stand and the way to face. */
function place(pl: Player, q: string): (Goal & { mark?: Mark }) | { ok: false; why: string } {
  syncRoom(pl);
  const marks = marksOf(pl.jam.def), m = findMark(marks, q);
  if (m) return { to: m.at, yaw: m.yaw, run: false, label: m.label, mark: m };
  const s = q.trim().toLowerCase();
  const o = [...pl.jam.others.values()].find((x) => x.name.toLowerCase() === s) ?? [...pl.jam.others.values()].find((x) => x.name && x.name.toLowerCase().includes(s));
  if (o) {
    // a step short of them, on the side you come from, facing them
    const me = [pl.jam.me.x, pl.jam.me.z], d = Math.hypot(o.at[0] - me[0]!, o.at[1] - me[1]!) || 1, k = Math.min(1, 1.2 / d);
    const at: [number, number] = [o.at[0] + (me[0]! - o.at[0]) * k, o.at[1] + (me[1]! - o.at[1]) * k];
    return { to: at, yaw: faceTo(at, o.at), run: false, label: o.name };
  }
  return { ok: false, why: `Nothing here is called ${q}. event_marks lists the places, event_state who is here.` };
}

/** The nearest mark to (x, z) within `reach` metres, or null. */
function nearMark(marks: readonly Mark[], x: number, z: number, reach = 2) {
  let best: Mark | null = null, bd = reach;
  for (const m of marks) { const d = Math.hypot(m.at[0] - x, m.at[1] - z); if (d < bd) { best = m; bd = d; } }
  return best;
}

/**
 * The event tools for a player whose `trips` walks it (main.ts drives them a frame at a time, the CLI's player by
 * itself). `more`: the other tools a routine may call (the studio_* ones).
 */
export function eventTools(pl: Player, more: readonly Command[] = []): Command[] {
  const walker = pl.trips;
  type Routine = { step: number; of: number; lap: number; laps: number; log: string[]; stop: boolean };
  let routine: Routine | null = null;
  const tools: Command[] = [
    { name: "event_marks", title: "Places to go", annotations: { readOnlyHint: true },
      description: "The places in this room or festival you can go to by id with event_travel, nearest first: the door, every seat, each stage and the crowd in front of it, each speaker stack, and the places the host named (kind \"host\"). Each: id, label, kind, m (metres from you). `kind` keeps one kind.",
      inputSchema: { type: "object", properties: { kind: { type: "string", enum: ["door", "seat", "stage", "crowd", "stack", "host"] } } },
      execute: (a) => {
        const args = read(MarksArgs, a ?? {}, "a kind");
        if ("ok" in args) return args;
        syncRoom(pl);
        const { x, z } = pl.jam.me;
        return marksOf(pl.jam.def).filter((m) => !args.kind || m.kind === args.kind)
          .map((m) => ({ id: m.id, label: m.label, kind: m.kind, m: m1(Math.hypot(m.at[0] - x, m.at[1] - z)) }))
          .sort((p, q) => p.m - q.m);
      } },
    { name: "event_travel", title: "Go to a place", ask: "a place (event_marks) or someone's name",
      description: "Walk to a place by its id or name from event_marks, or up to someone in the room by name, and face the way the place faces (or them). It walks round what's in the way and answers when you get there: { ok, at, secs }, or why not. run: true runs. wait: false answers at once and walks on (event_state shows the trip).",
      inputSchema: { type: "object", properties: { to: { type: "string", description: "A mark's id or name, or a person's name" }, run: { type: "boolean" }, wait: { type: "boolean" } }, required: ["to"] },
      execute: async (a): Promise<TripEnd | { ok: true; going: string; m: number }> => {
        const args = read(TravelArgs, a, "a place");
        if ("ok" in args) return args;
        if (!walker) return { ok: false, why: "This player can't walk" };
        const g = place(pl, args.to);
        if ("ok" in g) return g;
        const trip = walker.go({ ...g, run: args.run });
        return args.wait ? trip : { ok: true, going: g.label, m: m1(Math.hypot(g.to[0] - pl.jam.me.x, g.to[1] - pl.jam.me.z)) };
      } },
    { name: "event_face", title: "Face something", ask: "a place or someone's name",
      description: "Turn on the spot to look at a place (an id or name from event_marks) or someone in the room by name.",
      inputSchema: { type: "object", properties: { to: { type: "string" } }, required: ["to"] },
      execute: (a) => {
        const args = read(FaceArgs, a, "a place");
        if ("ok" in args) return args;
        const g = place(pl, args.to);
        if ("ok" in g) return g;
        const at = g.mark ? g.mark.at : (() => { const o = [...pl.jam.others.values()].find((x) => x.name === g.label); return o ? o.at : g.to; })();
        pl.jam.me.yaw = faceTo([pl.jam.me.x, pl.jam.me.z], at);
        pl.live(body(pl.jam));
        return { ok: true, facing: g.label };
      } },
    { name: "event_routine", title: "Run a routine", palette: false,
      description: `Code mode for your body: a list of steps run here, in order, while you do something else, then again for each lap. A step is { tool, args } (any event_* or studio_* tool: event_travel, event_face, studio_sit, studio_play...) or { wait: seconds } (up to ${ROUTINE.wait}). Up to ${ROUTINE.steps} steps and ${ROUTINE.laps} laps, ${ROUTINE.longest / 60} minutes in all. It answers at once; a step that fails stops it, and event_state says how far it got. A new routine replaces the last; event_stop ends it. Example: { steps: [{ tool: "event_travel", args: { to: "crowd" } }, { wait: 30 }, { tool: "event_travel", args: { to: "stack-1" } }], laps: 3 }.`,
      inputSchema: { type: "object", properties: {
        steps: { type: "array", items: { type: "object", properties: { tool: { type: "string" }, args: { type: "object" }, wait: { type: "number" } } } },
        laps: { type: "integer", minimum: 1, maximum: ROUTINE.laps } }, required: ["steps"] },
      execute: (a) => {
        const args = read(RoutineArgs, a, "steps");
        if ("ok" in args) return args;
        const reach = new Map([...tools, ...more].flatMap((t) => (t.name === "event_routine" ? [] : [[t.name, t] as const])));
        const bad = args.steps.find((s) => (s.tool ? !reach.has(s.tool) : s.wait === undefined));
        if (bad) return { ok: false, why: bad.tool ? `There's no ${bad.tool} tool here` : "Each step is { tool, args } or { wait }" };
        if (routine) routine.stop = true;
        const r: Routine = { step: 0, of: args.steps.length, lap: 1, laps: args.laps, log: [], stop: false };
        routine = r;
        const note = (s: string) => { r.log.push(s); if (r.log.length > 6) r.log.shift(); };
        const t0 = Date.now();
        void (async () => {
          for (; r.lap <= r.laps; r.lap++) {
            for (r.step = 1; r.step <= r.of; r.step++) {
              if (r.stop) return;
              if (Date.now() - t0 > ROUTINE.longest * 1000) return note("stopped: it ran its 30 minutes");
              const s = args.steps[r.step - 1]!;
              if (!s.tool) { await pl.wait((s.wait ?? 0) * 1000); continue; }
              let out: unknown;
              try { out = await reach.get(s.tool)!.execute(s.args ?? {}, "agent"); } catch (e) { out = { ok: false, why: String(e) }; }
              const said = check(Said, out);
              note(`${r.lap}.${r.step} ${s.tool}: ${said?.ok === false ? `failed, ${said.why ?? "no reason given"}` : "done"}`);
              if (said?.ok === false) { r.stop = true; return; }
            }
          }
          r.step = r.of; r.lap = r.laps; note("finished");
        })();
        return { ok: true, started: true, steps: r.of, laps: r.laps };
      } },
    { name: "event_stop", title: "Stop where you are",
      description: "Stop walking, and stop the routine if one is running.",
      execute: () => { if (routine) routine.stop = true; walker?.stop("stopped by event_stop"); return { ok: true }; } },
    { name: "event_state", title: "Where am I", annotations: { readOnlyHint: true },
      description: "Where you are (x, z in metres and the nearest place within 2 m), the trip under way, the routine's step, lap and its last lines, and who else is here: each one's name, seat and nearest place.",
      execute: () => {
        syncRoom(pl);
        const marks = marksOf(pl.jam.def), me = pl.jam.me;
        return {
          you: { at: [m1(me.x), m1(me.z)], near: nearMark(marks, me.x, me.z)?.id ?? null, seat: me.seat },
          trip: walker?.now() ?? null,
          routine: routine && { step: routine.step, of: routine.of, lap: routine.lap, laps: routine.laps, stopped: routine.stop, log: routine.log },
          others: [...pl.jam.others.values()].map((o) => ({ name: o.name || "Someone", seat: o.seat, near: nearMark(marks, o.at[0], o.at[1])?.id ?? null })),
        };
      } },
  ];
  return tools.map((t) => ({ group: "Event", ...t }));
}
