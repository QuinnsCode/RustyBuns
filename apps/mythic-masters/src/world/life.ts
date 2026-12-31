// The living things of src/world/nature.ts drawn: flocks of birds on the ground that lift when you walk into them,
// wheel away and settle further on, and patches of wild food, a low bush with its fruit showing until you pick it.
// One instanced mesh for all the birds and two for every patch, laid out each frame for what is near you.
// worldView (view.ts) owns the camera and the toast; this is handed the ground and gives back what happened.
import * as THREE from "three";
import { bare, BIRDS, birdAt, FLUSH_R, flocksNear, flushHeading, forageNear, landing, PICK_R, pick, REGROW, type Flock, type Patch } from "./nature.ts";
import { regionAt, type World } from "./world.ts";
import { butterflies } from "./butterflies.ts";
import { glowMap } from "./cave-view.ts";

const SEE_R = 320;      // metres: flocks and patches further off aren't laid out
const BIRD_CAP = 400, PATCH_CAP = 160, MOTE_R = 60, MOTE_GRID = 24, MOTE_CAP = 600;
const FIREFLY: ReadonlySet<string> = new Set(["pine-barrens", "forest", "swamp", "river", "lake", "rainforest", "jungle"]);
const BUTTERFLY: ReadonlySet<string> = new Set(["plains", "steppe", "savanna", "lake", "river", "forest", "pine-barrens", "island", "highlands", "valley"]);
function hash(x: number, y: number, s: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const FRUIT: Record<Patch["kind"], number> = { berries: 0x3a3fa8, mushrooms: 0xe8c070, fruit: 0xe05a30, herbs: 0xd8d8f0 };
const BUSH: Record<Patch["kind"], number> = { berries: 0x3f6a2e, mushrooms: 0x5a4a30, fruit: 0x4a7a38, herbs: 0x6a8a40 };

/** A bird: two wings off a short body, a flat shape the size of its span. */
function birdShape(): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  // Body along +x (the way it flies), wings out along z, swept back and lifted at the tips.
  g.setAttribute("position", new THREE.Float32BufferAttribute([
    0.18, 0, 0, -0.14, 0, 0.05, -0.4, 0.12, 0.5, // right wing
    0.18, 0, 0, -0.4, 0.12, -0.5, -0.14, 0, -0.05, // left wing
    0.2, 0, 0.04, -0.2, 0, 0, 0.2, 0, -0.04, // body
  ], 3));
  g.computeVertexNormals();
  return g;
}

/** A flock you flushed (it took off on `h`) or a patch you picked: what a party's pages tell each other (src/net/party.ts). */
export type LifeEvent = { k: "flush"; id: string; h: number } | { k: "pick"; id: string };

