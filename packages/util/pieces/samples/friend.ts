// The sample's page: the same updates drawn twice, just as they arrive and through the piece.
import { Friend, type Place } from "../../src/friend.ts";
import { NET, updates } from "./walker.ts";

const canvas = document.querySelector("canvas")!, g = canvas.getContext("2d")!, M = 22, LONG = 80_000;
const post = updates(LONG);
let friend = new Friend(NET.behind, NET.coast), next = 0, began = performance.now(), raw: Place = post[0]!;
function draw(p: Place, y: number, colour: string) {
  const x = canvas.width / 2 + p.x * M, z = y + p.z * M;
  g.fillStyle = colour; g.beginPath(); g.arc(x, z, 12, 0, Math.PI * 2); g.fill();
  g.strokeStyle = colour; g.lineWidth = 4; g.beginPath(); g.moveTo(x, z); g.lineTo(x + Math.cos(p.yaw) * 22, z + Math.sin(p.yaw) * 22); g.stroke();
}
function frame(now: number) {
  let t = now - began;
  if (t > LONG) { began = now; t = 0; next = 0; friend = new Friend(NET.behind, NET.coast); }
  for (let u = post[next]; u && u.at <= t; u = post[++next]) { friend.hear(u, u.at, u.moving); raw = u; }
  g.clearRect(0, 0, canvas.width, canvas.height);
  draw(raw, 95, "#e0a458");
  const p = friend.at(t);
  if (p) draw(p, 265, "#7fb4a2");
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
