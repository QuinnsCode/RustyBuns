// The sample's page: you hide in the middle, and the light you drag is what is looking for you. Closer is worse.
import { Dread } from "../../src/dread.ts";

const canvas = document.querySelector("canvas")!, g = canvas.getContext("2d")!;
const you = { x: canvas.width / 2, y: canvas.height / 2 }, light = { x: 40, y: 40 };
const METRE = 4; // pixels
let card: AudioContext | null = null, was = 0;
const dread = new Dread({ card: () => (card ??= new AudioContext()) });
const move = (e: PointerEvent) => {
  const box = canvas.getBoundingClientRect();
  light.x = ((e.clientX - box.left) / box.width) * canvas.width;
  light.y = ((e.clientY - box.top) / box.height) * canvas.height;
};
canvas.addEventListener("pointerdown", (e) => { card ??= new AudioContext(); void card.resume(); canvas.setPointerCapture(e.pointerId); move(e); });
canvas.addEventListener("pointermove", (e) => { if (e.buttons) move(e); });

function frame() {
  const far = Math.hypot(light.x - you.x, light.y - you.y) / METRE, threat = Math.min(1, Math.max(0.1, (70 - far) / 60));
  if (card) {
    dread.update({ on: true, threat, night: true, heart: true });
    if (threat > 0.75 && was <= 0.75) dread.stinger();
    was = threat;
  }
  g.clearRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = "#e0a458"; g.globalAlpha = 0.25;
  g.beginPath(); g.arc(light.x, light.y, 60, 0, Math.PI * 2); g.fill();
  g.globalAlpha = 1;
  g.beginPath(); g.arc(light.x, light.y, 8, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#7fb4a2";
  g.beginPath(); g.arc(you.x, you.y, 8 + threat * 4, 0, Math.PI * 2); g.fill();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
