// `@world/kit`: what a world imports so it doesn't have to write the same three.js every time. The source is a string:
// world.ts puts it in the frame's import map as a data: URL, so it runs sealed like the world's own code. One call
// each for the scene and camera, ground, sky, weather, water, trees, cactus, rocks, lights, and where a visitor is
// walking (the page's `{ agentworld: true, player }` message). A world never draws the player.
// The building blocks (box, voxels, sprite, building, streets, path, sign, creature, near, block) are one call each,
// as are the placed parts (tower to ferris, palms to mushrooms), so a world an AI imagines is about 30 lines. Each is
// ordinary meshes in the kit's scene, sized by SIZE (never a fixed plot size), so whatever hands the scene's shapes on carries them too. Things drawn as text (voxels, sprites,
// a sign's letters) are cubes, one mesh a colour. `block` keeps a 32 by 32 grid of where nobody can stand, which goes to
// the page with the land (`solid`, row by row from the north-west, "1" for a wall); buildings and tall boxes mark their own.

import { DAY, PLOT } from "./land.ts";
import { answer, card, carried, heights, newGo, score, shut, sing, step, talking, talkKey } from "./play.ts";

export const KIT = `
import * as THREE from "https://esm.sh/three@0.170.0";
export { THREE };

/** The plot is SIZE units square, centred on 0: x west to east, z north to south, y up. */
export const SIZE = ${PLOT};
// Hills come down to level at the property line, so one plot's ground meets the next with no step.
const flatten = (x, z) => Math.max(0, Math.min(1, (SIZE / 2 - Math.max(Math.abs(x), Math.abs(z))) / 24));
const frames = [];
// Run once, before the first frame: what has to see the world as its code left it.
const later = [];
let made = null, height = () => 0, wet = () => false, seed = 7, sun, fill, falling = null;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const between = (a, b) => a + rnd() * (b - a);
const mat = (color, more) => new THREE.MeshStandardMaterial({ color, flatShading: true, ...more });

/** The scene, a 2.5D camera (from above at an angle), the renderer, resizing and the loop. orbit: radians a second. */
export function world({ orbit = 0, distance = 280, angle = 38 } = {}) {
  if (made) return made;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 1, 1800);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  document.body.style.cssText += ";margin:0;overflow:hidden";
  // Over the window whatever index.html already holds, and first, so its own fixed signs and buttons stay on top.
  renderer.domElement.style.cssText = "position:fixed;left:0;top:0;display:block";
  document.body.prepend(renderer.domElement);
  fill = new THREE.HemisphereLight("#dfe8ff", "#404030", 1.2);
  sun = new THREE.DirectionalLight("#fff4e0", 1.6);
  sun.position.set(80, 140, 50);
  scene.add(fill, sun);
  made = { THREE, scene, camera, renderer };
  let w = 0, h = 0, last = 0;
  const cam = steer(orbit, (angle * Math.PI) / 180);
  const loop = (ms) => {
    // The frame can be 0 wide on its first tick, so the size is read every frame.
    if (innerWidth !== w || innerHeight !== h) {
      w = innerWidth; h = innerHeight;
      renderer.setSize(w, h);
      camera.aspect = w / h || 1;
      // A tall screen zooms out, so the plot stays in view.
      camera.zoom = Math.min(1, Math.max(0.4, camera.aspect * 0.8));
      camera.updateProjectionMatrix();
    }
    const t = ms / 1000, dt = Math.min(0.05, Math.max(0, t - last));
    last = t;
    const v = cam(dt), a = v.yaw, up = v.up;
    camera.position.set(v.x + Math.sin(a) * Math.cos(up) * distance, v.y + Math.sin(up) * distance, v.z + Math.cos(a) * Math.cos(up) * distance);
    camera.lookAt(v.x, v.y, v.z);
    for (const f of later.splice(0)) f();
    for (const f of frames) f(t, dt);
    playing(t, dt);
    humming();
    renderer.render(scene, camera);
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  return made;
}

// The visitor's camera controls (#6912), over the world's bottom right: a trackball to turn and tip the view, arrows
// round it that slide it (up is away from you), up and down, slower and faster, and back to the start. Keys: arrows,
// Page Up and Down, - and +, R. The pan starts at half the world's orbit; the speeds are 0, half, the start, double
// and four times. A world with no orbit starts still, its steps from 0.05 a second. Only the frame's canvas is ever
// pictured (camera.ts), so a shared picture never shows them. The page drives them with
// { agentworld: true, camera: "north" | "south" | "east" | "west" | "up" | "down" | "slower" | "faster" | "reset" |
// { key } | { drag: [dx, dy] } }, and each answer is { kind: "camera", camera: where the view is }.
const ICONS = {
  north: ["m18 15-6-6-6 6"], south: ["m6 9 6 6 6-6"], west: ["m15 18-6-6 6-6"], east: ["m9 18 6-6-6-6"],
  up: ["m17 11-5-5-5 5", "m17 18-5-5-5 5"], down: ["m7 6 5 5 5-5", "m7 13 5 5 5-5"],
  reset: ["M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8", "M3 3v5h5"],
  slower: ["m12 10 2 4v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3a8 8 0 1 0-16 0v3a1 1 0 0 0 1 1h2a1 1 0 0 0 1-1v-3l2-4h4Z", "M4.82 7.9 8 10", "M15.18 7.9 12 10", "M16.93 10H20a2 2 0 0 1 0 4H2"],
  faster: ["M13 16a3 3 0 0 1 2.24 5", "M18 12h.01", "M18 21h-8a4 4 0 0 1-4-4 7 7 0 0 1 7-7h.2L9.6 6.4a1 1 0 1 1 2.8-2.8L15.8 7h.2c3.3 0 6 2.7 6 6v1a2 2 0 0 1-2 2h-1a3 3 0 0 0-3 3", "M20 8.54V4a2 2 0 1 0-4 0v3", "M7.612 12.524a3 3 0 1 0-1.6 4.3"],
};
const NAMES = { north: "Move north", south: "Move south", west: "Move west", east: "Move east", up: "Move up", down: "Move down", reset: "Reset the view", slower: "Slower", faster: "Faster" };
const KEYS = { ArrowUp: "north", ArrowDown: "south", ArrowLeft: "west", ArrowRight: "east", PageUp: "up", PageDown: "down", "-": "slower", "_": "slower", "=": "faster", "+": "faster", r: "reset", R: "reset" };
const CONTROLS_CSS = [
  ":host{all:initial;position:fixed;right:12px;bottom:64px;z-index:2147483000;font:12px system-ui,sans-serif;-webkit-user-select:none;user-select:none}",
  ".pad{display:grid;grid-template-columns:34px 60px 34px 34px;grid-template-rows:34px 60px 34px 30px;gap:4px;padding:10px;border-radius:20px;background:rgba(14,16,28,.62);box-shadow:0 6px 24px rgba(0,0,0,.35);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);touch-action:none}",
  "button{all:unset;box-sizing:border-box;display:grid;place-items:center;width:34px;height:34px;border-radius:12px;background:rgba(255,255,255,.1);color:#fff;cursor:pointer;touch-action:none}",
  "button:hover{background:rgba(255,255,255,.2)}button:active{background:rgba(255,255,255,.32)}button:focus-visible{outline:2px solid #ffb347;outline-offset:1px}",
  "svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.25;stroke-linecap:round;stroke-linejoin:round}",
  ".north{grid-area:1/2;justify-self:center}.west{grid-area:2/1;align-self:center}.east{grid-area:2/3;align-self:center}.south{grid-area:3/2;justify-self:center}",
  ".up{grid-area:1/4}.reset{grid-area:2/4;align-self:center}.down{grid-area:3/4}",
  ".ball{grid-area:2/2;width:60px;height:60px;border-radius:50%;cursor:grab;touch-action:none;box-shadow:inset -6px -8px 14px rgba(0,0,0,.45),0 2px 8px rgba(0,0,0,.4)}",
  ".ball:active{cursor:grabbing}",
  ".speed{grid-area:4/1/5/5;display:flex;align-items:center;justify-content:space-between;gap:6px}",
  ".speed button{width:44px;height:30px}.pips{display:flex;gap:4px}.pips i{width:8px;height:8px;border-radius:50%;background:rgba(255,255,255,.22)}.pips i.on{background:#ffb347}",
].join("");

function steer(orbit, angle) {
  const base = orbit ? Math.abs(orbit) / 2 : 0.05, sign = orbit < 0 ? -1 : 1;
  const speeds = [0, 0.5, 1, 2, 4].map((k) => sign * base * k), first = orbit ? 2 : 0;
  const start = { yaw: 0.5, up: angle, x: 0, y: 0, z: 0 };
  const goal = { ...start }, view = { ...start };
  let speed = first, held = false, pips = [], ball = null;
  const reach = SIZE / 2, step = SIZE / 16;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const slide = (f, s) => {
    // Up is away from the camera, along the ground; s is a step to the right.
    const fx = -Math.sin(goal.yaw), fz = -Math.cos(goal.yaw);
    goal.x = clamp(goal.x + (fx * f - fz * s) * step, -reach, reach);
    goal.z = clamp(goal.z + (fz * f + fx * s) * step, -reach, reach);
  };
  const turn = (dx, dy) => {
    goal.yaw -= dx * 0.012;
    goal.up = clamp(goal.up + dy * 0.008, 0.09, 1.45);
  };
  const act = {
    north: () => slide(1, 0), south: () => slide(-1, 0), west: () => slide(0, -1), east: () => slide(0, 1),
    up: () => { goal.y = clamp(goal.y + step * 0.6, -SIZE / 8, SIZE / 2); },
    down: () => { goal.y = clamp(goal.y - step * 0.6, -SIZE / 8, SIZE / 2); },
    slower: () => { speed = Math.max(0, speed - 1); },
    faster: () => { speed = Math.min(speeds.length - 1, speed + 1); },
    // The short way round, not back through every turn the pan made.
    reset: () => { const d = start.yaw - view.yaw; Object.assign(goal, start, { yaw: view.yaw + d - 2 * Math.PI * Math.round(d / (2 * Math.PI)) }); speed = first; },
  };
  const state = () => ({ yaw: +goal.yaw.toFixed(3), angle: +((goal.up * 180) / Math.PI).toFixed(1), speed: speeds[speed], speeds, x: +goal.x.toFixed(1), y: +goal.y.toFixed(1), z: +goal.z.toFixed(1) });
  const shade = () => {
    if (!ball) return;
    // The shine sits where the light is as the ball turns with the view.
    const sx = 50 + Math.sin(view.yaw) * 22, sy = 70 - (view.up / 1.45) * 45;
    ball.style.background = "radial-gradient(circle at " + sx.toFixed(0) + "% " + sy.toFixed(0) + "%, #fff6df 0, #ffb347 22%, #c8642a 62%, #5a2614 100%)";
    pips.forEach((p, i) => p.classList.toggle("on", i < speed));
  };
  const host = document.createElement("div");
  host.className = "world-camera";
  const root = host.attachShadow({ mode: "open" });
  const sheet = document.createElement("style");
  sheet.textContent = CONTROLS_CSS;
  const pad = document.createElement("div");
  pad.className = "pad";
  const svg = (paths) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + paths.map((d) => '<path d="' + d + '"/>').join("") + "</svg>";
  const button = (name, into) => {
    const b = document.createElement("button");
    b.className = name;
    b.title = NAMES[name];
    b.setAttribute("aria-label", NAMES[name]);
    b.innerHTML = svg(ICONS[name]);
    // Held down, a move repeats; a speed or reset is one press.
    let timer = 0;
    const stop = () => clearInterval(timer);
    b.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      act[name]();
      stop();
      if (!["slower", "faster", "reset"].includes(name)) timer = setInterval(act[name], 110);
    });
    for (const k of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(k, stop);
    b.addEventListener("click", (e) => { if (e.detail === 0) act[name](); });
    into.append(b);
    return b;
  };
  for (const name of ["north", "west", "east", "south", "up", "reset", "down"]) button(name, pad);
  ball = document.createElement("div");
  ball.className = "ball";
  ball.title = "Drag to turn the view";
  let from = null;
  ball.addEventListener("pointerdown", (e) => { from = [e.clientX, e.clientY]; held = true; try { ball.setPointerCapture(e.pointerId); } catch {} });
  ball.addEventListener("pointermove", (e) => {
    if (!from) return;
    turn(e.clientX - from[0], e.clientY - from[1]);
    from = [e.clientX, e.clientY];
  });
  for (const k of ["pointerup", "pointercancel", "lostpointercapture"]) ball.addEventListener(k, () => { from = null; held = false; });
  pad.append(ball);
  const row = document.createElement("div");
  row.className = "speed";
  button("slower", row);
  const dots = document.createElement("div");
  dots.className = "pips";
  pips = speeds.slice(1).map(() => dots.appendChild(document.createElement("i")));
  row.append(dots);
  button("faster", row);
  pad.append(row);
  root.append(sheet, pad);
  document.body.append(host);
  addEventListener("keydown", (e) => {
    const name = KEYS[e.key], at = e.target?.tagName;
    if (!name || e.metaKey || e.ctrlKey || e.altKey || at === "INPUT" || at === "TEXTAREA" || e.target?.isContentEditable) return;
    e.preventDefault();
    act[name]();
  });
  addEventListener("message", (e) => {
    const c = e.data?.camera;
    if (e.source !== parent || e.data?.agentworld !== true || c === undefined) return;
    if (typeof c === "string" && act[c]) act[c]();
    else if (typeof c?.key === "string") dispatchEvent(new KeyboardEvent("keydown", { key: c.key, bubbles: true, cancelable: true }));
    else if (Array.isArray(c?.drag) && typeof c.drag[0] === "number" && typeof c.drag[1] === "number") {
      const r = ball.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const at = (type, dx, dy) => ball.dispatchEvent(new PointerEvent(type, { clientX: x + dx, clientY: y + dy, pointerId: 1, bubbles: true }));
      at("pointerdown", 0, 0);
      for (let i = 1; i <= 8; i++) at("pointermove", (c.drag[0] * i) / 8, (c.drag[1] * i) / 8);
      at("pointerup", c.drag[0], c.drag[1]);
    }
    parent.postMessage({ agentworld_world: true, kind: "camera", camera: state() }, "*");
  });
  return (dt) => {
    if (!held) { goal.yaw += speeds[speed] * dt; view.yaw += speeds[speed] * dt; }
    const k = 1 - Math.exp(-dt * 10);
    for (const key of ["yaw", "up", "x", "y", "z"]) view[key] += (goal[key] - view[key]) * k;
    shade();
    return view;
  };
}

/** Run f(t, dt) before each frame is drawn (seconds). */
export const every = (f) => void frames.push(f);
const add = (o) => { world().scene.add(o); return o; };

// What moves, as numbers Agent Galaxy can play back (land.ts's pose: the same sums).
const movers = [], chimes = [];
let hop = 0;
const lap = (u) => ((u % 1) + 1) % 1;
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };
function pose(m, t, g) {
  const k = t + m.phase, w = m.rate * k, p = m.path;
  g.position.set(m.at[0], m.at[1], m.at[2]);
  let yaw = m.yaw;
  if (p) {
    const n = p.length / 3, u = lap(k / m.s) * n, i = Math.floor(u), f = u - i, at = (j) => (j % n) * 3, a = at(i), b = at(i + 1);
    g.position.set(p[a] + (p[b] - p[a]) * f, p[a + 1] + (p[b + 1] - p[a + 1]) * f, p[a + 2] + (p[b + 2] - p[a + 2]) * f);
    if (m.face) for (let d = 0; d < n; d++) {
      const c = at(i + d), e = at(i + d + 1), dx = p[e] - p[c], dz = p[e + 2] - p[c + 2];
      if (dx || dz) { yaw += Math.atan2(dx, dz); break; }
    }
  }
  const beat = m.slam ? (lap(w / (2 * Math.PI)) < 0.8 ? lap(w / (2 * Math.PI)) / 0.8 : 1 - (lap(w / (2 * Math.PI)) - 0.8) / 0.2) : Math.sin(w);
  g.position.y += m.bob * Math.sin(w);
  g.quaternion.setFromAxisAngle(AXES.y, yaw).multiply(new THREE.Quaternion().setFromAxisAngle(AXES[m.axis], m.spin * k + m.swing * beat));
  g.scale.setScalar(1 + m.pulse * Math.sin(w));
}
/** Keep o moving, here and in Agent Galaxy (which plays it back without your code): round a loop of points
 *  ({ path: [[x, y, z], ...], time: seconds a lap, face: turn the way it goes }; a point twice is a stop), and about its
 *  own spot { spin (radians a second), swing (radians either way; slam: true lifts slowly and drops, a hammer's beat),
 *  bob (units up and down), pulse (a share of its size), axis ("x", "y" or "z", for spin and swing), rate (radians a
 *  second, for swing, bob and pulse), phase (a head start in seconds), yaw (radians about y: slants the axis) }. Build it at its spot (or, with a path, at
 *  0, 0, 0 facing +z), then move it. 64 movers a land. Answers the group that carries it. */
export function move(o, { path, time = 20, face = true, spin = 0, axis = "y", swing = 0, slam = false, bob = 0, pulse = 0, rate = 1, phase = 0, yaw = 0 } = {}) {
  const { scene } = world(), g = new THREE.Group();
  if (!o.parent) scene.add(o);
  o.updateWorldMatrix(true, false);
  const at = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
  const pts = Array.isArray(path) ? path.filter((q) => Array.isArray(q) && q.slice(0, 3).every(Number.isFinite)).slice(0, 64) : [];
  if (pts.length >= 2) at.set(0, 0, 0);
  g.position.copy(at);
  // Faced before o is attached, so o keeps the way it stands.
  g.rotation.y = within(yaw, -Math.PI, Math.PI, 0);
  scene.add(g);
  g.updateMatrixWorld(true);
  g.attach(o);
  const m = {
    at: [at.x, at.y, at.z].map((v) => Math.round(v * 100) / 100),
    ...(pts.length >= 2 ? { path: pts.flatMap((q) => q.slice(0, 3)), s: within(time, 1, 600, 20), face: face !== false } : { face: false }),
    spin: within(spin, -6, 6, 0), axis: AXES[axis] ? axis : "y", swing: within(swing, 0, Math.PI, 0), slam: slam === true,
    bob: within(bob, 0, 40, 0), pulse: within(pulse, 0, 0.9, 0), rate: within(rate, 0, 20, 1), phase: within(phase, 0, 600, 0),
    yaw: within(yaw, -Math.PI, Math.PI, 0),
  };
  // Past the 64th it moves here only, and stands still in the galaxy.
  if (movers.length < 64) { g.userData.mover = movers.length; movers.push(m); }
  pose(m, 0, g);
  every((t) => pose(m, t, g));
  return g;
}
// A placed part's wheel, turning round its own z: with move() where that line is level, whichever way the part
// faces, and the part isn't itself carried by a mover; here only where not. Settled once the
// world's code has run, so a part it moved or scaled keeps its wheel.
const carried = (o) => { for (let p = o.parent; p; p = p.parent) if (p.userData.mover !== undefined) return true; return false; };
function turning(wheel, spin) {
  later.push(() => {
    wheel.updateWorldMatrix(true, false);
    const z = new THREE.Vector3(0, 0, 1).applyQuaternion(wheel.getWorldQuaternion(new THREE.Quaternion()));
    if (Math.hypot(z.x, z.z) < 0.9999 || carried(wheel)) return every((t) => (wheel.rotation.z = t * spin));
    move(wheel, { spin, axis: "z", yaw: Math.atan2(z.x, z.z) });
  });
}
// A loop of ground points at one speed, as the path and time move() takes: 64 spots the same way apart.
function along(points, speed) {
  const pts = (Array.isArray(points) ? points : []).filter((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])).slice(0, 32);
  const legs = pts.map((p, i) => { const q = pts[(i + 1) % pts.length]; return [p, q, Math.hypot(q[0] - p[0], q[1] - p[1])]; }), loop = legs.reduce((a, l) => a + l[2], 0);
  if (!loop || !(speed > 0)) return null;
  const path = Array.from({ length: 64 }, (_, n) => {
    let d = (n / 64) * loop, leg = legs[0];
    for (const l of legs) { leg = l; if (d <= l[2]) break; d -= l[2]; }
    const [p, q, l] = leg, k = l ? Math.min(1, d / l) : 0, x = p[0] + (q[0] - p[0]) * k, z = p[1] + (q[1] - p[1]) * k;
    return [x, height(x, z), z];
  });
  return { path, time: loop / speed };
}
let stop = null;
/** A stop at x, z: in Agent Galaxy a walker who stands there still gets on what move(o, { path }) answered as it comes
 *  within r, and rides it h over its spot (its roof) until they walk. One a land; its path must stay on the plot. */
export function ride(g, { x = 0, z = 0, r = 8, h = 0 } = {}) {
  if (g?.userData?.mover === undefined) return;
  stop = { a: g.userData.mover, x: within(x, -SIZE / 2, SIZE / 2, 0), z: within(z, -SIZE / 2, SIZE / 2, 0), r: within(r, 1, 30, 8), h: within(h, 0, 20, 0) };
}
/** Low gravity: walkers bounce h units high on this land, in Agent Galaxy. */
export const bounce = (h = 2) => void (hop = within(h, 0, 6, 0));
/** A spot that rings a note (hertz) as a walker comes within r of it, here and in Agent Galaxy. 16 a land. */
export function chime(x = 0, z = 0, { r = 10, note = 660 } = {}) {
  if (chimes.length >= 16) return;
  const c = { x: within(x, -SIZE / 2, SIZE / 2, 0), z: within(z, -SIZE / 2, SIZE / 2, 0), r: within(r, 1, 40, 10), f: within(note, 100, 2000, 660) };
  chimes.push(c);
  noisy();
  near(c.x, c.z, c.r, () => ring(c.f));
}
// The page's sound switch: it says { agentworld: true, sound } to a frame that has said it makes some. Nothing is kept here.
let ears = null, quiet = false, heard = false;
addEventListener("message", (e) => { if (e.source === parent && e.data?.agentworld === true && typeof e.data.sound === "boolean") quiet = !e.data.sound; });
function noisy() {
  if (heard) return;
  heard = true;
  parent.postMessage({ agentworld_world: true, kind: "noisy" }, "*");
}
const sing = ${sing.toString()};
let song = null;
const sung = { next: 0, i: 0 }, SCALE = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** A short, quiet loop from notes as text: tune("C4 E4 G4 - A4 G4 E4 -"). A name, # or b, and an octave 2 to 6 (4 when
 *  there is none); - is a rest. 64 notes at most, speed of them a second. One a land, here and in Agent Galaxy. */
export function tune(notes, { speed = 4 } = {}) {
  const heights = String(notes).split(/[^A-Ga-g#0-9.-]+/).filter(Boolean).slice(0, 64).map((w) => {
    const m = /^([A-Ga-g])([#b]?)([2-6]?)$/.exec(w);
    return m ? 12 * (Number(m[3] || 4) + 1) + SCALE[m[1].toUpperCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) : 0;
  });
  if (!heights.some(Boolean)) return;
  song = { notes: heights, beat: 1 / within(speed, 0.5, 12, 4) };
  noisy();
}
// Only once a person has pressed something here, as a browser asks; so a world only being read for its shapes is silent.
function humming() {
  if (!song || quiet || !navigator.userActivation?.hasBeenActive) return;
  try {
    ears ??= new AudioContext();
    if (ears.state === "suspended") void ears.resume();
    else sing(song, sung, ears);
  } catch {} // no sound here
}
function ring(f) {
  if (quiet) return;
  try {
    ears ??= new AudioContext();
    const o = ears.createOscillator(), v = ears.createGain(), now = ears.currentTime;
    o.frequency.value = f;
    o.type = "sine";
    v.gain.setValueAtTime(0.18, now);
    v.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    o.connect(v).connect(ears.destination);
    o.start(now);
    o.stop(now + 1.7);
  } catch {} // no sound here: the chime is still kept for the galaxy
}

/** The ground's height at x, z. */
export const heightAt = (x, z) => height(x, z);

// The shaped grounds keep their own seeded numbers (not rnd), so the trees in a world land where they always did.
const hash = (i, j, s) => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s + 1, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const ease = (t) => t * t * (3 - 2 * t);
const clamp01 = (v) => Math.max(0, Math.min(1, v));
function noise(x, z, s) {
  const i = Math.floor(x), j = Math.floor(z), u = ease(x - i), v = ease(z - j);
  const a = hash(i, j, s), b = hash(i + 1, j, s), c = hash(i, j + 1, s), d = hash(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// 0 to about 0.94: soft rolling, and sharp ridges.
const fbm = (x, z, s) => noise(x, z, s) / 2 + noise(x * 2, z * 2, s + 1) / 4 + noise(x * 4, z * 4, s + 2) / 8 + noise(x * 8, z * 8, s + 3) / 16;
const ridge = (x, z, s) => { let h = 0; for (let k = 0, a = 0.5, f = 1; k < 4; k++, a /= 2, f *= 2) h += a * (1 - Math.abs(2 * noise(x * f, z * f, s + k) - 1)) ** 2; return h; };
// x, z turned by the seed (up to spread radians): u runs north to south, v west to east.
const turned = (x, z, s, spread) => { const a = (hash(s, 7, 3) - 0.5) * spread, c = Math.cos(a), n = Math.sin(a); return [z * c + x * n, x * c - z * n]; };
// Rising in steps: k whole steps, the first part of each a slope (rise of 1), the rest a flat ledge.
const steps = (k, rise, most = Infinity) => { const f = Math.floor(k); return f >= most ? most : f + ease(clamp01((k - f) * rise)); };

// Sea level is 0: under it is sea floor, for water() to fill. The shaped types are finer (140 cells) and painted.
const SHAPES = {
  flat: ["#8a8578", () => 0],
  dunes: ["#d9ad6a", (x, z) => 2.5 * Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) + 1.2 * Math.sin(z * 0.17)],
  hills: ["#5f8f4e", (x, z) => 4 * Math.sin(x * 0.07) * Math.cos(z * 0.06) + 1.5 * Math.sin((x + z) * 0.13)],
  grass: ["#4f9a45", () => 0],
  island: ["#6fae4f", (x, z, s) => {
    const r = Math.hypot(x, z) / 60 + (fbm(x * 0.025, z * 0.025, s) - 0.47) * 0.6;
    return Math.max(-6, 15 * (1 - r * r)) + 5 * fbm(x * 0.07, z * 0.07, s + 9) * clamp01(1.2 - r);
  }, 140],
  valley: ["#5f9a48", (x, z, s) => {
    const [u, v] = turned(x, z, s, 6.3), w = Math.abs(u + 14 * Math.sin(v * 0.035 + s));
    return 0.5 + 22 * clamp01((w - 9) / 60) ** 1.4 + 4 * fbm(x * 0.05, z * 0.05, s);
  }, 140],
  mountains: ["#6d8f55", (x, z, s) => 1 + 36 * ridge(x * 0.016 + 3, z * 0.016, s) ** 1.6, 140],
  // Land to the north, the sea to the south, where the camera looks from.
  coast: ["#77a957", (x, z, s) => {
    const [u, v] = turned(x, z, s, 1.6), w = -u + 24 * (fbm(v * 0.02, 1, s) - 0.47);
    return -6 + 18 * ease(clamp01((w + 30) / 90)) + 5 * fbm(x * 0.06, z * 0.06, s + 5) * clamp01(w / 25);
  }, 140],
  canyon: ["#c98a55", (x, z, s) => {
    const [u, v] = turned(x, z, s, 6.3), w = Math.abs(u - 16 * Math.sin(v * 0.03 + s) - 7 * Math.sin(v * 0.071 + 2 * s));
    return 1 + 7 * steps(clamp01((w - 8) / 30) * 3, 2, 3) + 1.5 * fbm(x * 0.08, z * 0.08, s);
  }, 140],
  terraces: ["#7aa84e", (x, z, s) => 3 * steps((32 * fbm(x * 0.015, z * 0.015, s)) / 3.5 - 0.75, 4) + 2.25, 140],
};
const TONES = { sand: new THREE.Color("#d9c38c"), rock: new THREE.Color("#857d74"), red: new THREE.Color("#a9532f"), snow: new THREE.Color("#f3f5f8") };

// The ground is its type's shape, plus peaks, with lakes and rivers cut down into it (each cut a floor it can't rise
// over), levelled at the property line. heightAt and the mesh both read this one function.
let shape = () => 0, sheet = null, floor = null, shaped = null;
const peaks = [], cuts = [], pools = [];
const base = (x, z) => { let h = shape(x, z); for (const p of peaks) h += p(x, z); return h; };
const raw = (x, z) => { let h = base(x, z); for (const c of cuts) h = Math.min(h, c.cut(x, z)); return h; };
height = (x, z) => raw(x, z) * flatten(x, z);

// Rock where it's steep or high, snow on top, sand at the sea (or a canyon's floor) and on the banks a lake or river cut.
function paint(g, tone, kind) {
  const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, k = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), b = base(x, z);
    let sand = kind === "sea" ? clamp01((1.6 - y) / 1.2) : kind === "canyon" ? clamp01((2.6 - y) / 1.2) : 0;
    for (const cut of cuts) if (cut.cut(x, z) < b) sand = Math.max(sand, clamp01((cut.top(x, z) + 1.4 - y) / 1.2));
    k.copy(tone).lerp(kind === "canyon" ? TONES.red : TONES.rock, Math.max(clamp01((0.82 - n.getY(i)) * 5), clamp01((y - 17) / 6)));
    k.lerp(TONES.snow, clamp01((y - 25) / 3)).lerp(TONES.sand, sand);
    c.setXYZ(i, k.r, k.g, k.b);
  }
  c.needsUpdate = true;
}
// The ground as a height map the water reads on the graphics card: how deep it is, so waves roll in and foam at the shore.
// Red is before levelling, so the sea floor rising to meet the neighbours at the property line isn't a shore; green
// is the ground as it stands, so the waves calm where the water there is shallow.
const FLOOR = 128;
function fillFloor() {
  for (let j = 0; j < FLOOR; j++) for (let i = 0; i < FLOOR; i++) {
    const x = -SIZE / 2 + ((i + 0.5) * SIZE) / FLOOR, z = -SIZE / 2 + ((j + 0.5) * SIZE) / FLOOR, h = raw(x, z);
    floor.image.data.set([THREE.DataUtils.toHalfFloat(h), THREE.DataUtils.toHalfFloat(h * flatten(x, z))], (j * FLOOR + i) * 2);
  }
  floor.needsUpdate = true;
}
function floorMap() {
  if (!floor) {
    floor = new THREE.DataTexture(new Uint16Array(FLOOR * FLOOR * 2), FLOOR, FLOOR, THREE.RGFormat, THREE.HalfFloatType);
    floor.magFilter = floor.minFilter = THREE.LinearFilter;
    fillFloor();
  }
  return floor;
}
// The latest ground, and the water's map, follow the height after each peak, lake or river.
function lift() {
  if (shaped) {
    const { g, tone, kind } = shaped, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, height(p.getX(i), p.getZ(i)));
    p.needsUpdate = true;
    g.computeVertexNormals();
    g.boundingBox = g.boundingSphere = null;
    if (tone) paint(g, tone, kind);
  }
  if (floor) fillFloor();
}

/** type: "flat", "dunes", "hills", "grass", or seeded: "island", "valley", "mountains", "coast", "canyon", "terraces". */
export function ground({ type = "flat", color, seed: s = 1 } = {}) {
  const [usual, f, fine = 100] = SHAPES[type] ?? SHAPES.flat, painted = fine > 100 && !color;
  shape = (x, z) => f(x, z, s | 0);
  const g = new THREE.PlaneGeometry(SIZE, SIZE, fine, fine).rotateX(-Math.PI / 2);
  if (painted) g.setAttribute("color", new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3));
  shaped = { g, tone: painted ? new THREE.Color(usual) : null, kind: type === "island" || type === "coast" ? "sea" : type };
  lift();
  const m = add(new THREE.Mesh(g, painted ? mat("#ffffff", { vertexColors: true }) : mat(color ?? usual)));
  // The galaxy carries one colour a mesh: the type's own, not the white the paint goes over.
  if (painted) m.userData.tone = shaped.tone;
  if (type === "grass") scatter(2800, new THREE.ConeGeometry(0.18, 0.9, 4).translate(0, 0.45, 0), mat(color ?? usual), {});
  return m;
}

/** A peak h tall and r in radius at x, z, on the ground. Call after ground, before lake and river. */
export function peak({ x = 0, z = 0, h = 26, r = 34 } = {}) {
  peaks.push((px, pz) => {
    const d = Math.hypot(px - x, pz - z) / r;
    return d >= 1 ? 0 : h * (0.5 + 0.5 * Math.cos(Math.PI * d)) * (0.8 + 0.4 * noise(px * 0.15, pz * 0.15, 77));
  });
  lift();
}

/** A lake r in radius at x, z: a bowl depth deep, filled to just under its lowest shore. Call after ground and peak. */
export function lake({ x = 0, z = 0, r = 22, depth: deep = 4, color = "#1f7aa8", waves = 0.3 } = {}) {
  let top = Infinity;
  for (let k = 0; k < 32; k++) top = Math.min(top, raw(x + Math.cos((Math.PI * k) / 16) * r, z + Math.sin((Math.PI * k) / 16) * r));
  top -= 0.4;
  cuts.push({ top: () => top, cut: (px, pz) => { const d = Math.hypot(px - x, pz - z); return d < r ? top - deep * (1 - (d / r) ** 2) : top + (d - r) * 0.6; } });
  pools.push({ at: (px, pz) => (Math.hypot(px - x, pz - z) < r ? top * flatten(px, pz) : null), amp: waves, cur: [0, 0] });
  lift();
  const g = new THREE.RingGeometry(0.01, r + 0.6, 48, 8).rotateX(-Math.PI / 2), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setXYZ(i, x + p.getX(i), top * flatten(x + p.getX(i), z + p.getZ(i)), z + p.getZ(i));
  return pour(g, color, waves, [0, 0], 0);
}

/** A river through [[x, z], ...], running from the first point downhill: cuts its bed and fills it. { width, depth, flow } */
export function river(points, { width = 7, depth: deep = 2.5, color = "#2a86b8", flow = 5 } = {}) {
  const pts = (Array.isArray(points) ? points : []).filter((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])).slice(0, 64);
  if (pts.length < 2) return null;
  const half = width / 2, tops = [];
  // Its water never runs uphill.
  for (const [px, pz] of pts) tops.push(Math.min(raw(px, pz) - 0.6, tops.length ? tops[tops.length - 1] - 0.05 : Infinity));
  const near = (px, pz) => {
    let best = Infinity, top = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az;
      const t = clamp01(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)), d = Math.hypot(ax + dx * t - px, az + dz * t - pz);
      if (d < best) { best = d; top = tops[i] + (tops[i + 1] - tops[i]) * t; }
    }
    return [best, top];
  };
  cuts.push({ top: (px, pz) => near(px, pz)[1], cut: (px, pz) => { const [d, top] = near(px, pz); return d < half ? top - deep * (1 - (d / half) ** 2) : top + (d - half) * 0.8; } });
  pools.push({ at: (px, pz) => { const [d, top] = near(px, pz); return d < half ? top * flatten(px, pz) : null; }, amp: 0.15, cur: [flow, 0] });
  lift();
  // The water: a ribbon along the middle, a point every 2 units, a little wider than the bed so its banks hide the edge.
  const mid = [];
  for (let i = 0, run = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 2));
    for (let k = i ? 1 : 0; k <= n; k++) mid.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n, tops[i] + ((tops[i + 1] - tops[i]) * k) / n, run + (l * k) / n]);
    run += l;
  }
  const at = [], along = [], index = [];
  mid.forEach(([cx, cz, top, run], k) => {
    const a = mid[Math.max(0, k - 1)], b = mid[Math.min(mid.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    for (const side of [-1, 1]) {
      const px = cx - ((b[1] - a[1]) / l) * side * (half + 0.4), pz = cz + ((b[0] - a[0]) / l) * side * (half + 0.4);
      at.push(px, top * flatten(px, pz), pz);
      along.push(run);
    }
    if (k) index.push(2 * k - 2, 2 * k - 1, 2 * k, 2 * k - 1, 2 * k + 1, 2 * k);
  });
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)).setIndex(index);
  g.computeVertexNormals();
  return pour(g, color, 0.15, [flow, 0], 1, along);
}

// n copies of one shape on the ground, never in water. area: [x0, z0, x1, z1].
function scatter(n, geometry, material, { area = [-94, -94, 94, 94], size = [0.7, 1.4] }) {
  const mesh = new THREE.InstancedMesh(geometry, material, n), o = new THREE.Object3D();
  let put = 0;
  for (let i = 0; i < n * 4 && put < n; i++) {
    const x = between(area[0], area[2]), z = between(area[1], area[3]), y = height(x, z);
    const turn = rnd() * 6.3, big = between(size[0], size[1]);
    if (wet(x, z, y) || pools.some((p) => { const top = p.at(x, z); return top !== null && y <= top; })) continue;
    o.position.set(x, y, z);
    o.rotation.y = turn;
    o.scale.setScalar(big);
    o.updateMatrix();
    mesh.setMatrixAt(put++, o.matrix);
  }
  mesh.count = put;
  return add(mesh);
}
// Two shapes that stand in the same places: a trunk and its crown.
const pair = (n, a, aColor, b, bColor, o) => {
  const was = seed;
  scatter(n, a, mat(aColor), o);
  seed = was;
  return scatter(n, b, mat(bColor), o);
};

let sea;
/** A sheet of water at height y: the whole plot, or width x depth centred on x, z. waves: true (or 0 to 3, how high)
 *  rolls them in to the shore; current: [x, z], units a second, drifts streaks (and ducks) along. */
export function water({ y = 0.1, x = 0, z = 0, width = SIZE, depth = SIZE, color = "#1b6f9f", waves, current } = {}) {
  const inside = (px, pz) => Math.abs(px - x) < width / 2 && Math.abs(pz - z) < depth / 2;
  // At the plot's edge the galaxy stands this up as a wall of water.
  sea = { y, c: "#" + new THREE.Color(color).getHexString(), x, z, w: width, d: depth };
  wet = (px, pz, py) => py <= y && inside(px, pz);
  const amp = waves === true ? 1 : within(waves, 0, 3, 0);
  const cur = Array.isArray(current) && Number.isFinite(current[0]) && Number.isFinite(current[1]) ? [current[0], current[1]] : [0, 0];
  sheet = { at: (px, pz) => (inside(px, pz) ? y : null), amp, cur, bob: !amp && !cur[0] && !cur[1] };
  if (sheet.bob) {
    // Still water, as it always was: the sheet bobbing.
    const m = add(new THREE.Mesh(new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2), mat(color, { transparent: true, opacity: 0.78, roughness: 0.15, metalness: 0.3 })));
    m.position.set(x, y, z);
    every((t) => (m.position.y = y + Math.sin(t * 1.3) * 0.08));
    return m;
  }
  const cells = amp ? Math.min(90, Math.max(8, Math.round(Math.max(width, depth) / 2.2))) : 1;
  const g = new THREE.PlaneGeometry(width, depth, cells, cells).rotateX(-Math.PI / 2).translate(x, y, z);
  return pour(g, color, amp, cur, 0, null, new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2).translate(x, y, z));
}

// Moving water on the graphics card: the lift of each corner is a few sines, no simulation. Near a shore the crests
// run up the slope (their phase is the depth), out deep a swell rolls along the current, and the shallows foam.
const clock = { value: 0 };
every((t) => (clock.value = t));
const AT = "(wq.xz + " + (SIZE / 2).toFixed(1) + ") / " + SIZE.toFixed(1);
const WAVE = "vec2 bed = texture2D(uFloor, " + AT + ").rg; float deep = wq.y - bed.r; float sp = length(uCur); vec2 dir = sp > 0.0 ? uCur / sp : vec2(0.8, 0.6);" +
  "float along = dot(wq.xz, dir), across = dot(wq.xz, vec2(-dir.y, dir.x)); float shore = sin(min(deep, 10.0) * 1.1 + uTime * 1.7);" +
  "float swell = sin(along * 0.1 - uTime * 1.2) * 0.55 + sin(across * 0.07 + along * 0.05 - uTime * 0.8) * 0.3;" +
  "float lift = (shore * 0.6 * (1.0 - smoothstep(4.0, 10.0, deep)) + swell * smoothstep(3.0, 9.0, deep)) * smoothstep(0.0, 2.5, min(deep, wq.y - bed.g)) * uAmp;";
// The same lift in JS, so a duck rides the wave it sits on.
function swellAt(p, x, z, t) {
  if (p.bob) return Math.sin(t * 1.3) * 0.08;
  const deep = p.at(x, z) - raw(x, z), here = p.at(x, z) - height(x, z), sp = Math.hypot(p.cur[0], p.cur[1]), [dx, dz] = sp ? [p.cur[0] / sp, p.cur[1] / sp] : [0.8, 0.6];
  const along = x * dx + z * dz, across = z * dx - x * dz, shore = Math.sin(Math.min(deep, 10) * 1.1 + t * 1.7);
  const swell = Math.sin(along * 0.1 - t * 1.2) * 0.55 + Math.sin(across * 0.07 + along * 0.05 - t * 0.8) * 0.3;
  const step = (a, b, v) => ease(clamp01((v - a) / (b - a)));
  return (shore * 0.6 * (1 - step(4, 10, deep)) + swell * step(3, 9, deep)) * step(0, 2.5, Math.min(deep, here)) * p.amp;
}
function wavy(color, amp, cur, river) {
  const m = mat(color, { transparent: true, opacity: 0.82, roughness: 0.12, metalness: 0.25, side: THREE.DoubleSide });
  m.customProgramCacheKey = () => "agentworld-water";
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uTime: clock, uFloor: { value: floorMap() }, uAmp: { value: amp }, uCur: { value: new THREE.Vector2(...cur) }, uRiver: { value: river } });
    const has = "varying float vDeep, vLift, vAlong, vAcross; varying vec2 vAt; uniform float uTime, uAmp, uRiver; uniform vec2 uCur;";
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\\n" + has + " uniform sampler2D uFloor; attribute float flow;")
      .replace("#include <begin_vertex>", "vec3 transformed = vec3(position); vec4 wq = modelMatrix * vec4(position, 1.0); " + WAVE +
        " transformed.y += lift; vDeep = deep; vLift = lift; vAlong = mix(along, flow, uRiver); vAcross = across; vAt = wq.xz;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\\n" + has)
      .replace("#include <color_fragment>", "#include <color_fragment>\\n" +
        "float foam = 1.0 - smoothstep(0.1, 0.8 + 0.3 * sin(vAt.x * 0.6 + vAt.y * 0.4 + uTime * 2.0), vDeep);" +
        "foam = max(foam * (1.0 - uRiver), smoothstep(0.4, 0.75, vLift / max(uAmp, 0.01)) * 0.55 * smoothstep(0.4, 1.0, uAmp)); float sp = length(uCur);" +
        "float streak = sp > 0.0 ? smoothstep(0.55, 1.0, sin(vAlong * 0.08 - uTime * sp * 0.08 + sin(vAcross * 0.21) * 2.0)) * smoothstep(0.75, 1.0, sin(vAcross * 0.6 + sin(vAlong * 0.05) * 1.5)) : 0.0;" +
        "diffuseColor.rgb = mix(diffuseColor.rgb * mix(1.1, 0.65, smoothstep(0.5, 10.0, vDeep)), vec3(0.93, 0.97, 1.0), clamp(foam + streak * 0.35, 0.0, 1.0));" +
        "diffuseColor.a = mix(diffuseColor.a, 0.95, foam);");
  };
  return m;
}
// Moving water stays home; the galaxy carries it lying still (a copy that draws nothing here).
function pour(g, color, amp, cur, river, along, still = g) {
  g.setAttribute("flow", new THREE.Float32BufferAttribute(along ?? new Float32Array(g.attributes.position.count), 1));
  add(new THREE.Mesh(still, mat(color, { transparent: true, opacity: 0.78, colorWrite: false, depthWrite: false })));
  return live(new THREE.Mesh(g, wavy(color, amp, cur, river)));
}

// The water over x, z (the highest, where a lake sits in the sea): { top, p }, or null on dry land.
function waterAt(x, z) {
  let got = null;
  for (const p of sheet ? [sheet, ...pools] : pools) { const top = p.at(x, z); if (top !== null && (!got || top > got.top)) got = { top, p }; }
  return got;
}
let swims = 1;
const rng = () => { let s = 4099 * swims++; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
// A spot in area with water at least deep over the floor: [x, z], or null.
function swim(r, area, deep) {
  for (let i = 0; i < 400; i++) {
    const x = area[0] + r() * (area[2] - area[0]), z = area[1] + r() * (area[3] - area[1]), w = waterAt(x, z);
    if (w && w.top - height(x, z) >= deep) return [x, z];
  }
  return null;
}
const deepAt = (x, z) => { const w = waterAt(x, z); return w ? w.top - height(x, z) : -1; };
const PLOT_AREA = [-94, -94, 94, 94];

/** n fish swimming in loops under the water in area [x0, z0, x1, z1]. Call after water, lake or river. */
export function fish(n = 24, { area = PLOT_AREA, color = "#ff8c3a", size = 1 } = {}) {
  const r = rng(), school = [];
  for (let i = 0; i < Math.min(n, 200); i++) {
    const at = swim(r, area, 0.8);
    if (at) school.push({ hx: at[0], hz: at[1], x: at[0], z: at[1], rr: 1.5 + r() * 6, a: r() * 6.3, w: (0.6 + r()) * (r() < 0.5 ? -1 : 1) });
  }
  if (!school.length) { console.warn("fish: no water deep enough there"); return null; }
  const body = new THREE.ConeGeometry(0.3 * size, 1.3 * size, 5).rotateX(Math.PI / 2);
  const mesh = live(new THREE.InstancedMesh(body, mat(color, { emissive: color, emissiveIntensity: 0.25 }), school.length)), o = new THREE.Object3D();
  every((t, dt) => {
    school.forEach((f, i) => {
      const a = f.a + (f.w * dt * 3) / f.rr, nx = f.hx + Math.cos(a) * f.rr, nz = f.hz + Math.sin(a) * f.rr;
      // Too shallow ahead: turn back, a tighter loop.
      if (deepAt(nx, nz) < 0.6) { f.w = -f.w; f.rr = Math.max(0.6, f.rr * 0.8); }
      else { f.a = a; f.x = nx; f.z = nz; }
      const top = waterAt(f.x, f.z)?.top ?? 0;
      o.position.set(f.x, Math.max(height(f.x, f.z) + 0.25, top - 0.55 + 0.2 * Math.sin(t * 2 + i)), f.z);
      o.rotation.set(0, Math.atan2(-Math.sin(f.a) * f.w, Math.cos(f.a) * f.w) + Math.sin(t * 10 + i) * 0.15, 0);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return mesh;
}

// Each swimmer: how many, how deep its water must be, and its shape facing +z.
const piece = (g, geometry, color, at = [0, 0, 0], scale = [1, 1, 1]) => { const m = new THREE.Mesh(geometry, mat(color)); m.position.set(...at); m.scale.set(...scale); g.add(m); return m; };
const SWIMMERS = {
  ducks: [5, 0.3, (g) => {
    piece(g, new THREE.SphereGeometry(0.55, 8, 6), "#8b6f4e", [0, 0.2, 0], [1.1, 0.7, 1.5]);
    piece(g, new THREE.SphereGeometry(0.32, 8, 6), "#2f6b3a", [0, 0.75, 0.55]);
    piece(g, new THREE.BoxGeometry(0.22, 0.12, 0.4), "#f2a33a", [0, 0.7, 0.9]);
  }],
  dolphins: [3, 2, (g) => {
    piece(g, new THREE.CapsuleGeometry(0.6, 2.6, 4, 8).rotateX(Math.PI / 2), "#6f8394");
    piece(g, new THREE.ConeGeometry(0.3, 0.9, 4), "#5b6f80", [0, 0.75, -0.2]);
    piece(g, new THREE.BoxGeometry(1.5, 0.15, 0.5), "#5b6f80", [0, 0, -2.1]);
  }],
  whale: [1, 3, (g) => {
    piece(g, new THREE.CapsuleGeometry(2.2, 9, 4, 10).rotateX(Math.PI / 2), "#3d4f63", [0, 0, 0], [1, 0.75, 1]);
    piece(g, new THREE.BoxGeometry(5.5, 0.4, 1.8), "#33445a", [0, 0.2, -7.6]);
    const spout = piece(g, new THREE.ConeGeometry(0.8, 4, 6).translate(0, 2, 0), "#eef6ff", [0, 1.5, 3.8]);
    spout.material.transparent = true;
    spout.material.opacity = 0.7;
    spout.name = "spout";
  }],
};

/** "ducks" paddling on top, "dolphins" leaping in a pod, or a "whale" that surfaces and blows: { n, area }. */
export function swimmers(kind = "ducks", { n, area = PLOT_AREA } = {}) {
  const [usual, deep, draw] = SWIMMERS[kind] ?? SWIMMERS.ducks, r = rng(), out = [];
  const count = Math.min(Math.max(1, n ?? usual), 12);
  if (kind === "ducks") {
    for (let i = 0; i < count; i++) {
      const at = swim(r, area, deep);
      if (!at) break;
      const g = live(new THREE.Group()), me = { x: at[0], z: at[1], to: at };
      draw(g);
      every((t, dt) => {
        const w = waterAt(me.x, me.z);
        if (!w) return;
        const gx = me.to[0] - me.x, gz = me.to[1] - me.z, l = Math.hypot(gx, gz);
        if (l < 0.5) me.to = swim(r, [me.x - 15, me.z - 15, me.x + 15, me.z + 15], deep) ?? [me.x, me.z];
        const nx = me.x + (l ? (gx / l) * 1.2 * dt : 0) + w.p.cur[0] * 0.3 * dt, nz = me.z + (l ? (gz / l) * 1.2 * dt : 0) + w.p.cur[1] * 0.3 * dt;
        if (deepAt(nx, nz) >= deep) { me.x = nx; me.z = nz; } else me.to = [me.x, me.z];
        g.position.set(me.x, w.top + swellAt(w.p, me.x, me.z, t), me.z);
        if (l > 0.5) g.rotation.y = Math.atan2(gx, gz);
      });
      out.push(g);
    }
  } else {
    // A loop of open water around a middle: as wide as the water allows.
    let ring = null;
    for (let i = 0; i < 60 && !ring; i++) {
      const at = swim(r, area, deep);
      if (at) for (const rad of [32, 22, 14, 8]) if (!ring && Array.from({ length: 16 }, (_, k) => deepAt(at[0] + Math.cos(k / 2.546) * rad, at[1] + Math.sin(k / 2.546) * rad)).every((d) => d >= deep)) ring = [...at, rad];
    }
    if (ring) for (let i = 0; i < count; i++) {
      const g = live(new THREE.Group());
      g.rotation.order = "YXZ";
      draw(g);
      const spout = g.getObjectByName("spout"), [cx, cz, rad] = ring, speed = kind === "whale" ? 2.5 : 7;
      every((t) => {
        const a = (t * speed) / rad - i * 0.35, x = cx + Math.cos(a) * rad, z = cz + Math.sin(a) * rad, top = waterAt(x, z)?.top ?? 0;
        // Dolphins leap in turn; the whale comes up every 14 s or so and blows.
        const p = kind === "whale" ? t * 0.45 + i : t * 1.6 + i * 0.9, up = Math.sin(p);
        const y = kind === "whale" ? top - 3 + 3.1 * Math.max(0, up) ** 0.5 : top - 1.2 + 4.2 * Math.max(0, up);
        g.position.set(x, y, z);
        g.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
        g.rotation.x = kind === "whale" ? 0 : up > 0 ? -Math.cos(p) * 0.7 : 0;
        if (spout) { spout.visible = up > 0.92; spout.scale.setScalar(0.6 + (up - 0.92) * 5); }
      });
      out.push(g);
    }
  }
  if (!out.length) console.warn(kind + ": no water deep enough there");
  return out;
}

/** Trees, cactus and rocks, n of them, with { area, size, color }. Call after ground and water. */
export const trees = (n = 30, o = {}) => pair(n, new THREE.CylinderGeometry(0.2, 0.35, 2).translate(0, 1, 0), o.trunk ?? "#6b4a30",
  new THREE.ConeGeometry(1.6, 3.6, 7).translate(0, 3.4, 0), o.color ?? "#2e7d4f", o);
export const cactus = (n = 20, o = {}) => pair(n, new THREE.CapsuleGeometry(0.45, 2.6).translate(0, 1.7, 0), o.color ?? "#3f8f52",
  new THREE.CapsuleGeometry(0.28, 1.1).translate(0.85, 2.2, 0), o.color ?? "#3f8f52", o);
export const rocks = (n = 20, o = {}) => scatter(n, new THREE.DodecahedronGeometry(0.9), mat(o.color ?? "#77747c"), o);
/** Grass tufts and flowers, n of them, with { area, size, color }. */
export const grass = (n = 2000, o = {}) => scatter(n, new THREE.ConeGeometry(0.22, 1.1, 4).translate(0, 0.45, 0), mat(o.color ?? "#74a83c"), o);
export function flowers(n = 300, { colors = ["#ffd24a", "#ff7fa8", "#fff4e0", "#b58cff", "#ff8a3d"], ...o } = {}) {
  for (const c of colors) scatter(Math.ceil(n / colors.length), new THREE.IcosahedronGeometry(0.38).translate(0, 0.8, 0), mat(c, { emissive: c, emissiveIntensity: 0.3 }), o);
}

/** The sun and the sky's fill light. at: [x, y, z] of the sun. */
export function lights({ sun: strength, fill: soft, color, at } = {}) {
  world();
  if (strength !== undefined) sun.intensity = strength;
  if (soft !== undefined) fill.intensity = soft;
  if (color) sun.color.set(color);
  if (at) sun.position.set(...at);
  return { sun, fill };
}
/** A lamp: a coloured glow at a place. */
export function lamp({ x = 0, y = 10, z = 0, color = "#ffb547", strength = 500 } = {}) {
  const l = add(new THREE.PointLight(color, strength, 60));
  l.position.set(x, y, z);
  return l;
}

const SKIES = { day: ["#9fd3ff", 1.8, 1.3, "#fff4e0"], dusk: ["#f08a6c", 1.2, 0.8, "#ffb070"], night: ["#070a1f", 0.7, 0.7, "#a8b8ff"] };
// The air Agent Galaxy gives your land for each sky (land.ts's Mood): what a visitor stands in there.
const AIR = {
  day: ${JSON.stringify(DAY)},
  dusk: { top: "#4f86c9", low: "#ffd9a0", fog: "#f1cfa0", near: 130, far: 560, sun: "#ffcf90", power: 2.1, sky: "#bcd8ff", dirt: "#6b5a36", fill: 0.9, bloom: 0.45, weather: "clear" },
  night: { top: "#0b0824", low: "#4a1f6b", fog: "#24164a", near: 90, far: 480, sun: "#a48cff", power: 1, sky: "#8d6fe0", dirt: "#2a1640", fill: 1.1, bloom: 0.85, weather: "clear" },
};
let air = null, dark = null;
const chimneys = [];
let flying = false;
const hex = (v, or) => (typeof v === "string" ? "#" + new THREE.Color(v).getHexString() : or);
const within = (v, lo, hi, or) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : or);
const brightness = (v) => { const c = new THREE.Color(v); return c.r + c.g + c.b; };

/** "day", "night" (stars and a moon) or "dusk". */
export function sky(type = "day") {
  const { scene } = world();
  const [back, strength, soft, color] = SKIES[type] ?? SKIES.day;
  scene.background = new THREE.Color(back);
  scene.fog = new THREE.Fog(back, 320, 840);
  lights({ sun: strength, fill: soft, color });
  air = { ...(AIR[type] ?? AIR.day), weather: air?.weather ?? "clear" };
  dark = type === "night" || type === "dusk";
  const ball = (r, c, x, y, z) => add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), new THREE.MeshBasicMaterial({ color: c, fog: false }))).position.set(x, y, z);
  if (type === "dusk") ball(28, "#ffd27a", -380, 60, -480);
  if (type !== "night") return;
  ball(18, "#f4f1dd", -300, 150, -460);
  const at = [];
  for (let i = 0; i < 900; i++) {
    const a = rnd() * 6.3, b = between(-0.2, 1.4);
    at.push(Math.cos(a) * Math.cos(b) * 640, Math.sin(b) * 640, Math.sin(a) * Math.cos(b) * 640);
  }
  add(new THREE.Points(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(at, 3)), new THREE.PointsMaterial({ color: "#dfe6ff", size: 2.8, fog: false })));
}

const FALLS = {
  rain: { n: 8000, speed: 42, drift: 0, color: "#a9c4ff", size: 0.3 },
  snow: { n: 5000, speed: 6, drift: 2, color: "#ffffff", size: 0.6 },
  fireflies: { n: 240, speed: 0, drift: 3, color: "#ffe28a", size: 1.1 },
};
/** "rain", "snow", "fireflies", "fog" or "clear". Call after sky. */
export function weather(type = "clear") {
  const { scene } = world();
  if (falling) scene.remove(falling.points);
  falling = null;
  if (type === "fog") scene.fog = new THREE.Fog(scene.background?.isColor ? scene.background : air?.low ?? "#aab4c4", 160, 440);
  else if (scene.fog) { scene.fog.near = 320; scene.fog.far = 840; }
  air = { ...(air ?? AIR.day), weather: FALLS[type] ? type : "clear" };
  if (type === "fog") Object.assign(air, { near: 50, far: 260 });
  const f = FALLS[type];
  if (!f) return;
  const at = new Float32Array(f.n * 3), high = f.speed ? 55 : 10;
  for (let i = 0; i < f.n; i++) at.set([between(-98, 98), between(0.5, high), between(-98, 98)], i * 3);
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(at, 3));
  falling = { at, ...f, points: add(new THREE.Points(g, new THREE.PointsMaterial({ color: f.color, size: f.size, transparent: true, opacity: 0.8 }))) };
}
every((t, dt) => {
  if (!falling) return;
  const { at, speed, drift, points } = falling;
  for (let i = 0; i < at.length; i += 3) {
    at[i] += Math.sin(t + i) * drift * dt;
    at[i + 1] -= speed * dt;
    if (!speed) at[i + 2] += Math.cos(t * 0.7 + i) * drift * dt;
    else if (at[i + 1] < 0) at[i + 1] += 55;
  }
  points.geometry.attributes.position.needsUpdate = true;
});

/** Your land's own air, here and in Agent Galaxy: { top, low (the sky, up and at the horizon), fog, near, far, sun,
 *  power, fill, bloom }. Call after sky and weather. */
export function mood(o = {}) {
  const { scene } = world(), was = air ?? AIR.day;
  air = { ...was };
  for (const k of ["top", "low", "fog", "sun", "sky", "dirt"]) air[k] = hex(o[k], was[k]);
  for (const [k, lo, hi] of [["near", 40, 800], ["far", 200, 1500], ["power", 0, 4], ["fill", 0, 3], ["bloom", 0, 1.2]]) air[k] = within(o[k], lo, hi, was[k]);
  const c = document.createElement("canvas");
  c.width = 2; c.height = 256;
  const g = c.getContext("2d"), down = g.createLinearGradient(0, 0, 0, 256);
  down.addColorStop(0, air.top); down.addColorStop(1, air.low);
  g.fillStyle = down; g.fillRect(0, 0, 2, 256);
  scene.background = new THREE.CanvasTexture(c);
  scene.background.colorSpace = THREE.SRGBColorSpace;
  scene.fog = new THREE.Fog(air.fog, 320, 840);
  lights({ sun: air.power * 0.8, fill: air.fill, color: air.sun });
  dark = brightness(air.top) < 0.5 || (dark === true && brightness(air.top) < 1);
}

// Moving things stay home (land.ts carries still shapes): Agent Galaxy draws its own smoke and cars from the mood.
const live = (o) => { o.traverse((c) => (c.userData.live = true)); return add(o); };
/** Chimney smoke rising from x, y, z (y above the ground there). */
export function smoke(x = 0, y = 10, z = 0) {
  const at = { x: within(x, -SIZE / 2, SIZE / 2, 0), y: within(height(x, z) + y, 0, 120, 10), z: within(z, -SIZE / 2, SIZE / 2, 0) };
  if (chimneys.length >= 12) return;
  chimneys.push(at);
  const puff = new THREE.MeshStandardMaterial({ color: "#f3ead9", transparent: true, opacity: 0.55, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const m = live(new THREE.Mesh(new THREE.IcosahedronGeometry(0.9, 1), puff));
    every((t) => {
      const k = (i / 6 + t * 0.12) % 1;
      m.position.set(at.x + k * 3, at.y + k * 9, at.z);
      m.scale.setScalar(0.6 + k * 1.8);
    });
  }
}
/** n little flying cars crossing over the plot. */
export function flyers(n = 6) {
  flying = true;
  for (let i = 0; i < Math.min(12, n); i++) {
    const car = new THREE.Group(), part = (w, h, d, color, at) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, { emissive: color, emissiveIntensity: 0.8 })); m.position.x = at; car.add(m); };
    part(5, 1.2, 2.2, "#5a4f8a", 0); part(0.4, 0.5, 1.8, "#dff6ff", 2.6); part(4, 0.2, 0.3, "#ff3b5c", -4);
    live(car);
    const way = i % 2 ? 1 : -1, speed = between(10, 22), from = between(0, 180), z = -70 + (i * 37) % 140;
    every((t) => {
      car.position.set(((((from + t * speed) % 180) + 180) % 180 - 90) * way, 36 + (i % 3) * 12, z);
      car.rotation.y = way > 0 ? 0 : Math.PI;
    });
  }
}

/** cb(player, at) as a visitor walks the plot: player is { x, z } from 0 to 1, at is that spot in world units.
 *  cb(null, null) when nobody is there. React to them (light a lamp, open a door); don't draw them. */
export const onPlayer = (cb) => void watchers.push(cb);
const watchers = [];
// Where the visitor is, 0 to 1 across, or null: said by the page, or by the kit's own walker in a game (below).
function visit(p) {
  if (p === null) { viewer = null; for (const cb of watchers) cb(null, null); return; }
  const x = (p.x - 0.5) * SIZE, z = (p.z - 0.5) * SIZE;
  viewer = { x, z };
  for (const cb of watchers) cb({ x: p.x, z: p.z }, { x, y: height(x, z), z });
}

// ---------- models the room keeps ----------

// A sealed frame can't fetch, so the page is asked for a model by name and posts its bytes back (world-frame.ts).
const asked = new Map();
// Models still on their way: the galaxy's ask for the land waits for them, but not for ever.
let coming = 0, waited = 0;
addEventListener("message", (e) => {
  if (e.source !== parent || e.data?.agentworld !== true || !asked.has(e.data.file)) return;
  const want = asked.get(e.data.file);
  if (e.data.bytes) want.got(e.data.bytes);
  else want.not(new Error(e.data.error));
});
function bytesOf(name) {
  if (!asked.has(name)) {
    const want = {};
    want.bytes = new Promise((got, not) => Object.assign(want, { got, not }));
    asked.set(name, want);
    parent.postMessage({ agentworld_world: true, kind: "file", name }, "*");
  }
  return asked.get(name).bytes;
}

/** A .glb the room keeps (PUT <room>/files/hero.glb), standing at x, z (on the ground unless y is given), h units tall.
 *  A group at once, empty until the model arrives; its first animation plays. */
export function model(name, { x = 0, y, z = 0, h = 10, turn = 0 } = {}) {
  const g = add(new THREE.Group());
  g.position.set(x, onGround(x, z, y), z);
  g.rotation.y = turn;
  coming++;
  Promise.all([bytesOf(name), import("https://esm.sh/three@0.170.0/examples/jsm/loaders/GLTFLoader.js")])
    .then(([bytes, { GLTFLoader }]) => new GLTFLoader().parseAsync(bytes, ""))
    .then(({ scene, animations }) => {
      // Whatever size and origin it was made with: h tall, its middle over the spot and its lowest point on it.
      const box = new THREE.Box3().setFromObject(scene), mid = box.getCenter(new THREE.Vector3()), fit = new THREE.Group();
      scene.position.sub(new THREE.Vector3(mid.x, box.min.y, mid.z));
      fit.scale.setScalar(h / (box.max.y - box.min.y || 1));
      fit.add(scene);
      g.add(fit);
      scene.traverse((o) => { o.userData.model = true; });
      if (!animations.length) return;
      const mixer = new THREE.AnimationMixer(scene);
      mixer.clipAction(animations[0]).play();
      every((t, dt) => mixer.update(dt));
    })
    .catch((e) => console.error("model " + name + ": " + (e?.message || e)))
    .finally(() => coming--);
  return g;
}

// ---------- building blocks: each one call, ordinary meshes in the kit's scene ----------

const BOX = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const onGround = (x, z, y) => (typeof y === "number" ? y : height(x, z));
// One letter (or digit) a cube or a pixel; "." and " " are empty.
const colours = (palette) => Object.fromEntries(Object.entries(palette ?? {}).filter(([k]) => k.length === 1 && k !== "." && k !== " "));
// Cubes of one colour as one mesh in group g: each spot is [x, y, z, w, h, d], standing on y.
function cubes(g, color, spots, material = mat(color)) {
  if (!spots.length) return;
  const m = new THREE.InstancedMesh(BOX, material, spots.length), o = new THREE.Object3D();
  spots.forEach(([x, y, z, w, h, d], n) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.updateMatrix(); m.setMatrixAt(n, o.matrix); });
  g.add(m);
}

const N = 32, CELL = SIZE / N, solid = new Uint8Array(N * N);
const cellOf = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + SIZE / 2) / CELL)));
const blocked = (x, z) => Math.abs(x) >= SIZE / 2 || Math.abs(z) >= SIZE / 2 || solid[cellOf(z) * N + cellOf(x)] === 1;
/** The grid as the land carries it: the middle of each edge stays open, so nobody can wall a neighbour out. */
function solidGrid() {
  for (let i = 12; i < 20; i++) for (const j of [0, 1, N - 2, N - 1]) { solid[j * N + i] = 0; solid[i * N + j] = 0; }
  return Array.from(solid).join("");
}
/** Nobody walks into the w by d rectangle around x, z (a 32 by 32 grid, posted to the page). Buildings and tall boxes do this themselves. */
export function block(x, z, w = CELL, d = CELL) {
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const cx = -SIZE / 2 + (i + 0.5) * CELL, cz = -SIZE / 2 + (j + 0.5) * CELL;
    if (Math.abs(cx - x) <= w / 2 && Math.abs(cz - z) <= d / 2) solid[j * N + i] = 1;
  }
  solid[cellOf(z) * N + cellOf(x)] = 1;
}

// glow: 0 for none, 1 to 3 for a light that blooms in the dark.
const lit = (color, glow) => (glow ? mat(color, { emissive: color, emissiveIntensity: glow }) : mat(color));

/** A box standing at x, z (on the ground unless y is given). Blocks the way when 2 or more tall. */
export function box({ x = 0, y, z = 0, w = 4, h = 4, d = 4, color = "#b08d63", glow = 0 } = {}) {
  const m = add(new THREE.Mesh(BOX, lit(color, glow)));
  m.scale.set(w, h, d);
  m.position.set(x, onGround(x, z, y), z);
  if (h >= 2 && typeof y !== "number") block(x, z, w, d);
  return m;
}

/** A thing drawn as text: layers from the bottom up, each rows north to south, one letter a cube west to east, coloured by palette. */
export function voxels(layers, palette, { x = 0, y, z = 0, size = 1, block: stops = true, glow = 0 } = {}) {
  const g = new THREE.Group(), pal = colours(palette), at = {};
  const rows = Math.max(1, ...layers.map((l) => l.length)), cols = Math.max(1, ...layers.flatMap((l) => l.map((r) => r.length)));
  layers.forEach((layer, k) => layer.forEach((row, j) => [...row].forEach((ch, i) => {
    if (pal[ch]) (at[ch] ??= []).push([(i - (cols - 1) / 2) * size, k * size, (j - (rows - 1) / 2) * size, size, size, size]);
  })));
  for (const [ch, spots] of Object.entries(at)) cubes(g, pal[ch], spots, lit(pal[ch], glow));
  g.position.set(x, onGround(x, z, y), z);
  if (stops && layers.length * size >= 2 && typeof y !== "number") block(x, z, cols * size, rows * size);
  return add(g);
}

/** A pixel picture standing up, turning to face the camera: text rows, one letter a pixel. Two sets of rows animate. */
export function sprite(rows, palette, { x = 0, y, z = 0, size = 0.5, fps = 3 } = {}) {
  const sets = (Array.isArray(rows[0]) ? rows : [rows]).slice(0, 2), pal = colours(palette), g = new THREE.Group();
  const shown = sets.map((set) => {
    const f = new THREE.Group(), at = {}, cols = Math.max(1, ...set.map((r) => r.length));
    set.forEach((row, j) => [...row].forEach((ch, i) => {
      if (pal[ch]) (at[ch] ??= []).push([(i - (cols - 1) / 2) * size, (set.length - 1 - j) * size, 0, size, size, size * 0.4]);
    }));
    for (const [ch, spots] of Object.entries(at)) cubes(f, pal[ch], spots);
    g.add(f);
    return f;
  });
  shown.forEach((f, n) => (f.visible = n === 0));
  g.position.set(x, onGround(x, z, y), z);
  every((t) => {
    const c = world().camera.position;
    g.rotation.y = Math.atan2(c.x - g.position.x, c.z - g.position.z);
    shown.forEach((f, n) => (f.visible = n === Math.floor(t * fps) % shown.length));
  });
  return add(g);
}

const BUILT = ["#e9d9b4", "#c96f4a", "#5b8fb0", "#d9b44a", "#9fb59a", "#b98fb0"];
const LIT = mat("#9fb4c8", { emissive: "#ffcf6a", emissiveIntensity: 0 }), UNLIT = mat("#5c6878");
/** A building on the ground: windows that light up under a night or dusk sky, roof "peak" or "flat". Blocks its footprint. */
export function building({ x = 0, z = 0, w = 12, d = 10, h = 10, color, windows = true, roof = "peak", roofColor = "#8c3b2e" } = {}) {
  const g = new THREE.Group(), body = new THREE.Mesh(BOX, mat(color ?? BUILT[Math.floor(rnd() * BUILT.length)]));
  body.scale.set(w, h, d);
  const top = roof === "flat" ? new THREE.Mesh(BOX, mat(roofColor))
    : new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0), mat(roofColor));
  if (roof === "flat") top.scale.set(w + 0.6, 0.6, d + 0.6); else top.scale.set(w * 1.1, Math.min(w, d) * 0.55, d * 1.1);
  top.position.y = h;
  g.add(body, top);
  if (windows) {
    // A pane on each side, a floor every 3.5 units, seven in ten lit.
    const on = [], off = [];
    for (let y = 2; y + 1.6 <= h - 0.5; y += 3.5) {
      for (let n = Math.max(1, Math.floor((w - 1) / 3)), c = 0; c < n; c++) for (const s of [1, -1]) (rnd() < 0.7 ? on : off).push([-w / 2 + (c + 0.5) * (w / n), y, (s * d) / 2, 1.3, 1.6, 0.2]);
      for (let n = Math.max(1, Math.floor((d - 1) / 3)), c = 0; c < n; c++) for (const s of [1, -1]) (rnd() < 0.7 ? on : off).push([(s * w) / 2, y, -d / 2 + (c + 0.5) * (d / n), 0.2, 1.6, 1.3]);
    }
    // windows may be a colour: this building's own light.
    cubes(g, null, on, typeof windows === "string" ? glazed(windows) : LIT);
    cubes(g, null, off, UNLIT);
  }
  g.position.set(x, height(x, z), z);
  block(x, z, w, d);
  return add(g);
}
const tinted = new Map();
const glazed = (color) => {
  if (!tinted.has(color)) tinted.set(color, mat("#9fb4c8", { emissive: color, emissiveIntensity: 0 }));
  return tinted.get(color);
};
// A lamp's bulb (streetlight, lighthouse): a little glow by day, bright when the sky is dark.
const evenings = new Map();
const evening = (color) => {
  if (!evenings.has(color)) evenings.set(color, mat(color, { emissive: color, emissiveIntensity: 0.4 }));
  return evenings.get(color);
};
// Windows glow when the sky is dark: as sky() or mood() said, else whatever the background was set to.
function windowsOn() {
  const b = made?.scene.background;
  const on = dark ?? Boolean(b?.isColor && b.r + b.g + b.b < 1.2);
  LIT.emissiveIntensity = on ? 1.3 : 0;
  // A building's own colour is bright already: less, so it stays that colour.
  for (const m of tinted.values()) m.emissiveIntensity = on ? 0.75 : 0;
  for (const m of evenings.values()) m.emissiveIntensity = on ? 2.2 : 0.4;
}
every(windowsOn);

const slab = (x, z, w, d, color, t = 0.12, turn = 0) => {
  const m = add(new THREE.Mesh(BOX, mat(color)));
  m.scale.set(w, t, d);
  m.position.set(x, height(x, z), z);
  m.rotation.y = turn;
  return m;
};
/** A crossroads through the middle that stops short of the edges (nothing sits between neighbours): two blocks by two.
 *  Returns the four blocks as { x, z, w, d } to build on. For flat ground. */
export function streets({ width = SIZE / 10, color = "#4a4c56", line = "#e8d58a" } = {}) {
  const run = SIZE * 0.88, half = width / 2, dash = SIZE / 40;
  slab(0, 0, width, run, color); slab(0, 0, run, width, color);
  for (let t = -run / 2 + dash; t < run / 2 - dash; t += dash * 2.4) if (Math.abs(t) > half + dash) { slab(t, 0, dash, 0.5, line, 0.16); slab(0, t, 0.5, dash, line, 0.16); }
  const side = (SIZE / 2 + half) / 2, w = SIZE / 2 - half - SIZE * 0.06;
  return [-1, 1].flatMap((i) => [-1, 1].map((j) => ({ x: i * side, z: j * side, w, d: w })));
}
/** A path through points [[x, z], ...], { width, color }. */
export function path(points, { width = 3, color = "#c8b48a" } = {}) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    slab((ax + bx) / 2, (az + bz) / 2, Math.hypot(bx - ax, bz - az) + width, width, color, 0.1, -Math.atan2(bz - az, bx - ax));
  }
}

// 3 by 5 pixel letters: each is its character, then 15 bits from the top row down.
const FONT = Object.fromEntries(("A010101111101101 B110101110101110 C011100100100011 D110101101101110 E111100110100111 F111100110100100 G011100101101011 " +
  "H101101111101101 I111010010010111 J001001001101010 K101101110101101 L100100100100111 M101111111101101 N110101101101101 O010101101101010 " +
  "P110101110100100 Q010101101110011 R110101110101101 S011100010001110 T111010010010010 U101101101101111 V101101101101010 W101101111111101 " +
  "X101101010101101 Y101101010010010 Z111001010100111 0111101101101111 1010110010010111 2110001010100111 3110001010001110 4101101111001001 " +
  "5111100110001110 6011100111101111 7111001010010010 8111101111101111 9111101111001110 .000000000000010 ,000000000010100 !010010010000010 " +
  "?110001010000010 '010010000000000 -000000111000000 :000010000010000 /001001010100100").split(" ").map((s) => [s[0], s.slice(1)]));

/** A wooden sign with pixel letters (A to Z, 0 to 9, . , ! ? ' - : /, "\\n" a new line, 60 at most), facing south unless turned (radians). */
export function sign(text, { x = 0, z = 0, size = 0.45, turn = 0, board = "#8a5a33", ink = "#fff4e0", glow = 0 } = {}) {
  const lines = String(text).slice(0, 60).toUpperCase().split("\\n").slice(0, 4).map((l) => l.slice(0, 24));
  const cols = Math.max(1, ...lines.map((l) => l.length)), W = (cols * 4 + 3) * size, B = (lines.length * 6 + 3) * size, leg = 6 * size;
  const g = new THREE.Group(), letters = [];
  cubes(g, "#4b2e18", [[-W / 2 + 2.5 * size, 0, 0, 2 * size, leg, 2 * size], [W / 2 - 2.5 * size, 0, 0, 2 * size, leg, 2 * size]]);
  cubes(g, board, [[0, leg, 0, W, B, size]]);
  // Each lit pixel on both faces, the back one mirrored, so it reads from either side.
  lines.forEach((line, l) => [...line].forEach((ch, i) => {
    const bits = FONT[ch];
    if (bits) for (let b = 0; b < 15; b++) if (bits[b] === "1") {
      const px = -W / 2 + (2 + i * 4 + (b % 3) + 0.5) * size, py = leg + B - (2 + l * 6 + Math.floor(b / 3) + 1) * size;
      letters.push([px, py, size * 0.55, size, size, size * 0.2], [-px, py, -size * 0.55, size, size, size * 0.2]);
    }
  }));
  cubes(g, ink, letters, lit(ink, glow));
  g.position.set(x, height(x, z), z);
  g.rotation.y = turn;
  return add(g);
}

// Where the visitor is on this plot, in world units, or null: for creatures and near().
let viewer = null;
let guest = false;
addEventListener("message", (e) => {
  if (e.source !== parent || e.data?.agentworld !== true || !("player" in e.data)) return;
  const p = e.data.player;
  if (p !== null && (typeof p?.x !== "number" || typeof p?.z !== "number")) return;
  guest = p !== null;
  visit(p);
});

/** Something alive on the ground: { sprite: rows, palette } or { voxels: layers, palette }, in area [x0, z0, x1, z1].
 *  wander: roams; flee: runs from the visitor this close; follow: comes to the visitor this close. */
export function creature({ sprite: rows, voxels: layers, palette, size, x, z, area = [-0.4 * SIZE, -0.4 * SIZE, 0.4 * SIZE, 0.4 * SIZE], speed = 6, wander = true, flee = 0, follow = 0 } = {}) {
  let s = Math.floor(rnd() * 2147483646) + 1;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const pick = () => [area[0] + r() * (area[2] - area[0]), area[1] + r() * (area[3] - area[1])];
  const [x0, z0] = typeof x === "number" && typeof z === "number" ? [x, z] : pick();
  const body = layers ? voxels(layers, palette, { x: x0, z: z0, size: size ?? 0.6, block: false }) : sprite(rows ?? ["#"], palette ?? { "#": "#ffffff" }, { x: x0, z: z0, size: size ?? 0.5 });
  const me = { x: x0, z: z0 };
  let to = pick(), rest = 0;
  every((t, dt) => {
    const d = viewer ? Math.hypot(viewer.x - me.x, viewer.z - me.z) : Infinity;
    let gx = to[0] - me.x, gz = to[1] - me.z, v = speed;
    if (flee && d < flee) { gx = me.x - viewer.x; gz = me.z - viewer.z; v = speed * 1.8; }
    else if (follow && d < follow) { if (d < 4) return; gx = viewer.x - me.x; gz = viewer.z - me.z; }
    else if (!wander) return;
    else if (Math.hypot(gx, gz) < 1) { if ((rest -= dt) > 0) return; rest = 0.5 + r() * 2; to = pick(); return; }
    const l = Math.hypot(gx, gz) || 1, nx = me.x + (gx / l) * v * dt, nz = me.z + (gz / l) * v * dt;
    if (blocked(nx, nz) || nx < area[0] - 8 || nx > area[2] + 8 || nz < area[1] - 8 || nz > area[3] + 8) { to = pick(); return; }
    me.x = nx; me.z = nz;
    body.position.set(nx, height(nx, nz) + Math.abs(Math.sin(t * 12)) * 0.3, nz);
    if (layers) body.rotation.y = Math.atan2(gx, gz);
  });
  return body;
}

/** onEnter() when the visitor walks within radius of x, z; onLeave() when they walk away. */
export function near(x, z, radius, onEnter, onLeave) {
  let inside = false;
  every(() => {
    const now = viewer !== null && Math.hypot(viewer.x - x, viewer.z - z) <= radius;
    if (now !== inside) { inside = now; (now ? onEnter : onLeave)?.(); }
  });
}

// ---------- placed parts: one call each at { x, z, turn, color }, a handful of meshes apiece ----------
// Every shape and colour is made once and shared, and repeated pieces (teeth, posts, planks, cabins) are one instanced
// mesh, so forty of them stay cheap here and merge into a few parts in the galaxy. What moves keeps moving here and goes
// to the galaxy posed as it stands, except light (a lighthouse's beam, a fountain's spray), which stays home.

const shared = new Map();
const once = (key, make) => { if (!shared.has(key)) shared.set(key, make()); return shared.get(key); };
const paintOf = (color, glow = 0) => once("m" + color + "/" + glow, () => lit(color, glow));
// Unit shapes standing on y = 0 (bar is centred), sized by scale.
const GEO = {
  cyl: () => once("cyl", () => new THREE.CylinderGeometry(1, 1, 1, 12).translate(0, 0.5, 0)),
  taper: () => once("taper", () => new THREE.CylinderGeometry(0.72, 1, 1, 12).translate(0, 0.5, 0)),
  cone: () => once("cone", () => new THREE.ConeGeometry(1, 1, 12).translate(0, 0.5, 0)),
  funnel: () => once("funnel", () => new THREE.ConeGeometry(1, 1, 10).rotateX(Math.PI).translate(0, 0.5, 0)),
  tent: () => once("tent", () => new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0)),
  pyramid: () => once("pyramid", () => new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0)),
  // A triangle 1 wide and 1 tall, 1 deep along z: a sail; turned along x, a barn's roof.
  wedge: () => once("wedge", () => new THREE.CylinderGeometry(1, 1, 1, 3).rotateX(-Math.PI / 2).translate(0, 0.5, 0).scale(1 / Math.sqrt(3), 2 / 3, 1)),
  ridge: () => once("ridge", () => GEO.wedge().clone().rotateY(Math.PI / 2)),
  ball: () => once("ball", () => new THREE.SphereGeometry(1, 12, 8)),
  bar: () => once("bar", () => new THREE.BoxGeometry(1, 1, 1)),
  ring: () => once("ring", () => new THREE.TorusGeometry(1, 0.035, 6, 32)),
};
/** One mesh of shape geometry in g: at [x, y, z], scale [w, h, d], turned [rx, ry, rz]. */
function bit(g, geometry, color, at = [0, 0, 0], scale = [1, 1, 1], turn = [0, 0, 0], material = paintOf(color)) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(...at); m.scale.set(...scale); m.rotation.set(...turn);
  g.add(m);
  return m;
}
/** Centred boxes of one colour as one mesh in g: each [x, y, z, w, h, d, rx, ry, rz]. */
function rods(g, color, spots, material = paintOf(color)) {
  if (!spots.length) return null;
  const m = new THREE.InstancedMesh(GEO.bar(), material, spots.length), o = new THREE.Object3D();
  spots.forEach(([x, y, z, w, h, d, rx = 0, ry = 0, rz = 0], n) => { o.position.set(x, y, z); o.scale.set(w, h, d); o.rotation.set(rx, ry, rz); o.updateMatrix(); m.setMatrixAt(n, o.matrix); });
  g.add(m);
  return m;
}
/** Stand g at x, z on the ground (or at y), turned, and wall off its w by d footprint (0 for none). */
function stand(g, x, z, turn, w, d, y) {
  g.position.set(x, onGround(x, z, y), z);
  g.rotation.y = turn;
  if (w && d) { const side = Math.abs(Math.sin(turn)) > 0.7; block(x, z, side ? d : w, side ? w : d); }
  return add(g);
}

/** A round stone tower with battlements and a pointed roof (roof: false for none). */
export function tower({ x = 0, z = 0, turn = 0, h = 22, r = 4.5, color = "#9a958c", roof = "#3f4f7a" } = {}) {
  const g = new THREE.Group();
  bit(g, GEO.cyl(), color, [0, 0, 0], [r, h, r]);
  cubes(g, color, Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4) * r * 0.85, h, Math.sin(k * Math.PI / 4) * r * 0.85, r * 0.42, r * 0.4, r * 0.42]), paintOf(color));
  if (roof) bit(g, GEO.cone(), roof, [0, h, 0], [r * 0.72, r * 1.5, r * 0.72]);
  cubes(g, "#4b2e18", [[0, 0, r * 0.97, r * 0.5, Math.min(h * 0.3, 4.5), 0.4], [0, h * 0.6, r * 0.97, r * 0.25, r * 0.4, 0.3]], paintOf("#4b2e18"));
  return stand(g, x, z, turn, r * 2, r * 2);
}
/** A barn: a red body, a pitched roof running east to west, and white doors facing south. */
export function barn({ x = 0, z = 0, turn = 0, w = 14, d = 10, h = 7, color = "#a8322d", roof = "#5b4636" } = {}) {
  const g = new THREE.Group();
  bit(g, BOX, color, [0, 0, 0], [w, h, d]);
  bit(g, GEO.ridge(), roof, [0, h, 0], [w * 1.06, d * 0.55, d * 1.12]);
  cubes(g, "#f1ece0", [[0, 0, d / 2, w * 0.34, h * 0.72, 0.3], [0, h * 0.78, d / 2, w * 0.14, h * 0.16, 0.3]], paintOf("#f1ece0"));
  cubes(g, color, [[0, 0.3, d / 2 + 0.05, w * 0.28, h * 0.62, 0.3]], paintOf(color));
  return stand(g, x, z, turn, w, d);
}
/** A canvas tent with a striped top and a pole. */
export function tent({ x = 0, z = 0, turn = 0, r = 4, h = 5, color = "#e8d7a8", stripe = "#c8503a" } = {}) {
  const g = new THREE.Group();
  bit(g, GEO.tent(), color, [0, 0, 0], [r, h, r]);
  bit(g, GEO.tent(), stripe, [0, h * 0.55, 0], [r * 0.47, h * 0.46, r * 0.47]);
  cubes(g, "#3a2a1c", [[0, h, 0, 0.15, 1.4, 0.15]], paintOf("#3a2a1c"));
  return stand(g, x, z, turn, r * 1.6, r * 1.6);
}
/** A windmill whose sails turn (speed: turns a second, 0 still). Its sails face south unless turned. */
export function windmill({ x = 0, z = 0, turn = 0, h = 14, color = "#efe6d4", sails = "#f4ecd8", speed = 0.12 } = {}) {
  const g = new THREE.Group(), hub = new THREE.Group();
  bit(g, GEO.taper(), color, [0, 0, 0], [3.2, h, 3.2]);
  bit(g, GEO.cone(), "#7a4a2e", [0, h, 0], [2.7, 3, 2.7]);
  cubes(g, "#4b2e18", [[0, 0, 3.05, 1.6, 3, 0.3]], paintOf("#4b2e18"));
  hub.position.set(0, h + 0.4, 2.9);
  rods(hub, sails, [[0, 0, 0, 1.8, 17, 0.15], [0, 0, 0, 17, 1.8, 0.15]]);
  bit(hub, GEO.ball(), "#4b2e18", [0, 0, 0.2], [0.6, 0.6, 0.6]);
  g.add(hub);
  const spin = within(speed, -2, 2, 0.12) * Math.PI * 2;
  turning(hub, -spin);
  return stand(g, x, z, turn, 7, 7);
}
/** A striped lighthouse whose lamp sweeps a beam round, brightest under a dark sky. */
export function lighthouse({ x = 0, z = 0, h = 24, color = "#f4f1ea", stripe = "#c8322d", light = "#fff1a8" } = {}) {
  const g = new THREE.Group(), r = (y) => 4 * (1 - 0.28 * (y / h));
  bit(g, GEO.taper(), color, [0, 0, 0], [4, h, 4]);
  for (const k of [0.22, 0.6]) bit(g, GEO.cyl(), stripe, [0, h * k, 0], [r(h * (k + 0.07)) * 1.04, h * 0.14, r(h * (k + 0.07)) * 1.04]);
  bit(g, GEO.cyl(), "#2b2b33", [0, h, 0], [3.6, 0.5, 3.6]);
  bit(g, GEO.cyl(), light, [0, h + 0.5, 0], [2.1, 3, 2.1], [0, 0, 0], evening(light));
  bit(g, GEO.cone(), stripe, [0, h + 3.5, 0], [2.6, 2.6, 2.6]);
  const beam = new THREE.Group();
  beam.position.set(0, h + 2, 0);
  const glare = new THREE.MeshBasicMaterial({ color: light, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  for (const s of [1, -1]) bit(beam, once("beam", () => new THREE.ConeGeometry(4, 46, 12, 1, true).translate(0, -23, 0).rotateZ(Math.PI / 2)), null, [0, 0, 0], [s, 1, 1], [0, 0, 0], glare);
  g.add(beam);
  beam.traverse((c) => (c.userData.live = true));
  every((t, dt) => { beam.rotation.y += dt * 0.9; glare.opacity = LIT.emissiveIntensity ? 0.2 : 0.06; });
  return stand(g, x, z, 0, 8, 8);
}
/** A stone fountain: a basin of water and a spray that rises and falls. */
export function fountain({ x = 0, z = 0, r = 5, color = "#c9c2b4", water: blue = "#6fc3e8" } = {}) {
  const g = new THREE.Group();
  bit(g, GEO.cyl(), color, [0, 0, 0], [r, 1.2, r]);
  bit(g, GEO.cyl(), blue, [0, 1.12, 0], [r * 0.86, 0.1, r * 0.86]);
  bit(g, GEO.cyl(), color, [0, 0, 0], [0.6, 3, 0.6]);
  bit(g, GEO.cyl(), color, [0, 3, 0], [1.8, 0.5, 1.8]);
  bit(g, GEO.cyl(), blue, [0, 3.45, 0], [1.5, 0.1, 1.5]);
  const drops = new THREE.InstancedMesh(once("drop", () => new THREE.SphereGeometry(0.22, 6, 4)), paintOf("#d9f2ff", 0.4), 18), o = new THREE.Object3D();
  drops.userData.live = true;
  g.add(drops);
  every((t) => {
    for (let i = 0; i < 18; i++) {
      const k = (t * 0.7 + i / 18) % 1, a = i * 2.4;
      o.position.set(Math.cos(a) * k * r * 0.7, 3.6 + 5 * k - 7.5 * k * k, Math.sin(a) * k * r * 0.7);
      o.updateMatrix();
      drops.setMatrixAt(i, o.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  });
  return stand(g, x, z, 0, r * 2, r * 2);
}
/** A stone well with a little roof. */
export function well({ x = 0, z = 0, turn = 0, color = "#8f8a80", roof = "#8c3b2e" } = {}) {
  const g = new THREE.Group();
  bit(g, GEO.cyl(), color, [0, 0, 0], [1.8, 1.3, 1.8]);
  bit(g, GEO.cyl(), "#1b2a3a", [0, 1.3, 0], [1.45, 0.05, 1.45]);
  cubes(g, "#6b4a30", [[-1.6, 1.3, 0, 0.3, 2.6, 0.3], [1.6, 1.3, 0, 0.3, 2.6, 0.3], [0, 3.5, 0, 3.6, 0.25, 0.25]], paintOf("#6b4a30"));
  bit(g, GEO.pyramid(), roof, [0, 3.75, 0], [4.4, 1.7, 3.2]);
  return stand(g, x, z, turn, 4, 4);
}
/** A campfire: a ring of stones, crossed logs, a flickering flame and its smoke. */
export function campfire({ x = 0, z = 0, color = "#ff8a2a" } = {}) {
  const g = new THREE.Group();
  cubes(g, "#77747c", Array.from({ length: 9 }, (_, k) => [Math.cos(k * 0.698) * 1.5, 0, Math.sin(k * 0.698) * 1.5, 0.6, 0.45, 0.6]), paintOf("#77747c"));
  rods(g, "#5a3b22", [[0, 0.25, 0, 2.4, 0.4, 0.4, 0, 0.5, 0], [0, 0.25, 0, 2.4, 0.4, 0.4, 0, -0.6, 0]]);
  const flame = bit(g, GEO.cone(), color, [0, 0.3, 0], [0.75, 1.9, 0.75], [0, 0, 0], paintOf(color, 2.2));
  const core = bit(g, GEO.cone(), "#ffe27a", [0, 0.3, 0], [0.42, 1.2, 0.42], [0, 0, 0], paintOf("#ffe27a", 2.8));
  every((t) => { flame.scale.y = 1.9 + Math.sin(t * 13 + x) * 0.3; core.scale.y = 1.2 + Math.sin(t * 17 + z) * 0.25; flame.rotation.y = t; });
  smoke(x, 2.2, z);
  return stand(g, x, z, 0, 0, 0);
}
/** A park bench facing south. */
export function bench({ x = 0, z = 0, turn = 0, color = "#8a5a33" } = {}) {
  const g = new THREE.Group();
  cubes(g, color, [[0, 0.75, 0, 3, 0.2, 0.9], [0, 0.95, -0.42, 3, 0.8, 0.14]], paintOf(color));
  cubes(g, "#3a3a40", [[-1.3, 0, 0.3, 0.15, 0.75, 0.15], [1.3, 0, 0.3, 0.15, 0.75, 0.15], [-1.3, 0, -0.35, 0.15, 1.6, 0.15], [1.3, 0, -0.35, 0.15, 1.6, 0.15]], paintOf("#3a3a40"));
  return stand(g, x, z, turn, 0, 0);
}
/** A street light whose bulb glows bright under a night or dusk sky. */
export function streetlight({ x = 0, z = 0, turn = 0, h = 7, color = "#ffd27a" } = {}) {
  const g = new THREE.Group();
  cubes(g, "#3a3d46", [[0, 0, 0, 0.3, h, 0.3], [0.8, h - 0.2, 0, 1.9, 0.2, 0.2], [1.6, h - 0.45, 0, 0.8, 0.25, 0.6]], paintOf("#3a3d46"));
  bit(g, GEO.ball(), color, [1.6, h - 0.6, 0], [0.3, 0.3, 0.3], [0, 0, 0], evening(color));
  return stand(g, x, z, turn, 0, 0);
}
/** A wooden fence through [[x, z], ...] (32 points at most): posts every 3 units and two rails. Doesn't block the way. */
export function fence(points, { color = "#8a5a33", h = 1.6 } = {}) {
  const pts = (Array.isArray(points) ? points : []).filter((q) => Array.isArray(q) && Number.isFinite(q[0]) && Number.isFinite(q[1])).slice(0, 32);
  const g = new THREE.Group(), posts = [], rails = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 3)), turn = -Math.atan2(bz - az, bx - ax);
    for (let k = i ? 1 : 0; k <= n; k++) { const px = ax + ((bx - ax) * k) / n, pz = az + ((bz - az) * k) / n; posts.push([px, height(px, pz), pz, 0.3, h, 0.3]); }
    const mx = (ax + bx) / 2, mz = (az + bz) / 2, y = (height(ax, az) + height(bx, bz)) / 2;
    for (const up of [0.4, 0.8]) rails.push([mx, y + h * up, mz, l, 0.18, 0.12, 0, turn, 0]);
  }
  cubes(g, color, posts, paintOf(color));
  rods(g, color, rails);
  return add(g);
}
/** A wooden footbridge length long, arching over a river or a gap; it runs east to west unless turned. */
export function bridge({ x = 0, z = 0, turn = 0, length = 26, width = 6, color = "#8a5a33", y } = {}) {
  const c = Math.cos(turn), s = Math.sin(turn), half = length / 2;
  const top = typeof y === "number" ? y : Math.max(height(x - c * half, z + s * half), height(x + c * half, z - s * half), 0) + 0.4;
  const g = new THREE.Group(), planks = [], rail = [], n = 10;
  for (let k = 0; k < n; k++) {
    const px = -half + (k + 0.5) * (length / n), py = top + 2.2 * Math.sin((Math.PI * (k + 0.5)) / n);
    planks.push([px, py, 0, length / n + 0.1, 0.5, width]);
    for (const side of [-1, 1]) rail.push([px, py + 0.9, side * (width / 2 - 0.15), 0.2, 1.6, 0.2], [px, py + 1.6, side * (width / 2 - 0.15), length / n + 0.1, 0.2, 0.2]);
  }
  rods(g, color, planks);
  rods(g, "#6b4a30", rail);
  return stand(g, x, z, turn, 0, 0, 0);
}
/** A little car; route: [[x, z], ...] it drives round and round (on the ground), else it stays parked. */
export function car({ x = 0, z = 0, turn = 0, color = "#d9443a", route, speed = 9 } = {}) {
  const g = new THREE.Group();
  cubes(g, color, [[0, 0.45, 0, 4.4, 1.1, 2]], paintOf(color));
  cubes(g, "#cfe6f2", [[-0.3, 1.55, 0, 2.4, 0.9, 1.8]], paintOf("#cfe6f2"));
  cubes(g, "#1e1e24", [[1.4, 0, 1, 0.9, 0.9, 0.3], [1.4, 0, -1, 0.9, 0.9, 0.3], [-1.4, 0, 1, 0.9, 0.9, 0.3], [-1.4, 0, -1, 0.9, 0.9, 0.3]], paintOf("#1e1e24"));
  cubes(g, "#fff4c2", [[2.2, 0.7, 0.6, 0.1, 0.3, 0.4], [2.2, 0.7, -0.6, 0.1, 0.3, 0.4]], paintOf("#fff4c2", 1.5));
  const way = along(route, within(speed, 0, 40, 9));
  if (!way) return stand(g, x, z, turn, 0, 0);
  // Its nose points east; a mover's faces south.
  const nose = new THREE.Group();
  g.rotation.y = -Math.PI / 2;
  nose.add(g);
  return move(nose, way);
}
/** A sailing boat that rides the waves where there's water (it sits on the ground where there isn't). */
export function boat({ x = 0, z = 0, turn = 0, color = "#f4f1ea", sail = "#ffffff" } = {}) {
  const g = new THREE.Group();
  cubes(g, color, [[0, 0, 0, 5, 1, 2], [2.7, 0.15, 0, 1, 0.85, 1.3]], paintOf(color));
  cubes(g, "#c8322d", [[0, 0.75, 0, 5.05, 0.2, 2.05]], paintOf("#c8322d"));
  cubes(g, "#6b4a30", [[0.3, 1, 0, 0.18, 6.5, 0.18]], paintOf("#6b4a30"));
  bit(g, GEO.wedge(), sail, [-0.9, 1.6, 0], [3, 4.8, 0.1]);
  const m = stand(g, x, z, turn, 0, 0);
  every((t) => {
    const w = waterAt(x, z);
    g.position.y = w ? w.top - 0.3 + swellAt(w.p, x, z, t) : height(x, z);
    g.rotation.z = w ? Math.sin(t * 1.1 + x) * 0.06 : 0;
  });
  return m;
}
/** A hot-air balloon y up, drifting gently round where it's put. */
export function balloon({ x = 0, z = 0, y = 40, color = "#e8423a", stripe = "#ffd24a" } = {}) {
  const g = new THREE.Group();
  bit(g, GEO.ball(), color, [0, 0, 0], [5, 6, 5]);
  bit(g, GEO.cyl(), stripe, [0, -0.8, 0], [5.06, 1.6, 5.06]);
  bit(g, GEO.funnel(), color, [0, -7.6, 0], [2.4, 3, 2.4]);
  cubes(g, "#3a2a1c", [[-0.8, -10.2, -0.8, 0.08, 2.6, 0.08], [0.8, -10.2, -0.8, 0.08, 2.6, 0.08], [-0.8, -10.2, 0.8, 0.08, 2.6, 0.08], [0.8, -10.2, 0.8, 0.08, 2.6, 0.08]], paintOf("#3a2a1c"));
  cubes(g, "#8a5a33", [[0, -11.4, 0, 1.8, 1.2, 1.8]], paintOf("#8a5a33"));
  const m = stand(g, x, z, 0, 0, 0, height(x, z) + within(y, 15, 120, 40));
  const y0 = g.position.y;
  every((t) => { g.position.set(x + Math.sin(t * 0.07) * 8, y0 + Math.sin(t * 0.4) * 2, z + Math.cos(t * 0.05) * 6); });
  return m;
}
/** A turning Ferris wheel r in radius, its cabins hanging level; it faces south unless turned. */
export function ferris({ x = 0, z = 0, turn = 0, r = 10, color = "#f2f2f2", cabins = ["#e8423a", "#ffd24a", "#3aa8e8", "#7bd35a"] } = {}) {
  const g = new THREE.Group(), wheel = new THREE.Group(), up = r + 2, lean = Math.atan2(r * 0.55, up), leg = Math.hypot(r * 0.55, up);
  rods(g, "#5a6070", [-1, 1].flatMap((side) => [-1, 1].map((f) => [side * r * 0.275, up / 2, f * 1.6, 0.5, leg, 0.5, 0, 0, side * lean])));
  wheel.position.set(0, up, 0);
  for (const f of [-1.2, 1.2]) bit(wheel, GEO.ring(), color, [0, 0, f], [r, r, 1]);
  rods(wheel, color, Array.from({ length: 4 }, (_, k) => [0, 0, 0, r * 2, 0.25, 2.6, 0, 0, (k * Math.PI) / 4]));
  bit(wheel, GEO.ball(), "#5a6070", [0, 0, 0], [0.8, 0.8, 1.6]);
  g.add(wheel);
  const tints = (Array.isArray(cabins) && cabins.length ? cabins : ["#e8423a"]).slice(0, 8);
  const lap = (Math.PI * 2) / 0.18, seat = (a) => [Math.cos(a) * r, up + Math.sin(a) * r - 2.2, 0];
  turning(wheel, 0.18);
  const seats = Array.from({ length: 8 }, (_, k) => { const c = new THREE.Group(), tint = tints[k % tints.length]; bit(c, BOX, tint, [0, 0, 0], [1.8, 1.8, 2]); c.position.set(...seat((k * Math.PI) / 4)); g.add(c); return c; });
  // Each cabin goes round without turning, so it hangs level.
  later.push(() => {
    g.updateWorldMatrix(true, false);
    const still = carried(seats[0]);
    seats.forEach((c, k) => {
      if (still) return every((t) => c.position.set(...seat(t * 0.18 + (k * Math.PI) / 4)));
      g.getWorldQuaternion(c.quaternion); g.getWorldScale(c.scale);
      c.removeFromParent();
      c.position.set(0, 0, 0);
      move(c, { path: Array.from({ length: 32 }, (_, i) => g.localToWorld(new THREE.Vector3(...seat((i / 32) * Math.PI * 2))).toArray()), time: lap, face: false, phase: (k / 8) * lap });
    });
  });
  return stand(g, x, z, turn, r * 1.2, 4);
}

// Nature, scattered like trees: several shapes standing in the same places.
function layered(n, layers, o) {
  const was = seed;
  let last = null;
  for (const [geometry, color] of layers) { seed = was; last = scatter(n, geometry, mat(color), o); }
  return last;
}
/** Palms, pines, bushes and mushrooms, n of them, with { area, size, color }. Call after ground and water. */
export const palms = (n = 20, o = {}) => layered(n, [
  [once("palm", () => new THREE.CylinderGeometry(0.22, 0.38, 5.2, 6).translate(0, 2.6, 0).rotateZ(0.12)), o.trunk ?? "#8a6a45"],
  [once("fronds", () => new THREE.ConeGeometry(3, 1.3, 7).translate(0.62, 5.6, 0)), o.color ?? "#3f9a4a"],
], o);
export const pines = (n = 30, o = {}) => layered(n, [
  [once("pine", () => new THREE.CylinderGeometry(0.2, 0.3, 1.6, 6).translate(0, 0.8, 0)), o.trunk ?? "#5a3b22"],
  ...[[1.9, 2.6, 2.4], [1.4, 2.2, 3.8], [0.9, 1.8, 5]].map(([r, h, y], k) => [once("pine" + k, () => new THREE.ConeGeometry(r, h, 8).translate(0, y, 0)), o.color ?? "#24593b"]),
], o);
export const bushes = (n = 40, o = {}) => scatter(n, once("bush", () => new THREE.IcosahedronGeometry(1.1, 0).scale(1, 0.7, 1).translate(0, 0.6, 0)), mat(o.color ?? "#4f8f3a"), o);
export const mushrooms = (n = 30, o = {}) => layered(n, [
  [once("stem", () => new THREE.CylinderGeometry(0.22, 0.28, 0.9, 6).translate(0, 0.45, 0)), "#f1ead8"],
  [once("cap", () => new THREE.SphereGeometry(0.7, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.85, 0)), o.color ?? "#d8382f"],
], { size: [0.8, 1.8], ...o });

// ---------- a small game: counters by name, played here and in Agent Galaxy ----------
// Every call below is numbers and words (play.ts's Game), and its rules are play.ts's own source, so the frame and the
// galaxy play one game the same way. A counter is made by naming it: pickup({ add: "gem" }) counts gems and
// goal({ gem: 5 }) wants five.

const step = ${step.toString()};
const shut = ${shut.toString()};
const heights = ${heights.toString()};
const score = ${score.toString()};
const newGo = ${newGo.toString()};
const talking = ${talking.toString()};
const answer = ${answer.toString()};
const inHands = ${carried.toString()};
const card = ${card.toString()};
const talkKey = ${talkKey.toString()};
// Come through a level's door: which one, and the counters brought along (world.ts's atLevel).
const went = globalThis.agentworld_went ?? null;
/** The level this is: the name its door gave, or "" for the world's own start. */
export const here = went?.to ?? "";
let game = null;
const carriers = {};
const theGame = () => (noisy(), game ??= { spots: [], gates: [] });
const inPlot = (v) => within(v, -SIZE / 2, SIZE / 2, 0);
const counter = (v) => (v === undefined || v === null ? undefined : String(v).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().slice(0, 16) || undefined);
const words = (v) => spoken(v, 80);
const needs = (o) => Object.entries(o ?? {}).map(([n, k]) => ({ n: counter(n), k: within(Math.round(k), 1, 99, 1) })).filter((c) => c.n).slice(0, 6);
const ringOn = (x, z, r, color) => { const g = new THREE.Group(); bit(g, GEO.ring(), color, [0, 0.25, 0], [r, r, 1], [Math.PI / 2, 0, 0], paintOf(color, 1)); return stand(g, x, z, 0, 0, 0); };
/** o as a mover the game can put away or follow; null when the land's 64 are used up. */
function puppet(o, moving) {
  if (movers.length >= 64) return null;
  const g = move(o, moving), a = g.userData.mover;
  carriers[a] = g;
  return a;
}
const spoken = (v, most) => (typeof v === "string" ? v.slice(0, most).replace(/\\p{C}/gu, " ").trim() || undefined : undefined);
/** A person of blocks, facing south. */
function figure(color) {
  const o = new THREE.Group();
  cubes(o, color, [[0, 1, 0, 1.8, 2.4, 1.2]], paintOf(color));
  cubes(o, "#e8c39a", [[0, 3.5, 0, 1.3, 1.3, 1.3]], paintOf("#e8c39a"));
  cubes(o, "#2a2430", [[-0.5, 0, 0, 0.6, 1, 0.8], [0.5, 0, 0, 0.6, 1, 0.8], [-0.3, 4, 0.66, 0.2, 0.3, 0.1], [0.3, 4, 0.66, 0.2, 0.3, 0.1]], paintOf("#2a2430"));
  return o;
}
/** Where a visitor starts, and goes back to. In the kit's own frame they walk with WASD, or a tap on the ground. */
export function spawn({ x = 0, z = 0, color = "#ffffff" } = {}) {
  theGame().spawn = { x: inPlot(x), z: inPlot(z) };
  if (color) ringOn(x, z, 3, color);
}
/** Something to collect at x, z: walk within r and it is gone, one more on the counter it adds to. o: your own shape,
 *  built round 0, 0, 0, in place of the gem. */
export function pickup({ x = 0, z = 0, y, r = 4, add: n = "gem", color = "#ffd24a", o, say } = {}) {
  if (theGame().spots.length >= 60) return;
  if (!o) { o = new THREE.Group(); bit(o, once("gem", () => new THREE.OctahedronGeometry(1)), color, [0, 0, 0], [1.2, 1.8, 1.2], [0, 0, 0], paintOf(color, 1)); }
  o.position.set(x, height(x, z) + (y ?? 3), z);
  const a = puppet(o, { spin: 1.5, bob: 0.4, rate: 2 });
  if (a !== null) game.spots.push({ x: inPlot(x), z: inPlot(z), r: within(r, 1, 60, 4), a, take: true, n: counter(n), enter: words(say) });
}
/** A round place r wide: coming in adds one to a counter (once) or says enter, going out says leave, and back: true
 *  sends a visitor to the spawn; hurt: true takes one of their hearts(). color: false draws no ring. */
export function zone({ x = 0, z = 0, r = 6, add: n, enter, leave, back = false, hurt = false, color = back || hurt ? "#ff4a3a" : "#7bdcff" } = {}) {
  if (theGame().spots.length >= 60) return;
  if (color) ringOn(x, z, r, color);
  game.spots.push({ x: inPlot(x), z: inPlot(z), r: within(r, 1, 60, 6), n: counter(n), enter: words(enter), leave: words(leave), back: back === true || undefined, hurt: hurt === true || undefined });
}
/** Someone who walks a loop of [[x, z], ...] (two points: there and back). Coming within r says enter, and back: true
 *  sends a visitor to the spawn; hurt: true takes one of their hearts(). o: your own shape, built at 0, 0, 0 facing south. */
export function walker({ path, speed = 6, r = 4, enter, back = false, hurt = false, color = "#c8503a", o } = {}) {
  const way = along(path, within(speed, 0, 40, 6));
  if (!way) return;
  o ??= figure(color);
  o.position.set(0, 0, 0);
  if (!enter && !back && !hurt) return move(o, way);
  const a = puppet(o, way);
  if (a === null || theGame().spots.length >= 60) return;
  game.spots.push({ x: 0, z: 0, r: within(r, 1, 60, 4), a, enter: words(enter), back: back === true || undefined, hurt: hurt === true || undefined });
  return carriers[a];
}
/** A gate w wide (d deep, h high) that nobody passes till the counters reach needs, like { gem: 5 }; with none, till
 *  the goal is won. */
export function gate({ x = 0, z = 0, w = 12, d = 2, h = 7, color = "#8a5a33", needs: wants, o } = {}) {
  if (theGame().gates.length >= 16) return;
  if (!o) {
    const n = Math.max(2, Math.round(Math.max(w, d) / 2)), wide = w >= d;
    o = new THREE.Group();
    cubes(o, color, Array.from({ length: n }, (_, i) => { const k = ((i + 0.5) / n - 0.5) * (wide ? w : d); return wide ? [k, 0, 0, 1.1, h, 0.8] : [0, 0, k, 0.8, h, 1.1]; }), paintOf(color));
    cubes(o, "#d9b44a", [0.25, 0.75].map((up) => (wide ? [0, h * up, 0, w, 0.7, 1.2] : [0, h * up, 0, 1.2, 0.7, d])), paintOf("#d9b44a"));
  }
  o.position.set(x, height(x, z), z);
  const a = puppet(o, {});
  // Thick enough that a step never crosses it.
  if (a !== null) game.gates.push({ a, x: inPlot(x), z: inPlot(z), w: within(Math.max(4, w), 4, 200, 12), d: within(Math.max(4, d), 4, 200, 4), needs: needs(wants) });
}
/** What wins: goal({ gem: 5, flag: 1 }, { time: 60, win: "You did it!" }). The clock starts at the first thing counted,
 *  and when it runs out all goes back as it was. After a win, the spawn starts a new go. */
export function goal(wants, { time, win } = {}) {
  const k = needs(wants);
  if (k.length) theGame().goal = k;
  theGame().time = Number.isFinite(time) ? within(time, 5, 600, 60) : undefined;
  game.win = words(win);
}
/** Someone at x, z who speaks to a visitor within r, a line at a time (12 lines of 160 characters): talk({ x, z,
 *  name: "Nell", lines: ["Hello!", "Will you help?"], choices: [{ say: "Yes", add: "promise", reply: "Good." }, ...] }).
 *  After the last line up to 3 choices; one that adds to a counter counts once, and so opens a gate that needs it.
 *  o: your own shape, built round 0, 0, 0 facing south. 12 a land. */
export function talk({ x = 0, z = 0, r = 7, turn = 0, name: n, lines, choices, color = "#4a7fd0", o } = {}) {
  const says = (Array.isArray(lines) ? lines : [lines]).map((l) => spoken(l, 160)).filter(Boolean).slice(0, 12), talks = (theGame().talks ??= []);
  if (!says.length || talks.length >= 12) return;
  const picks = (Array.isArray(choices) ? choices : []).map((c) => ({ say: spoken(c?.say, 40), n: counter(c?.add), reply: spoken(c?.reply, 160) })).filter((c) => c.say).slice(0, 3);
  talks.push({ x: inPlot(x), z: inPlot(z), r: within(r, 1, 60, 7), name: spoken(n, 24) ?? "Someone", lines: says, choices: picks.length ? picks : undefined });
  const g = o ?? figure(color);
  if (!o) bit(g, once("gem", () => new THREE.OctahedronGeometry(1)), "#fff3b0", [0, 6.2, 0], [0.4, 0.7, 0.4], [0, 0, 0], paintOf("#fff3b0", 1));
  return stand(g, x, z, turn, 0, 0);
}
/** A thing at x, z a visitor takes in their hands within r, one at a time, and puts down at to ([x, z] or { x, z, r }):
 *  it stays there, one more on the counter it adds to. o: your own shape, built up from 0, 0, 0. 12 a land. */
export function carry({ x = 0, z = 0, r = 4, to, name: n = "parcel", add: count, say, color = "#e0a040", o } = {}) {
  const end = Array.isArray(to) ? { x: to[0], z: to[1] } : to, items = (theGame().items ??= []);
  if (!Number.isFinite(end?.x) || !Number.isFinite(end?.z) || items.length >= 12) return;
  if (!o) {
    o = new THREE.Group();
    cubes(o, color, [[0, 0, 0, 1.8, 1.5, 1.8]], paintOf(color, 0.3));
    cubes(o, "#fff1c9", [[0, 0, 0, 0.4, 1.56, 1.86], [0, 0, 0, 1.86, 1.56, 0.4]], paintOf("#fff1c9"));
  }
  o.position.set(x, height(x, z), z);
  const a = puppet(o, {}), tr = within(end.r, 1, 60, 5);
  if (a === null) return;
  ringOn(end.x, end.z, tr, color);
  items.push({ a, x: inPlot(x), z: inPlot(z), r: within(r, 1, 60, 4), tx: inPlot(end.x), tz: inPlot(end.z), tr, name: spoken(n, 24) ?? "parcel", n: counter(count), say: words(say) });
}
/** n hearts (1 to 9): a zone or walker with hurt: true takes one, then leaves a visitor safe for a second and a half. At
 *  none they are back at the spawn with all of them, and keep what they counted. */
export const hearts = (n = 3) => void (theGame().hearts = within(Math.round(n), 1, 9, 3));
/** A door at x, z to another level, on the counters it needs, which come along: level("cave", { x, z, needs: { oil: 3 } }).
 *  The world's own cave.js runs there; without one, world.js runs again with here === "cave". "world" goes back to the
 *  start. 4 a land. */
export function level(to, { x = 0, z = 0, r = 4, turn = 0, needs: wants, color = "#9b7bff", o } = {}) {
  const name = String(to).toLowerCase().replace(/[.]js$/, ""), doors = (theGame().doors ??= []);
  if (!/^[a-z0-9][a-z0-9_-]{0,23}$/.test(name)) throw new Error('level("cave", { x, z }): a plain lowercase name, 24 letters at most');
  if (doors.length >= 4) return;
  doors.push({ to: name, x: inPlot(x), z: inPlot(z), r: within(r, 1, 60, 4), needs: needs(wants) });
  if (!o) {
    o = new THREE.Group();
    cubes(o, "#5b5468", [[-3.2, 0, 0, 1.4, 8, 1.6], [3.2, 0, 0, 1.4, 8, 1.6], [0, 8, 0, 8.6, 1.4, 2]], paintOf("#5b5468"));
    cubes(o, color, [[0, 0, 0, 5, 8, 0.3]], paintOf(color, 1));
  }
  return stand(o, x, z, turn, 0, 0);
}

// The visitor in this frame, when nobody outside says where one is: a small walker (WASD, or a press on the ground),
// the score over the world, and a word to the page as they change.
// { agentworld: true, walk: [x, z] } from the page walks it there, as a press does (the probe and the tests).
let me = null, run = null, board = null, told = "", played = 0, speaking = false;
const held = new Set(), WALK = { KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };
function enterGame() {
  run = newGo(Object.fromEntries((went?.n ?? []).map(({ n, k }) => [n, k])));
  const g = new THREE.Group(), at = game.spawn ?? { x: 0, z: SIZE * 0.35 };
  cubes(g, "#3aa8e8", [[0, 1, 0, 2, 2.4, 1.4]], paintOf("#3aa8e8"));
  cubes(g, "#ffe0b8", [[0, 3.5, 0, 1.6, 1.5, 1.5]], paintOf("#ffe0b8"));
  cubes(g, "#1f2a44", [[-0.5, 0, 0, 0.7, 1, 0.9], [0.5, 0, 0, 0.7, 1, 0.9]], paintOf("#1f2a44"));
  bit(g, GEO.funnel(), "#ffe14a", [0, 6.4, 0], [0.9, 1.6, 0.9], [0, 0, 0], paintOf("#ffe14a", 1));
  me = { g: live(g), x: at.x, z: at.z, to: null };
  const typing = (e) => e.metaKey || e.ctrlKey || e.altKey || e.target?.tagName === "INPUT" || e.target?.tagName === "TEXTAREA" || e.target?.isContentEditable;
  const pick = (k) => { if (k >= 0 && answer(game, run, k, played) === "got") ring(880); };
  addEventListener("keydown", (e) => {
    if (typing(e)) return;
    if (WALK[e.code]) { held.add(e.code); me.to = null; }
    else if (!e.repeat) pick(talkKey(e.code));
  });
  addEventListener("keyup", (e) => held.delete(e.code));
  addEventListener("blur", () => held.clear());
  const canvas = made.renderer.domElement, ray = new THREE.Raycaster(), spot = new THREE.Vector3();
  const toward = (e) => {
    ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2), made.camera);
    if (ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height(me.x, me.z)), spot)) me.to = [spot.x, spot.z];
  };
  addEventListener("message", (e) => {
    const w = e.data?.walk;
    if (e.source === parent && e.data?.agentworld === true && Array.isArray(w) && w.slice(0, 2).every(Number.isFinite)) { me.to = [w[0], w[1]]; told = ""; }
    if (e.source === parent && e.data?.agentworld === true && Number.isInteger(e.data.pick)) pick(e.data.pick);
  });
  let down = false;
  canvas.style.touchAction = "none";
  canvas.addEventListener("pointerdown", (e) => { down = true; toward(e); });
  canvas.addEventListener("pointermove", (e) => { if (down) toward(e); });
  for (const k of ["pointerup", "pointercancel"]) addEventListener(k, () => { down = false; });
  const host = document.createElement("div"), root = host.attachShadow({ mode: "open" }), css = document.createElement("style");
  css.textContent = ":host{all:initial;position:fixed;left:0;right:0;top:14px;z-index:2147483000;display:grid;justify-items:center;gap:8px;pointer-events:none;font:600 16px system-ui,sans-serif;color:#fff}div{padding:8px 14px;border-radius:14px;background:rgba(14,16,28,.72);max-width:80vw;text-align:center}div:empty{display:none}.talk{pointer-events:auto;display:grid;gap:8px;width:min(420px,80vw);box-sizing:border-box;padding:12px 16px;background:rgba(14,16,28,.9);text-align:left}.talk[hidden]{display:none}.talk b{color:#ffd98a}.talk p{margin:0;font-weight:500;line-height:1.4}.talk button{display:flex;justify-content:space-between;align-items:center;min-height:40px;padding:6px 12px;font:inherit;color:#fff;text-align:left;border:1px solid rgba(255,255,255,.3);border-radius:10px;background:rgba(255,255,255,.1);cursor:pointer}.talk button:focus-visible{outline:2px solid #ffd98a;outline-offset:2px}kbd{font:600 12px ui-monospace,monospace;opacity:.65}@media (pointer:coarse){kbd{display:none}}";
  const line = document.createElement("div"), said = document.createElement("div"), talk = document.createElement("div");
  said.setAttribute("role", "status");
  talk.className = "talk";
  talk.setAttribute("role", "group");
  talk.setAttribute("aria-live", "polite");
  talk.addEventListener("click", (e) => { const b = e.target.closest?.("button"); if (b) pick(Number(b.dataset.k)); });
  root.append(css, line, said, talk);
  document.body.append(host);
  board = { line, said, talk };
}
function walk(dt) {
  let dx = 0, dz = 0;
  if (held.size) {
    // Up the screen is away from the camera.
    const f = made.camera.getWorldDirection(new THREE.Vector3()), l = Math.hypot(f.x, f.z) || 1, fx = f.x / l, fz = f.z / l;
    for (const k of held) { const [s, a] = WALK[k]; dx += fx * a - fz * s; dz += fz * a + fx * s; }
  } else if (me.to) { dx = me.to[0] - me.x; dz = me.to[1] - me.z; }
  const l = Math.hypot(dx, dz);
  if (l < 0.01 || (me.to && l < 0.5)) { me.to = null; return; }
  const far = Math.min(28 * dt, me.to ? l : Infinity), free = (x, z) => !blocked(x, z) && !shut(game, run, x, z);
  dx *= far / l; dz *= far / l;
  me.g.rotation.y = Math.atan2(dx, dz);
  if (!free(me.x, me.z) || free(me.x + dx, me.z + dz)) { me.x += dx; me.z += dz; }
  else if (free(me.x + dx, me.z)) me.x += dx;
  else if (free(me.x, me.z + dz)) me.z += dz;
  else me.to = null;
  const edge = SIZE / 2 - 1;
  me.x = Math.max(-edge, Math.min(edge, me.x)); me.z = Math.max(-edge, Math.min(edge, me.z));
}
// Its clock is the frames' own, so a tab put away or a slow device never costs a visitor time.
function playing(_, dt) {
  if (!game) return;
  if (!run) enterGame();
  const t = (played += dt);
  // After a hit they blink for as long as they are safe.
  me.g.visible = !guest && !(t < run.safe && Math.floor(t * 8) % 2);
  if (!guest) {
    walk(dt);
    me.g.position.set(me.x, height(me.x, me.z), me.z);
    visit({ x: me.x / SIZE + 0.5, z: me.z / SIZE + 0.5 });
  }
  const where = {};
  for (const p of game.spots) if (p.a !== undefined && !p.take) { const c = carriers[p.a].position; where[p.a] = [c.x, c.z]; }
  const what = step(game, run, viewer.x, viewer.z, t, where);
  if (what === "back" && game.spawn) { me.x = game.spawn.x; me.z = game.spawn.z; me.to = null; }
  if (what === "got") ring(880);
  if (what === "won") for (const f of [523, 659, 784]) ring(f);
  if (what === "back") ring(196);
  if (what === "hurt") ring(147);
  if (what === "level") parent.postMessage({ agentworld_world: true, kind: "level", went: { to: run.to, n: Object.entries(run.n).map(([n, k]) => ({ n, k })) } }, "*");
  for (const [a, [x, z, up]] of Object.entries(inHands(game, run, viewer.x, viewer.z))) {
    // In their hands, on the side they face; over a guest's head, whose way we aren't told.
    const face = me.g.rotation.y;
    if (up && guest) carriers[a].position.set(x, height(x, z) + 6, z);
    else if (up) carriers[a].position.set(x + Math.sin(face) * 1.9, height(x, z) + 1.8, z + Math.cos(face) * 1.9);
    else carriers[a].position.set(x, height(x, z), z);
  }
  for (const [a, k] of Object.entries(heights(game, run, t))) { const c = carriers[a]; c.visible = k > 0; c.scale.y *= Math.max(k, 0.001); }
  const line = score(game, run, t), says = run.at && t - run.at < 5 ? run.say : run.talk !== null ? "" : run.from === null && !guest ? "WASD, or press the ground, to walk" : run.won !== null ? "Stand on the start to play again" : "", talk = talking(game, run);
  card(board.talk, talk);
  // As someone starts to speak: the page puts its console away, which would cover them.
  if (talk && !speaking) parent.postMessage({ agentworld_world: true, kind: "talk" }, "*");
  speaking = talk !== null;
  const now = line + says + run.hand + JSON.stringify(talk);
  if (now === told) return;
  told = now;
  board.line.textContent = line; board.said.textContent = says;
  parent.postMessage({ agentworld_world: true, kind: "game", game: { score: line, says: run.say, won: run.won !== null, at: [viewer.x, viewer.z], level: here, talk, holding: run.hand === null ? null : game.items[run.hand].name } }, "*");
}

// Agent Galaxy asks for the land as shapes (land.ts): corners, faces, colours, glow and where copies stand, with the
// land's mood. Data only, nothing of this world's code goes with it. Stars, falling rain, the sun and moon, moving
// smoke and cars stay home: the galaxy draws its own from the mood. Shapes of one colour are merged into one (s), so a
// busy land stays a few dozen draws; a mesh as wide as the plot (its ground) stays itself. A model goes as its meshes,
// posed as they stand; one too finely cut for a part stays home.
const MERGE = 20000;
// A texture can't go, so it leaves one colour behind: its average, over the material's own.
const averages = new Map();
function colourOf(m) {
  if (!averages.has(m.map)) {
    const c = new OffscreenCanvas(16, 16).getContext("2d");
    let average = new THREE.Color("#ffffff");
    try {
      c.drawImage(m.map.image, 0, 0, 16, 16);
      const d = c.getImageData(0, 0, 16, 16).data, sum = [0, 0, 0];
      let all = 0;
      for (let i = 0; i < d.length; i += 4) { all += d[i + 3]; for (let n = 0; n < 3; n++) sum[n] += d[i + n] * d[i + 3]; }
      if (all) average.setRGB(...sum.map((v) => v / all / 255), THREE.SRGBColorSpace);
    } catch {} // pixels a canvas can't draw: the material's colour alone
    averages.set(m.map, average);
  }
  return averages.get(m.map).clone().multiply(m.color);
}
function land() {
  for (const f of later.splice(0)) f();
  // As the game begins: what a visitor here has taken or opened stands again (its next frame puts it away).
  for (const c of Object.values(carriers)) { c.visible = true; c.scale.setScalar(1); }
  made.scene.updateMatrixWorld(true);
  windowsOn();
  const parts = [], merged = new Map(), to = (n) => (v) => Math.round(v * n) / n;
  made.scene.traverseVisible((o) => {
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const at = o.isMesh && !o.userData.live && o.geometry.attributes.position;
    if (!at || !m?.color || m.fog === false || at.count > MERGE || o.geometry.index?.count > 120000) return;
    // A model's unlit or glow-mapped surface isn't a lamp: only the kit's own glow.
    const isModel = o.userData.model, e = isModel && m.emissiveMap ? null : m.emissive;
    const glows = m.isMeshBasicMaterial ? (isModel ? 0 : 1.2) : e && m.emissiveIntensity >= 0.3 && e.r + e.g + e.b > 0 ? Math.min(4, m.emissiveIntensity) : 0;
    const look = { c: "#" + (glows && e ? e : isModel && m.map ? colourOf(m) : o.userData.tone ?? m.color).getHexString(), o: m.transparent ? m.opacity : undefined, e: glows || undefined };
    const index = o.geometry.index?.array, count = o.isInstancedMesh ? o.count : 1, one = new THREE.Matrix4(), v = new THREE.Vector3();
    // Riding a mover: its corners go round the mover's spot, and the galaxy moves them.
    let rider = o;
    while (rider && rider.userData.mover === undefined) rider = rider.parent;
    const a = rider?.userData.mover, place = rider ? rider.matrixWorld.clone().invert().multiply(o.matrixWorld) : o.matrixWorld;
    if (rider) look.a = a;
    const own = () => {
      const p = [];
      for (let i = 0; i < at.count; i++) { o.getVertexPosition(i, v).applyMatrix4(place); p.push(v.x, v.y, v.z); }
      parts.push({ p: p.map(to(100)), i: index ? Array.from(index) : undefined, ...look });
    };
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const box = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld);
    const wide = !rider && !o.isInstancedMesh && Math.max(-box.min.x, box.max.x, -box.min.z, box.max.z) >= SIZE * 0.45;
    const key = look.c + look.o + look.e + "@" + a, corners = index ? index.length : at.count;
    // Copies of one shape in one look (every lit window) join into one part, 3000 copies at most.
    if (o.isInstancedMesh) {
      for (let n = 0; n < count; n++) {
        let into = merged.get(key + o.geometry.uuid);
        if (!into || into.m.length >= 48000) {
          const p = [];
          for (let i = 0; i < at.count; i++) p.push(...[at.getX(i), at.getY(i), at.getZ(i)].map(to(100)));
          into = { p, i: index ? Array.from(index) : undefined, ...look, m: [] };
          merged.set(key + o.geometry.uuid, into);
          parts.push(into);
        }
        o.getMatrixAt(n, one);
        into.m.push(...one.premultiply(place).elements.map(to(1000)));
      }
      return;
    }
    if (wide) return own();
    {
      one.copy(place);
      let into = merged.get(key);
      if (!into || into.p.length / 3 + at.count > MERGE || into.i.length + corners > 100000) {
        into = { p: [], i: [], ...look, s: true };
        merged.set(key, into);
        parts.push(into);
      }
      const base = into.p.length / 3;
      for (let i = 0; i < at.count; i++) { o.getVertexPosition(i, v).applyMatrix4(one); into.p.push(...[v.x, v.y, v.z].map(to(100))); }
      for (let i = 0; i < corners; i++) into.i.push(base + (index ? index[i] : i));
    }
  });
  return {
    parts: parts.slice(0, 300), mood: air ? { ...air, smoke: chimneys, cars: flying } : undefined, solid: solid.includes(1) ? solidGrid() : undefined,
    moves: movers.length ? movers : undefined, hop: hop || undefined, chimes: chimes.length ? chimes : undefined, ride: stop ?? undefined, sea,
    game: game ?? undefined, tune: song ?? undefined,
  };
}
addEventListener("message", (e) => {
  if (e.source !== parent || e.data?.agentworld !== true || e.data.ask !== "land" || !made) return;
  // The page asks every half second: up to 12 of them for models, then the land goes as it stands.
  if (coming && waited++ < 24) return;
  parent.postMessage({ agentworld_world: true, kind: "land", land: land() }, "*");
});
`;
