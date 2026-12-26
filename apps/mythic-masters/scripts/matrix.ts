// The fight wall: `bun run dev`, then /scripts/matrix.html. Every creature doing one move, or one creature doing every move,
// all looping at once, played by the real sim and Puppet (studio-take.ts). Click a tile to flag it as bad and say why.
// Flags are kept in .cache/motion-flags.json by the dev server (dev-beasts.ts), so an agent can read what to fix.
// `?move=heavy` or `?beast=hodag`, `?legs=old` for the motion before #8288. No effects, camera work or hit pause here.
// One canvas behind the page draws every tile on screen; a tile off screen gives its two bodies back.
import * as THREE from "three";
import { KEPT, KNEES, loadBeast } from "../src/beasts.ts";
import { Flags } from "../src/flags.ts";
import { STARTERS } from "../src/journey.ts";
import { body, ROSTER } from "../src/roster.ts";
import { newMatch } from "../src/sim.ts";
import { CLIPS, type Clip } from "./studio-clips.ts";
import { pose, recording, type Take } from "./studio-take.ts";

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const url = new URL(location.href), old = url.searchParams.get("legs") === "old";
KNEES.on = !old; KEPT.most = 48;
const clips = CLIPS.filter((c) => !c.draft);
/** The starters first: they are what a new player sees. */
const beasts = [...ROSTER].sort((a, b) => rank(a.id) - rank(b.id) || a.name.localeCompare(b.name));
function rank(id: string) { const i = STARTERS.findIndex((s) => s === id); return i < 0 ? STARTERS.length : i; }

interface Tile { key: string; id: string; clip: Clip; el: HTMLElement; pic: HTMLElement; take: Take | null; at: number; seen: boolean; busy: boolean; failed: boolean }
let tiles: Tile[] = [], speed = 1, only = false, flags: Flags = {};
const orbit = { yaw: 0, pitch: 0.1 }, VIEWS = { Side: [0, 0.1], Front: [Math.PI / 2, 0.1], Corner: [0.75, 0.3] } as const;

const renderer = new THREE.WebGLRenderer({ canvas: $<HTMLCanvasElement>("#view"), antialias: true, alpha: true });
renderer.setScissorTest(true);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xd8d2c2);
scene.add(new THREE.HemisphereLight(0xffffff, 0x77705c, 1.7));
const sun = new THREE.DirectionalLight(0xfff4dd, 2.2); sun.position.set(3, 8, 5); scene.add(sun);
scene.add(new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xbdb59f, roughness: 1 })));
const grid = new THREE.GridHelper(64, 64, 0x8d8570, 0x8d8570); grid.position.y = 0.004; scene.add(grid);
const camera = new THREE.PerspectiveCamera(28, 4 / 3, 0.05, 200);

const drop = (t: Tile) => { for (const p of t.take?.pair ?? []) { p.group.removeFromParent(); p.dispose(); } t.take = null; };
const watch = new IntersectionObserver((es) => { for (const e of es) { const t = tiles.find((x) => x.el === e.target); if (!t) continue; t.seen = e.isIntersecting; if (!t.seen) drop(t); } }, { rootMargin: "200px" });

/** One body at a time, so the page stays live while a wall fills. */
let filling = false;
async function fill() {
  if (filling) return;
  filling = true;
  for (let t; (t = tiles.find((x) => x.seen && !x.take && !x.failed)); ) {
    t.busy = true;
    const b = await loadBeast(t.id).catch(() => null);
    t.busy = false;
    if (!b) { t.failed = true; t.el.querySelector(".name span")!.textContent = "no model"; continue; }
    if (!t.seen || !tiles.includes(t)) continue;
    const g = recording(b, t.id, t.clip, old);
    let take: Take | null = null, from = performance.now();
    for (;;) {
      const r = g.next();
      if (r.done) { take = r.value; break; }
      if (performance.now() - from < 7) continue;
      await new Promise(requestAnimationFrame); from = performance.now();
      if (!t.seen || !tiles.includes(t)) { for (const p of r.value) p.dispose(); break; }
    }
    if (!take) continue;
    // the other body is a pale ghost: the eye goes to the one being judged
    for (const m of take.pair[1].materials) { m.transparent = true; m.opacity = 0.25; m.depthWrite = false; }
    // its shaders are made while the other tiles play on: a first draw that has to wait for them stops the page for a second
    for (const p of take.pair) await renderer.compileAsync(p.group, camera, scene);
    if (!t.seen || !tiles.includes(t)) { for (const p of take.pair) p.dispose(); continue; }
    for (const p of take.pair) { p.group.visible = false; scene.add(p.group); }
    t.take = take;
    await new Promise(requestAnimationFrame);
  }
  filling = false;
}

