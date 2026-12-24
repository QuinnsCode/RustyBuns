// The animation studio: `bun run dev`, then /scripts/studio.html?id=hodag&clip=walk. One creature, every move it has
// (studio-clips.ts), played once through the real sim and the game's own Puppet, driven as main.ts drives it in a fight,
// with every bone kept for every frame. So you can scrub back and forth, slow down, look from any side and see the bones.
// What a scrub can't replay: effects, and the shader sway on loose cards.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";
import { num, obj, oneOf, rec, str } from "@rustybuns/util/guard";
import { KNEES, loadBeast, Puppet, RING, type Beast } from "../src/beasts.ts";
import { body, ROSTER } from "../src/roster.ts";
import { foeOf, newMatch, swingOf, type Fighter } from "../src/sim.ts";
import { CLIPS, place, play, type Clip } from "./studio-clips.ts";

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;
const url = new URL(location.href);
KNEES.on = url.searchParams.get("knees") !== "0";

/** One body over a clip: every node's place on every frame, and what its feet did. */
interface Track { nodes: THREE.Object3D[]; pose: Float32Array; feet: { name: string; down: boolean[]; slid: number[] }[]; hips: THREE.Vector3[] }
interface Take { clip: Clip; frames: number; me: Track; foe: Track; phase: ("wind" | "live" | "rest" | null)[]; state: string[]; move: string | null }

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
$("#stage").append(renderer.domElement);
const scene = new THREE.Scene(); scene.background = new THREE.Color(0xd8d2c2);
scene.add(new THREE.HemisphereLight(0xffffff, 0x77705c, 1.7));
const sun = new THREE.DirectionalLight(0xfff4dd, 2.2); sun.position.set(3, 8, 5); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); for (const [k, v] of [["left", -6], ["right", 6], ["top", 6], ["bottom", -6]] as const) sun.shadow.camera[k] = v;
scene.add(sun, sun.target);
const floor = new THREE.Mesh(new THREE.CircleGeometry(16, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xbdb59f, roughness: 1 })); floor.receiveShadow = true; scene.add(floor);
const grid = (step: number, color: number) => { const g = new THREE.GridHelper(32, 32 / step, color, color); g.position.y = 0.004; scene.add(g); };
grid(1, 0x8d8570); grid(0.25, 0xafa78f);

const camera = new THREE.PerspectiveCamera(28, 1, 0.05, 200);
const orbit = { yaw: 0, pitch: 0.08, dist: 6 }, aim = new THREE.Vector3();
const VIEWS = { Side: [0, 0.06], Front: [Math.PI / 2, 0.06], "Three-quarter": [0.75, 0.3], Behind: [-Math.PI / 2, 0.2], Top: [0, 1.5] } as const;

let beast: Beast | null = null, pair: [Puppet, Puppet] | null = null, take: Take | null = null;
let clip: Clip = CLIPS.find((c) => c.id === url.searchParams.get("clip")) ?? CLIPS[1]!;
let id = ROSTER.some((c) => c.id === url.searchParams.get("id")) ? url.searchParams.get("id")! : "hodag";
let at = 0, speed = 1, playing = true;
const show = { Bones: false, Body: true, Foe: true };

