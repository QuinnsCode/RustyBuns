// The sample's page: three arrows face your pointer, two with the piece and one the way that goes wrong.
import { turnAtMost, turnToward } from "../../src/angle.ts";

const canvas = document.querySelector("canvas")!, g = canvas.getContext("2d")!, at = { x: 320, y: 60 };
const arrows = [
  { x: 130, color: "#7fb4a2", yaw: 0, turn: (yaw: number, to: number, dt: number) => turnAtMost(yaw, to, 3 * dt) },
  { x: 320, color: "#e0a458", yaw: 0, turn: (yaw: number, to: number, dt: number) => turnToward(yaw, to, 1 - Math.exp(-6 * dt)) },
  { x: 510, color: "#77808c", yaw: 0, turn: (yaw: number, to: number, dt: number) => yaw + (to - yaw) * (1 - Math.exp(-6 * dt)) },
];
canvas.addEventListener("pointermove", (e) => {
  const k = canvas.width / canvas.clientWidth;
  at.x = e.offsetX * k; at.y = e.offsetY * k;
});
let last = performance.now();
function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  g.clearRect(0, 0, canvas.width, canvas.height);
  for (const a of arrows) {
    a.yaw = a.turn(a.yaw, Math.atan2(at.y - 180, at.x - a.x), dt);
    g.save(); g.translate(a.x, 180); g.rotate(a.yaw);
    g.fillStyle = a.color;
    g.beginPath(); g.moveTo(52, 0); g.lineTo(-30, 26); g.lineTo(-16, 0); g.lineTo(-30, -26); g.closePath(); g.fill();
    g.restore();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
