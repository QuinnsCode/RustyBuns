// The opening film, for working on it: `bun run dev`, then /film.html plays it (space stops and starts it, the arrows
// jump a scene, Home goes back to the start). /film.html?shot=1 to 8 holds one scene still instead: &t=0.5 is how far
// through it, &words=0 leaves the lettering off. The game doesn't open this page or link to it.
import * as THREE from "three";
import { OPENING, type Shot } from "./battle/film.ts";
import { camera35 } from "./film/grade.ts";

const q = new URLSearchParams(location.search), host = document.getElementById("film")!, canvas = host.querySelector("canvas")!, one = q.get("shot");
const words = q.get("words") !== "0", starts = OPENING.map((_, i) => OPENING.slice(0, i).reduce((n, s) => n + s.dur, 0)), total = OPENING.reduce((n, s) => n + s.dur, 0);
const renderer = new THREE.WebGLRenderer({ canvas });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
// ?fine=2 draws every pixel from four, for stills and the final render.
const film = camera35(renderer, Number(q.get("fine") ?? 1));

const ui = document.createElement("div");
ui.innerHTML = `<div class="film-black"></div><div class="cut-bar top"></div><div class="cut-bar bottom"></div><div class="cut-title"><b></b></div><div class="cut-caption"><b></b><span></span></div>`;
host.append(ui);
const find = (sel: string) => ui.querySelector<HTMLElement>(sel)!;
/** A line's text, with each s p e l l e d  out word in an <i> that never splits over two rows (a phone is narrow). */
const lineParts = (line: string) => line.split(/((?<!\S)(?:\S ){2,}\S(?!\S))/).map((s, i) => i % 2 ? Object.assign(document.createElement("i"), { textContent: s }) : s);
/** The line, its second row in a span of its own that holds its place until it is said. */
const lineRows = (line: string) => {
  const cut = line.indexOf("\n"), later = document.createElement("span");
  if (cut < 0) return lineParts(line);
  later.className = "row2", later.append(...lineParts(line.slice(cut)));
  return [...lineParts(line.slice(0, cut)), later];
};
const title = find(".cut-title"), caption = find(".cut-caption"), black = find(".film-black");

/** One scene, built and ready: its own world, camera and light, and a way to put it at a time. */
function ready(shot: Shot) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.05, 8000), pose = shot.build({ renderer, scene, camera });
  const { toneMapping, toneMappingExposure } = renderer;
  let was = -9;
  return {
    shot,
    draw(t: number) {
      renderer.toneMapping = toneMapping, renderer.toneMappingExposure = toneMappingExposure;
      camera.aspect = innerWidth / innerHeight;
      // Walks are made of steps, so a jump is walked up to.
      if (t < was || t - was > 0.2) for (let s = Math.max(0, t - 0.8); s < t; s += 1 / 30) pose(s);
      pose(was = t);
      camera.updateProjectionMatrix();
      film.shoot(scene, camera, t, toneMappingExposure);
    },
  };
}
const sets = new Map<Shot, ReturnType<typeof ready>>();
const set = (shot: Shot) => { let s = sets.get(shot); if (!s) sets.set(shot, s = ready(shot)); return s; };

let shown: Shot | undefined;
function letter(shot: Shot, t: number) {
  if (shot !== shown) {
    shown = shot, ui.className = `cut ${shot.faction}`;
    title.querySelector("b")!.textContent = shot.title ?? "", caption.querySelector("b")!.textContent = shot.who, caption.querySelector("span")!.replaceChildren(...lineRows(shot.line));
  }
  const within = (span: readonly [number, number] | undefined) => words && !!span && t >= span[0] && t < span[1] + 1e-6;
  caption.classList.toggle("show", within(shot.say)), title.classList.toggle("show", !!shot.title && within(shot.name));
  const row2 = caption.querySelector<HTMLElement>(".row2");
  if (row2) row2.style.visibility = t >= (shot.row2 ?? 0) ? "" : "hidden";
  black.style.opacity = String(shot.black?.(t) ?? 0);
}
function show(shot: Shot, t: number) { set(shot).draw(t), letter(shot, t); }
/** The whole film at a time in seconds. */
function seek(at: number) {
  const i = Math.max(0, starts.findLastIndex((s) => s <= at)), shot = OPENING[i]!;
  show(shot, Math.min(shot.dur, at - starts[i]!));
}
const size = () => { renderer.setSize(innerWidth, innerHeight, false), film.size(canvas.width, canvas.height); };

size();
await document.fonts.ready;
if (one) {
  const shot = OPENING[Math.max(0, Math.min(OPENING.length - 1, Number(one) - 1))]!, t = Number(q.get("t") ?? shot.still) * shot.dur;
  addEventListener("resize", () => { size(), show(shot, t); });
  show(shot, t);
} else {
  // Everything is built and drawn once before it starts, so no cut waits on a world.
  for (const shot of OPENING) show(shot, 0), await new Promise((r) => setTimeout(r));
  let at = 0, on = q.get("play") !== "0", last = performance.now();
  const jump = (by: number) => { const i = starts.findLastIndex((s) => s <= at); at = starts[Math.max(0, Math.min(OPENING.length - 1, i + by))]!; };
  addEventListener("resize", size);
  document.addEventListener("keydown", (e) => {
    if (e.key === " ") on = !on;
    else if (e.key === "ArrowRight") jump(1);
    else if (e.key === "ArrowLeft") jump(-1);
    else if (e.key === "Home") at = 0;
    else return;
    e.preventDefault();
  });
  // A camera script (scripts/film-clip.ts) drives it a frame at a time.
  if (q.get("play") === "0") Object.assign(window, { film: { total, starts, seek } });
  else {
    last = performance.now();
    renderer.setAnimationLoop((now) => {
      if (on) at = Math.min(total, at + Math.min(0.1, Math.max(0, now - last) / 1000));
      last = now, seek(at);
    });
  }
}
document.documentElement.dataset.ready = "1";
