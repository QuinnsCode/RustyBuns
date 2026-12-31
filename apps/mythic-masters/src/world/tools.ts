// Tools of the road (#8425; content/story.json "tools"): what someone on the road hands you, and the one thing each does.
// Wren's lamp, after her First Lamp: after dark it lights the ground round you, the wild ones come less close, and off
// the lit paths it shows the Lamplighters' marks, which point back to them. The canoe, after the Portage: deep water you
// walk into you paddle over. Sparrow's radio, after Dead Drop: now and then it crackles and says where somebody saw a
// creature you do not hold. None has a key: the lamp lights at dusk, the canoe is under you in deep water, the radio talks
// when it likes. Which you have been handed is the save's (`journey.tools`). No three.js, no DOM: tools-view.ts draws them.
import { arr, obj, oneOf, str } from "@rustybuns/util/guard";
import { TOOLS, type Journey, type Tool } from "../journey.ts";
import { eveningOf, over } from "./evenings.ts";
import { NIGHT } from "../tiers.ts";
import { MEET_R, NIGHT_MEET_R, type Wild } from "./world.ts";
import raw from "../../content/tools.json";

export const TOOLBOX = obj({
  /** `won` is what you say as it is handed to you: its first sentence out loud, all of it in the Journal. */
  tools: arr(obj({ id: oneOf(TOOLS), icon: str(24), name: str(40), won: str(300) }), 8, { min: TOOLS.length }),
  /** The first marks you see by the lamp. */ marks: str(300),
  /** What Sparrow says on the radio: `{far}` metres, `{way}` a compass point. */ rumours: arr(str(200), 20, { min: 1 }),
})(raw);

/** What the journey has done to be handed each one. */
const EARNED: Record<Tool, (j: Journey) => boolean> = {
  lamp: (j) => !!j.factions?.done.includes("lamplighters.1"),
  canoe: (j) => { const e = eveningOf("portage"); return !!e && over(j, e); },
  radio: (j) => has(j, "lamp") && !!j.factions?.done.includes("lamplighters.2"),
};
export const has = (j: Pick<Journey, "tools"> | null, t: Tool) => !!j?.tools?.includes(t);
/** The next tool you have earned and not been handed yet (a save from before the tools gets its own here too), now yours. */
export function handed(j: Journey) {
  const t = TOOLBOX.tools.find((q) => !has(j, q.id) && EARNED[q.id](j));
  if (t) j.tools = [...(j.tools ?? []), t.id];
  return t;
}

/** How near a wild one comes at you after dark by lamplight: they keep back a little, never as far as by day. */
export const LAMP_MEET_R = (MEET_R + NIGHT_MEET_R) / 2;
/** How far the lamp shows a mark, and how far apart they are (metres). */
export const LAMP_R = 15, MARK_STEP = 2.6;
export interface Mark { x: number; z: number; /** The way it points: 0 is +x. */ yaw: number }
/** The marks near you on the straight line from the nearest lit ground `to`, each a whole number of steps from it, so they stay put as you walk along it. */
export function marksTo(me: { x: number; z: number }, to: { x: number; z: number }): Mark[] {
  const dx = me.x - to.x, dz = me.z - to.z, d = Math.hypot(dx, dz), out: Mark[] = [];
  if (d < MARK_STEP) return out;
  for (let k = Math.max(1, Math.ceil((d - LAMP_R * 1.5) / MARK_STEP)); k * MARK_STEP < d + LAMP_R; k++) out.push({ x: to.x + (dx / d) * k * MARK_STEP, z: to.z + (dz / d) * k * MARK_STEP, yaw: Math.atan2(-dz, -dx) });
  return out;
}

/** Whether the canoe is under you: water deep enough to float it (a little less once you are in it), and slow: `fall` is how much its level changes over the next two metres. */
export const floats = (afloat: boolean, depth: number, fall: number) => depth > (afloat ? 0.2 : 0.35) && fall < 0.3;

/** Sparrow's radio: a sighting is this near and this far (metres); its pin goes once you are `there`, or `gone` away from it. A
 *  creature laps its den in about two minutes, up to 22 m out. */
export const HEARD = { near: 100, far: 500, there: 45, gone: 1000 };
/** Seconds from one call to the next, and how long the crackle runs before the words. No more pins than this at once. */
const EVERY = 60, CRACKLE = 1.1, PINS = 3;
/** Green Bank, in the Radio Quiet Zone: nothing but a hiss. */
const QUIET = 2;
/** The times in a lap (seconds) at which a den is looked at: one that changes hands on the way round is no sighting. */
export const LAP = [0, 31, 63, 94];
export interface Sighting { den: string; id: string; x: number; z: number }
/** Of the wild ones at each time in LAP, the dens in reach of a walk that hold one same creature all the way round, each at the middle of its lap. */
export function sightings(laps: readonly (readonly Wild[])[], me: { x: number; z: number }): Sighting[] {
  const [first = [], ...rest] = laps.map((l) => new Map(l.map((c) => [c.den, c])));
  return [...first].flatMap(([den, c]) => {
    const round = [c, ...rest.flatMap((l) => l.get(den) ?? [])];
    if (!c.id || round.length < laps.length || round.some((q) => q.id !== c.id)) return [];
    const x = round.reduce((s, q) => s + q.x, 0) / round.length, z = round.reduce((s, q) => s + q.z, 0) / round.length, d = Math.hypot(x - me.x, z - me.z);
    return d >= HEARD.near && d <= HEARD.far ? [{ den, id: c.id, x, z }] : [];
  });
}

export interface Ears {
  x: number; z: number; region: number; dark: boolean;
  /** Nothing else is being said and nothing is after you: a line can go up. */ free: boolean;
  owns(id: string): boolean;
  /** What is out there to be seen, asked once a call. */ near(): readonly Sighting[];
}
/** The radio itself. `step` runs every frame you are out in the open with it, and gives the sighting to say, once, after its crackle. */
export function radio(random = Math.random) {
  let wait = EVERY / 3, next: Sighting | null = null, pins: Sighting[] = [];
  const told: string[] = [], air = { crackles: 0, hisses: 0 };
  return {
    /** How many times it has crackled and hissed: ambience.ts plays each new one. */ air: air as Readonly<typeof air>,
    pins: (): readonly Sighting[] => pins,
    step(dt: number, e: Ears): Sighting | null {
      const out = (s: Sighting) => { const d = Math.hypot(s.x - e.x, s.z - e.z); return d > HEARD.there && d < HEARD.gone && !e.owns(s.id) && (e.dark || !NIGHT.has(s.id)); };
      if (!pins.every(out)) pins = pins.filter(out);
      if (!e.free || (wait -= dt) > 0) return null;
      if (next) {
        const s = next;
        next = null; wait = EVERY;
        if (!out(s)) return null;
        pins = [...pins, s];
        return s;
      }
      wait = EVERY;
      if (e.region === QUIET) { air.hisses++; return null; }
      if (pins.length >= PINS) return null;
      const all = e.near().filter((s) => out(s) && !pins.some((p) => p.id === s.id)), fresh = all.filter((s) => !told.includes(s.den)), s = fresh[Math.floor(random() * fresh.length)];
      if (!s) { wait = EVERY / 4; if (all.length) told.length = 0; return null; } // walk on a little and listen again
      told.push(s.den); next = s; wait = CRACKLE; air.crackles++;
      return null;
    },
  };
}
