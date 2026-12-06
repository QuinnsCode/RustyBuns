// The life along the trails (trail-life.ts) drawn: one instanced mesh a kind, laid out each frame for what is near you
// and handed to the GPU only where the camera looks (cull.ts). Deer graze and lift their heads, foxes trot, a far shape
// stands dark against the trees and sinks away, a campfire's smoke climbs and spreads, a ranger's truck sits by the road
// and litter lies along the verge. view.ts hands it the ground and the camera, and toasts what you find.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Culled } from "./cull.ts";
import { findOf, hear, lifeNear, LOOK_R, spotById, step, type LifeKind, type Mem, type Spot } from "./trail-life.ts";

const SEE_R = 300, CULL_MARGIN = 4, PUFFS = 10;
const CAP: Record<LifeKind, number> = { deer: 32, fox: 20, shade: 8, camp: 8, truck: 6, litter: 48 };

/** A box `w` by `h` by `d` at (x, y, z), tilted `rz` round z, painted one colour. */
function part(w: number, h: number, d: number, x: number, y: number, z: number, hex: number, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.deleteAttribute("uv");
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  const c = new THREE.Color(hex), n = g.getAttribute("position").count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return g;
}
const merge = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts) ?? new THREE.BufferGeometry();
const legs = (x0: number, x1: number, z: number, h: number, w: number, hex: number) => [x0, x1].flatMap((x) => [part(w, h, w, x, h / 2, z, hex), part(w, h, w, x, h / 2, -z, hex)]);

/** A deer facing +x: long legs, a deep body, a neck up to its head, a white flag of a tail. */
const deer = () => merge([part(1.3, 0.55, 0.42, 0, 1.1, 0, 0x8a6142), ...legs(-0.5, 0.5, 0.14, 0.85, 0.09, 0x6e4c32),
  part(0.2, 0.6, 0.18, 0.62, 1.5, 0, 0x8a6142, -0.45), part(0.42, 0.2, 0.18, 0.85, 1.78, 0, 0x7a5438), part(0.1, 0.18, 0.12, -0.68, 1.25, 0, 0xf2eee4)]);
/** A fox facing +x: low, red, a long brush of a tail with a white tip. */
const fox = () => merge([part(0.7, 0.28, 0.22, 0, 0.42, 0, 0xc8642a), ...legs(-0.25, 0.25, 0.08, 0.3, 0.06, 0x2a2018),
  part(0.28, 0.2, 0.2, 0.45, 0.58, 0, 0xc8642a), part(0.16, 0.08, 0.1, 0.62, 0.54, 0, 0xf0e6d8), part(0.5, 0.14, 0.14, -0.55, 0.5, 0, 0xc8642a, 0.35), part(0.14, 0.12, 0.12, -0.8, 0.6, 0, 0xf0e6d8, 0.35)]);
/** A far shape: too tall, too thin, arms too long. Drawn flat dark so it reads as a silhouette against the trees. */
const shade = () => merge([part(0.5, 1.9, 0.35, 0, 1.75, 0, 0x101214), part(0.36, 0.42, 0.34, 0.05, 2.95, 0, 0x101214), part(0.12, 1.6, 0.12, 0, 1.75, 0.34, 0x101214, 0.08),
  part(0.12, 1.6, 0.12, 0, 1.75, -0.34, 0x101214, -0.06), ...legs(0, 0, 0.12, 0.85, 0.14, 0x101214), part(0.06, 0.4, 0.06, 0.05, 3.3, 0.1, 0x101214, 0.3), part(0.06, 0.4, 0.06, 0.05, 3.3, -0.1, 0x101214, -0.3)]);
