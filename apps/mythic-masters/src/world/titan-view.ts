// A titan in the open world, drawn and run (#8223): titans.ts says when one comes and how it hunts; this puts it on the
// ground, shakes the camera, draws the sea back, marks where a hoof will fall and fills its print with water, tells you
// whether it can see you, and when it takes you, lifts your soul and has the Book drag it to your last fire.
// The models are titan-models/ (#8222); until one is there, a plain stand-in of the right size.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clamp, esc, lerp } from "@rustybuns/util";
import { keyName } from "@rustybuns/game-controls";
import { keymap } from "../binds.ts";
import { icon } from "../icons.ts";
import { depthAt, regionAt, type World, heightAt } from "./world.ts";
import { FLORA, GLADE, glade, grove, type Flora } from "./flora.ts";
import { chaseView } from "./chase-view.ts";
import { POIS, shelterAt, type Log } from "./poi.ts";
import type { TitanTold } from "../net/party.ts";
import { DEEP, DOOR_R, dueAt, follow, giveUp, HIPS, jaws, LASTS, leads, newChase, newHunt, PHASES, refugeFor, riseAt, shakeAt, sideOf, stepChase, stepHunt, STIRS, tellOf, titanOf, TITANS, unheard, WORDS, yields, type Chase, type Going, type Hunt, type Phase, type Prey, type Refuge, type Spot, type Titan, type TitanId } from "./titans.ts";

/** What a titan's body is told each frame; `feet` are the ox's hooves in its own metres (front left, front right, back left, back right). */
export interface TitanState { speed: number; phase: Phase; jaw: number; turn: number; feet?: readonly { x: number; z: number; up: number }[] }
/** A titan's body: +x forward, metres, its origin at the waterline or the ground under it. */
export interface TitanModel { group: THREE.Group; length: number; mouth?: number; update(dt: number, s: TitanState): void; dispose(): void }

/** How the game answers a titan (main.ts): whether one may come now, and what the Book writes when it is over. */
export interface TitanHooks {
  /** False in a new player's first section and while a fight, a talk or a scene has the screen. */
  ready(fresh: boolean): boolean;
  /** The Book's line once it is over: you lived (and it writes the page) or were taken; `run` is how you ran from the ox. HTML for its scrap, or for a toast. */
  over(id: TitanId, how: "lived" | "taken", run?: Chase): string;
  /** The Book feels it before you do, and writes: a minute before its omens (`stirs`); as they begin, `near` you or only heard of (`omen`). */
  stirs(id: TitanId): void;
  omen(id: TitanId, near: boolean): void;
  /** Where your soul wakes: your last fire's place id, or null with none lit. */
  fire(): string | null;
  /** Settings > Display > Screen shake, 0 with reduced motion. */
  shake(): number;
  /** This page leads the hunt: where the titan is, for the friends in the region. */
  tell?(told: TitanTold): void;
  /** Its film (src/films/), for a walk alone: `want` builds its set under the omens, `roll` plays it as it rises (false: none, seen before, or not built in time), `on` while it plays, `drop` lets the set go. */
  film?: { want(id: TitanId): void; roll(id: TitanId): boolean; on(): boolean; drop(id: TitanId): void };
}

