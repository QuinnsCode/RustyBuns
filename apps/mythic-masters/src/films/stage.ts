// The films' projector (#8258): builds a mythic's set ahead of time, and poses it for whatever the director is playing
// (`Stage.film`). The page draws `scene` with `camera` in place of the arena while it does. A set is wanted while you
// stand on the last stretch of its trail, so the fight never waits for one: a film that isn't ready isn't played.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";
import { lens, type LensHost } from "../lens.ts";
import { Kit, type Cam, type Film } from "./kit.ts";
import { compileInto, firstUses, nextTask } from "./warm.ts";
import { cutsOf, type Lair, type Legend, type Mythic, partsOf, type Rolling, type Star } from "./script.ts";

type SetOf<F> = () => Promise<{ set: (env: THREE.Texture | null, low: boolean) => { kit: Kit; film: F } }>;
const SETS: Record<Mythic, SetOf<Film>> & Record<Legend | Lair, SetOf<Pick<Film, "entrance">>> = {
  "jersey-devil": () => import("./jersey-devil.ts"),
  mothman: () => import("./mothman.ts"),
  hidebehind: () => import("./hidebehind.ts"),
  sasquatch: () => import("./sasquatch.ts"),
  champ: () => import("./champ.ts"),
  chupacabra: () => import("./chupacabra.ts"),
  rougarou: () => import("./rougarou.ts"),
  "ozark-howler": () => import("./ozark-howler.ts"),
  "blue-ox": () => import("./blue-ox.ts"), megalodon: () => import("./megalodon.ts"), leviathan: () => import("./leviathan.ts"),
  "cedar-works": () => import("./cedar-works.ts"),
};

/** Which shot second `t` falls in, and how far into it. */
export function shotAt(cuts: readonly number[], t: number) {
  let from = 0, i = 0;
  while (i < cuts.length - 1 && t >= from + cuts[i]!) from += cuts[i++]!;
  const s = clamp(t - from, 0, cuts[i]!);
  return { i, s, u: s / cuts[i]! };
}
/** With reduced motion the camera holds each shot where it is best seen, and only what is in it moves. */
const HELD = 0.7;
/** A hand under the camera: heavy, slow, never quite still. */
const sway = (t: number, k: number) => Math.sin(t * 0.9 + k) * 0.6 + Math.sin(t * 2.3 + k * 2.1) * 0.25;
/** A step no longer than this between frames, or the puppets' springs jump. */
const STEP = 1 / 30;

interface Loaded { id: Star; kit: Kit; film: Partial<Film> }
export interface StageOptions extends LensHost { env: () => THREE.Texture | null; still: () => boolean; low: () => boolean; /** draws nothing: a test's page */ blind: boolean; /** what the page draws into: the composer's buffer, or null for the screen */ screen: () => THREE.WebGLRenderTarget | null }

