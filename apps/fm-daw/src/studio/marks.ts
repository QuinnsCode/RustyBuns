// Marks: the places in a room or an event you can go to by name, like an anchor link in 3D: where to stand and which
// way to face. The room fills most in itself (the door, every seat, each stage and the crowd in front of it, each
// stack); the host names more in the Stage Builder (room.ts HostMark, builder.ts's `mark` edit).
//
// A trip is walked here, in the walker's own page (or the CLI's process), frame by frame round what's in the way.
// The sesh hears one `go` (project.ts Live) when it starts and one body when it ends, and everyone else walks the
// walker there on their own screen (jam.ts walkOthers): an agent can send a person across a field for two messages,
// and whatever it costs to think up the trip is the agent's own, in the person's browser.
import type { Live } from "../project.ts";
import { body, stand, step, type Input, type Jam } from "./jam.ts";
import { onStage, stagesOf, type StudioDef } from "./room.ts";

export type MarkKind = "door" | "seat" | "stage" | "crowd" | "stack" | "host";
/** A place to go: its id (what `event_travel` takes), its name, where to stand (x, z) and the way to face there. */
export interface Mark { id: string; label: string; kind: MarkKind; at: [number, number]; yaw: number }

/** The way to face at `from` to look at `to` (yaw 0 looks down -z, as jam.ts has it). */
export const faceTo = (from: readonly number[], to: readonly number[]) => Math.atan2(-(to[0]! - from[0]!), -(to[1]! - from[1]!));
const r2 = (v: number) => Math.round(v * 100) / 100;

/** Every mark in a room: the door, the seats, each stage and its crowd, each stack, then the host's (a host's id wins). */
export function marksOf(def: StudioDef): Mark[] {
  const hw = def.size.w / 2 - 0.5, hd = def.size.d / 2 - 0.5;
  const inside = (p: [number, number]): [number, number] => [r2(Math.max(-hw, Math.min(hw, p[0]))), r2(Math.max(-hd, Math.min(hd, p[1])))];
  const out = new Map<string, Mark>();
  const put = (m: Mark) => out.set(m.id, { ...m, at: inside(m.at), yaw: r2(m.yaw) });
  put({ id: "door", label: "the door", kind: "door", at: def.door.at, yaw: def.door.yaw });
  for (const s of def.spots) put({ id: s.id, label: s.label, kind: "seat", at: s.at, yaw: s.yaw });
  stagesOf(def).forEach((st, i) => {
    const n = i ? `-${i + 1}` : "", name = i ? `stage ${i + 1}` : "the stage";
    // on the deck near its front edge looking out, and in the crowd a few metres back looking up at it
    const deck = onStage(st, 0, st.d / 2 - 1), crowd = onStage(st, 0, st.d / 2 + Math.max(3, st.w * 0.4));
    put({ id: `stage${n}`, label: name, kind: "stage", at: deck, yaw: faceTo(deck, crowd) });
    put({ id: `crowd${n}`, label: `the crowd at ${name}`, kind: "crowd", at: crowd, yaw: faceTo(crowd, st.at) });
  });
  ((def.outdoor ?? def.pa)?.stacks ?? []).forEach((s, i) => {
    // two metres in front of the box, facing it (a stack's yaw is the way it points, as a stage's front)
    const at: [number, number] = [s.at[0] + Math.sin(s.yaw) * 2, s.at[1] + Math.cos(s.yaw) * 2];
    put({ id: `stack-${i + 1}`, label: `stack ${i + 1}`, kind: "stack", at, yaw: faceTo(at, s.at) });
  });
  for (const m of def.marks ?? []) put({ ...m, kind: "host" });
  return [...out.values()];
}

/** The mark called `q`: its id, or failing that the one whose id or name has it in. */
export function findMark(marks: readonly Mark[], q: string): Mark | null {
  const s = q.trim().toLowerCase();
  return marks.find((m) => m.id === s) ?? marks.find((m) => m.id.includes(s) || m.label.toLowerCase().includes(s)) ?? null;
}

