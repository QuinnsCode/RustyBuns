// The sample's page: walk a wood with no end. Nothing is stored; each square is asked what grows on it as it comes into view.
import { cellNoise } from "../../src/cell.ts";
import { treeOn } from "./grove.ts";

const canvas = document.querySelector("canvas")!, g = canvas.getContext("2d")!, SIZE = 32;
let x = 0, y = 0;
function draw() {
  const i0 = Math.floor(x), j0 = Math.floor(y), wide = canvas.width / SIZE + 1, high = canvas.height / SIZE + 1;
  for (let j = j0; j <= j0 + high; j++) for (let i = i0; i <= i0 + wide; i++) {
    g.fillStyle = `hsl(95 24% ${17 + 12 * cellNoise(i / 6, j / 6, 1)}%)`;
    g.fillRect(Math.floor((i - x) * SIZE), Math.floor((j - y) * SIZE), SIZE + 1, SIZE + 1);
  }
  for (let j = j0 - 1; j <= j0 + high; j++) for (let i = i0 - 1; i <= i0 + wide; i++) {
    const t = treeOn(i, j);
    if (!t) continue;
    g.fillStyle = "#7fb4a2";
    g.beginPath(); g.arc((t.x - x) * SIZE, (t.y - y) * SIZE, t.r * SIZE, 0, Math.PI * 2); g.fill();
  }
}
const go = (dx: number, dy: number) => { x += dx; y += dy; draw(); };
canvas.addEventListener("pointerdown", (e) => canvas.setPointerCapture(e.pointerId));
canvas.addEventListener("pointermove", (e) => {
  const scale = canvas.width / canvas.clientWidth / SIZE;
  if (e.buttons) go(-e.movementX * scale, -e.movementY * scale);
});
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
window.addEventListener("keydown", (e) => {
  const way = Object.hasOwn(KEYS, e.key) ? KEYS[e.key] : undefined;
  if (way) { e.preventDefault(); go(...way); }
});
draw();
