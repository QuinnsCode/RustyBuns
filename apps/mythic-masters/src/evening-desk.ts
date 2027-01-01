// The evenings (src/world/evenings.ts) at play: what stands about, who you have walked up to, and what the page shows for
// it. main.ts gives it the floor (its sheet, its fights, its clock) and asks it nothing about how a story goes.
import type * as THREE from "three";
import type { Foe } from "./factions/engine.ts";
import { ownSize } from "./framing.ts";
import type { Journey } from "./journey.ts";
import { begun, calls, come, EVENINGS, over, ready, reply, spotAt, standing, stepOf, type Call, type Evening } from "./world/evenings.ts";
import type { Spot as Place } from "./road.ts";
import { walkedUp } from "./world/posts.ts";
import { roadView, type RoadThing } from "./world/road-view.ts";
import { shayView } from "./world/shay-view.ts";
import { beside, HALT, newTrain, onBoards, rideAt, run, SHAY_N, TOP, UP_V, upAt, type Train } from "./world/shay.ts";
import { icon } from "./icons.ts";
import type { Carried, MapPin } from "./world/view.ts";

/** What someone says, for the page's sheet: with replies `take` answers them, with a team there is a fight to have. */
export interface Talk { who: string; said: string[]; replies: { id: string; say: string }[]; team: Foe[] | null; rival: { evening?: string }; n: number; k: number; take?: (id: string) => string[] }
export interface Desk {
  journey(): Journey | null;
  pose(): { x: number; z: number; region: number; yaw: number };
  dark(): boolean;
  /** The friends the train is carrying, where they are at `now`. */
  riders?(now: number): readonly { x: number; z: number }[];
  /** Something else has the screen, or a wild one is close (nothing is, to somebody `aboard` a train). */
  busy(aboard?: boolean): boolean;
  /** The train carries you there this frame; null puts you down, at `off` when it is given, looking at `see`. */
  ride?(on: Carried | null, off?: { x: number; z: number }, see?: { x: number; z: number }): void;
  /** A line said in passing. */
  say?(line: string): void;
  /** Sits out the hours till dark; without it (a party's clock is the room's) you come back yourself. */
  wait?(): (() => void) | undefined;
  /** The camera turns to a thing that stands there, then `page` opens beside it; `missed` when something cut in. */
  turn(to: Place, size: { tall: number; reach: number; up: number }, page: () => void, missed: () => void): void;
  show(t: Talk): void;
  saved(): void;
  /** The Book remarks on it. */
  murmur(line: string): void;
}
const HEAD = 1.95, DROPS = (ink: number) => (ink ? [`You have ${ink === 1 ? "a drop" : `${ink} drops`} more ink for your next fight.`] : []);

/** How long you get to look at what a step put there (the fair's lamps) before the next page opens, in ms (#8477). */
const LOOK_MS = 4000;
/** How much of what a spot has you look at (the red bog) fills the view: seen from over it, its near half and more. */
const LOOK_AT = { tall: 1, reach: 6.5, up: 0.42 };
/** A thing that reaches less than this from its middle, in metres (a dog, not a tea table), is seen close, by its own size, as a stranger is (#8551). */
const SMALL = 1;