// --- the stand-ins ----------------------------------------------------------------------------------------------------
function lump(g: THREE.BufferGeometry, hex: number, x: number, y: number, z: number, sx: number, sy: number, sz: number, rz = 0) {
  const p = g.toNonIndexed(); p.deleteAttribute("uv");
  p.scale(sx, sy, sz); if (rz) p.rotateZ(rz); p.translate(x, y, z);
  const c = new THREE.Color(hex), n = p.getAttribute("position").count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  p.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  return p;
}
const ball = () => new THREE.SphereGeometry(1, 20, 12), cone = () => new THREE.ConeGeometry(1, 1, 5);
function standIn(t: Titan): TitanModel {
  const group = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, flatShading: true });
  const mesh = (parts: THREE.BufferGeometry[]) => { const m = new THREE.Mesh(mergeGeometries(parts) ?? new THREE.BufferGeometry(), mat); m.frustumCulled = false; return m; };
  const body = new THREE.Group(); group.add(body);
  const legs: THREE.Mesh[] = [];
  let deep = 20, clock = 0;
  if (t.id === "megalodon") body.add(mesh([lump(ball(), 0x56636c, 0, 0, 0, 30, 6.5, 6.5), lump(cone(), 0x4a565e, 0, 9, 0, 6, 11, 1, 0.35), lump(cone(), 0x4a565e, -30, 5, 0, 5, 17, 1, 0.5)]));
  else if (t.id === "leviathan") body.add(mesh([lump(ball(), 0x2e4a44, 30, 8, 0, 18, 8, 8), ...[0, 1, 2, 3, 4].map((i) => lump(new THREE.TorusGeometry(1, 0.28, 8, 18, Math.PI), 0x2e4a44, -10 - i * 52, -4, 0, 22, 26 - i * 3, 22)), lump(cone(), 0x8a7a4a, 26, 20, 0, 3, 14, 3, 0.5)]));
  else {
    deep = t.tall;
    body.add(mesh([lump(ball(), 0x3f64a0, 0, 64, 0, 50, 24, 24), lump(ball(), 0x37598f, 54, 74, 0, 17, 13, 12), lump(cone(), 0xd8cfb8, 54, 90, 16, 4, 22, 4), lump(cone(), 0xd8cfb8, 54, 90, -16, 4, 22, 4)]));
    for (let i = 0; i < 4; i++) { const l = mesh([lump(new THREE.CylinderGeometry(0.8, 1, 1, 9), 0x37598f, 0, 0.5, 0, 6, 1, 6), lump(new THREE.CylinderGeometry(1, 1.15, 0.1, 9), 0x1a1a1e, 0, 0.05, 0, 6.2, 1, 6.2)]); legs.push(l); group.add(l); }
  }
  let sunk = 1;
  return {
    group, length: t.length,
    update(dt, s) {
      clock += dt;
      sunk += clamp((s.phase === "omen" ? (t.swims ? 0.55 : 1) : s.phase === "leave" ? (t.swims ? 1 : 0) : 0) - sunk, -dt / 4, dt / 8);
      body.position.y = -sunk * deep + (t.swims ? Math.sin(clock * 0.7) * 0.8 : 0);
      body.rotation.z = s.phase === "rise" && t.swims ? 0.12 : 0;
      legs.forEach((l, i) => { const f = s.feet?.[i], h = HIPS[i]!, x = f?.x ?? h[0], z = f?.z ?? h[1], up = (f?.up ?? 0) * 14; l.position.set(x, up - sunk * deep, z); l.scale.set(1, 52 - up, 1); });
      group.visible = sunk < 0.99;
    },
    dispose() { group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); }); mat.dispose(); },
  };
}
// The real models, in their own chunk, once the folder is there.
const models = import.meta.glob<{ titanModel(id: TitanId): TitanModel }>("./titan-models/index.ts");

// --- the view ---------------------------------------------------------------------------------------------------------
const HEADSTART = 3, PONDS = 40, PRINT_R = 7, SHOT = 6.2, SOUL = 7.5, DRAG = 3; // seconds the soul's trip lasts, and when the Book has hold of it
/** Trees thick enough to hide in: ground the planting (flora.ts) fills, outside the glades. */
function wooded(w: World, x: number, z: number): boolean {
  const g = regionAt(x, z);
  return !!g && FLORA[g.biome].density * (0.25 + 0.95 * grove(x, z)) > 0.6 && glade(x, z) <= GLADE && heightAt(w, x, z) > 0.8;
}
export interface Company { id: string; x: number; z: number }
/** Seconds between two tellings of where it is, and how long a friend's still counts: after that, they no longer lead. */
const TELLS = 1, HEARS = 3;

