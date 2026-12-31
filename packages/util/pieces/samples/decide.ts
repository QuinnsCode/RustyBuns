// The sample's page: walk with the arrow keys or your finger, drop bread with Space or a second tap.
import { Steps } from "../../src/steps.ts";
import { SIZE, STEP, lawn, step, type Spot } from "./geese.ts";

const canvas = document.querySelector("canvas")!, g = canvas.getContext("2d")!, says = document.querySelector("ol")!, drop = document.querySelector("button")!;
const l = lawn(), steps = new Steps(STEP, 0.25), held = new Set<string>(), K = canvas.width / SIZE.x;
let to: Spot | null = null;
const bread = () => { if (l.bread.length < 5) l.bread.push({ ...l.you }); };
const place = (e: PointerEvent) => { const b = canvas.getBoundingClientRect(); to = { x: ((e.clientX - b.left) / b.width) * SIZE.x, y: ((e.clientY - b.top) / b.height) * SIZE.y }; };
canvas.addEventListener("pointerdown", place);
canvas.addEventListener("pointermove", (e) => { if (e.buttons) place(e); });
drop.addEventListener("click", bread);
window.addEventListener("keydown", (e) => { if (e.code === "Space" && !e.repeat && e.target !== drop) { e.preventDefault(); bread(); } else if (e.key.startsWith("Arrow")) { e.preventDefault(); held.add(e.key); to = null; } });
window.addEventListener("keyup", (e) => held.delete(e.key));
const on = (k: string) => (held.has(k) ? 1 : 0);
function walk(): Spot {
  if (to) { const x = to.x - l.you.x, y = to.y - l.you.y; if (Math.abs(x) + Math.abs(y) < 0.2) to = null; return { x, y }; }
  return { x: on("ArrowRight") - on("ArrowLeft"), y: on("ArrowDown") - on("ArrowUp") };
}
const dot = (s: Spot, r: number, colour: string) => { g.fillStyle = colour; g.beginPath(); g.arc(s.x * K, s.y * K, r, 0, Math.PI * 2); g.fill(); };
const lines = l.geese.map(() => says.appendChild(document.createElement("li")));

let last = performance.now();
function frame(now: number) {
  steps.add((now - last) / 1000); last = now;
  while (steps.next()) step(l, walk());
  g.clearRect(0, 0, canvas.width, canvas.height);
  for (const b of l.bread) dot(b, 5, "#e0a458");
  dot(l.you, 13, "#7fb4a2");
  l.geese.forEach((o, i) => {
    dot(o, 12, "#f2efe6");
    g.fillStyle = "#14171c"; g.font = "700 14px system-ui"; g.textAlign = "center"; g.fillText(String(i + 1), o.x * K, o.y * K + 5);
    const c = o.doing, text = c ? `${c.option.kind}: ${c.why().slice(0, 2).map((r) => `${r.why} ${r.by > 0 ? "+" : "−"}${Math.abs(r.by).toFixed(1)}`).join(", ")}` : "thinking";
    const line = lines[i]; if (line && line.textContent !== text) line.textContent = text;
  });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
