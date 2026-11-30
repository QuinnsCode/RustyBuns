// The crowd on a room's dance floor: people in front of whatever the room plays from, each their own look from the room's
// seed (so everyone in the sesh sees the same faces), facing it, nodding on the beat and bouncing a little, each a touch
// out of step with the next. Out of doors (Desert Gathering) they stand in front of the stacks; indoors, a room built with
// a stage (the Stage Builder) or a PA (placed stacks, or the club stack either side of the decks) gets its crowd too,
// in front of the stage or the speakers, inside the walls and off the stage, so an event's room has people in it. Only
// drawn: you walk round them, they don't block you or play. `floorSpots` is pure, for the test.
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { randomAvatar } from "@rustybuns/util/avatar";
import { figure, type Figure } from "./figure.ts";
import { solids } from "./jam.ts";
import { paSpeakers } from "./pa-room.ts";
import { inStage, onStage, thingBox, type StudioDef } from "./room.ts";

/** What a crowd faces: the middle of its front, the way out toward the floor (a unit vector), how wide the front is,
 *  and where on the floor (metres out from the front) the crowd starts and how far back it runs. */
interface Front { at: [number, number]; out: [number, number]; w: number; near: number; far: number }

/** Where a room's crowd faces: the open-air stacks, else a stage's front edge, else the indoor PA. None in a room with none. */
export function crowdFront(def: StudioDef): Front | null {
  const stacks = def.outdoor?.stacks ?? [];
  if (stacks.length) {
    const mx = stacks.reduce((t, s) => t + s.at[0], 0) / stacks.length, mz = stacks.reduce((t, s) => t + s.at[1], 0) / stacks.length;
    return { at: [mx, mz], out: [0, 1], w: 12, near: 6, far: 17 };
  }
  if (def.stage) {
    const st = def.stage;
    return { at: onStage(st, 0, st.d / 2), out: [Math.sin(st.yaw), Math.cos(st.yaw)], w: st.w + 2, near: 1.2, far: 12 };
  }
  const pa = paSpeakers(def);
  if (!pa.length) return null;
  // a speaker faces +z turned by its yaw; the crowd stands out along the way the stacks face, on average
  const ox = pa.reduce((t, s) => t + Math.sin(s.yaw), 0), oz = pa.reduce((t, s) => t + Math.cos(s.yaw), 0), n = Math.hypot(ox, oz) || 1;
  const mx = pa.reduce((t, s) => t + s.at[0], 0) / pa.length, mz = pa.reduce((t, s) => t + s.at[1], 0) / pa.length;
  const w = Math.max(...pa.map((s) => Math.hypot(s.at[0] - mx, s.at[1] - mz))) * 2 + 2;
  return { at: [mx, mz], out: [ox / n, oz / n], w, near: 1.5, far: 10 };
}

/** Where `n` people stand on the floor: in front of what the room plays from, a pace apart, clear of every seat, what it
 *  plays, the walls, the furniture, the stage and the way in. */
export function floorSpots(def: StudioDef, n: number, seed: number): { x: number; z: number; yaw: number }[] {
  const r = mulberry32(seed), out: { x: number; z: number; yaw: number }[] = [];
  const f = crowdFront(def);
  if (!f) return out;
  const [ox, oz] = f.out, ax = oz, az = -ox; // across the front
  const base = Math.atan2(ox, oz), rects = solids(def), pad = 0.45;
  const free = (x: number, z: number) => rects.every((b) => {
    const c = Math.cos(b.turn), s = Math.sin(b.turn), dx = x - b.cx, dz = z - b.cz;
    return Math.abs(dx * c - dz * s) > b.hw + pad || Math.abs(dx * s + dz * c) > b.hd + pad;
  });
  const clear = (x: number, z: number) => Math.abs(x) < def.size.w / 2 - pad && Math.abs(z) < def.size.d / 2 - pad
    && !(def.stage && inStage(def.stage, x, z, 0.6)) && free(x, z)
    && def.spots.every((s) => { const b = thingBox(s); return Math.hypot(x - s.at[0], z - s.at[1]) > 1.2 && Math.hypot(x - b.cx, z - b.cz) > Math.max(b.hw, b.hd) + 0.8; })
    && out.every((p) => Math.hypot(p.x - x, p.z - z) > 0.85) && Math.hypot(x - def.door.at[0], z - def.door.at[1]) > 1.5;
  for (let tries = 0; out.length < n && tries < n * 40; tries++) {
    // most of them a few metres out from the front, thinning toward the back
    const across = (r() - 0.5) * f.w, deep = f.near + r() ** 1.6 * (f.far - f.near);
    const x = f.at[0] + ax * across + ox * deep, z = f.at[1] + az * across + oz * deep;
    if (!clear(x, z)) continue;
    // facing the front, a little turned each (yaw 0 faces -z: back along `out` is `base`)
    const toward = Math.atan2(x - f.at[0], z - f.at[1]) - base, turn = Math.atan2(Math.sin(toward), Math.cos(toward));
    out.push({ x, z, yaw: base + turn * 0.6 + (r() - 0.5) * 0.4 });
  }
  return out;
}

export class Dancers {
  readonly group = new THREE.Group();
  get count() { return this.people.length; }
  private people: { fig: Figure; at: { x: number; z: number; yaw: number }; phase: number; bounce: number }[] = [];

  constructor(def: StudioDef, n = 12) {
    const seed = (def.outdoor?.seed ?? 1) + 77, r = mulberry32(seed);
    for (const at of floorSpots(def, n, seed)) {
      const fig = figure(randomAvatar(r), null, true);
      fig.group.position.set(at.x, 0, at.z); fig.group.rotation.y = at.yaw;
      this.group.add(fig.group);
      this.people.push({ fig, at, phase: r() * 0.3, bounce: 0.02 + r() * 0.035 });
    }
  }
  /** This frame: `t` seconds, and the groove's `beat` (or none: they keep a slow sway of their own). */
  tick(t: number, beat: number | null) {
    for (const [i, p] of this.people.entries()) {
      if (beat === null) {
        // between tracks: standing about, weight shifting, now and then turning to the one beside them to talk
        p.fig.pose({ speed: 0, seated: false, play: null, note: false, t: t + p.phase * 3, beat: null });
        p.fig.group.position.y = 0;
        const chat = Math.max(0, Math.sin(t * 0.21 + i * 1.7) - 0.6) * 2.2; // 0 most of the time, up to about 0.9
        p.fig.group.rotation.y = p.at.yaw + 0.05 * Math.sin(t * 0.4 + p.phase * 5) + (i % 2 ? 1 : -1) * chat;
        continue;
      }
      p.fig.pose({ speed: 0, seated: false, play: null, note: false, t: t + p.phase * 3, beat: beat - p.phase });
      // a bounce on every beat, and a slow sway side to side over two bars
      p.fig.group.position.y = p.bounce * Math.abs(Math.sin(Math.PI * (beat - p.phase)));
      p.fig.group.rotation.y = p.at.yaw + 0.12 * Math.sin((Math.PI / 4) * (beat - p.phase));
    }
  }

  dispose() { for (const p of this.people) p.fig.dispose(); }
}
