// Walking the world under the world (inner.ts, inner-view.ts): your steps, the camera behind you (and the one long look from
// the ledge), what is said on the way, the three lamps, and what is met. view.ts opens it and closes it, as it does a cave.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";
import { along, depth, floorAt, GEODE, ground, LAMPS, outside, outward, PASSAGE, PEOPLE, SIGHTS, type Sight, START, step, type Spot3, WILDS, type Who, WORDS } from "./inner.ts";
import { buildInner } from "./inner-view.ts";
import { Bearer, NO_ID } from "./bearer.ts";

/** What the walk asks of the world it is in. */
export interface InnerHooks {
  scene: THREE.Scene; camera: THREE.PerspectiveCamera;
  you: string | null; colour: number | null;
  shroud(id: string): boolean;
  hour(): number;
  /** Something said or seen, up long enough to read. */
  say(line: string): void;
  met(id: string, level: number): void;
  leave(): void;
  /** Granny Tallow's thanks, once the lamps are lit. */
  thanked(): void;
}
/** What a visit leaves behind, kept by the world until a new game or the page closes: lamps lit, things said, beasts met, and
 *  where you stood when one of them met you (you come back there after the fight). */
export interface InnerLog { lamps: Set<number>; heard: Set<string>; gone: Set<string>; back: Spot3 | null }
export const innerLog = (): InnerLog => ({ lamps: new Set(), heard: new Set(), gone: new Set(), back: null });
const LOOK = 7; // seconds of the long look from the ledge; a step ends it

export function walkInner(h: InnerHooks, log: InnerLog) {
  const { lamps: woken, heard, gone } = log, room = buildInner(h.shroud, gone), { camera } = h, follow = new THREE.Vector3(), want = new THREE.Vector3(), aim = new THREE.Vector3(), far = new THREE.Vector3(10, 17, -222);
  let at: Spot3 = { ...(log.back ?? START) }, facing = -Math.PI / 2, snap = true, gaze = 0, quiet = 0;
  const queue: string[] = [], you = new Bearer(h.you ?? NO_ID, room.group, (x, z) => floorAt(x, z, at.y) ?? at.y, h.colour);
  log.back = null;
  h.scene.add(room.group); for (const i of woken) room.wake(i);
  const once = (key: string, ...lines: readonly string[]) => { if (heard.has(key)) return false; heard.add(key); queue.push(...lines); return true; };
  /** How far back from you the camera can stand on heading (dx, dz) before it meets rock. */
  const clear = (dx: number, dz: number, most: number) => {
    for (let d = 0.6; d < most; d += 0.3) {
      const x = at.x + dx * d, z = at.z + dz * d, inWay = z > -72 && z < 4 && (along(PASSAGE, x, z).off < 1.5 || Math.hypot(x - GEODE.x, z - GEODE.z) < GEODE.r - 2.2);
      if (!inWay && (z > -68 || outward(x, z) > 0.96)) return Math.max(1, d - 0.4);
    }
    return most;
  };
  const near = (p: { x: number; z: number }, r: number) => Math.hypot(p.x - at.x, p.z - at.z) < r;
  const talk = (who: Who) => {
    const all = woken.size === LAMPS.length;
    if (who === "delve") once("delve", ...WORDS.delve);
    else if (who === "burr") { if (!once("burr", ...WORDS.burr) && !all) once(`burr ${woken.size}`, WORDS.burrWaits); }
    else if (all) { if (once("granny", ...WORDS.granny)) h.thanked(); } else once(`granny ${woken.size}`, WORDS.grannyWaits);
  };
  once("enter", WORDS.enter);

  return {
    room,
    /** One frame: `fx` forward and `sx` sideways (-1 to 1) on heading `yaw`, at `pace` metres a second. False once you have left. */
    tick(dt: number, yaw: number, fx: number, sx: number, pace: number): boolean {
      const mx = Math.sin(yaw) * fx + Math.cos(yaw) * sx, mz = -Math.cos(yaw) * fx + Math.sin(yaw) * sx, moving = Boolean(mx || mz);
      if (moving) {
        const v = pace * (depth(at) > 0.3 ? 0.55 : 1) * Math.min(dt, 0.05); at = step(at, mx * v, mz * v); facing = Math.atan2(mz, mx);
        if (outside(at)) { h.leave(); return false; }
        if (gaze > 0 && gaze < LOOK - 1.2) gaze = 0;
      }
      const wild = WILDS.find((w) => !gone.has(w.id) && near(w, 2.2));
      if (wild) { gone.add(wild.id); log.back = at; h.met(wild.id, wild.level); return false; }
      for (const s of SIGHTS) if (near(s, s.r)) { const line: Partial<Record<Sight, string>> = { geode: WORDS.geode, ledge: WORDS.ledge, shaft: WORDS.shaft, beach: WORDS.beach }, said = line[s.id]; if (said && once(s.id, said) && s.id === "ledge") gaze = LOOK; }
      LAMPS.forEach((l, i) => { if (!woken.has(i) && near(l, 4)) { woken.add(i); room.wake(i); queue.push(WORDS.lamp[woken.size - 1]!); } });
      for (const who of ["burr", "granny", "delve"] as const) if (near(PEOPLE[who], 4.2) && gaze <= 0) talk(who);
      quiet -= dt;
      if (quiet <= 0) { const line = queue.shift(); if (line) { h.say(line); quiet = clamp(line.length * 0.055, 2.8, 9); } }

      you.update(at.x, at.y, at.z, facing);
      gaze = Math.max(0, gaze - dt);
      const wide = at.z < -72 ? 1 : 0, back = clear(-Math.sin(yaw), Math.cos(yaw), 3.4 + 3 * wide), up = 1.9 + 1.1 * wide * Math.min(1, back / 6), x = at.x - Math.sin(yaw) * back, z = at.z + Math.cos(yaw) * back;
      want.set(x, Math.max(at.y + up, z < -72 ? ground(x, z) + 0.8 : 0), z);
      const k = gaze > 0 ? Math.min(1, gaze / 1.5) * Math.min(1, (LOOK - gaze) / 1.5) : 0;
      if (k > 0) want.lerp(aim.set(at.x - 2.6 + 5 * (gaze / LOOK), at.y + 2.7, at.z + 4), k);
      follow.lerp(want, snap ? 1 : clamp(dt * 6, 0, 1)); snap = false;
      camera.position.copy(follow);
      aim.set(at.x + Math.sin(yaw) * 2, at.y + 1.45 + 0.4 * wide, at.z - Math.cos(yaw) * 2).lerp(far, 0.97 * k);
      camera.lookAt(aim); camera.updateMatrixWorld();
      room.tick(dt, at, camera, h.hour(), globalThis.innerHeight * Math.min(2, globalThis.devicePixelRatio || 1));
      return true;
    },
    /** Stands you at (x, z), for a screenshot or a test; false where there is nothing to stand on. */
    stand(x: number, z: number): boolean {
      const y = z > -69 ? floorAt(x, z, 0) : floorAt(x, z, ground(x, z)); if (y === undefined) return false;
      at = { x, y, z }; snap = true; gaze = 0; return true;
    },
    state: () => ({ x: +at.x.toFixed(2), y: +at.y.toFixed(2), z: +at.z.toFixed(2), lamps: woken.size, heard: [...heard], looking: gaze > 0, cost: room.cost() }),
    dispose() { h.scene.remove(room.group); you.dispose(); room.dispose(); },
  };
}
export type InnerWalk = ReturnType<typeof walkInner>;