/** A ranger's pickup facing +x: green cab and bed, a white door panel, dark wheels, a light bar on the roof. */
const truck = () => merge([part(4.6, 0.7, 1.9, 0, 0.85, 0, 0x4d5a3a), part(1.9, 0.75, 1.8, 0.55, 1.55, 0, 0x4d5a3a), part(1.0, 0.5, 1.82, 0.6, 1.55, 0, 0xd8d8cc),
  part(1.7, 0.5, 1.7, 1.5, 1.55, 0, 0x2a3440), part(0.3, 0.12, 1.2, 0.55, 1.98, 0, 0xc8a020),
  ...[-1.5, 1.5].flatMap((x) => [part(0.75, 0.75, 0.3, x, 0.38, 0.92, 0x1a1a1a), part(0.75, 0.75, 0.3, x, 0.38, -0.92, 0x1a1a1a)])]);
/** A ring of stones round three logs leaned together. */
const camp = () => merge([...Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2; return part(0.3, 0.2, 0.3, Math.cos(a) * 0.8, 0.1, Math.sin(a) * 0.8, 0x6a6a64); }),
  ...[0, 2.1, 4.2].map((a) => { const g = part(0.9, 0.14, 0.14, 0, 0.25, 0, 0x4a3422, 0.5); g.rotateY(a); return g; })]);
/** A can or a box lying on its side, 1 m long (scaled down per piece). */
const litterShape = () => merge([part(1, 0.6, 0.6, 0, 0.3, 0, 0xffffff)]);

