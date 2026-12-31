// The sample's page: two copies of one small game, one drawn at every frame and one at only eight a second.
import { Steps } from "../../src/steps.ts";
import { HOP, hop, type Ball } from "./hop.ts";

const canvas = document.querySelector("canvas")!, g = canvas.getContext("2d")!;
const lane = (x: number, every: number) => ({ x, every, wait: 0, ball: { y: 0, vy: 0 } as Ball, was: 0, jump: false, steps: new Steps(HOP.step, 0.25) });
const lanes = [lane(200, 0), lane(440, 1 / 8)];
const jump = () => { for (const l of lanes) l.jump = true; };
canvas.addEventListener("pointerdown", jump);
window.addEventListener("keydown", (e) => { if (e.code === "Space" && !e.repeat) { e.preventDefault(); jump(); } });

let last = performance.now();
function frame(now: number) {
  const dt = (now - last) / 1000;
  last = now;
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = "#3a4250"; g.fillRect(60, 280, 520, 4);
  for (const l of lanes) {
    l.wait += dt;
    if (l.wait >= l.every) {
      l.steps.add(l.wait);
      l.wait = 0;
      // The press waits in `jump` until a step takes it, so none is lost on a frame with no step due.
      while (l.steps.next()) { l.was = l.ball.y; hop(l.ball, l.jump); l.jump = false; }
    }
    const y = l.was + (l.ball.y - l.was) * l.steps.part;
    g.fillStyle = l.every ? "#e0a458" : "#7fb4a2";
    g.beginPath(); g.arc(l.x, 260 - y * 70, 20, 0, Math.PI * 2); g.fill();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
