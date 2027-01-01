// The sample's page: stand still, look round with a drag, and follow the marker to the gold post.
import { edgeMarker } from "../../src/edge.ts";

const canvas = document.querySelector("canvas")!, g = canvas.getContext("2d")!, W = canvas.width, H = canvas.height, LENS = 1.4;
const posts = Array.from({ length: 16 }, (_, i) => ({ x: Math.sin(i * 0.39) * (9 + (i % 4) * 4), z: Math.cos(i * 0.39) * (9 + (i % 4) * 4), gold: i === 9 }));
let yaw = 0;
canvas.addEventListener("pointerdown", (e) => canvas.setPointerCapture(e.pointerId));
canvas.addEventListener("pointermove", (e) => { if (e.buttons) { yaw -= e.movementX * 0.006; draw(); } });

/** What a real camera's project() gives: x and y from -1 to 1, z over 1 when it is behind you. */
function project(p: { x: number; z: number }, up: number) {
  const right = p.x * Math.cos(yaw) - p.z * Math.sin(yaw), ahead = p.x * Math.sin(yaw) + p.z * Math.cos(yaw), d = Math.abs(ahead) < 1e-3 ? 1e-3 : ahead;
  return { x: (right / d) * LENS * (H / W), y: (up / d) * LENS, z: ahead > 0 ? 0.9 : 1.1 };
}
function draw() {
  g.clearRect(0, 0, W, H);
  for (const p of posts) {
    const foot = project(p, -1.6), top = project(p, 0.9);
    if (foot.z > 1) continue;
    g.strokeStyle = p.gold ? "#e0a458" : "#4b5563"; g.lineWidth = p.gold ? 8 : 5; g.lineCap = "round";
    g.beginPath(); g.moveTo((foot.x + 1) * W / 2, (1 - foot.y) * H / 2); g.lineTo((top.x + 1) * W / 2, (1 - top.y) * H / 2); g.stroke();
  }
  const m = edgeMarker(project(posts[9]!, 1.6), W, H, { side: 34, top: 34, bottom: 34 });
  g.save(); g.translate(m.x, m.y); g.rotate(m.off ? m.angle : Math.PI / 2);
  g.fillStyle = "#e0a458"; g.beginPath(); g.moveTo(16, 0); g.lineTo(-9, 11); g.lineTo(-4, 0); g.lineTo(-9, -11); g.closePath(); g.fill();
  g.restore();
}
draw();