/** Bones drawn over the body: left legs blue, right legs red, the rest pale; a joint is a dot. */
let overlay: THREE.LineSegments | null = null, dots: THREE.Points | null = null;
const legColor = (b: Beast) => {
  const P = b.rig.parents, J = b.rig.joints, n = P.length, kids = Array.from({ length: n }, () => 0);
  const over = b.sheet.feet.map((f) => { const c: number[] = []; for (let j = f; j >= 0; j = P[j]!) c.push(j); return c; });
  for (const c of over) for (const j of c) kids[j]!++;
  const out = new Map<number, number>();
  over.forEach((c, i) => { for (const j of c) if (kids[j] === 1) out.set(j, J[b.sheet.feet[i]! * 3 + 2]! < 0 ? 0x2f7de0 : 0xe0452f); });
  return (j: number) => out.get(j) ?? 0xfff3c4;
};
function bones(b: Beast) {
  overlay?.removeFromParent(); dots?.removeFromParent();
  const n = b.rig.parents.length, of = legColor(b), line = new THREE.BufferGeometry(), dot = new THREE.BufferGeometry(), lc: number[] = [], dc: number[] = [], c = new THREE.Color();
  for (let j = 0; j < n; j++) { c.setHex(of(j)); dc.push(c.r, c.g, c.b); if (j) lc.push(c.r, c.g, c.b, c.r, c.g, c.b); }
  line.setAttribute("position", new THREE.BufferAttribute(new Float32Array((n - 1) * 6), 3)); line.setAttribute("color", new THREE.Float32BufferAttribute(lc, 3));
  dot.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); dot.setAttribute("color", new THREE.Float32BufferAttribute(dc, 3));
  overlay = new THREE.LineSegments(line, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true }));
  dots = new THREE.Points(dot, new THREE.PointsMaterial({ vertexColors: true, size: 7, sizeAttenuation: false, depthTest: false, transparent: true }));
  for (const o of [overlay, dots]) { o.renderOrder = 20; o.frustumCulled = false; scene.add(o); }
}
const bonesOf = (p: Puppet) => { const out: THREE.Bone[] = []; p.group.traverse((o) => { if (o instanceof THREE.SkinnedMesh && !out.length) out.push(...o.skeleton.bones); }); return out; };

const PER = 10;
function track(p: Puppet, b: Beast, frames: number): Track {
  const nodes: THREE.Object3D[] = []; p.group.traverse((o) => nodes.push(o));
  const mid = b.sheet.feet.reduce((a, f) => a + b.rig.joints[f * 3]!, 0) / (b.sheet.feet.length || 1);
  const feet = b.sheet.feet.map((f) => ({ name: `${b.sheet.feet.length > 2 ? (b.rig.joints[f * 3]! > mid ? "Front " : "Hind ") : ""}${b.rig.joints[f * 3 + 2]! < 0 ? "left" : "right"}`, down: [], slid: [] }));
  return { nodes, pose: new Float32Array(nodes.length * PER * frames), feet, hips: [] };
}
const was = new WeakMap<Track, THREE.Vector3[]>();
function keep(t: Track, p: Puppet, b: Beast, i: number) {
  t.nodes.forEach((o, n) => { const k = (i * t.nodes.length + n) * PER; o.position.toArray(t.pose, k); o.quaternion.toArray(t.pose, k + 3); o.scale.toArray(t.pose, k + 7); });
  p.group.updateMatrixWorld(true);
  const bs = bonesOf(p), now = b.sheet.feet.map((f) => bs[f]!.getWorldPosition(new THREE.Vector3())), last = was.get(t), stood = p.feetDown();
  // a foot is down while it isn't mid-step and its joint is within 4% of the body's height of where it stands at rest
  now.forEach((v, k) => { const rest = Math.max(0, b.rig.joints[b.sheet.feet[k]! * 3 + 1]!) * (p.tall / b.sheet.height); const down = stood[k]! && v.y < rest + 0.04 * p.tall; const foot = t.feet[k]!; foot.down.push(down); foot.slid.push(down && last && foot.down[i - 1] ? Math.hypot(v.x - last[k]!.x, v.z - last[k]!.z) : 0); });
  was.set(t, now); t.hips.push(bs[0]!.getWorldPosition(new THREE.Vector3()));
}
function pose(t: Track, i: number) { t.nodes.forEach((o, n) => { const k = (i * t.nodes.length + n) * PER; o.position.fromArray(t.pose, k); o.quaternion.fromArray(t.pose, k + 3); o.scale.fromArray(t.pose, k + 7); }); }

const phaseOf = (f: Fighter) => { if (f.state !== "attack" || !f.act) return null; const fr = swingOf(f); return f.t < fr.startup ? "wind" : f.t < fr.startup + fr.active ? "live" : "rest"; };