/** How many times its height something this big must be off before trees can hide you from it: right over you it sees between them. */
export const SEES_OVER = 1.3;
export function titanView(group: THREE.Group, w: World, hud: HTMLElement, hooks: TitanHooks | undefined, doors: () => readonly Spot[], plants: Flora) {
  const ground = (x: number, z: number) => heightAt(w, x, z);
  let hunt: Hunt | null = null, model: TitanModel | null = null, y = 0, done = "", nearest = Infinity, thud = 0, kick = 0, awe = 0, clock = 0, prey: Prey[] = [], soul: { t: number; id: TitanId; from: THREE.Vector3; away: Spot; said: boolean } | null = null;
  /** Your run from the ox (titans.ts): how it goes, where it can't follow, the one to run for, and the hoof that came down this frame. */
  let run: Chase = newChase(), refuges: Refuge[] = [], goal: Refuge | null = null, lookAt = 0, stomp: { near: number; trees: number } | null = null;
  const chase = chaseView(group, plants, ground), going = (x: number, z: number): Going => (depthAt(w, x, z) > 0.3 ? "water" : wooded(w, x, z) ? "trees" : "open");
  /** What each friend last told of the titan here, when, and whether it is still to be acted on. */
  const heard = new Map<string, { id: string; told: TitanTold; at: number; news: boolean }>();
  let toldAt = -Infinity;
  /** The rising the Book has already felt coming. */
  let stirred: string | null = null;
  let make: ((id: TitanId) => TitanModel) | null = null;
  const load: (() => Promise<{ titanModel(id: TitanId): TitanModel }>) | undefined = models["./titan-models/index.ts"];
  /** Fetched the first time a titan is due, so a walk without one pays nothing. */
  let loading: Promise<void> | null = null, looked = false; // looked: the real models are in, or there are none to have
  const fetchModels = () => loading ??= (load ? load().then((m) => { make = m.titanModel; }, (e: unknown) => console.warn("titan models did not load; a stand-in walks", e)) : Promise.resolve()).then(() => { looked = true; });

  // Prints: a mud rim round dark water, and the shadow of a hoof on its way down.
  const paint = (g: THREE.BufferGeometry, hex: number) => lump(g, hex, 0, 0, 0, 1, 1, 1);
  const flat = (g: THREE.BufferGeometry, lift: number) => { g.rotateX(-Math.PI / 2); g.translate(0, lift, 0); return g; };
  const pond = new THREE.InstancedMesh(mergeGeometries([paint(flat(new THREE.CircleGeometry(PRINT_R * 0.86, 24), 0.12), 0x1c3a4c), paint(new THREE.TorusGeometry(PRINT_R, 1.1, 5, 24).rotateX(Math.PI / 2).scale(1, 0.55, 1), 0x4a3a28)]) ?? new THREE.BufferGeometry(),
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }), PONDS);
  const shade = new THREE.InstancedMesh(flat(new THREE.CircleGeometry(PRINT_R, 28), 0), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false, depthTest: false, fog: false }), 4);
  for (const m of [pond, shade]) { m.count = 0; m.frustumCulled = false; group.add(m); }
  let printed = 0;
  /** Its film is on: the hunt waits, and you get HEADSTART seconds of the rise after it to run. */
  let filming = false;
  /** The shot of it rising: how long it has run, where you stood as it began, and how far round it the camera went (-1 to 1; null until it has looked). */
  let shot: { t: number; me: Spot; from: number | null } | null = null;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), one = new THREE.Vector3();

  const eye = Object.assign(document.createElement("div"), { className: "titan-eye", hidden: true });
  const shroud = Object.assign(document.createElement("div"), { className: "titan-soul", hidden: true });
  shroud.setAttribute("role", "status");
  hud.append(eye, shroud);
  let held = false;
  eye.addEventListener("pointerdown", () => { held = true; });
  for (const up of ["pointerup", "pointercancel", "pointerleave"] as const) eye.addEventListener(up, () => { held = false; });
  const glow = new THREE.SpriteMaterial({ color: 0xdff4ff, transparent: true, depthTest: false, fog: false, blending: THREE.AdditiveBlending, map: (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"), g = x?.createRadialGradient(32, 32, 0, 32, 32, 32);
    if (x && g) { g.addColorStop(0, "#fff"); g.addColorStop(0.3, "rgba(190,230,255,.7)"); g.addColorStop(1, "rgba(120,190,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
    return new THREE.CanvasTexture(c);
  })() });
  // Your soul: a bright head and a tail of fainter lights that follows it up.
  const wisp = new THREE.Group(), lights = Array.from({ length: 9 }, () => new THREE.Sprite(glow));
  wisp.add(...lights); wisp.visible = false; group.add(wisp);

  const drop = () => { model?.group.removeFromParent(); model?.dispose(); model = null; };
  function end() { if (hunt) hooks?.film?.drop(hunt.titan.id); hunt = null; shot = null; filming = false; hud.classList.remove("titan-shot"); drop(); eye.hidden = true; shade.count = 0; }
  function begin(t: Titan, by: Spot, seed: number, since: number): boolean {
    const spot = riseAt(t, by, ground, seed);
    if (spot) start(t, spot, by, since);
    return !!spot;
  }
  function start(t: Titan, spot: Spot, by: Spot, since: number) {
    end();
    hunt = newHunt(t, spot, by, since); nearest = Infinity; y = t.swims ? 0 : ground(spot.x, spot.z);
    pond.count = 0; printed = 0;
    run = newChase(); goal = null; lookAt = 0;
    void fetchModels();
  }
  /** Goes by the friend who leads this hunt, if one does: onto their titan, or one of our own from theirs. `led`: a friend
   *  leads, so we say nothing; `came`: it is new to this page. */
  function heed(me: Spot, id: string, company: readonly Company[], indoors: boolean): { led: boolean; came: boolean } {
    const now = (e: { id: string; told: TitanTold; at: number }) => ({ id: e.id, s: e.told.s + clock - e.at });
    const lead = [...heard.values()].filter((e) => clock - e.at < HEARS && company.some((c) => c.id === e.id)).reduce<{ id: string; told: TitanTold; at: number; news: boolean } | null>((a, e) => (a && leads(now(a), now(e)) ? a : e), null);
    if (!lead || (hunt && !yields(hunt, { id, x: me.x, z: me.z }, now(lead)))) return { led: false, came: false };
    if (!lead.news) return { led: true, came: false };
    lead.news = false;
    const { told } = lead, t = titanOf(told.w);
    if (hunt?.titan.id === told.w) follow(hunt, told, false, unheard(hunt, me));
    else if (t && !soul && (hunt || (told.s < LASTS / 2 && !indoors && hooks?.ready(true)))) {
      start(t, told, me, told.s);
      if (hunt) follow(hunt, told, true);
      return { led: true, came: true };
    }
    return { led: true, came: false };
  }
  const safeAt = (log: Log | null, p: Spot) => !!shelterAt(log, p) || doors().some((d) => Math.hypot(d.x - p.x, d.z - p.z) < DOOR_R);

  function draw(dt: number, me: Spot) {
    if (!hunt) return;
    const h = hunt;
    if (!model) {
      if (!looked) return; // built under its omens, before there is much to see
      model = make?.(h.titan.id) ?? standIn(h.titan);
      group.add(model.group);
      if (h.titan.swims && model.mouth) h.titan = { ...h.titan, mouth: model.mouth }; // it bites where its jaws are drawn
    }
    y = h.titan.swims ? 0 : lerp(y, ground(h.x, h.z), clamp(dt, 0, 1));
    model.group.position.set(h.x, y, h.z); model.group.rotation.y = -h.yaw;
    const c = Math.cos(h.yaw), s = Math.sin(h.yaw);
    model.update(dt, { speed: h.speed, phase: h.phase, jaw: h.jaw, turn: h.turn,
      ...(h.hooves.length ? { feet: h.hooves.map((f) => { const dx = f.x - h.x, dz = f.z - h.z; return { x: dx * c + dz * s, z: dz * c - dx * s, up: f.up }; }) } : {}) });
    // A hoof on its way: its shadow where it will land, darker and tighter as it comes.
    shade.count = 0;
    if (h.phase !== "leave") for (const f of h.hooves) if (f.flying && Math.hypot(f.to.x - me.x, f.to.z - me.z) < 220) {
      const k = 1.7 - 0.7 * clamp(Math.hypot(f.x - f.to.x, f.z - f.to.z) < 14 ? 1 : 0.4, 0, 1);
      shade.setMatrixAt(shade.count++, m4.compose(at.set(f.to.x, ground(f.to.x, f.to.z) + 0.4, f.to.z), q.identity(), one.set(k, 1, k)));
    }
    shade.instanceMatrix.needsUpdate = true;
  }

  /** Smoke over the places near you it can't follow, and which one to make for; looked up once a second. */
  function guide(dt: number, me: Spot, region: number) {
    const h = hunt, on = !!h && !h.titan.swims && !filming && !soul && !run.how && (h.phase === "rise" || h.phase === "hunt");
    if (on && clock >= lookAt) {
      lookAt = clock + 1;
      const all: Refuge[] = (POIS.get(region) ?? []).flatMap((p): Refuge[] => (p.kind === "fire" || p.kind === "cabin" ? [{ x: p.x, z: p.z, kind: p.kind === "fire" ? "fire" : "house" }] : []));
      for (const d of doors()) all.push({ x: d.x, z: d.z, kind: "house" });
      const off = (r: Spot) => Math.hypot(r.x - me.x, r.z - me.z);
      refuges = all.filter((r) => off(r) < 900).sort((a, b) => off(a) - off(b)).slice(0, 6);
      goal = refugeFor(me, h, refuges, goal);
    }
    chase.update(dt, me, on ? refuges : [], on && !prey[0]?.safe ? goal ?? sideOf(h, me, (p) => !!regionAt(p.x, p.z) && ground(p.x, p.z) > 0.3) : null, h && !h.titan.swims && h.phase !== "omen" ? h : null);
  }
  /** A pad or a phone in your hands feels it too. */
  function rumble(near: number) {
    if (!hooks?.shake() || near < 0.4) return;
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(Math.round(90 * near));
    for (const p of navigator.getGamepads?.() ?? []) p?.vibrationActuator?.playEffect("dual-rumble", { duration: 220, strongMagnitude: near, weakMagnitude: near * 0.4 }).catch(() => {}); // a pad without motors says no
  }

  function stamp(x: number, z: number, me: Spot) {
    pond.setMatrixAt(printed++ % PONDS, m4.compose(at.set(x, ground(x, z), z), q.identity(), one.set(1, 1, 1)));
    pond.count = Math.min(PONDS, printed); pond.instanceMatrix.needsUpdate = true;
    const near = clamp(1 - Math.hypot(x - me.x, z - me.z) / 320, 0, 1);
    thud = Math.max(thud, near); kick = Math.max(kick, near);
    stomp = { near, trees: chase.tread(x, z, PRINT_R * 2.4) };
    rumble(near);
  }
  function take(me: Spot, alone: boolean) {
    if (!hunt || soul) return;
    const d = Math.hypot(me.x - hunt.x, me.z - hunt.z) || 1; // the camera backs off from it, so the soul goes up in front of what took you
    soul = { away: { x: ((me.x - hunt.x) / d) * 20, z: ((me.z - hunt.z) / d) * 20 }, t: 0, id: hunt.titan.id, from: new THREE.Vector3(me.x, Math.max(0, ground(me.x, me.z)) + 1, me.z), said: false };
    eye.hidden = true; shade.count = 0;
    if (alone) hunt.t = Math.max(hunt.t, LASTS - (PHASES.at(-1)?.[1] ?? 0)); // it has what it came for
  }

  return {
    /** One is up near you, from its omens to its going: nothing else in the wild will come near. */
    get on() { return hunt !== null || soul !== null; },
    /** Your soul is loose: no walking, no wild ones, until the Book has it back by the fire. */
    get taken() { return soul !== null; },
    /** How near its danger is, 0 to 1, for the dark round the screen and your heartbeat; how hard the ground growls. */
    get fear() { return hunt?.phase === "hunt" && !soul ? clamp(1.1 - nearest / 220, 0, 1) * (prey[0]?.safe ? 0 : prey[0]?.hidden ? 0.45 : 1) : 0; },
    get growl() { return hunt ? Math.max(thud, shakeAt(hunt, nearest)) : 0; },
    /** What the shot of it rising looks at, or null once you have your own eyes back: no tree stands in front of it. */
    get gaze() { return shot && shot.t < SHOT && hunt ? { x: hunt.x, y: hunt.titan.tall * 0.4, z: hunt.z } : null; },
    /** How far the camera drops and tips back to take in the height of it, 0 to 1. */
    get awe() { return awe; },
    /** The hoof that came down this frame, for the ear. */
    get stomp() { return stomp; },
    /** Which way it is from `me`, radians as `atan2(z, x)`; null with none about. */
    toward(me: Spot) { return hunt && hunt.phase !== "omen" ? Math.atan2(hunt.z - me.z, hunt.x - me.x) : null; },
    /** A thumb is down on the pill that says it sees you: look behind you. */
    get glance() { return held; },
    /** How far the sea stands from its level, metres: drawn back while it comes, a swell as it breaks the surface. */
    get tide() { return hunt?.titan.swims ? (hunt.phase === "omen" ? -1.1 * hunt.k : hunt.phase === "rise" ? lerp(-1.1, 0.35, Math.min(1, hunt.k * 2)) * (hunt.k < 0.5 ? 1 : 2 - 2 * hunt.k) : 0) : 0; },
    /** Brings titan `id` up near `by` now, whatever the clock says; false when there is nowhere for it (no sea near). */
    summon(id: string, by: Spot, seed = Math.floor(clock)) { const t = titanOf(id); return !!t && !soul && begin(t, by, seed, 0); },
    /** Friend `id` leads the hunt of the titan here: where it is on their page. */
    hear(id: string, told: TitanTold) { heard.set(id, { id, told, at: clock, news: true }); },
    /** Sends it away at once (a jump across the world, a fresh journey). */
    clear() { end(); heard.clear(); soul = null; shroud.hidden = true; wisp.visible = false; pond.count = 0; },
    /**
     * One frame. `t` is the world clock with your hours slept, `day0` shifts its days for a walk alone, `company` the
     * friends in this region. What to toast comes back; `home(fire)` is called as the Book reaches your last fire, and
     * `flush` as the birds go up.
     */
    update(dt: number, o: { me: Spot; id: string; region: number; t: number; day0: number; company: readonly Company[]; log: Log | null; indoors?: boolean; home(fire: string | null): void; flush(): void }): string[] {
      const say: string[] = [];
      let warned = false;
      stomp = null;
      clock += dt; thud = Math.max(0, thud - dt * 1.6); kick = Math.max(0, kick - dt * 2.5);
      const tall = hunt && hunt.phase !== "omen" && !soul ? hunt.titan.tall / 90 : 0;
      awe += clamp(tall - awe, -dt / 2, dt / 2);
      const { led, came } = filming ? { led: false, came: false } : heed(o.me, o.id, o.company, !!o.indoors);
      if (came && hunt) { hooks?.omen(hunt.titan.id, true); warned = true; o.flush(); }
      if (soul) {
        const s = soul;
        s.t += dt;
        if (!s.said && s.t >= DRAG) {
          s.said = true;
          shroud.innerHTML = `<div class="paper">${hooks?.over(s.id, "taken", titanOf(s.id)?.swims ? undefined : run) ?? ""}</div>`;
          o.home(hooks?.fire() ?? null);
          if (!o.company.length) end();
        }
        shroud.hidden = false;
        shroud.style.setProperty("--k", (s.said ? clamp((SOUL - s.t) / 1.2, 0, 1) : clamp((s.t - 1.4) / 1.4, 0, 1)).toFixed(3));
        if (s.t >= SOUL) { soul = null; shroud.hidden = true; shroud.innerHTML = ""; }
      } else if (!hunt) {
        const due = dueAt(o.region, o.t, o.day0), key = due && `${o.region}:${due.day}`;
        const soon = due ? null : dueAt(o.region, o.t + STIRS, o.day0), next = soon && `${o.region}:${soon.day}`;
        if (soon && next !== stirred && !o.indoors && hooks?.ready(true)) { stirred = next; hooks.stirs(soon.titan.id); }
        if (due && key && key !== done && due.since < LASTS / 2 && !o.indoors) {
          done = key;
          void fetchModels();
          if (hooks?.ready(true)) {
            // Everyone in the region works from the same one of them, so it comes up in the same place on every page.
            const by = [{ id: o.id, ...o.me }, ...o.company].sort((a, b) => (a.id < b.id ? -1 : 1))[0]!;
            if (begin(due.titan, by, due.day * 7 + o.region, due.since)) { hooks.omen(due.titan.id, true); warned = true; o.flush(); }
            else hooks.omen(due.titan.id, false);
          }
        }
      }
      guide(dt, o.me, o.region);
      if (!hunt) return say;
      if (filming) {
        if (hooks?.film?.on()) return say;
        filming = false;
        // it stood up while you watched: its body goes through the rise at once, and the hunt is about to begin
        let up = -HEADSTART; for (const [p, len] of PHASES) { up += len; if (p === "rise") break; }
        for (let t = hunt.t; t < up; t += 0.1) model?.update(0.1, { speed: 0, phase: "rise", jaw: 0, turn: 0 });
        hunt.t = Math.max(hunt.t, up);
        hooks?.film?.drop(hunt.titan.id);
        say.push(`${icon("triangle-alert")} ${esc(WORDS[hunt.titan.id].rise)}`);
      }
      const h = hunt, was = h.t, unseen = (p: Spot) => Math.hypot(p.x - h.x, p.z - h.z) > h.titan.tall * SEES_OVER && wooded(w, p.x, p.z);
      prey = [{ id: o.id, x: o.me.x, z: o.me.z, safe: !!run.how || !!o.indoors || safeAt(o.log, o.me), hidden: unseen(o.me) }, ...o.company.map((p) => ({ id: p.id, x: p.x, z: p.z, safe: safeAt(o.log, p), hidden: unseen(p) }))];
      if (!led && o.company.length && clock - toldAt >= TELLS) { toldAt = clock; hooks?.tell?.(tellOf(h)); }
      const events = stepHunt(h, dt, soul ? prey.slice(1) : prey, ground, going), from = h.titan.swims ? jaws(h) : h;
      if (was === 0 || was < dt) { if (!warned) { hooks?.omen(h.titan.id, true); o.flush(); } if (!o.company.length) hooks?.film?.want(h.titan.id); }
      const d = Math.hypot(from.x - o.me.x, from.z - o.me.z);
      nearest = h.titan.swims ? d : Math.min(d, ...h.hooves.map((f) => Math.hypot(f.x - o.me.x, f.z - o.me.z)));
      for (const e of events) {
        if (e.kind === "stamp") stamp(e.x, e.z, o.me);
        else if (e.kind === "took") { if (e.id === o.id) take(o.me, !o.company.length); }
        else if (e.kind === "phase") { if (e.phase === "rise") { if (!o.company.length && !o.indoors && !soul && hooks?.film?.roll(h.titan.id)) { filming = true; continue; } kick = 1; if (hooks?.shake() && !o.company.length) shot = { t: 0, me: { ...o.me }, from: null }; say.push(`${icon("triangle-alert")} ${esc(WORDS[h.titan.id].rise)}`); } }
        else { const line = soul || run.how ? "" : hooks?.over(h.titan.id, "lived"); end(); if (line) say.push(line); return say; }
      }
      // Your run from the ox ends the moment you are away, not when it has walked off: alone, it turns to go.
      if (!h.titan.swims && !soul && stepChase(run, h, dt, prey[0]!, events)) {
        const line = hooks?.over(h.titan.id, "lived", run);
        if (line) say.push(line);
        if (!o.company.length) giveUp(h);
      }
      if (o.indoors) { shot = null; hud.classList.remove("titan-shot"); eye.hidden = true; return say; } // nothing of it shows in there, nor waits for you to come out
      draw(dt, o.me);
      // Whether it sees you, how far off it is and which way, while it hunts.
      const p = prey[0]!, show = h.phase === "hunt" && !soul && !run.how;
      if (eye.hidden === show) eye.hidden = !show;
      if (show) {
        const word = p.safe ? "Safe here" : p.hidden ? (h.blind > 1 ? "It has lost you" : h.titan.swims ? "Hidden. Keep still or keep going" : "Hidden") : "It sees you", html = `${icon(p.safe ? "shield" : p.hidden ? "leaf" : "triangle-alert")}<b>${word}</b>`;
        const cls = `titan-eye${p.safe || p.hidden ? " calm" : ""}`;
        if (eye.className !== cls) eye.className = cls;
        if (eye.dataset.w !== word) { eye.dataset.w = word; eye.innerHTML = `${html}<span></span><i>${icon("arrow-up")}</i><em hidden></em><small><kbd>${esc(keyName(keymap.get("lookBack")[0] ?? ""))}</kbd> look back</small>`; }
        const m = `${Math.round(nearest / 5) * 5} m`, span = eye.querySelector("span")!;
        if (span.textContent !== m) span.textContent = m;
        // Where to run: a fire or a door, how far, and which way.
        const to = eye.querySelector("em")!, way = h.titan.swims || p.safe ? null : goal, kind = way?.kind ?? "";
        to.hidden = !way;
        if (way && to.dataset.kind !== kind) { to.dataset.kind = kind; to.innerHTML = `${icon(way.kind === "fire" ? "flame" : "house")}<b></b><i>${icon("arrow-up")}</i>`; }
        if (way) { const b = to.querySelector("b")!, off = `${Math.round(Math.hypot(way.x - o.me.x, way.z - o.me.z) / 5) * 5} m`; if (b.textContent !== off) b.textContent = off; }
      }
      return say;
    },
    /** After the camera is set: shakes it, turns the arrow to where it is, and carries you up when it has you. */
    camera(camera: THREE.PerspectiveCamera, dt: number, me: Spot) {
      if (soul && !soul.said) {
        const s = soul, u = clamp(s.t / DRAG, 0, 1), up = u * u * 34;
        const ease = clamp(s.t / 0.7, 0, 1), x = s.from.x + s.away.x, z = s.from.z + s.away.z;
        wisp.visible = true;
        lights.forEach((l, i) => { const v = clamp((s.t - i * 0.09) / DRAG, 0, 1), rise = v * v * 34; l.position.set(s.from.x + Math.sin(s.t * 2.2 - i * 0.5) * 1.6 * v, s.from.y + 1 + rise, s.from.z + Math.cos(s.t * 1.7 - i * 0.5) * v); l.scale.setScalar(i ? 1.3 - i * 0.1 : 2.4); });
        camera.position.set(lerp(camera.position.x, x, ease), Math.max(ground(x, z) + 1.5, s.from.y + up * 0.6 + 2), lerp(camera.position.z, z, ease));
        camera.lookAt(at.set(s.from.x, s.from.y + up + 1, s.from.z));
      } else wisp.visible = false;
      if (!hunt) return;
      if (shot) {
        // While it rises and can't touch you yet, one shot from low beside it: the sea, then it, then you, tiny, on the
        // shore behind. Take a step and you have your own eyes back.
        const s = shot, h = hunt, T = h.titan;
        hud.classList.toggle("titan-shot", s.t < SHOT);
        s.t += dt;
        if (s.t < SHOT && Math.hypot(me.x - s.me.x, me.z - s.me.z) > 1.5) s.t = SHOT;
        const u = clamp((s.t - SHOT) / 0.9, 0, 1), k = 1 - u * u * (3 - 2 * u);
        const d = Math.hypot(me.x - h.x, me.z - h.z) || 1, ax = (h.x - me.x) / d, az = (h.z - me.z) / d;
        // a swimmer is seen from the sea side, looking in; the ox from between you and it, looking up
        const off = T.swims ? Math.min(95, T.length * 0.9) : -T.tall * 1.25, wide = T.swims ? Math.min(60, T.length * 0.4) : T.tall * 0.42, creep = s.t * T.length * 0.006;
        const spot = (side: number) => ({ x: h.x + ax * (off - creep) - az * wide * side, z: h.z + az * (off - creep) + ax * wide * side });
        // the first place with no trees between it and the titan
        if (s.from === null) s.from = [1, -1, 0.6, -0.6, 0.2, -0.2].find((side) => { const c = spot(side); return [0, 0.1, 0.2, 0.3, 0.45].every((v) => !wooded(w, lerp(c.x, h.x, v), lerp(c.z, h.z, v))); }) ?? 1;
        const { x, z } = spot(s.from);
        const q0 = q.copy(camera.quaternion), y0 = Math.max(ground(x, z), 0) + (T.swims ? 2.2 : wooded(w, x, z) ? 26 : 1.6);
        const px = lerp(camera.position.x, x, k), py = lerp(camera.position.y, y0, k), pz = lerp(camera.position.z, z, k);
        camera.position.set(x, y0, z); camera.lookAt(at.set(h.x, T.swims ? T.tall * 0.55 : Math.max(0, ground(h.x, h.z)) + T.tall * 0.62, h.z));
        const q1 = camera.quaternion.clone(); camera.quaternion.copy(q0).slerp(q1, k); camera.position.set(px, py, pz);
        if (k <= 0) shot = null;
      }
      const amp = (hooks?.shake() ?? 1) * (0.1 * shakeAt(hunt, nearest) + 0.55 * kick * kick);
      camera.position.x += Math.sin(clock * 41) * amp; camera.position.y += Math.sin(clock * 53 + 1) * amp; camera.position.z += Math.sin(clock * 47 + 2) * amp;
      if (!eye.hidden) {
        const dir = camera.getWorldDirection(at), ahead = Math.atan2(dir.z, dir.x);
        for (const [sel, s] of [[":scope > i", hunt], ["em i", goal]] as const) { const arrow = s && eye.querySelector<HTMLElement>(sel); if (arrow) arrow.style.transform = `rotate(${(Math.atan2(s.z - me.z, s.x - me.x) - ahead).toFixed(2)}rad)`; }
      }
      void dt;
    },
    /** Somewhere to meet titan `id` from: dry open ground beside its water, or the open for the ox. Null with none. `region`: another region than its own. */
    stage(id: string, region = titanOf(id)?.region ?? 0): (Spot & { region: number }) | null {
      const t = titanOf(id);
      if (!t) return null;
      const pois = POIS.get(region) ?? [];
      let shoal: (Spot & { region: number }) | null = null;
      for (let z = 0; z < w.depth; z += 50) for (let x = 0; x < w.width; x += 50) {
        if (regionAt(x, z)?.n !== region) continue;
        const h = ground(x, z);
        if (h < 0.35 || h > (t.swims ? 0.9 : 12) || wooded(w, x, z) || pois.some((p) => Math.hypot(p.x - x, p.z - z) < 60)) continue;
        const up = riseAt(t, { x, z }, ground, 1);
        if (!up || Math.hypot(up.x - x, up.z - z) >= t.from + 60) continue;
        if (!t.swims || ground(up.x, up.z) < DEEP) return { x, z, region };
        shoal ??= { x, z, region };
      }
      return shoal;
    },
    state: () => ({ soul: soul && +soul.t.toFixed(1), titans: TITANS.map((t) => t.id), ponds: pond.count, felled: chase.felled, run: { m: Math.round(run.m), near: run.near, how: run.how }, goal: goal && { ...goal }, hunt: hunt && { id: hunt.titan.id, phase: hunt.phase, t: +hunt.t.toFixed(1), x: +hunt.x.toFixed(1), z: +hunt.z.toFixed(1), yaw: +hunt.yaw.toFixed(2), speed: +hunt.speed.toFixed(1), jaw: +hunt.jaw.toFixed(2), d: +nearest.toFixed(1), hidden: !!prey[0]?.hidden, safe: !!prey[0]?.safe, friends: prey.slice(1).map((p) => ({ id: p.id, safe: p.safe })), real: !!make } }),
    /** Skips ahead to phase `p` of the one that is up, for an agent's screenshot. */
    skipTo(p: Phase) { if (!hunt) return false; let s = 0; for (const [q2, len] of PHASES) { if (q2 === p) break; s += len; } hunt.t = s; return true; },
  };
}