export function lifeView(group: THREE.Group, w: World) {
  const birds = new THREE.InstancedMesh(birdShape(), new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide }), BIRD_CAP);
  const bushes = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.7, 1), new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), PATCH_CAP);
  const fruit = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 6, 4), new THREE.MeshStandardMaterial({ roughness: 0.4 }), PATCH_CAP * 7);
  const flies = butterflies(MOTE_CAP), next = new THREE.Vector3(); // by day over the open ground
  group.add(flies.mesh);
  // Motes: fireflies after dark in the wet woods, a small soft glow each, nothing at all between blinks.
  const motes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.5, 0.5), new THREE.MeshBasicMaterial({ map: glowMap(), side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), MOTE_CAP);
  for (const m of [birds, bushes, fruit, motes]) { m.count = 0; m.frustumCulled = false; m.castShadow = m === bushes; group.add(m); }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
  /** Where every flock you've flushed has gone: when it took off, which way, and where it roosts now. */
  const flown = new Map<string, { at: number; heading: number }>(), roost = new Map<string, { x: number; z: number }>();
  const picked = new Map<string, number>();
  let clock = 0, lastFlocks: Flock[] = [], lastPatches: Patch[] = [], flushed = false, outbox: LifeEvent[] = [];

  return {
    /**
     * One frame. Lays out the birds and the patches near `me` on `open` ground (`yAt` is the drawn ground), flushes
     * any flock you've walked into, and returns the patches you've just picked. `still` holds everything in place.
     */
    update(dt: number, me: { x: number; z: number }, open: ReadonlySet<number>, yAt: (x: number, z: number) => number, still = false, night = 0, quiet: (x: number, z: number) => number = () => 0): Patch[] {
      clock += dt;
      const got: Patch[] = [];
      flushed = false;
      // Birds.
      lastFlocks = flocksNear(w, me.x, me.z, SEE_R, open, roost).filter((f) => flown.has(f.id) || quiet(f.x, f.z) < 0.5); // none roosts on land that belongs to something (ground-of.ts)
      birds.count = 0;
      for (const f of lastFlocks) {
        let fl = flown.get(f.id);
        if (fl && clock - fl.at > BIRDS[f.kind].air) { roost.set(f.id, landing(f, fl.heading)); flown.delete(f.id); fl = undefined; continue; } // seen again next frame, at the new roost
        if (!fl && !still && Math.hypot(f.x - me.x, f.z - me.z) < FLUSH_R) { fl = { at: clock, heading: flushHeading(f, me) }; flown.set(f.id, fl); flushed = true; outbox.push({ k: "flush", id: f.id, h: fl.heading }); }
        const spec = BIRDS[f.kind];
        c.setHex(spec.colour);
        for (let i = 0; i < f.n && birds.count < BIRD_CAP; i++) {
          const b = birdAt(f, i, fl ? clock - fl.at : null, fl?.heading ?? 0, clock), x = f.x + b.dx, z = f.z + b.dz;
          const y = Math.max(0, yAt(x, z)) + b.h + (b.down ? 0.05 : 0);
          // Flying: wings beat as a roll of the whole shape; roosting: folded, so a narrow body.
          e.set(b.down ? 0 : b.flap * 0.5, -b.yaw, 0);
          q.setFromEuler(e);
          birds.setMatrixAt(birds.count, m4.compose(at.set(x, y, z), q, sc.set(spec.span, spec.span, b.down ? spec.span * 0.35 : spec.span)));
          birds.setColorAt(birds.count++, c);
        }
      }
      birds.instanceMatrix.needsUpdate = true;
      if (birds.instanceColor) birds.instanceColor.needsUpdate = true;
      // Patches.
      lastPatches = forageNear(w, me.x, me.z, SEE_R, open);
      bushes.count = fruit.count = 0;
      for (const p of lastPatches) {
        if (bushes.count >= PATCH_CAP) break;
        const y = yAt(p.x, p.z), empty = bare(p, picked, clock);
        if (!still && !empty && Math.hypot(p.x - me.x, p.z - me.z) < PICK_R && pick(p, picked, clock)) { got.push(p); outbox.push({ k: "pick", id: p.id }); }
        e.set(0, (p.x * 7 + p.z * 3) % 6.28, 0); q.setFromEuler(e);
        c.setHex(BUSH[p.kind]).multiplyScalar(empty ? 0.75 : 1);
        bushes.setMatrixAt(bushes.count, m4.compose(at.set(p.x, y + 0.35, p.z), q, sc.set(1.3, 0.9, 1.3)));
        bushes.setColorAt(bushes.count++, c);
        if (empty) continue;
        c.setHex(FRUIT[p.kind]);
        for (let i = 0; i < 7; i++) {
          const a = i * 0.9 + p.x, r = 0.55 + 0.25 * Math.sin(i * 2.1 + p.z);
          fruit.setMatrixAt(fruit.count, m4.compose(at.set(p.x + Math.cos(a) * r, y + 0.55 + 0.3 * Math.sin(i * 1.3), p.z + Math.sin(a) * r), q, sc.set(1, 1, 1)));
          fruit.setColorAt(fruit.count++, c);
        }
      }
      for (const m of [bushes, fruit]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
      // Motes.
      motes.count = 0; flies.clear();
      const glow = night > 0.6, flutter = night < 0.3;
      if (glow || flutter) for (let gz = Math.floor((me.z - MOTE_R) / MOTE_GRID); gz <= Math.floor((me.z + MOTE_R) / MOTE_GRID); gz++)
        for (let gx = Math.floor((me.x - MOTE_R) / MOTE_GRID); gx <= Math.floor((me.x + MOTE_R) / MOTE_GRID); gx++) {
          if (hash(gx, gz, 71) > 0.3) continue;
          const sx = (gx + hash(gx, gz, 72)) * MOTE_GRID, sz = (gz + hash(gx, gz, 73)) * MOTE_GRID, g = regionAt(sx, sz);
          if (!g || !open.has(g.n) || Math.hypot(sx - me.x, sz - me.z) > MOTE_R || !(glow ? FIREFLY : BUTTERFLY).has(g.biome)) continue;
          const y0 = yAt(sx, sz);
          if (y0 < 0.3 || quiet(sx, sz) > 0.5) continue;
          for (let i = 0; i < 6 && motes.count < MOTE_CAP; i++) {
            const ph = hash(gx, gz, 80 + i) * 6.28, r = 2 + 3 * hash(gx, gz, 90 + i), high = hash(gx, gz, 100 + i), sp = glow ? 0.14 : 0.3;
            const to = (v: THREE.Vector3, t: number) => v.set(sx + Math.cos(ph + t * sp) * r + Math.sin(t * 1.7 + ph) * 0.4, y0 + (glow ? 0.6 + 1.2 * high : 0.6 + 1.4 * high) + Math.sin(t * 2.3 + ph) * 0.3, sz + Math.sin(ph + t * sp) * r + (glow ? 0 : Math.cos(t * 1.1 + ph) * 0.5));
            to(at, clock);
            if (!glow) { flies.add(Math.floor(hash(gx, gz, 110 + i) * 4), at, to(next, clock + 0.12), clock + ph * 3); continue; }
            const on = Math.max(0, Math.sin(clock * 1.3 + ph * 3)) ** 3; // a firefly blinks
            e.set(0, clock * 0.5 + ph, 0); q.setFromEuler(e);
            motes.setMatrixAt(motes.count, m4.compose(at, q, sc.set(0.5, 0.5, 1)));
            motes.setColorAt(motes.count++, c.setRGB(0.9 * on, on, 0.3 * on));
          }
        }
      flies.done();
      motes.instanceMatrix.needsUpdate = true;
      if (motes.instanceColor) motes.instanceColor.needsUpdate = true;
      return got;
    },
    /** True on a frame a flock took off. */
    get flushed() { return flushed; },
    /** How many flocks roost within earshot. */
    get birds() { return lastFlocks.length; },
    /** Fireflies or butterflies drawn now. */
    get motes() { return motes.count + flies.mesh.count; },
    /** What lives near you now, for an agent: each flock (up or down) and each patch (bare or ripe). */
    state() {
      return {
        flocks: lastFlocks.map((f) => ({ id: f.id, kind: f.kind, n: f.n, x: +f.x.toFixed(1), z: +f.z.toFixed(1), up: flown.has(f.id) })),
        forage: lastPatches.map((p) => ({ id: p.id, name: p.name, kind: p.kind, x: +p.x.toFixed(1), z: +p.z.toFixed(1), bare: bare(p, picked, clock) })),
      };
    },
    reset() { flown.clear(); roost.clear(); picked.clear(); },
    /** Walking together: run on the party's world clock (seconds), so the birds and the regrowth keep one time. */
    share(t: number) {
      // A jump (joining a room, the clock's wrap): move every timer with it, so a picked bush and a flushed flock keep
      // their age instead of waiting out the jump.
      const jump = t - clock;
      if (Math.abs(jump) > 5) { for (const [id, at] of picked) picked.set(id, at + jump); for (const f of flown.values()) f.at += jump; }
      clock = t;
    },
    /** The flushes and picks since the last call, for the party. */
    drain(): LifeEvent[] { const out = outbox; outbox = []; return out; },
    /** The patches picked lately (still bare) and the flocks up now, with their times on the clock: for a friend who just arrived. */
    recent: () => ({
      picks: picked.entries().filter(([, at]) => clock - at < REGROW && at >= 0).map(([id, at]) => ({ id, at: Math.round(at * 10) / 10 })).toArray().slice(-30),
      flown: flown.entries().filter(([, f]) => f.at >= 0).map(([id, f]) => ({ id, at: Math.round(f.at * 10) / 10, h: Math.round(f.heading * 1000) / 1000 })).toArray().slice(-30),
      roost: [...roost].map(([id, r]) => ({ id, x: Math.round(r.x * 10) / 10, z: Math.round(r.z * 10) / 10 })).slice(-30),
    }),
    /** Flocks a friend saw land somewhere new. */
    roosted(list: readonly { id: string; x: number; z: number }[]) { for (const r of list) if (!flown.has(r.id)) roost.set(r.id, { x: r.x, z: r.z }); },
    /** Every flock near goes up at once, away from `me`: something is coming (titans.ts). */
    flushAll(me: { x: number; z: number }) { for (const f of lastFlocks) if (!flown.has(f.id)) { flown.set(f.id, { at: clock, heading: flushHeading(f, me) }); flushed = true; } },
    /** A friend flushed that flock or picked that patch: here too. */
    hear(e: LifeEvent, at = clock) { if (e.k === "pick") picked.set(e.id, at); else if (!flown.has(e.id)) flown.set(e.id, { at, heading: e.h }); },
  };
}
export type LifeView = ReturnType<typeof lifeView>;