/** Where to go: a point, the way to face there (null: as you arrive), at a walk or a run, and what to call it. */
export interface Goal { to: [number, number]; yaw: number | null; run: boolean; label: string }
export type TripEnd = { ok: true; at: string; secs: number } | { ok: false; why: string };

/** Close enough to the goal, metres; the longest trip, seconds; how many times it steps aside before giving up. */
export const ARRIVE = 0.25, LONGEST = 180, SIDESTEPS = 6;

/**
 * One body's trips: `go` sets off (standing up first, saying `go` to the sesh) and answers when it ends; `input` is a
 * frame's walk toward the goal for jam.ts step (null: no trip), stepping aside a moment when something stops it;
 * `drive` walks the whole trip for a player with no frames of its own (the CLI's), a body a second on the way.
 */
export function trips(j: Jam, live: (e: Live) => void) {
  type Trip = Goal & { t: number; was: number; stuck: number; side: number; dir: number; tries: number; end: (r: TripEnd) => void };
  let trip: Trip | null = null;
  const finish = (r: TripEnd) => { const t = trip; trip = null; live(body(j)); t?.end(r); };
  function go(g: Goal): Promise<TripEnd> {
    if (trip) finish({ ok: false, why: `turned off for ${g.label}` });
    if (j.me.seat) stand(j);
    live({ t: "go", to: [r2(g.to[0]), r2(g.to[1])], ...(g.yaw === null ? {} : { yaw: r2(g.yaw) }), ...(g.run ? { run: true } : {}) });
    return new Promise((end) => { trip = { ...g, t: 0, was: Infinity, stuck: 0, side: 0, dir: 1, tries: 0, end }; });
  }
  function input(dt: number): Pick<Input, "forward" | "right" | "run"> | null {
    const t = trip;
    if (!t) return null;
    if (j.me.seat) { finish({ ok: false, why: "sat down on the way" }); return null; }
    t.t += dt;
    const dx = t.to[0] - j.me.x, dz = t.to[1] - j.me.z, d = Math.hypot(dx, dz);
    if (d < ARRIVE) {
      if (t.yaw !== null) j.me.yaw = t.yaw;
      finish({ ok: true, at: t.label, secs: Math.round(t.t * 10) / 10 });
      return null;
    }
    if (t.t > LONGEST) { finish({ ok: false, why: `${t.label} is too far: ${d.toFixed(1)} m left` }); return null; }
    t.stuck = d > t.was - 0.002 ? t.stuck + dt : 0;
    t.was = d;
    if (t.side > 0) t.side -= dt;
    else if (t.stuck > 0.5) {
      if (++t.tries > SIDESTEPS) { finish({ ok: false, why: `something is in the way, ${d.toFixed(1)} m short of ${t.label}` }); return null; }
      t.side = 0.4 + 0.2 * t.tries; t.dir = t.tries % 2 ? 1 : -1; t.stuck = 0;
    }
    // turn toward it as you go and walk at it; stepping aside, mostly sideways
    const want = Math.atan2(-dx, -dz);
    j.me.yaw += Math.atan2(Math.sin(want - j.me.yaw), Math.cos(want - j.me.yaw)) * Math.min(1, 8 * dt);
    const fx = -Math.sin(j.me.yaw), fz = -Math.cos(j.me.yaw), ux = dx / d, uz = dz / d;
    const forward = ux * fx + uz * fz, right = -ux * fz + uz * fx;
    return t.side > 0 ? { forward: forward * 0.3, right: t.dir, run: t.run } : { forward, right, run: t.run };
  }
  async function drive(wait: (ms: number) => Promise<void>, tick = 0.1) {
    let since = 0;
    while (trip) {
      const i = input(tick);
      if (i) step(j, tick, { ...i, turn: 0 });
      if (trip && (since += tick) >= 1) { live(body(j)); since = 0; }
      await wait(tick * 1000);
    }
  }
  return {
    go, input, drive,
    stop: (why = "stopped") => { if (trip) finish({ ok: false, why }); },
    /** The trip under way: where to and how long it has been going. */
    now: () => (trip ? { to: trip.label, at: trip.to, secs: Math.round(trip.t * 10) / 10 } : null),
  };
}
export type Trips = ReturnType<typeof trips>;
