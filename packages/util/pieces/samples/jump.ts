// The sample's page: two runners take the same presses, one with the piece and one without.
import { Steps } from "../../src/steps.ts";
import { floorAt, PLAIN, RUN, run, runner } from "./gaps.ts";

const canvas = document.querySelector("canvas")!, g = canvas.getContext("2d")!, says = document.querySelector("output")!;
const lanes = [{ r: runner(), floor: 130, colour: "#7fb4a2", feel: undefined }, { r: runner(), floor: 280, colour: "#e0a458", feel: PLAIN }];
const steps = new Steps(RUN.step, 0.25), M = 46;
let press = false, held = false, last = performance.now();
const down = () => { press = held = true; }, up = () => { held = false; };
canvas.addEventListener("pointerdown", down);
window.addEventListener("pointerup", up);
window.addEventListener("pointercancel", up);
window.addEventListener("keydown", (e) => { if (e.code === "Space") { e.preventDefault(); if (!e.repeat) down(); } });
window.addEventListener("keyup", (e) => { if (e.code === "Space") up(); });
function frame(now: number) {
  steps.add((now - last) / 1000);
  last = now;
  // The press waits until a step takes it, so none is lost on a frame with no step due.
  while (steps.next()) { for (const l of lanes) run(l.r, press, held, l.feel); press = false; }
  g.clearRect(0, 0, canvas.width, canvas.height);
  for (const { r, floor, colour } of lanes) {
    const from = r.x - 3;
    g.fillStyle = "#3a4250";
    for (let px = 0; px < canvas.width; px += 2) if (floorAt(from + px / M + RUN.every)) g.fillRect(px, floor, 2, 6);
    g.fillStyle = colour;
    g.beginPath(); g.arc(3 * M, floor - 14 - Math.max(-1, r.y) * M, 14, 0, Math.PI * 2); g.fill();
  }
  says.textContent = `Falls: ${lanes[0]!.r.falls} on top, ${lanes[1]!.r.falls} below.`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