/** Plays the clip once, start to end, and keeps it. */
function record(b: Beast, c: Clip): Take {
  for (const p of pair ?? []) { p.group.removeFromParent(); p.dispose(); }
  const who = ROSTER.find((x) => x.id === id)!, m = newMatch(who, who);
  place(m, c);
  const made = m.f.map(() => new Puppet(b, body(who), who.archetype, who.fields)), two: [Puppet, Puppet] = [made[0]!, made[1]!]; pair = two;
  for (const p of two) { p.footing = url.searchParams.has("loose") ? null : RING; if (c.draft?.legs) p.legs = { ...p.legs, ...c.draft.legs }; if (c.draft?.blows) p.blows = { ...p.blows, ...c.draft.blows }; scene.add(p.group); }
  const out: Take = { clip: c, frames: c.length, me: track(two[0], b, c.length), foe: track(two[1], b, c.length), phase: [], state: [], move: null };
  const lead = c.lead ?? 0;
  // main.ts's draw(): each body squares up as the gap opens, and looks at its foe
  const draw = () => two.forEach((p, i) => {
    const f = m.f[i]!, foe = m.f[foeOf(m, i)]!;
    p.square = clamp((Math.hypot(foe.pos.x - f.pos.x, foe.pos.z - f.pos.z) - f.b.radius - foe.b.radius - 0.8) / 1.2, 0, 1);
    p.update(f, 1 / 60, m.tick, foe.pos, foe.b.radius);
  });
  for (let t = -lead; t < c.length; t++) {
    play(m, c, t); draw();
    if (t < 0) continue;
    keep(out.me, two[0], b, t); keep(out.foe, two[1], b, t);
    out.phase.push(phaseOf(m.f[0])); out.state.push(m.f[0].onGround || m.f[0].state !== "free" ? m.f[0].state : m.f[0].flying ? "flying" : "in the air");
    out.move ??= m.f[0].act?.move.name ?? null;
  }
  return out;
}

/** The numbers beside the picture: what an eye calls "skating", "popping" and "a foot that never stands". */
function measure(t: Take, b: Beast) {
  const tall = pair![0].tall, H = t.me.hips;
  const went = H.slice(1).reduce((a, v, i) => a + Math.hypot(v.x - H[i]!.x, v.z - H[i]!.z), 0);
  const slid = t.me.feet.reduce((a, f) => a + f.slid.reduce((x, y) => x + y, 0), 0) / (t.me.feet.length || 1);
  const jolts = H.slice(2).map((v, i) => v.clone().sub(H[i + 1]!).sub(H[i + 1]!.clone().sub(H[i]!)).length() * 3600 / tall).sort((x, y) => x - y);
  const down = t.me.feet.map((f) => f.down.filter(Boolean).length / t.frames);
  return { went, slid, slide: went > 0.2 * tall ? slid / went : null, jolt: jolts[Math.floor(jolts.length * 0.99)] ?? 0, down };
}

const Calls = rec(obj({ call: oneOf(["keep", "change", ""] as const), note: str(4000), at: num(0, 1e14) }), 4000);
const KEY = "mm-studio-calls";
const calls = (() => { try { return Calls(JSON.parse(localStorage.getItem(KEY) ?? "{}")); } catch { return {}; } })();
const slot = () => `${id}/${clip.id}`;
function mark(change: { call?: "keep" | "change" | ""; note?: string }) { calls[slot()] = { ...(calls[slot()] ?? { call: "", note: "" }), ...change, at: Date.now() }; localStorage.setItem(KEY, JSON.stringify(calls)); side(); }

