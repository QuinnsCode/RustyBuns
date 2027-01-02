// The sample's page: blasts around you, heard from where they are. A near one leaves you half deaf for a while.
import { type Effect, effects, place } from "../../src/sound.ts";

const BLAST: Effect = { tone: { wave: "sine", from: 120, to: 38 }, noise: 320, seconds: 0.7, volume: 0.45 };
const RING: Effect = { tone: { wave: "sine", from: 5200, to: 5000 }, seconds: 2.5, volume: 0.06 };
const REACH = 80, NEAR = 15, METRE = 4; // metres, metres, pixels a metre

const canvas = document.querySelector("canvas")!, g = canvas.getContext("2d")!, fx = effects();
const blasts: { x: number; y: number; age: number }[] = [];
let deaf = 0;
canvas.addEventListener("pointerdown", (e) => {
  const box = canvas.getBoundingClientRect();
  const x = ((e.clientX - box.left) / box.width) * canvas.width, y = ((e.clientY - box.top) / box.height) * canvas.height;
  const dx = (x - canvas.width / 2) / METRE, dz = (y - canvas.height / 2) / METRE, { vol, pan } = place(dx, dz, 0, REACH);
  fx.play(BLAST, vol, pan);
  if (Math.hypot(dx, dz) < NEAR) { deaf = 1; fx.play(RING, 1, 0, true); }
  blasts.push({ x, y, age: 0 });
});

let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  deaf = Math.max(0, deaf - dt / 3);
  fx.muffle(deaf);
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.strokeStyle = "#e0a458";
  for (const b of blasts) { b.age += dt; g.globalAlpha = Math.max(0, 1 - b.age); g.beginPath(); g.arc(b.x, b.y, 8 + b.age * 60, 0, Math.PI * 2); g.stroke(); }
  while (blasts[0] && blasts[0].age > 1) blasts.shift();
  g.globalAlpha = 1 - deaf * 0.7;
  g.fillStyle = "#7fb4a2";
  g.beginPath(); g.arc(canvas.width / 2, canvas.height / 2, 8, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
