// The page: ticks the Blood sim 60 times a second, hands it the keys or the pointer, draws what it says.
// `window.bloodGame` is the harness: `state()` says what is on screen, `play(seed)` starts a given night.
import { Steps } from "@rustybuns/util/steps";
import { addCommands, howToPlay } from "@rustybuns/util/commands";
import { check, num, obj } from "@rustybuns/util/guard";
import { mountPalette } from "@rustybuns/util/palette";
import { drawer, viewOf, type Ring, type Scene } from "./draw.ts";
import { BELL, DAWN, HZ, KNOCK, LIT, OVER, loadSim, type Input, type Night } from "./sim.ts";
import { bell, chime, isMuted, knock, setMuted, wake } from "./sound.ts";
import wasmUrl from "./sim.wasm?url";

const $ = (id: string) => document.getElementById(id)!;
const canvas = document.querySelector("canvas")!, draw = drawer(canvas);
const sim = await loadSim(await (await fetch(wasmUrl)).arrayBuffer());
const calm = matchMedia("(prefers-reduced-motion: reduce)");

let seed = newSeed(), night: Night, playing = false, clock = 0, last = performance.now();
const steps = new Steps(1 / HZ, .1);
let rings: Ring[] = [], trail: Scene["wake"] = [];
function newSeed() { return Math.floor(Math.random() * 1e6) + 1; }
sim.start(seed); night = sim.read();

const BEST = "blood-game.best", Best = obj({ left: num(0, 90) });
function best(): number { try { return check(Best, JSON.parse(localStorage.getItem(BEST) ?? "null"))?.left ?? 0; } catch { return 0; } }
const left = () => Math.ceil((DAWN - night.tick) / HZ);

const keys = new Set<string>();
let finger: { x: number; y: number } | null = null;
const WAYS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1] };
function input(): Input {
  let x = 0, y = 0;
  for (const k of keys) { x += WAYS[k]![0]; y += WAYS[k]![1]; }
  if (x || y) return { how: "way", x, y };
  if (!finger) return { how: "none" };
  const v = viewOf(canvas.clientWidth, canvas.clientHeight);
  return { how: "to", x: (finger.x - v.left) / v.scale, y: (finger.y - v.top) / v.scale };
}
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement) return;
  if (e.code === "KeyM") setMuted(!isMuted());
  else if (e.code in WAYS && playing) { keys.add(e.code); e.preventDefault(); }
});
window.addEventListener("keyup", (e) => keys.delete(e.code));
window.addEventListener("blur", () => { keys.clear(); finger = null; });
canvas.addEventListener("pointerdown", (e) => { canvas.setPointerCapture(e.pointerId); finger = { x: e.clientX, y: e.clientY }; });
canvas.addEventListener("pointermove", (e) => { if (finger) finger = { x: e.clientX, y: e.clientY }; });
for (const up of ["pointerup", "pointercancel"] as const) canvas.addEventListener(up, () => { finger = null; });

function play(s = newSeed()) {
  seed = s; sim.start(seed); night = sim.read();
  playing = true; steps.clear(); rings = []; trail = []; keys.clear(); finger = null;
  $("card").hidden = true; $("hud").hidden = false; hud();
}
function hud() {
  $("left").textContent = String(left());
  $("clock").classList.toggle("late", left() <= 15);
  const pips = (id: string, n: number, cls: (i: number) => string) => {
    const html = Array.from({ length: n }, (_, i) => `<i class="${cls(i)}"></i>`).join("");
    if ($(id).innerHTML !== html) $(id).innerHTML = html;
  };
  pips("lit", 5, (i) => (i < night.lit ? "on" : ""));
  pips("oil", 3, (i) => (i < 3 - night.knocks ? "" : "off"));
}
function over() {
  playing = false; hud();
  const was = best(), s = left();
  if (night.phase === "won") {
    $("title").textContent = "All five lit";
    $("goal").textContent = `The way in is marked, with ${s} seconds of night to spare.`;
    if (s > was) try { localStorage.setItem(BEST, JSON.stringify({ left: s })); } catch { /* not kept */ }
  } else {
    $("title").textContent = night.phase === "dark" ? "The lantern is out" : "Dawn";
    $("goal").textContent = `You lit ${night.lit} of 5. ${night.phase === "dark" ? "Three knocks spilled the last of the oil." : "The rest stayed dark all night."}`;
  }
  $("best").textContent = best() ? `Your best: ${best()} seconds to spare.` : "";
  $("how").hidden = true; $("play").textContent = "New night"; $("again").hidden = false; $("card").hidden = false; $("play").focus();
}