const shown = () => CLIPS.filter((c) => (!c.draft || c.draft.id === id) && (!c.only || c.only(newMatch(ROSTER.find((x) => x.id === id)!, ROSTER[0]!).f[0])));
function side() {
  const list = $("#list"); list.replaceChildren();
  let group = "";
  for (const c of shown()) {
    if (c.group !== group) { group = c.group; const h = document.createElement("h2"); h.textContent = group; list.append(h); }
    const b = document.createElement("button"), call = calls[`${id}/${c.id}`]?.call;
    b.setAttribute("aria-pressed", String(c === clip)); b.dataset.clip = c.id;
    b.append(c.name); if (call) { const s = document.createElement("span"); s.textContent = call; b.append(s); }
    list.append(b);
  }
  const mine = calls[slot()];
  for (const b of document.querySelectorAll<HTMLElement>("[data-call]")) b.setAttribute("aria-pressed", String(mine?.call === b.dataset.call));
  const note = $<HTMLTextAreaElement>("#note"); if (document.activeElement !== note) note.value = mine?.note ?? "";
  $("#tally").textContent = `${shown().filter((c) => calls[`${id}/${c.id}`]?.call).length} of ${shown().length} looked at`;
}
function reads() {
  const ul = $("#read"); ul.replaceChildren();
  if (!take || !beast) return;
  const n = measure(take, beast);
  const row = (k: string, v: string, bad = false) => { const li = document.createElement("li"), b = document.createElement("b"); b.textContent = v; if (bad) b.className = "bad"; li.append(k, b); ul.append(li); };
  row("Body moves", `${n.went.toFixed(2)} m`);
  row("Feet slide", n.slide === null ? `${(n.slid * 100).toFixed(0)} cm` : `${(n.slide * 100).toFixed(0)}% of that`, n.slide !== null && n.slide > 0.08);
  row("Hardest jolt", n.jolt.toFixed(0), n.jolt > 800);
  take.me.feet.forEach((f, i) => row(`${f.name} down`, `${(n.down[i]! * 100).toFixed(0)}%`));
  row("Bones", String(beast.rig.parents.length));
}
function feet() {
  const c = $<HTMLCanvasElement>("#feet"), r = devicePixelRatio, w = c.clientWidth, h = c.clientHeight;
  c.width = w * r; c.height = h * r;
  const g = c.getContext("2d")!; g.scale(r, r);
  if (!take || !pair || !beast) return;
  const x0 = 84, dx = (w - x0) / take.frames, tall = pair[0].tall, rows = take.me.feet.length;
  const hue = { wind: "#e8d27a", live: "#ff5a3c", rest: "#7f8a94" };
  take.phase.forEach((p, i) => { if (p) { g.fillStyle = hue[p]; g.fillRect(x0 + i * dx, 0, dx + 0.5, 8); } });
  const line = Math.min(15, (h - 12) / Math.max(1, rows));
  g.font = "12px system-ui"; g.textBaseline = "middle";
  take.me.feet.forEach((f, k) => {
    const y = 12 + k * line; g.fillStyle = "#b9b3a2"; g.fillText(f.name, 0, y + line / 2);
    f.down.forEach((d, i) => { if (!d) return; g.fillStyle = f.slid[i]! > 0.004 * tall ? "#ff5a3c" : "#9fd08f"; g.fillRect(x0 + i * dx, y + 2, dx + 0.5, line - 4); });
  });
  g.fillStyle = "#fff"; g.fillRect(x0 + at * dx, 0, 2, h);
}

function choose(c: Clip) {
  clip = c; at = 0; url.searchParams.set("id", id); url.searchParams.set("clip", c.id); history.replaceState(null, "", url);
  if (beast) take = record(beast, c);
  $<HTMLInputElement>("#scrub").max = String(c.length - 1);
  side(); reads(); resize();
}
async function creature(next: string) {
  id = next; $<HTMLSelectElement>("#who").value = id;
  const b = await loadBeast(id);
  if (!b || id !== next) return;
  beast = b; bones(b);
  orbit.dist = Math.max(b.sheet.height, b.sheet.extent) * (body(ROSTER.find((x) => x.id === id)!).height / b.sheet.height) * 3.1;
  choose(shown().includes(clip) ? clip : shown()[0]!);
}