function flagged(t: Tile) {
  const f = flags[t.key];
  t.el.classList.toggle("bad", !!f); t.pic.setAttribute("aria-pressed", String(!!f));
  const why = t.el.querySelector<HTMLInputElement>(".why")!; if (document.activeElement !== why) why.value = f?.why ?? "";
}
const count = () => { const n = Object.keys(flags).length; $("#tally").textContent = `${n} flagged in all, ${tiles.filter((t) => flags[t.key]).length} of ${tiles.length} here`; };
let later = 0;
function save() {
  count(); clearTimeout(later);
  later = window.setTimeout(async () => {
    const ok = await fetch("/__motion/flags", { method: "PUT", body: JSON.stringify(flags) }).then((r) => r.ok, () => false);
    if (!ok) $("#tally").textContent = "Not saved: is the dev server running?";
  }, 300);
}

function build() {
  for (const t of tiles) { watch.unobserve(t.el); drop(t); }
  const beast = url.searchParams.get("beast"), move = clips.find((c) => c.id === url.searchParams.get("move")) ?? clips.find((c) => c.id === "heavy")!;
  const can = (id: string, c: Clip) => !c.only || c.only(newMatch(ROSTER.find((x) => x.id === id)!, ROSTER[0]!).f[0]);
  const pairs = only ? Object.keys(flags).flatMap((k) => { const [id, c] = k.split("/"), clip = clips.find((x) => x.id === c); return id && clip && ROSTER.some((r) => r.id === id) ? [{ id, clip }] : []; })
    : beast ? clips.filter((c) => can(beast, c)).map((clip) => ({ id: beast, clip })) : beasts.filter((b) => can(b.id, move)).map((b) => ({ id: b.id, clip: move }));
  tiles = pairs.map(({ id, clip }) => {
    const el = document.createElement("article"), pic = document.createElement("button"), name = document.createElement("div"), stamp = document.createElement("div"), why = document.createElement("input");
    const who = ROSTER.find((c) => c.id === id)!, key = `${id}/${clip.id}`, phase = document.createElement("span");
    el.className = "tile"; pic.className = "pic"; pic.ariaLabel = `Flag ${who.name}, ${clip.name}`; name.className = "name"; stamp.className = "stamp"; stamp.textContent = "Bad"; why.className = "why"; why.placeholder = "What is wrong?"; why.maxLength = 400; why.ariaLabel = `What is wrong with ${who.name}, ${clip.name}`;
    name.append(beast && !only ? clip.name : only ? `${who.name}: ${clip.name}` : who.name, phase); el.append(pic, name, stamp, why);
    const t: Tile = { key, id, clip, el, pic, take: null, at: 0, seen: false, busy: false, failed: false };
    pic.onclick = () => { if (flags[key]) delete flags[key]; else flags[key] = { why: "", legs: old ? "old" : "new", at: Date.now() }; flagged(t); save(); };
    why.oninput = () => { const f = flags[key]; if (f) { f.why = why.value; save(); } };
    flagged(t); return t;
  });
  $("#wall").replaceChildren(...tiles.map((t) => t.el));
  for (const t of tiles) watch.observe(t.el);
  const pick = $<HTMLSelectElement>("#pick");
  pick.replaceChildren(...(beast ? beasts.map((b) => new Option(b.name, b.id)) : clips.map((c) => new Option(`${c.group}: ${c.name}`, c.id)))); pick.value = beast ?? move.id; pick.disabled = only;
  const press = (q: string, on: (d: DOMStringMap) => boolean) => { for (const b of document.querySelectorAll<HTMLElement>(q)) b.setAttribute("aria-pressed", String(on(b.dataset))); };
  press("[data-by]", (d) => (d.by === "beast") === !!beast); press("[data-legs]", (d) => (d.legs === "old") === old);
  press("[data-speed]", (d) => Number(d.speed) === speed); press("[data-view]", (d) => isView(d.view) && VIEWS[d.view][0] === orbit.yaw); $("#only").setAttribute("aria-pressed", String(only));
  count();
}
const isView = (v: string | undefined): v is keyof typeof VIEWS => !!v && v in VIEWS;
const go = (k: "beast" | "move", v: string) => { url.searchParams.delete("beast"); url.searchParams.delete("move"); url.searchParams.set(k, v); history.replaceState(null, "", url); build(); scrollTo(0, 0); };
const add = (where: string, text: string, key: string, value: string) => { const b = document.createElement("button"); b.textContent = text; b.dataset[key] = value; $(where).append(b); };
for (const s of [1, 0.5, 0.25]) add("#speeds", `${s}x`, "speed", String(s));
for (const v of Object.keys(VIEWS)) add("#views", v, "view", v);
$("#pick").addEventListener("change", (e) => { if (e.target instanceof HTMLSelectElement) go(url.searchParams.has("beast") ? "beast" : "move", e.target.value); });
$("header").addEventListener("click", (e) => {
  const b = e.target instanceof Element ? e.target.closest("button") : null, d = b?.dataset;
  if (!b || !d) return;
  if (d.by) { only = false; go(d.by === "beast" ? "beast" : "move", d.by === "beast" ? "hodag" : "heavy"); }
  else if (d.legs) { url.searchParams.set("legs", d.legs); location.href = url.href; }
  else if (b.id === "only") { only = !only; build(); }
  else {
    if (d.speed) speed = Number(d.speed); else if (isView(d.view)) [orbit.yaw, orbit.pitch] = VIEWS[d.view];
    for (const x of document.querySelectorAll<HTMLElement>(d.speed ? "[data-speed]" : "[data-view]")) x.setAttribute("aria-pressed", String(x === b));
  }
});