export function filmStage(o: StageOptions) {
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 4000), glass = lens(o);
  let through: Cam["lens"], wanted: Star | null = null, loading: Promise<boolean> | null = null, now: Loaded | null = null, was: Rolling | null = null, shot = -1;

  const takesOf = (film: Partial<Film>, part: Rolling["part"]) => film[part] ?? [];
  /** Builds `id`'s set, once; true when it is ready to play. A set nobody wants any more is let go. */
  function want(id: Star): Promise<boolean> {
    if (wanted === id && loading) return loading;
    wanted = id; now?.kit.dispose(); now = null; if (was) glass.rest(); was = null;
    return loading = SETS[id]().then(async ({ set }) => {
      const { kit, film } = set(o.env(), o.low());
      await Promise.allSettled(kit.jobs);
      if (wanted !== id) { kit.dispose(); return false; }
      // it can play from here; its shaders are made ready behind it, until it does
      now = { id, kit, film };
      if (!o.blind) await warm(now).catch((e: unknown) => console.warn(`${id}'s film may stutter: its shaders were not made ready`, e));
      return wanted === id;
    }).catch((e) => { console.warn(`${id}'s film can't be shown`, e); if (wanted === id) { wanted = null; loading = null; } return false; });
  }
  /** Every shot once out of sight, so nothing in it is new when it plays: its shaders compiled (each shot has its own lamps lit,
   *  and another count of lamps is another shader), each used once, and the shot drawn. Each is posed once and no more: a
   *  body's gait and springs carry on from every pose, so one more would show it elsewhere in its stride. It stops when the film
   *  is called for, or nobody wants it any more. */
  async function warm(set: Loaded) {
    const { id, kit, film } = set, { renderer } = o, shadows = kit.shadows(), over = () => now !== set || !!was;
    for (const part of partsOf(id)) for (let i = 0, t = 0; i < takesOf(film, part).length; t += cutsOf(id, part).cuts[i++]!) {
      pose(set, { id, part, t: t + cutsOf(id, part).cuts[i]! / 2 }, 0, 16 / 9);
      const had = new Set<unknown>(renderer.info.programs), into = through ? glass.target() : o.screen();
      compileInto(renderer, into, kit.scene, camera, kit.scene);
      // three draws shadows with no fog, and fog is part of a program too
      const fog = kit.scene.fog; kit.scene.fog = null;
      compileInto(renderer, into, shadows, camera, kit.scene); kit.scene.fog = fog;
      if (through) compileInto(renderer, o.screen(), glass.scene, camera, glass.scene);
      await firstUses(renderer, had, over);
      if (over()) return;
      if (through) { glass.shoot(kit.scene, camera, through, 0); await nextTask(); }
      if (over()) return;
    }
    glass.rest();
  }
  function drop() { wanted = null; loading = null; now?.kit.dispose(); now = null; was = null; glass.close(); }

  function aim(c: Cam, t: number, steady: boolean, aspect: number) {
    const far = Math.hypot(c.at[0] - c.from[0], c.at[1] - c.from[1], c.at[2] - c.from[2]), k = steady ? 0 : 0.0035 * Math.min(far, 14);
    camera.position.set(c.from[0], c.from[1], c.from[2]);
    camera.lookAt(c.at[0] + sway(t, 1) * k, c.at[1] + sway(t, 4) * k * 0.7, c.at[2] + sway(t, 7) * k);
    if (c.roll) camera.rotateZ(c.roll);
    // shots are framed wide: a tall screen opens the lens so both sides of the frame still show most of it
    const fov = c.fov ?? 40, wide = 16 / 9, open = aspect < wide ? Math.sqrt(wide / aspect) : 1;
    camera.fov = Math.min(78, 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * open)));
    camera.aspect = aspect; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }
  function pose({ kit, film }: Loaded, { id, part, t }: Rolling, dt: number, aspect: number) {
    const { cuts } = cutsOf(id, part), at = shotAt(cuts, t), take = takesOf(film, part)[at.i]!, still = o.still();
    kit.clear();
    take.act(at.u, at.s, dt);
    const tall = aspect < 1, cam = still ? take.cam(HELD, HELD * cuts[at.i]!, tall) : take.cam(at.u, at.s, tall);
    aim(cam, t, still, aspect); through = cam.lens;
    shot = at.i;
  }

  return {
    camera, want, drop,
    ready: (id: Star) => now?.id === id,
    /** Poses the set for what plays now; its scene to draw, or null when no film is on (or its set isn't up yet). */
    step(roll: Rolling | null, dt: number, aspect: number): THREE.Scene | null {
      if (!roll || now?.id !== roll.id) { if (was) glass.rest(); was = null; shot = -1; return null; }
      const gap = was && was.part === roll.part ? roll.t - was.t : NaN;
      // landed on a second out of nowhere (a link, a seek, the short version): run up to it, so the bodies have settled
      const on = gap >= 0 && gap < 0.4;
      let at = on ? roll.t - gap : Math.max(0, roll.t - 0.7);
      // a slow frame is caught up in small steps too: in one big one a body's springs threw it across the picture
      for (; at + STEP < roll.t; at += STEP) pose(now, { ...roll, t: at + STEP }, STEP, aspect);
      pose(now, roll, on || dt > 0 ? roll.t - at : 0, aspect);
      was = { ...roll };
      if (!through) return now.kit.scene;
      glass.shoot(now.kit.scene, camera, through, roll.t);
      return glass.scene;
    },
    /** For an agent: whose set is up, and the shot on. */
    state: () => ({ wanted, ready: now?.id ?? null, playing: was && { ...was, shot } }),
  };
}
