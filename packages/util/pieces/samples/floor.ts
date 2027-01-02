// The sample's page: walk to the pointer. Crates push you round them, the pond slows you, the path speeds you up.
import { CRATES, PATH, POND, YOU, ground, walk } from "./yard.ts";

const canvas = document.querySelector("canvas")!, g = canvas.getContext("2d")!, you = { x: 60, z: 60 }, to = { x: 60, z: 60 };
const SPEED = { pond: 70, path: 300, grass: 170 }, COLOR = { pond: "#7db4d8", path: "#e0a458", grass: "#7fb4a2" };
const aim = (e: PointerEvent) => { const k = canvas.width / canvas.clientWidth; to.x = e.offsetX * k; to.z = e.offsetY * k; };
canvas.addEventListener("pointermove", aim);
canvas.addEventListener("pointerdown", aim);
const trace = (pts: readonly (readonly [number, number])[]) => { g.beginPath(); for (const [x, z] of pts) g.lineTo(x, z); };
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000), dx = to.x - you.x, dz = to.z - you.z, far = Math.hypot(dx, dz), on = ground(you);
  last = now;
  if (far > 1) { const go = Math.min(1, (SPEED[on] * dt) / far); walk(you, dx * go, dz * go); }
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.lineJoin = g.lineCap = "round";
  trace(PATH); g.strokeStyle = "#4a4236"; g.lineWidth = 24; g.stroke();
  trace(POND); g.closePath(); g.fillStyle = "#27465a"; g.fill();
  g.fillStyle = "#6b7280";
  for (const c of CRATES) { g.save(); g.translate(c.cx, c.cz); g.rotate(-c.turn); g.fillRect(-c.hw, -c.hd, c.hw * 2, c.hd * 2); g.restore(); }
  g.fillStyle = COLOR[on]; g.beginPath(); g.arc(you.x, you.z, YOU, 0, Math.PI * 2); g.fill();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