function tick() {
  sim.tick(input()); night = sim.read(); clock += 1 / HZ;
  const b = night.buoys[night.bell];
  if (night.events & BELL && b) { rings.push({ x: b.x, y: b.y, at: clock, lit: false }); bell(night.bell, b.x - night.x, b.y - night.y); }
  if (night.events & LIT) { rings.push({ x: night.x, y: night.y, at: clock, lit: true }); chime(); }
  if (night.events & KNOCK) knock();
  if (night.tick % 14 === 0 && Math.hypot(night.vx, night.vy) > 2) trail.push({ x: night.x - night.hx * 2, y: night.y - night.hy * 2, at: clock });
  rings = rings.filter((r) => clock - r.at < 1.6); trail = trail.filter((k) => clock - k.at < 2.2);
  if (night.events & OVER) over();
}
function frame(now: number) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (playing) { steps.add(dt); while (playing && steps.next()) tick(); hud(); } else clock += dt;
  // Between ticks the boat is drawn a little further along, so a faster screen stays smooth.
  const on = playing ? steps.owed : 0;
  draw({ night: { ...night, x: night.x + night.vx * on, y: night.y + night.vy * on }, rings, wake: trail, now: clock, calm: calm.matches });
  requestAnimationFrame(frame);
}

$("play").addEventListener("click", () => { wake(); play(); });
$("again").addEventListener("click", () => { wake(); play(seed); });

const words = (id: string) => $(id).textContent ?? "";
const [goal, first] = [words("goal"), words("first")];
const harness = {
  state: () => ({ seed, playing, phase: night.phase, left: left(), lit: night.lit, knocks: night.knocks, x: night.x, y: night.y, sight: night.sight, buoys: night.buoys, rocks: night.rocks.length }),
  play: (s?: number) => { play(s); return harness.state(); },
  /** Runs `n` ticks at once, steered by `steer`: how a test or a picture gets to the middle of a night. */
  run(n: number, steer: (night: Night) => Input = () => ({ how: "none" })) {
    for (let i = 0; i < n && playing; i++) { sim.tick(steer(night)); night = sim.read(); clock += 1 / HZ; if (night.events & OVER) over(); }
    return harness.state();
  },
};
declare global { interface Window { bloodGame: typeof harness } }
window.bloodGame = harness;

addCommands([
  howToPlay("blood_game", () => ({ goal, desktop: words("desktop"), phone: words("phone"), first })),
  { name: "blood_game_start", title: "New night", group: "Play", description: "Start a new night. Answers with the state.", execute: () => harness.play() },
  { name: "blood_game_again", title: "Same night again", group: "Play", description: "Start the same night over: the same rocks, buoys and tide.", execute: () => harness.play(seed) },
  { name: "blood_game_mute", title: "Sound on or off", group: "Play", keys: "M", description: "Turn the bells on or off.", execute: () => { setMuted(!isMuted()); return { muted: isMuted() }; } },
  { name: "blood_game_state", title: "Look at the night", group: "Play", description: "The night now: seed, phase (playing, won, dawn, dark), seconds left, buoys lit, knocks, where the boat and the buoys are.", annotations: { readOnlyHint: true }, execute: () => harness.state() },
]);
mountPalette();
requestAnimationFrame(frame);
