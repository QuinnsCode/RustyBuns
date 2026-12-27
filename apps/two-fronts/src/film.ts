// The opening film, one still per scene, for working on it: `bun run dev`, then /film.html?shot=1 to 8 (&t=0.5 is how
// far through the scene, &words=0 leaves the lettering off). The game doesn't open this page or link to it.
import * as THREE from "three";
import { OPENING } from "./battle/film.ts";

const q = new URLSearchParams(location.search), host = document.getElementById("film")!, canvas = host.querySelector("canvas")!;
const shot = OPENING[Math.max(0, Math.min(OPENING.length - 1, Number(q.get("shot") ?? 1) - 1))]!, at = Number(q.get("t") ?? shot.still) * shot.dur;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(40, 1, 0.05, 8000);
const pose = shot.build({ renderer, scene, camera });

const ui = document.createElement("div");
ui.className = `cut ${shot.faction}`;
ui.innerHTML = `<div class="cut-bar top"></div><div class="cut-bar bottom"></div><div class="cut-title"><b></b></div><div class="cut-caption"><b></b><span></span></div>`;
const put = (sel: string, text: string) => { ui.querySelector(sel)!.textContent = text; };
put(".cut-title b", shot.title ?? ""), put(".cut-caption b", shot.who), put(".cut-caption span", shot.line);
if (q.get("words") !== "0") ui.querySelector(".cut-caption")!.classList.add("show"), shot.title && ui.querySelector(".cut-title")!.classList.add("show");
host.append(ui);

const draw = () => {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  pose(at);
  renderer.render(scene, camera);
};
addEventListener("resize", draw);
await document.fonts.ready;
draw();
document.documentElement.dataset.ready = "1";
