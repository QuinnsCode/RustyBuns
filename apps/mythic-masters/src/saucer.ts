// Tape 1 in depth (#8221): the saucer's room, then the pines, each a 3D set with its own light (src/saucer/). The
// director (src/director.ts) keeps the time and says what is open, blurred and lit; this draws it through your own eyes.
// A set is drawn through a lens (src/lens.ts): sharp where the scene focuses, soft in front and behind, so the straps, the greys and the window sit at three distances you can feel.
// The page renders `scene` with `camera` in place of the world's, so bloom and brightness work as they do everywhere.
import * as THREE from "three";
import type { Pov, Seat } from "./director.ts";
import { lens as lensOf, type LensHost } from "./lens.ts";
import { clamp01, mix, strike } from "./saucer/kit.ts";
import { pinesSet } from "./saucer/pines.ts";
import { shipSet } from "./saucer/ship.ts";
import type { Lens, Place } from "./saucer/things.ts";

export interface Host extends LensHost {
  /** The page's room of light, for what shines. */
  env: () => THREE.Texture | null;
  still: () => boolean;
  /** Compiles a set's shaders off the page before its first frame. */
  warm: (scene: THREE.Scene, camera: THREE.Camera) => Promise<unknown>;
}
export type Opening = ReturnType<typeof opening>;
export function opening(host: Host) {
  const glass = lensOf(host), eye = new THREE.PerspectiveCamera(50, 1, 0.03, 80), size = new THREE.Vector2();
  let sets: Record<Pov["where"], Place> | null = null, on: Pov["where"] | null = null, lens: Lens | null = null, clock = 0;
  const talk: [number, number] = [0, 0];
  function build() {
    const env = host.env(); sets = { ship: shipSet(env), pines: pinesSet(env) };
    for (const s of Object.values(sets)) { s.scene.environment = env; void host.warm(s.scene, eye); }
    return sets;
  }
  function close() {
    if (sets) for (const s of Object.values(sets)) strike(s.scene);
    glass.close(); sets = null; on = null; lens = null;
  }
  return {
    scene: glass.scene, camera: eye,
    /** This frame, before the page renders. True: draw `scene` through `camera` instead of the world. Shut eyes draw
     *  the world behind the lids, so its first, slow frame is over before you ever see it. */
    step(p: Pov | null, says: Seat, beam: number, dt: number): boolean {
      if (!p) { if (sets) close(); return false; }
      const place = (sets ?? build())[p.where]; on = p.where; clock += dt;
      const ease1 = Math.min(1, dt * 9); talk[0] = mix(talk[0], says === "grey" ? 1 : 0, ease1); talk[1] = mix(talk[1], says === "other" ? 1 : 0, ease1);
      host.renderer.getDrawingBufferSize(size); const aspect = size.x / Math.max(1, size.y);
      lens = place.step({ t: p.t, now: clock, wide: clamp01((aspect - 0.5) / 1), still: host.still(), says: [talk[0], talk[1]], beam, up: p.up });
      eye.aspect = aspect; eye.fov = lens.fov; eye.position.copy(lens.from); eye.up.set(0, 1, 0); eye.lookAt(lens.at); eye.rotateZ(lens.roll); eye.updateProjectionMatrix(); eye.updateMatrixWorld();
      if (p.lids < 0.004) return false;
      glass.shoot(place.scene, eye, { focus: lens.focus, aperture: lens.aperture, blur: p.blur, flare: lens.flare }, clock);
      return true;
    },
    /** The two greys' heads and the ship's window in the picture, for captions to sit by: the middle (0..1 from the top left) and half
     *  the height, as a share of the view's. */
    heads() {
      if (!sets || !on) return null;
      const { grey, other } = sets[on].marks(), port = sets[on].marks().window, head = (v: THREE.Vector3 | undefined, size = 0.19) => { if (!v) return null; const r = size / v.distanceTo(eye.position) / Math.tan(THREE.MathUtils.degToRad(eye.fov / 2)) / 2; v.project(eye); return { x: v.x / 2 + 0.5, y: 0.5 - v.y / 2, r }; }, a = head(grey), b = head(other);
      return a && b && { grey: a, other: b, window: head(port, 0.95) };
    },
    /** Where each thing stands on screen (0..1 from the top left, and how far off), for a probe. */
    state() {
      if (!sets || !on || !lens) return null;
      const at = Object.fromEntries(Object.entries(sets[on].marks()).map(([k, v]) => { const far = v.distanceTo(eye.position), p = v.project(eye); return [k, { x: +(p.x / 2 + 0.5).toFixed(3), y: +(0.5 - p.y / 2).toFixed(3), far: +far.toFixed(2), ahead: p.z < 1 }]; }));
      return { set: on, at, focus: +lens.focus.toFixed(2), fov: +lens.fov.toFixed(1), flare: +lens.flare.toFixed(2) };
    },
  };
}
