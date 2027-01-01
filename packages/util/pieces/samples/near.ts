// The sample's page: two thousand bodies follow the pointer and keep off each other, each looking only at its neighbours.
import { type Dot, settle } from "./crowd.ts";

const canvas = document.querySelector("canvas")!, g = canvas.getContext("2d")!, says = document.querySelector("output")!, W = canvas.width, H = canvas.height;
const dots: Dot[] = Array.from({ length: 2000 }, () => ({ x: Math.random() * W, z: Math.random() * H, pushed: false })), to = { x: W / 2, z: H / 2 };
const aim = (e: PointerEvent) => { const k = W / canvas.clientWidth; to.x = e.offsetX * k; to.z = e.offsetY * k; };
canvas.addEventListener("pointermove", aim);
canvas.addEventListener("pointerdown", aim);
let last = performance.now(), told = 0;
function frame(now: number) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const d of dots) { const far = Math.hypot(to.x - d.x, to.z - d.z) || 1, go = Math.min(1, (12 * dt) / far); d.x += (to.x - d.x) * go; d.z += (to.z - d.z) * go; }
  const looked = settle(dots, W, H);
  g.clearRect(0, 0, W, H);
  for (const d of dots) { g.fillStyle = d.pushed ? "#e0a458" : "#7fb4a2"; g.fillRect(d.x - 1.5, d.z - 1.5, 3, 3); }
  if (now - told > 500) { told = now; says.textContent = `${looked.toLocaleString("en")} pairs looked at, not ${(dots.length ** 2).toLocaleString("en")}`; }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
