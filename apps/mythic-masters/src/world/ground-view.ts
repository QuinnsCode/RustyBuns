// A creature's land drawn (#8262): what ground-of.ts says lies there, as one mesh a den (its pieces) and one more laid on
// the ground (its tracks and pools), built a few ms a frame as you come near; what drifts in its air; and the eyes at the
// edge of your sight after dark, gone when you look. It also gives view.ts the mood of the place: the colour the ground
// and the mist turn, the quiet, and how your own beasts take it. Two draw calls a den, and up to three round you. The
// signs of what you are hunting (tracks.ts) are stood the same way, two draw calls each.
import { turnToward } from "@rustybuns/util/angle";
import * as THREE from "three";
import { clamp, lerp } from "@rustybuns/util";
import { clueAt, DENS, depthAt, held, hush, landAt, lookOf, NIGHT_REACH, printsOf, RINGS, spotsOf, taken, teller, type Den, type Drift, type Land, type Site } from "./ground-of.ts";
import { make, Pile, track } from "./ground-things.ts";
import type { Light } from "./nature.ts";
import { hash } from "./seed.ts";
import { pointAt, TRAILS } from "./trail.ts";
import { ownerAt } from "./world.ts";

type Y = (x: number, z: number) => number;
type At = { x: number; z: number };
const BUILD_R = 330, DROP_R = 420, BUILD_MS = 3, MOTES = 70, DRAPE_R = 60;

/** A den as a place with things on it. */
const SITE = new Map<Den, Site>();
const siteOf = (d: Den): Site => { let s = SITE.get(d); if (!s) SITE.set(d, s = { id: d.id, n: d.n, x: d.x, z: d.z, creature: d.creature, spots: spotsOf(d), prints: printsOf(d) }); return s; };

/** One place's meshes, and what it takes to set them down again when the ground under them is drawn finer. */
interface Built { site: Site; solid: THREE.Mesh; flat: THREE.Mesh; dark: THREE.Mesh; feet: { x: number; z: number; y: number; from: number; to: number; mesh: 0 | 1 }[]; laid: string }