const tmp = new THREE.Vector3();
function frame(i: number) {
  if (!take || !pair || !beast) return;
  const k = Math.min(take.frames - 1, Math.max(0, Math.floor(i)));
  pose(take.me, k); pose(take.foe, k);
  pair[0].group.visible = true; pair[1].group.visible = show.Foe;
  for (const o of pair[0].group.children) o.visible = true;
  pair[0].group.updateMatrixWorld(true);
  pair[0].group.traverse((o) => { if (o instanceof THREE.SkinnedMesh) { o.visible = show.Body; } });
  if (overlay && dots) {
    overlay.visible = dots.visible = show.Bones;
    const bs = bonesOf(pair[0]), P = beast.rig.parents, l = overlay.geometry.getAttribute("position"), d = dots.geometry.getAttribute("position");
    const w = bs.map((b) => b.getWorldPosition(new THREE.Vector3()));
    w.forEach((v, j) => { d.setXYZ(j, v.x, v.y, v.z); if (j) { const p = w[P[j]!]!; l.setXYZ(j * 2 - 2, p.x, p.y, p.z); l.setXYZ(j * 2 - 1, v.x, v.y, v.z); } });
    l.needsUpdate = d.needsUpdate = true;
  }
  // the camera follows the body along the floor and stays level, so a bob or a leap shows as one
  const hip = pair[0].group.position, tall = pair[0].tall;
  aim.set(hip.x, clip.group === "At the ledge" ? -0.2 : clip.id === "fly" ? hip.y + tall * 0.5 : clip.group === "In the air" ? tall * 1.1 : tall * 0.55, hip.z);
  const c = Math.cos(orbit.pitch);
  camera.position.set(aim.x + Math.sin(orbit.yaw) * c * orbit.dist, aim.y + Math.sin(orbit.pitch) * orbit.dist, aim.z + Math.cos(orbit.yaw) * c * orbit.dist);
  camera.lookAt(aim);
  sun.position.copy(tmp.set(3, 8, 5).add(aim)); sun.target.position.copy(aim);
  renderer.render(scene, camera);
  $<HTMLInputElement>("#scrub").value = String(k);
  $("#frame").textContent = `Frame ${k + 1} of ${take.frames}, ${take.state[k]}${take.move && take.phase[k] ? `, ${take.move}` : ""}`;
  feet();
}
function resize() { const s = $("#stage"), w = s.clientWidth, h = s.clientHeight; renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(resize).observe($("#stage"));

const pressed = () => {
  $("#play").textContent = playing ? "Pause" : "Play";
  for (const b of document.querySelectorAll<HTMLElement>("[data-speed]")) b.setAttribute("aria-pressed", String(Number(b.dataset.speed) === speed));
  for (const b of document.querySelectorAll<HTMLElement>("[data-show]")) b.setAttribute("aria-pressed", String(show[b.dataset.show as keyof typeof show]));
};
const nudge = (n: number) => { playing = false; const L = take?.frames ?? 1; at = (Math.floor(at) + n + L) % L; pressed(); };
const add = (where: string, text: string, key: string, value: string) => { const b = document.createElement("button"); b.textContent = text; b.dataset[key] = value; $(where).append(b); };
for (const s of [1, 0.5, 0.25, 0.1]) add("#speeds", `${s}x`, "speed", String(s));
for (const v of Object.keys(VIEWS)) add("#views", v, "view", v);
for (const s of Object.keys(show)) add("#shows", s, "show", s);
for (const c of ROSTER) { const o = document.createElement("option"); o.value = c.id; o.textContent = c.name; $("#who").append(o); }

const isView = (v: string | undefined): v is keyof typeof VIEWS => !!v && v in VIEWS;
const isShow = (v: string | undefined): v is keyof typeof show => !!v && v in show;
document.addEventListener("click", (e) => {
  const b = e.target instanceof Element ? e.target.closest<HTMLElement>("button") : null;
  if (!b) return;
  const d = b.dataset, c = CLIPS.find((x) => x.id === d.clip);
  if (c) { choose(c); playing = true; }
  else if (b.id === "play") playing = !playing;
  else if (b.id === "back") nudge(-1);
  else if (b.id === "on") nudge(1);
  else if (d.speed) speed = Number(d.speed);
  else if (isView(d.view)) [orbit.yaw, orbit.pitch] = VIEWS[d.view];
  else if (isShow(d.show)) show[d.show] = !show[d.show];
  else if (d.call === "keep" || d.call === "change") mark({ call: calls[slot()]?.call === d.call ? "" : d.call });
  pressed();
});
$("#who").addEventListener("change", (e) => { if (e.target instanceof HTMLSelectElement) void creature(e.target.value); });
$("#scrub").addEventListener("input", (e) => { if (e.target instanceof HTMLInputElement) { playing = false; at = Number(e.target.value); pressed(); } });
$("#note").addEventListener("input", (e) => { if (e.target instanceof HTMLTextAreaElement) mark({ note: e.target.value }); });
window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
  if (e.key === " ") { e.preventDefault(); if (e.target instanceof HTMLElement) e.target.blur(); playing = !playing; pressed(); }
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); nudge(e.key === "ArrowLeft" ? -1 : 1); }
});
const view = renderer.domElement;
view.addEventListener("pointerdown", (e) => view.setPointerCapture(e.pointerId));
view.addEventListener("pointermove", (e) => { if (!view.hasPointerCapture(e.pointerId)) return; orbit.yaw -= e.movementX * 0.008; orbit.pitch = clamp(orbit.pitch + e.movementY * 0.008, -0.1, 1.55); });
view.addEventListener("wheel", (e) => { e.preventDefault(); orbit.dist = clamp(orbit.dist * Math.exp(e.deltaY * 0.001), 1, 40); }, { passive: false });

