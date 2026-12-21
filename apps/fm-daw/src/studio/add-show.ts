// The shop's pictures (add-panel.ts): every thing you can add, drawn from its own model (added-3d.ts), so what you see
// is what lands in the room. One small WebGL canvas does it all: it turns the picked thing on its stand, and between
// frames it takes each card's still. No WebGL to be had: the cards keep their icons.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { addedThing, dropAdded } from "./added-3d.ts";
import type { AddableId, Form } from "./addables.ts";

/** The canvas's size, px: the stage beside the shelves at 2x. */
const W = 640, H = 480;
/** A still's turn: its front, a little to one side. */
const STILL_YAW = -0.5;
/** Small gear on a table: the picture goes in on its top, this many metres across and down, and lets the legs run out of it. */
const CLOSE: Partial<Record<AddableId, { w: number; h: number }>> = {
  "drum-machine": { w: 0.6, h: 0.2 }, sampler: { w: 0.55, h: 0.2 }, decks: { w: 1.15, h: 0.25 }, mic: { w: 0.7, h: 0.9 },
};
/** Metres: across, front to back, tall. */
export interface Size { w: number; d: number; h: number }

const thing = (id: AddableId, form: Form) => addedThing({ key: "shop", id, form, at: [0, 0], yaw: 0 });

export function mountAddShow() {
  const canvas = document.createElement("canvas");
  let gl: THREE.WebGLRenderer | null = null;
  try { gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }); } catch { /* the cards keep their icons */ }
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, W / H, 0.1, 60);
  if (gl) {
    gl.setSize(W, H, false);
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.7;
    pm.dispose();
  }
  const key = new THREE.DirectionalLight("#fff1dc", 3.2), rim = new THREE.DirectionalLight("#ffb000", 2.2);
  key.position.set(2, 3, 4); rim.position.set(-3, 2.5, -3);
  scene.add(key, rim);

  /** Look at a thing from a bit above, from just far enough that it fits at every turn (`still`: at the still's). */
  function frame(box: THREE.Box3, still: boolean) {
    const mid = box.getCenter(new THREE.Vector3()), tilt = 0.24;
    const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), yaws = still ? [STILL_YAW] : Array.from({ length: 24 }, (_, i) => (i / 24) * Math.PI * 2);
    let far = 0.5;
    for (const yaw of yaws) for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const px = x - mid.x, pz = z - mid.z, py = y - mid.y;
      const sx = px * Math.cos(yaw) + pz * Math.sin(yaw), sz = pz * Math.cos(yaw) - px * Math.sin(yaw);
      const up = py * Math.cos(tilt) - sz * Math.sin(tilt), near = py * Math.sin(tilt) + sz * Math.cos(tilt);
      far = Math.max(far, near + Math.abs(up) / tan, near + Math.abs(sx) / (tan * camera.aspect));
    }
    far *= 1.08;
    camera.position.set(0, Math.sin(tilt) * far, Math.cos(tilt) * far);
    camera.lookAt(0, 0, 0);
  }
  /** A thing on a turntable, its middle at the origin. */
  function stand(id: AddableId, form: Form) {
    const t = thing(id, form), box = new THREE.Box3().setFromObject(t), table = new THREE.Group();
    const near = form === "3d" ? CLOSE[id] : undefined, view = box.clone(), size = box.getSize(new THREE.Vector3());
    if (near) {
      const mid = box.getCenter(new THREE.Vector3());
      view.min.y = box.max.y - near.h;
      view.min.x = mid.x - near.w / 2; view.max.x = mid.x + near.w / 2;
    }
    t.position.sub(view.getCenter(new THREE.Vector3()));
    table.add(t);
    return { table, view, size };
  }

  let up: { table: THREE.Group; view: THREE.Box3; size: THREE.Vector3; of: string } | null = null;
  let turning = 0, dragged = false;
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const draw = () => { if (gl && up) { frame(up.view, false); gl.render(scene, camera); } };
  let last = 0;
  function loop(t: number) {
    turning = requestAnimationFrame(loop);
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (up && !dragged && !still.matches) { up.table.rotation.y += dt * 0.6; draw(); }
  }
  canvas.addEventListener("pointerdown", (e) => { dragged = true; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => { if (dragged && up) { up.table.rotation.y += e.movementX * 0.012; draw(); } });
  for (const over of ["pointerup", "pointercancel"]) canvas.addEventListener(over, () => { dragged = false; });

  return {
    canvas,
    /** Put this thing on the stand; answers with its size. */
    pick(id: AddableId, form: Form): Size {
      const of = `${id}:${form}`;
      if (up?.of !== of) {
        if (up) { scene.remove(up.table); dropAdded(up.table); }
        up = { ...stand(id, form), of };
        up.table.rotation.y = STILL_YAW;
        scene.add(up.table);
        draw();
      }
      return { w: up.size.x, d: up.size.z, h: up.size.y };
    },
    /** A still of a thing as this form onto `to`, false when nothing can draw here. */
    still(id: AddableId, form: Form, to: HTMLCanvasElement): boolean {
      const pen = gl && to.getContext("2d");
      if (!gl || !pen) return false;
      const { table, view } = stand(id, form);
      table.rotation.y = STILL_YAW;
      if (up) up.table.visible = false;
      scene.add(table);
      frame(view, true);
      gl.render(scene, camera);
      pen.clearRect(0, 0, to.width, to.height);
      pen.drawImage(canvas, 0, 0, to.width, to.height); // before this turn of the page ends, or the canvas is blank again
      scene.remove(table); dropAdded(table);
      if (up) up.table.visible = true;
      draw();
      return true;
    },
    /** Turn the stand while the shop is open. */
    run(on: boolean) { cancelAnimationFrame(turning); dragged = false; if (on) { last = performance.now(); turning = requestAnimationFrame(loop); } },
  };
}