export function trailLifeView(group: THREE.Group, camera: THREE.Camera) {
  const vc = (o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, ...o });
  const shapes: Record<LifeKind, THREE.BufferGeometry> = { deer: deer(), fox: fox(), shade: shade(), camp: camp(), truck: truck(), litter: litterShape() };
  const meshes = {} as Record<LifeKind, THREE.InstancedMesh>;
  for (const kind of Object.keys(shapes) as LifeKind[]) {
    const mat = kind === "shade" ? new THREE.MeshBasicMaterial({ vertexColors: true }) : vc(kind === "truck" ? { roughness: 0.55 } : {});
    meshes[kind] = new THREE.InstancedMesh(shapes[kind], mat, CAP[kind]);
  }
  // The fire: a flickering flame on each campfire, and its smoke, puffs that climb, spread and thin out.
  const flame = new THREE.InstancedMesh(new THREE.ConeGeometry(0.35, 0.9, 6), new THREE.MeshBasicMaterial({ color: 0xff9a30 }), CAP.camp);
  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.7, 1), new THREE.MeshBasicMaterial({ color: 0x8a8a86, transparent: true, opacity: 0.45, depthWrite: false }), CAP.camp * PUFFS);
  const all = [...Object.values(meshes), flame, smoke];
  const culled = new Map(all.map((m) => { m.count = 0; m.frustumCulled = false; m.castShadow = m !== smoke && m !== flame; group.add(m); return [m, new Culled(m)] as const; }));
  const mem = new Map<string, Mem>(), looked = new Set<string>(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
  const frustum = new THREE.Frustum(), vp = new THREE.Matrix4();
  let clock = 0, near: Spot[] = [], startled = false, fire = 0, shown = 0, outbox: { id: string; h: number }[] = [], heard = false;
  const LITTER = [0xc83a2a, 0x2a6ac8, 0xd8d0b8, 0x3a3a3a, 0xe8c040, 0x5a7a3a];

  return {
    /** One frame: lays out what's near `me` on `open` regions' trails; returns what you just found in the litter. */
    update(dt: number, me: { x: number; z: number }, open: ReadonlySet<number>, yAt: (x: number, z: number) => number, still = false): string[] {
      clock += dt;
      startled = heard; heard = false; fire = 0;
      const found: string[] = [];
      near = lifeNear(me.x, me.z, SEE_R, open);
      for (const m of all) m.count = 0;
      for (const sp of near) {
        const mesh = meshes[sp.kind];
        if (mesh.count >= CAP[sp.kind]) continue;
        const p = step(sp, mem, me, clock, dt, still);
        if (p.bolted) startled = true;
        if (p.ran) outbox.push({ id: sp.id, h: p.yaw }); // walking together: it runs for the whole party
        if (p.gone >= 1) continue;
        const ph = (sp.x * 0.37 + sp.z * 0.11) % 6.28;
        let y = yAt(p.x, p.z), s = sp.kind === "deer" ? 1.15 : sp.kind === "fox" ? 1.3 : 1, tilt = 0;
        if (sp.kind === "deer" || sp.kind === "fox") {
          const moving = p.mode === "flee" || (p.mode === "follow" && Math.hypot(mem.get(sp.id)!.x - sp.x, mem.get(sp.id)!.z - sp.z) > 0.5);
          // Grazing: head down now and then, the body rocking a little; running: a bound, up and down.
          if (moving) y += Math.abs(Math.sin(clock * (sp.kind === "deer" ? 9 : 12) + ph)) * (sp.kind === "deer" ? 0.45 : 0.15);
          else if (p.mode === "idle") tilt = Math.max(0, Math.sin(clock * 0.6 + ph)) * -0.12;
        } else if (sp.kind === "shade") { y -= p.gone * 3.6; s = 1 - p.gone * 0.3; }
        else if (sp.kind === "litter") s = 0.12 + 0.2 * ((ph * 7) % 1);
        e.set(0, -p.yaw, tilt); q.setFromEuler(e);
        mesh.setMatrixAt(mesh.count, m4.compose(at.set(p.x, y, p.z), q, sc.set(s, s, s)));
        mesh.setColorAt(mesh.count++, sp.kind === "litter" ? c.setHex(LITTER[Math.floor(ph * 3) % LITTER.length]!) : c.setRGB(1, 1, 1));
        const d = Math.hypot(sp.x - me.x, sp.z - me.z);
        if (sp.kind === "litter" && d < LOOK_R && !still && !looked.has(sp.id)) { looked.add(sp.id); found.push(findOf(sp.id)); }
        if (sp.kind === "camp") {
          fire = Math.max(fire, Math.max(0, 1 - d / 40));
          const fl = 0.8 + 0.25 * Math.sin(clock * 13 + ph) + 0.15 * Math.sin(clock * 29 + ph * 2);
          q.identity();
          flame.setMatrixAt(flame.count, m4.compose(at.set(p.x, y + 0.45 * fl, p.z), q, sc.set(1, fl, 1)));
          flame.setColorAt(flame.count++, c.setRGB(1, 0.6 + 0.2 * Math.sin(clock * 17 + ph), 0.2));
          for (let i = 0; i < PUFFS; i++) {
            const u = ((clock * 0.12 + i / PUFFS + ph) % 1), r = 0.4 + u * 2.6;
            smoke.setMatrixAt(smoke.count, m4.compose(at.set(p.x + Math.sin(u * 5 + ph) * u * 1.6 + u * 2.5, y + 1 + u * 11, p.z + Math.cos(u * 4 + i) * u), q, sc.set(r, r, r)));
            smoke.setColorAt(smoke.count++, c.setScalar(0.95 - u * 0.3));
          }
        }
      }
      // To the GPU only what the camera sees.
      frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      shown = 0;
      for (const [m, cu] of culled) { cu.keep(m.count); shown += cu.show(frustum, CULL_MARGIN); }
      return found;
    },
    /** True on a frame a deer or fox took off. */
    get startled() { return startled; },
    /** How near a campfire you are, 0 (none within 40 m) to 1 (at it). */
    get fire() { return fire; },
    /** What's along the trail near you, for an agent: each thing, where it is now and what it's doing. */
    state() {
      return { shown, near: near.map((sp) => { const m = mem.get(sp.id); return { id: sp.id, kind: sp.kind, x: +(m?.x ?? sp.x).toFixed(1), z: +(m?.z ?? sp.z).toFixed(1), mode: m?.mode ?? "idle" }; }), looked: looked.size };
    },
    /** What ran from you since the last call, for the party: each thing's id and the heading it took. */
    drain() { const out = outbox; outbox = []; return out; },
    /** A friend scared `id` off on heading `h`: here it runs too (and drums its hooves if it's near). */
    hear(id: string, h: number) { const sp = spotById(id); if (sp && hear(sp, mem, h, clock) && sp.kind !== "shade") heard = true; },
    reset() { mem.clear(); looked.clear(); },
  };
}
export type TrailLifeView = ReturnType<typeof trailLifeView>;