let then = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.1, (now - then) / 1000); then = now;
  if (take && playing) at = (at + dt * 60 * speed) % take.frames;
  frame(at);
});

/** For an agent at the page: every move's numbers, a strip of frames, and what the owner said. */
const studio = {
  calls: () => calls,
  numbers: () => { if (!beast) return []; const b = beast, back = clip, out = shown().map((c) => { take = record(b, c); const n = measure(take, b); return { id: c.id, move: take.move, states: [...new Set(take.state)], went: +n.went.toFixed(2), slid: +n.slid.toFixed(2), slide: n.slide === null ? null : +n.slide.toFixed(2), jolt: Math.round(n.jolt), down: n.down.map((d) => +d.toFixed(2)) }; }); choose(back); return out; },
  strip: (n = 8, w = 300, h = 220, from = 0, to = take!.frames - 1) => {
    const out = document.createElement("canvas"); out.width = w * Math.min(n, 4); out.height = h * Math.ceil(n / 4);
    const g = out.getContext("2d")!; playing = false; pressed();
    for (let k = 0; k < n; k++) { const i = Math.round(from + (k * (to - from)) / (n - 1)); frame(i); const c = renderer.domElement, s = Math.min(c.width / w, c.height / h), sw = w * s, sh = h * s; g.drawImage(c, (c.width - sw) / 2, (c.height - sh) / 2, sw, sh, (k % 4) * w, Math.floor(k / 4) * h, w, h); g.fillStyle = "#222"; g.font = "13px sans-serif"; g.fillText(String(i), (k % 4) * w + 6, Math.floor(k / 4) * h + 16); }
    return out.toDataURL("image/jpeg", 0.85);
  },
  show: (what: Partial<typeof show>) => { Object.assign(show, what); pressed(); },
  view: (v: string) => { if (isView(v)) [orbit.yaw, orbit.pitch] = VIEWS[v]; },
  clip: (c: string) => { const x = CLIPS.find((y) => y.id === c); if (x) choose(x); return !!x; },
  ready: () => !!take,
};
declare global { interface Window { studio: typeof studio } }
window.studio = studio;
pressed(); side(); void creature(id);