export function eveningDesk(scene: THREE.Scene, groundY: (x: number, z: number) => number, camera: THREE.Camera, tags: HTMLElement, d: Desk) {
  const view = roadView(scene, groundY, camera, tags), reached = new Set<string>();
  let at = -1e9, things: RoadThing[] = [], open: Call[] = [], look = 0, ran = 0;
  const again = () => { at = -1e9; };
  // --- the Shay (world/shay.ts): it waits at Cass, carries you to the step's spot, and rolls home when you get off ------------------
  const line = EVENINGS.find((e) => e.driver), shay = shayView(scene, groundY), train = newTrain(), onIt = () => onBoards(train.s, groundY);
  /** The spot whose page has opened at this stop: still open when you are back, you turned it down or lost its fight. */
  let asked = "", was = 0, off: HTMLElement | undefined;
  const upLine = (j: Journey) => line && line.n === SHAY_N && ready(j, line) ? line.steps[stepOf(j, line)]?.spots.find((s) => s.stop !== undefined) : undefined;
  function board(spot: { stop?: number }) {
    if (train.to === null) { train.s = HALT; train.v = 0; } // it may be halfway home, or up the hill with a friend on it
    train.to = rideAt(spot.stop ?? 1); asked = ""; was = 0; reached.add(`${line!.id}/${line!.steps.flatMap((s) => s.spots).find((s) => s.stop === spot.stop)?.id}`);
    if (!off) { off = Object.assign(document.createElement("aside"), { className: "coop-ask" }); off.innerHTML = `<button>${icon("footprints")} Get off</button>`; off.querySelector("button")!.onclick = () => getOff(beside(train.s, -5.5)); document.body.append(off); }
  }
  function getOff(to?: { x: number; z: number }, see?: { x: number; z: number }) { train.to = null; asked = ""; if (off) off.hidden = true; d.ride?.(null, to, see); again(); for (const s of line?.steps.flatMap((q) => q.spots) ?? []) if (s.stop !== undefined) reached.add(`${line!.id}/${s.id}`); }
  function rideOn(j: Journey, p: { x: number; z: number; region: number }, now: number, dt: number) {
    const spot = line && upLine(j), done = !!line && over(j, line);
    if (!line) return;
    if (train.to !== null) {
      const on = onIt();
      if (p.region !== SHAY_N || Math.hypot(p.x - on.x, p.z - on.z) > 25 && was > 0) getOff(); // knocked off it, or taken elsewhere
      else if (!spot) getOff(TOP, line.things.filter((t) => t.from === "end").map((t) => spotAt(line, t))[0]);
      else {
        train.to = rideAt(spot.stop!);
        const there = run(train, dt), far = (train.s - rideAt(0)) / (rideAt(1) - rideAt(0));
        d.ride?.(onIt());
        for (const q of line.steps[stepOf(j, line)]?.passing ?? []) if (was < q.at && far >= q.at) d.say?.(q.line);
        was = Math.max(far, 1e-6);
        if (off) off.hidden = there || d.busy(true);
        if (there && !d.busy(true)) { if (asked === spot.id) getOff(beside(train.s, -5.5)); else { asked = spot.id; face({ e: line, spot, id: `${line.id}/${spot.id}`, x: p.x, z: p.z }); } }
      }
    } else run(train, dt, done ? rideAt(1) : undefined);
    if (p.region !== SHAY_N) { shay.hide(); return; }
    // a friend's ride: the train you are not on is theirs, and rolls home from where they got off; any more bring their own
    const theirs = (d.riders?.(now) ?? []).flatMap((f): Train[] => { const s = upAt(f.x, f.z); return s === undefined ? [] : [{ s, to: s, v: UP_V }]; });
    const first = train.to === null ? theirs.shift() : undefined;
    if (first) { train.s = first.s; train.v = 0; }
    const left = spot?.fight && train.to !== null ? rideAt(spot.stop!) - train.s : Infinity;
    shay.update([first ?? train, ...theirs], p, now / 1000, left < 16 ? 1 - left / 16 : 0);
  }
  /** A step may have ended: kept, drawn at once, and the Book has its word when that was the last. */
  function moved(j: Journey, e: Evening) { d.saved(); again(); const now = e.steps[stepOf(j, e)]?.id; const next = upLine(j); if (e === line && next && train.to === null) board(next); if (now && train.to === null && e.things.some((t) => t.from === now)) look = LOOK_MS; if (over(j, e)) { d.murmur(e.book); reached.add(`${e.id}/after`); } } // what they say from then on is for when you come back

  function face({ e, spot }: Call): boolean {
    const j = d.journey();
    if (!j) return false;
    const base = { replies: [], team: null, rival: {}, n: e.n, k: e.k };
    if (spot?.stop !== undefined && train.to === null && e.driver) {
      const w = e.driver;
      d.show({ ...base, who: w.who, said: w.says, replies: w.replies, take: (id) => { if (id === "yes") board(spot); return [w.replies.find((r) => r.id === id)?.said ?? ""]; } });
      return true;
    }
    if (!spot) { d.show({ ...base, who: e.after.who, said: e.after.says }); return true; }
    const got = come(j, e, spot, d.dark()), ask: Talk = { ...base, who: spot.who, said: got.said };
    if (got.how === "early") {
      const wait = d.wait?.();
      if (wait) { ask.replies = [{ id: "wait", say: "Sit down and wait for dark" }, { id: "go", say: "Come back later" }]; ask.take = (id) => { if (id !== "wait") return ["You will be back. So will the dark."]; wait(); reached.delete(`${e.id}/${spot.id}`); return ["You sit. The light goes. It does not say goodbye."]; }; }
    } else if (got.how === "fight") { ask.team = got.team; ask.rival = { evening: `${e.id}/${spot.id}` }; }
    else if (got.how === "ask") {
      ask.replies = spot.replies ?? [];
      ask.take = (id) => {
        const now = d.journey(), r = now && reply(now, e, spot, id);
        if (!now || !r) return [];
        if (r.right) moved(now, e); else d.show({ ...ask, said: [r.said], replies: ask.replies.filter((q) => q.id !== id) });
        return [r.said, ...DROPS(r.ink)];
      };
    } else if (got.how === "done") { if (!got.said.length) return false; ask.said = [...got.said, ...DROPS(got.ink)]; moved(j, e); }
    else { d.saved(); again(); }
    d.show(ask);
    return true;
  }

  return {
    step(now: number) {
      const j = d.journey();
      if (!j) { view.hide(); shay.hide(); return; }
      const p = d.pose();
      if (now - at > 400) { at = now; things = standing(j, p.region); open = calls(j, p.region); }
      const passed = Math.min(250, now - ran); // a page stops the clock too: it runs only while you can see
      ran = now;
      rideOn(j, p, now, passed / 1000);
      const cab = train.to !== null && line ? [{ id: `${line.id}/driver`, prop: "person" as const, name: "", sub: "", ...shay.cab(train) }] : [];
      const load = EVENINGS.find((e) => e.n === p.region && begun(j, e) && e.steps[stepOf(j, e)]?.carry && open.some((c) => c.e === e && Math.hypot(c.x - p.x, c.z - p.z) < 600));
      const carry = load?.steps[stepOf(j, load)]?.carry;
      view.update(carry ? [...things, { id: `carry:${carry}`, prop: carry, name: "", sub: "", x: p.x, z: p.z, yaw: Math.PI / 2 - p.yaw, up: HEAD }] : cab.length ? [...things.filter((t) => t.id !== cab[0]!.id), ...cab] : things, now / 1000, p);
      if (train.to !== null || d.busy()) return;
      if (look > 0) { look -= passed; return; }
      const up = walkedUp(p, open, reached)[0];
      const seen = up?.e.things.find((t) => t.id === up.spot?.look), there = up && seen && spotAt(up.e, seen);
      if (!up) return;
      if (!seen || !there) { face(up); return; }
      const own = view.size(`${up.e.id}/${seen.id}`), small = own && own.reach < SMALL;
      d.turn(small ? { x: own.x, z: own.z, yaw: there.yaw } : there, small ? ownSize(own) : LOOK_AT, () => face(up), () => reached.delete(up.id));
    },
    /** A story's next spot on the big map: every one you can start, and the one you are in. */
    pins(): MapPin[] {
      const j = d.journey();
      if (!j) return [];
      return EVENINGS.flatMap((e) => {
        const first = !ready(j, e) || over(j, e) ? undefined : calls(j, e.n).find((c) => c.e === e);
        return first ? [{ x: first.x, z: first.z, colour: "#e8b45a", quest: true }] : [];
      });
    },
    /** For an agent: each story, how far it is, and where its open spots are; `face(id)` walks up to one ("portage/two"). */
    state: () => { const j = d.journey(); return j && EVENINGS.map((e) => ({ id: e.id, n: e.n, k: e.k, ready: ready(j, e), step: over(j, e) ? "end" : e.steps[stepOf(j, e)]!.id, done: j.evenings?.[e.id] ?? [], open: calls(j, e.n).filter((c) => c.e === e).map(({ id, x, z }) => ({ id, x, z })), stands: standing(j, e.n).filter((s) => s.id.startsWith(`${e.id}/`)).map((s) => s.id) })); },
    face(id: string) { const j = d.journey(), n = EVENINGS.find((e) => id.startsWith(`${e.id}/`))?.n, c = j && n !== undefined && calls(j, n).find((q) => q.id === id); return !!c && face(c); },
    where: (id: string) => { const e = EVENINGS.find((q) => id.startsWith(`${q.id}/`)), s = e?.steps.flatMap((q) => q.spots).find((q) => `${e.id}/${q.id}` === id); return e && s && spotAt(e, s); },
    again,
    /** The train, for an agent: how far up it is and whether you are on it; `hurry()` puts it a few metres short of its next stop. */
    train: () => ({ s: +train.s.toFixed(1), v: +train.v.toFixed(2), aboard: train.to !== null, to: train.to }),
    hurry: () => { if (train.to === null) return false; train.s = Math.max(train.s, train.to - 4); d.ride?.(onIt()); return true; },
  };
}