export function groundView(group: THREE.Group, camera: THREE.PerspectiveCamera, cleared: (n: number) => number, hunted: () => readonly Site[] = () => []) {
  // the pieces glow by an attribute, so lamps, embers and rusty iron share one material and one draw
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true });
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float glow; varying float vGlow;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = glow;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vGlow;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor * vGlow * 1.6;");
  };
  const flatMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const built = new Map<string, Built>();
  let job: { site: Site; day: Pile; night: Pile; feet: Built["feet"]; i: number } | null = null;

  const solidOf = (p: Pile) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p.pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(p.col, 3)); g.setAttribute("glow", new THREE.Float32BufferAttribute(p.glow, 1));
    g.computeVertexNormals(); g.computeBoundingSphere();
    return new THREE.Mesh(g, mat);
  };
  const flatOf = (...ps: Pile[]) => {
    const g = new THREE.BufferGeometry(), pos = ps.flatMap((p) => p.fpos);
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(ps.flatMap((p) => p.fcol), 4));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const m = new THREE.Mesh(g, flatMat);
    m.frustumCulled = false; m.renderOrder = 1;
    return m;
  };
  /** A few ms of building the first of these that isn't stood yet. */
  function build(want: readonly Site[], yAt: Y) {
    if (job && !want.some((d) => d.id === job!.site.id)) job = null;
    const next = job?.site ?? want.find((d) => !built.has(d.id));
    if (!next) return;
    job ??= { site: next, day: new Pile(), night: new Pile(), feet: [], i: 0 };
    const spots = next.spots, t0 = performance.now();
    for (; job.i < spots.length; job.i++) {
      if (performance.now() - t0 > BUILD_MS) return;
      const s = spots[job.i]!, p = s.night ? job.night : job.day, y = yAt(s.x, s.z), from = p.pos.length;
      make(p, s, y, next.creature);
      p.oval(0, 0, 1.3, 1.3, 0x0a0806, 0.42, 0, 2, 10); // its own shade, so it stands on the ground
      job.feet.push({ x: s.x, z: s.z, y, from, to: p.pos.length, mesh: s.night ? 1 : 0 });
    }
    next.prints.forEach((o, i) => track(job!.day, o, i, lookOf(next.creature).track));
    const b: Built = { site: next, solid: solidOf(job.day), dark: solidOf(job.night), flat: flatOf(job.day, job.night), feet: job.feet, laid: "" };
    group.add(b.solid, b.dark, b.flat);
    built.set(next.id, b);
    job = null;
  }
  function drop(b: Built) { for (const m of [b.solid, b.dark, b.flat]) { m.removeFromParent(); m.geometry.dispose(); } built.delete(b.site.id); }
  /** Sets a den down on the ground as it is drawn now: near you at each new patch, all of it when the big one moves. */
  function lay(b: Built, me: At, near: string, relief: string, yAt: Y) {
    const key = `${near}|${relief}`;
    if (b.laid === key) return;
    const all = !b.laid.startsWith(`${near}|`), close = (x: number, z: number) => all || Math.abs(x - me.x) < DRAPE_R && Math.abs(z - me.z) < DRAPE_R;
    b.laid = key;
    const moved = [false, false];
    for (const f of b.feet) {
      if (!close(f.x, f.z)) continue;
      const y = yAt(f.x, f.z), dy = y - f.y;
      if (Math.abs(dy) < 0.02) continue;
      const a = (f.mesh ? b.dark : b.solid).geometry.getAttribute("position").array as Float32Array;
      for (let i = f.from + 1; i < f.to; i += 3) a[i]! += dy;
      f.y = y; moved[f.mesh] = true;
    }
    if (moved[0]) b.solid.geometry.getAttribute("position").needsUpdate = true;
    if (moved[1]) b.dark.geometry.getAttribute("position").needsUpdate = true;
    const fp = b.flat.geometry.getAttribute("position"), a = fp.array as Float32Array;
    for (let i = 0; i < a.length; i += 3) if (close(a[i]!, a[i + 2]!)) a[i + 1] = yAt(a[i]!, a[i + 2]!) + 0.035;
    fp.needsUpdate = true;
  }

  // --- what drifts in its air -----------------------------------------------------------------------------------------
  // soft round cards that face you, so steam is a haze and not a row of balls
  const px = new Uint8Array(32 * 32 * 4).fill(255);
  for (let i = 0; i < 32 * 32; i++) px[i * 4 + 3] = 255 * clamp(1 - Math.hypot((i % 32) - 15.5, Math.floor(i / 32) - 15.5) / 15.5, 0, 1) ** 1.5;
  const soft = new THREE.DataTexture(px, 32, 32);
  soft.magFilter = THREE.LinearFilter; soft.needsUpdate = true;
  const motes = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshBasicMaterial({ map: soft, transparent: true, depthWrite: false }), MOTES);
  // --- the eyes: a pair at the edge of your sight, and for one of them a thin shape that is there by day too -----------
  const eyes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false, fog: false }), 2);
  const shape = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.9, 3, 8), new THREE.MeshBasicMaterial({ color: 0x0a0908, transparent: true, fog: false }));
  for (const m of [motes, eyes]) { m.count = 0; m.frustumCulled = false; }
  shape.visible = false;
  group.add(motes, eyes, shape);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color(), dir = new THREE.Vector3(), soil = new THREE.Color(), mist = new THREE.Color();
  let clock = 0, land: Land | null = null, mood = 0, last: Land | null = null, night = 0, heldKey = "", changed = false, still = false;
  let pair: { x: number; y: number; z: number; show: number; going: boolean; age: number; out: number } | null = null, rest = 2, seen = 0;
  let nextCall = 8, called = 0, homes = 0, deepest = 0;
  const read = new Set<string>(), book = teller();
  let signs: readonly Site[] = [];
  /** Flattened by what you are hunting: grass would hide its prints. */
  const trodden = (x: number, z: number) => signs.some((s) => Math.abs(s.x - x) < 28 && Math.abs(s.z - z) < 28 && s.prints.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 0.8));

  function drift(kind: Drift | undefined, me: At, yAt: Y) {
    const n = kind ? Math.floor(MOTES * clamp((land?.depth ?? 0) / 2.4, 0, 1)) : 0;
    motes.count = n;
    if (!n) return;
    const mm = motes.material as THREE.MeshBasicMaterial, bright = lerp(0.95, 0.35, night);
    mm.opacity = kind === "steam" ? 0.2 : kind === "glow" ? 0.4 : 0.85;
    for (let i = 0; i < n; i++) {
      const h = (s: number) => hash(i, 7, s), R = 34, wrap = (v: number) => ((v % R) + R) % R - R / 2;
      let x = me.x + wrap(h(1) * R - me.x), z = me.z + wrap(h(2) * R - me.z), up = 0.3 + 3 * h(3), s = 0.03;
      const t = clock * (0.6 + 0.6 * h(4)) + h(5) * 40;
      if (kind === "steam") { const u = (clock * 0.14 + h(6)) % 1; up = u * 4.5; s = 0.25 + u * 1.1 * (1 - u * 0.4); x += u * 1.2; c.setScalar(bright); }
      else if (kind === "embers") { const u = (clock * 0.12 + h(6)) % 1; up = u * 5; x += Math.sin(t) * 0.6; s = 0.05 * (1 - u); c.setRGB(1, 0.35 + 0.2 * h(7), 0.08); }
      else if (kind === "sparks") { up = 0.4 + 1.8 * h(3); s = Math.sin(t * 5) > 0.85 ? 0.05 : 0; c.setRGB(0.5, 0.95, 1); }
      else if (kind === "flakes") { up = 4 - ((clock * 0.5 + h(6) * 4) % 4); x += Math.sin(t) * 0.4; s = 0.04; c.setScalar(bright); }
      else if (kind === "glow") { up += Math.sin(t) * 0.4; s = 0.07; c.setRGB(0.75, 1, 0.3); }
      else { x += Math.sin(t * 2.3) * 0.7; z += Math.cos(t * 1.9) * 0.7; up = 0.5 + 2.4 * h(3) + Math.sin(t * 5) * 0.15; s = kind === "moths" ? 0.07 * (0.35 + Math.abs(Math.sin(t * 14))) : 0.022; if (kind === "moths") c.setRGB(0.72, 0.68, 0.62).multiplyScalar(bright); else c.setScalar(0.04); }
      motes.setMatrixAt(i, m4.compose(at.set(x, yAt(x, z) + up, z), camera.quaternion, kind === "moths" ? sc.set(s, s * 0.6, s) : sc.setScalar(s)));
      motes.setColorAt(i, c);
    }
    motes.instanceMatrix.needsUpdate = true;
    if (motes.instanceColor) motes.instanceColor.needsUpdate = true;
  }
  function watch(dt: number, yAt: Y) {
    const e = land?.look.eyes, day = !!e?.day, on = !!e && land!.depth > 1.1 && land!.d > 14 && !still && (night > 0.5 || day);
    eyes.count = 0; shape.visible = false;
    if (!on) { pair = null; rest = Math.max(rest, 1.5); return; }
    camera.getWorldDirection(dir);
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    if (!pair) {
      if ((rest -= dt) > 0) return;
      const side = hash(Math.floor(clock * 7), 3, 5) < 0.5 ? -1 : 1, a = Math.atan2(dir.z, dir.x) + side * Math.atan(0.8 * half), r = lerp(30, 17, clamp((land!.depth - 1) / 2.5, 0, 1));
      const x = camera.position.x + Math.cos(a) * r, z = camera.position.z + Math.sin(a) * r;
      pair = { x, z, y: yAt(x, z), show: 0, going: false, age: 0, out: 0 }; seen++;
    }
    pair.age += dt;
    at.set(pair.x, pair.y + e!.up, pair.z).project(camera);
    const x = Math.abs(at.x), ahead = at.z < 1;
    pair.out = !ahead || x > 1.05 ? pair.out + dt : 0;
    // look at it, walk up to it, or leave it too long, and it isn't there
    if ((ahead && x < 0.5) || Math.hypot(pair.x - camera.position.x, pair.z - camera.position.z) < 9 || pair.out > 0.8 || pair.age > 9) pair.going = true;
    pair.show = clamp(pair.show + (pair.going ? -dt / 0.16 : dt / 0.7), 0, 1);
    if (pair.going && pair.show === 0) { pair = null; rest = lerp(7, 2, clamp(land!.depth / 4, 0, 1)); return; }
    const blink = (clock * 0.31) % 1 > 0.96 ? 0.1 : 1, tx = camera.position.z - pair.z, tz = -(camera.position.x - pair.x), l = Math.hypot(tx, tz) || 1;
    if (night > 0.35) {
      eyes.count = 2;
      const big = Math.max(e!.size * 0.55, 0.0045 * Math.hypot(pair.x - camera.position.x, pair.z - camera.position.z)); // never less than a few pixels
      for (const w of [0, 1]) eyes.setMatrixAt(w, m4.compose(at.set(pair.x + (tx / l) * (w - 0.5) * e!.gap, pair.y + e!.up, pair.z + (tz / l) * (w - 0.5) * e!.gap), q.identity(), sc.set(big, big * 0.8 * blink * pair.show, big)));
      eyes.instanceMatrix.needsUpdate = true;
      (eyes.material as THREE.MeshBasicMaterial).color.setHex(e!.colour).multiplyScalar(0.4 + 1.3 * pair.show);
    }
    if (day) { shape.visible = true; shape.position.set(pair.x, pair.y + 1.05, pair.z); (shape.material as THREE.MeshBasicMaterial).opacity = 0.85 * pair.show; }
  }
  /** The den whose land (x, z) is in, by day's rings, and how deep: what the ground itself wears. */
  const depthOf = (x: number, z: number) => { const l = landAt(x, z, cleared); return l ? { depth: l.depth, look: l.look } : null; };

  return {
    /** One frame, with you at `me`: `yAt` is the ground as drawn, and `near` and `relief` name the patches it is drawn from.
     *  A line comes back when you walk up to a sign that can be read. */
    update(dt: number, me: At, open: ReadonlySet<number>, dark: number, yAt: Y, near: string, relief: string, hold = false): string[] {
      clock += dt; night = dark; still = hold;
      const n = ownerAt(me.x, me.z), key = open.has(n) ? `${n}:${cleared(n)}` : "";
      changed = key !== heldKey; heldKey = key;
      land = key ? landAt(me.x, me.z, cleared, night) : null;
      if (land) last = land;
      mood += (taken(land?.depth ?? 0) - mood) * (1 - Math.exp(-dt * 1.4));
      const far = (d: At) => Math.hypot(d.x - me.x, d.z - me.z), near2 = key ? held(n, cleared(n)).filter((d) => far(d) < BUILD_R).sort((a, b) => far(a) - far(b)).slice(0, 2).map(siteOf) : [];
      // the hunt's signs first: they are small, and you are on your way to one
      signs = key ? hunted().filter((s) => far(s) < BUILD_R).sort((a, b) => far(a) - far(b)).slice(0, 4) : [];
      const want = [...signs, ...near2], stood = new Set(held(n, cleared(n)).map((d) => d.id));
      const dens = () => built.keys().filter((id) => !id.startsWith("sign:")).toArray().length;
      for (const b of [...built.values()]) if (b.site.id.startsWith("sign:") ? !signs.includes(b.site) : far(b.site) > DROP_R || !open.has(b.site.n) || (b.site.n === n && !stood.has(b.site.id)) || (dens() > 2 && !want.includes(b.site))) drop(b);
      build(want, yAt);
      for (const b of built.values()) { lay(b, me, near, relief, yAt); b.dark.visible = night > 0.35 && b.dark.geometry.getAttribute("position").count > 0; }
      drift(land?.look.drift, me, yAt);
      watch(dt, yAt);
      // Something of its own, now and then, in the quiet it makes.
      if (land && land.depth > 1 && (nextCall -= dt) <= 0) { called++; nextCall = lerp(26, 11, clamp(land.depth / 4, 0, 1)) * (0.7 + 0.6 * hash(called, 1, 9)); }
      // Out again after you were in deep: the birds come back, all at once.
      const depth = land?.depth ?? 0;
      deepest = Math.max(deepest, depth);
      if (depth < 0.9) { if (deepest >= 2) homes++; deepest = 0; }
      const said = hold ? null : clueAt(land, me, night);
      if (!said || read.has(said.at)) return [];
      read.add(said.at);
      return [said.line];
    },
    /** True on a frame the land changed hands: the ground and the plants want laying again. */
    get changed() { return changed; },
    /** Turns the light and the mist toward the land's own (after the weather has had its say). */
    light(L: Light) {
      if (!last || mood < 0.004) return;
      const k = mood * (0.7 + 0.32 * last.look.thick), dim = lerp(0.85, 0.16, L.night);
      mist.setHex(last.look.mist).multiplyScalar(dim);
      const to = (v: Light["fog"], a: number): Light["fog"] => [lerp(v[0], mist.r, a), lerp(v[1], mist.g, a), lerp(v[2], mist.b, a)];
      L.fog = to(L.fog, Math.min(1, k * 1.1)); L.sky = to(L.sky, k * 0.85);
      L.fogNear = L.fogNear ** (1 - k) * 4 ** k; L.fogFar = L.fogFar ** (1 - k) * 48 ** k;
      L.sunlight *= 1 - 0.6 * mood; L.ambient *= 1 - 0.3 * mood * (1 - L.night); // the night is dark enough
    },
    /** Turns the ground at (x, z) toward the land's own colour. */
    stain(x: number, z: number, out: THREE.Color) {
      const l = depthOf(x, z);
      if (!l || l.depth < 0.8) return;
      const patchy = 0.5 + 0.5 * Math.sin(x * 0.21 + 1.7 * Math.sin(z * 0.13)) * Math.cos(z * 0.19 - x * 0.07), k = taken(l.depth + (l.look.early ?? 0));
      out.lerp(soil.setHex(l.look.soil), clamp(k * (0.55 + 0.9 * patchy * (1 - k * 0.5)), 0, 1) * l.look.stain * 1.25);
    },
    /** No grass here: the land has thinned it, or what you are hunting has trodden it flat. */
    bare(x: number, z: number) { if (trodden(x, z)) return true; const l = depthOf(x, z); return !!l && l.depth > 1.2 && hash(Math.floor(x * 1.7), Math.floor(z * 1.7), 77) < l.look.bare * taken(l.depth + (l.look.early ?? 0)) * 1.3; },
    /** No tree here: something of its own stands in the way. */
    taken(x: number, z: number) { const n = ownerAt(x, z); return held(n, cleared(n)).some((d) => Math.abs(d.x - x) < RINGS[0] && Math.abs(d.z - z) < RINGS[0] && spotsOf(d).some((s) => Math.abs(s.x - x) < 9 && Math.hypot(s.x - x, s.z - z) < (s.ring === 3 && s.size > 1.5 ? 8 : 2.6))); },
    /** How quiet it is at (x, z), 0 to 1: no bird roosts there and no firefly shows. */
    quiet(x: number, z: number) { const l = landAt(x, z, cleared, night); return l ? hush(l.depth) : 0; },
    /** Your own beasts: how much further back they hang (0 to 1), and which way one at (x, z) facing `yaw` turns, all the way when you `stand`. */
    get wary() { return clamp(((land?.depth ?? 0) - 0.8) / 2, 0, 1); },
    turn(x: number, z: number, yaw: number, stand: boolean) {
      const w = clamp(((land?.depth ?? 0) - 0.8) / 1.2, 0, 1) * (stand ? 1 : 0.35);
      if (!land || !w) return yaw;
      const to = Math.atan2(land.den.z - z, land.den.x - x);
      return turnToward(yaw, to, w);
    },
    /** For the soundscape: the quiet, what sort of thing calls and how near, how many calls, and how many times the birds have come back. */
    sound() { return { hush: land ? hush(land.depth) : 0, kind: land?.look.kind ?? null, close: clamp((land?.depth ?? 0) / 4, 0, 1), calls: called, homes }; },
    /** The Book's line for the ring you stand in, once each; null when it has nothing new to say. */
    told: () => book.next(land),
    /** Where to stand `metres` short of den `id` (`ground:<n>:<k>`) on the way in, and the den: for an agent. */
    spot(id: string, metres: number) {
      const den = [...DENS.values()].flat().find((d) => d.id === id), t = den && TRAILS.get(den.n);
      if (!den || !t) return null;
      // back along the path until it is that far off as the crow flies
      let s = t.stoneAt[den.k]!, p = pointAt(t, s);
      while (s > 0 && Math.hypot(p.x - den.x, p.z - den.z) < metres) p = pointAt(t, (s -= 1));
      return { at: p, den };
    },
    state() {
      return { den: land && { id: land.den.id, creature: land.den.creature, kind: land.look.kind, d: +land.d.toFixed(1), depth: +land.depth.toFixed(2), ring: land.ring, reach: +(RINGS[0] * lerp(1, NIGHT_REACH, night)).toFixed(0) },
        mood: +mood.toFixed(2), hush: +(land ? hush(land.depth) : 0).toFixed(2), built: [...built.keys()], building: job?.site.id ?? null, clue: land && (spotsOf(land.den).find((s) => s.clue) ?? null), read: [...read],
        eyes: pair && { x: +pair.x.toFixed(1), z: +pair.z.toFixed(1), show: +pair.show.toFixed(2), going: pair.going }, seen, calls: called, homes, deep: land && +depthAt(land.d).toFixed(2) };
    },
    reset() { for (const b of [...built.values()]) drop(b); job = null; read.clear(); mood = 0; land = last = null; deepest = 0; },
  };
}
export type GroundView = ReturnType<typeof groundView>;