const aim = new THREE.Vector3(), INK = { wind: "wind-up", live: "hit", rest: "recover" };
let then = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - then) / 1000); then = now;
  void fill();
  const w = innerWidth, h = innerHeight, r = Math.min(1.5, devicePixelRatio);
  if (renderer.domElement.width !== Math.floor(w * r) || renderer.domElement.height !== Math.floor(h * r)) { renderer.setPixelRatio(r); renderer.setSize(w, h, false); }
  renderer.setScissor(0, 0, w, h); renderer.setViewport(0, 0, w, h); renderer.setClearColor(0, 0); renderer.clear();
  for (const t of tiles) {
    if (!t.take) continue;
    const box = t.pic.getBoundingClientRect(), k = t.take, me = k.pair[0];
    if (box.bottom < 0 || box.top > h) continue;
    t.at = (t.at + dt * 60 * speed) % k.frames;
    const i = Math.floor(t.at);
    pose(k.me, i); pose(k.foe, i);
    const ph = k.phase[i], tag = t.el.querySelector(".name span")!, word = ph ? INK[ph] : ""; if (tag.textContent !== word) tag.textContent = word;
    const hip = me.group.position, tall = me.tall, dist = Math.max(tall, body(ROSTER.find((c) => c.id === t.id)!).radius * 2.2) * 4.2;
    aim.set(hip.x, t.clip.group === "In the air" || hip.y > tall ? hip.y + tall * 0.5 : t.clip.group === "At the ledge" ? -0.2 : tall * 0.55, hip.z);
    const c = Math.cos(orbit.pitch); camera.position.set(aim.x + Math.sin(orbit.yaw) * c * dist, aim.y + Math.sin(orbit.pitch) * dist, aim.z + Math.cos(orbit.yaw) * c * dist); camera.lookAt(aim);
    for (const p of k.pair) p.group.visible = true;
    renderer.setViewport(box.left, h - box.bottom, box.width, box.height); renderer.setScissor(box.left, h - box.bottom, box.width, box.height);
    renderer.render(scene, camera);
    for (const p of k.pair) p.group.visible = false;
  }
});

flags = await fetch("/__motion/flags").then((r) => r.json()).then(Flags).catch(() => ({}));
build();
/** For an agent at the page: what's drawn, and what the owner flagged. */
const wall = { state: () => ({ tiles: tiles.length, seen: tiles.filter((t) => t.seen).length, drawn: tiles.filter((t) => t.take).length, failed: tiles.filter((t) => t.failed).map((t) => t.id), calls: renderer.info.render.calls }), flags: () => flags };
declare global { interface Window { wall: typeof wall } }
window.wall = wall;
