// The sample's page: a guard turns on the spot, you are the pointer, and the line under it says why it can't see you.
import { BUSH, COVERS, GUARD, look, YARD } from "./guard.ts";

const canvas = document.querySelector("canvas")!, g = canvas.getContext("2d")!, says = document.querySelector("output")!, M = canvas.width / YARD.w;
const you = { x: 24, y: 12, crouched: false };
const move = (e: PointerEvent) => { you.x = (e.offsetX / canvas.clientWidth) * YARD.w; you.y = (e.offsetY / canvas.clientHeight) * YARD.h; };
canvas.addEventListener("pointermove", move);
canvas.addEventListener("pointerdown", (e) => { move(e); you.crouched = true; });
for (const up of ["pointerup", "pointercancel"] as const) window.addEventListener(up, () => { you.crouched = false; });
window.addEventListener("keydown", (e) => { if (e.code === "Space") { e.preventDefault(); you.crouched = true; } });
window.addEventListener("keyup", (e) => { if (e.code === "Space") you.crouched = false; });
const disc = (x: number, y: number, r: number, colour: string) => { g.fillStyle = colour; g.beginPath(); g.arc(x * M, y * M, r * M, 0, Math.PI * 2); g.fill(); };
function frame(now: number) {
  const facing = Math.sin(now / 2600) * 1.1, said = look(facing, you.x, you.y, you.crouched);
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = said === "seen" ? "#5a3a34" : "#2c3440";
  g.beginPath(); g.moveTo(GUARD.x * M, GUARD.y * M); g.arc(GUARD.x * M, GUARD.y * M, YARD.range * M, facing - YARD.half, facing + YARD.half); g.fill();
  disc(BUSH.x, BUSH.y, BUSH.r, "#4f7a5b");
  for (const c of COVERS) disc(c.x, c.y, c.r, c.tall > 2 ? "#8b93a1" : "#6b5a44");
  disc(GUARD.x, GUARD.y, 0.6, "#7fb4a2");
  disc(you.x, you.y, you.crouched ? 0.4 : 0.6, said === "seen" ? "#e0654f" : "#e0a458");
  says.textContent = said === "seen" ? "Seen!" : `Not seen: ${said}.`;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
