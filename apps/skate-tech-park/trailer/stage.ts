// The trailer's stage, run inside the game's own page on its dev server (shoot.ts opens it, one page per park). It takes
// the ride from the game (skateTechPark.film()) and puts it on the film's clock: every line is ridden by the real sim, from
// moves an agent could send (src/agent.ts), so a trick on screen is a trick landed. The cameras, cuts and words are data in
// film.json, a shot list (@rustybuns/util/lab/shotlist); rides.ts says where each line starts and what it does.
import { clamp, lerp } from "@rustybuns/util";
import { compile } from "@rustybuns/util/lab/shotlist";
import type { Level } from "../src/level.ts";
import { Driver, holdOf } from "../src/agent.ts";
import type { FilmCam } from "../src/main.ts";
import { DT, IDLE, start, step, type State } from "../src/sim.ts";
import film from "./film.json";
import { RIDES, type Ride } from "./rides.ts";
import { TIMELINE as T } from "./timeline.ts";

/** What the page lends (`skateTechPark.film()` in src/main.ts). */
interface Page { level: Level; driver: Driver; state: () => State; swap: () => void; put: (p: Ride["at"], ms: number) => void; draw: (ms: number, cam: FilmCam | null) => void }
/** What a frame shows, for the score's clacks and the check that nobody fell. */
export interface Seen { air: boolean; grind: boolean; bail: boolean; trick: string }

const FRAME = 1000 / 30;
/** Each take's ride (its note: "<ride> <second of the ride it starts at> [<second its cameras stand at, as a ride's `stay`>]") and the world's second it starts at. */
export const TAKES = film.takes.map((t) => {
  const [name = "", from = "0", stay] = t.note.split(" ");
  return { name, ride: RIDES[name]!, from: Number(from), stay: stay ? Number(stay) : RIDES[name]!.stay, slow: "slow" in t && typeof t.slow === "number" ? t.slow : 1, seconds: t.seconds, start: 0, world: 0 };
});
for (const [i, t] of TAKES.entries()) if (i) { const p = TAKES[i - 1]!; t.start = p.start + p.seconds; t.world = p.world + p.seconds * p.slow; }
export const takeAt = (t: number) => TAKES[TAKES.findLastIndex((x) => t >= x.start - 1e-6)]!;

/** The page a ride is shot on: its park, in the film's weather. */
export const placeOf = (r: Ride) => `${r.park}&weather=${r.weather}`;

type P3 = [x: number, y: number, z: number];
/** A ride as a path, ridden ahead of the camera so the camera knows where the board is going. */
function pathOf(ride: Ride, level: Level): P3[] {
  const driver = new Driver(), out: P3[] = [];
  const s: State = { ...start(ride.at.x, ride.at.z, ride.at.yaw, level), speed: ride.at.speed, vx: Math.sin(ride.at.yaw) * ride.at.speed, vz: Math.cos(ride.at.yaw) * ride.at.speed };
  void driver.ride(ride.moves.map(holdOf));
  for (let i = 0; i < 12 / DT; i++) { out.push([s.x, s.y, s.z]); step(s, { ...IDLE, ...driver.next() }, level); }
  return out;
}
const along = (path: P3[], t: number): P3 => {
  const f = clamp(t / DT, 0, path.length - 1.001), i = Math.floor(f), a = path[i]!, b = path[i + 1]!;
  return [lerp(a[0], b[0], f - i), lerp(a[1], b[1], f - i), lerp(a[2], b[2], f - i)];
};
/** The path with its bumps taken out, `w` seconds either side: what a camera follows. */
const smooth = (path: P3[], t: number, w: number): P3 => {
  const sum: P3 = [0, 0, 0], n = 12;
  for (let k = 0; k <= n; k++) { const p = along(path, Math.max(0, t + (k / n * 2 - 1) * w)); for (const j of [0, 1, 2] as const) sum[j] += p[j] / (n + 1); }
  return sum;
};

/** The words over the picture, and the game's own trick call. */
const CSS = `body > *:not(#view, #film, #trick, #combo) { display: none !important }
#film, #film * { box-sizing: border-box } #film { position: fixed; inset: 0; z-index: 99; pointer-events: none; color: var(--paper) }
#film .over, #film [data-words] { position: absolute; inset: 0 } #film .over { opacity: 0 }
#film .say { position: absolute; left: 88px; bottom: 76px; font: 900 104px/1 system-ui, sans-serif; letter-spacing: -.02em; text-shadow: 6px 6px 0 var(--ink) }
#film .say small { display: block; margin-top: 16px; font: 800 48px/1.15 system-ui, sans-serif; text-shadow: 3px 3px 0 var(--ink) }
#film .name { position: absolute; inset: 0; display: grid; place-content: start center; justify-items: center; padding-top: 110px; text-align: center; white-space: nowrap; font: 900 190px/1 system-ui, sans-serif; letter-spacing: -.03em; text-shadow: 10px 10px 0 var(--ink) }
#film .name small { position: absolute; bottom: 84px; letter-spacing: 0; font: 800 64px/1.2 system-ui, sans-serif; text-shadow: 4px 4px 0 var(--ink) }
#trick { transition: none !important; top: 72px !important; left: auto !important; right: 88px; transform: none !important; font-size: 60px !important; z-index: 98 }
#combo { top: 152px !important; left: auto !important; right: 88px; transform: none !important; font-size: 30px !important; padding: 6px 18px !important; max-width: 1100px !important; z-index: 98 }`;

/** The film as its shot list compiles it, with the cameras of the rides at one place. */
export function shots(level: Level, place: string) {
  const paths = new Map<string, P3[]>();
  for (const [name, r] of Object.entries(RIDES)) if (placeOf(r) === place) paths.set(name, pathOf(r, level));
  /** An anchor is a mark (rides.ts) on whichever ride the take is on: right of, above and back from the board, facing its landmark. */
  return compile(film, (what) => {
    if (what !== "board" && !TAKES.every((t) => t.ride.marks[what])) return undefined;
    return (world: number) => {
      const take = TAKES.findLast((t) => world >= t.world - 1e-6) ?? TAKES[0]!, { ride } = take, path = paths.get(take.name);
      if (!path) return { x: 0, y: 0, z: 0 }; // another page's park
      const now = take.from + world - take.world - DT, t = what === "board" ? now : take.stay ?? now; // the page shows the board one step behind
      if (what === "board") { const [x, y, z] = along(path, t); return { x, y, z }; }
      const [right, up, back] = ride.marks[what]!, [x, , z] = smooth(path, t, 0.12);
      const y = lerp(smooth(path, t, 0.5)[1], along(path, t)[1], 0.55); // a big air stays in the frame, and still leaves the ground
      const fx = Math.sin(ride.face), fz = Math.cos(ride.face);
      return { x: x - fz * right - fx * back, y: y + up, z: z + fx * right - fz * back };
    };
  });
}

export async function mount(page: Page, place: string) {
  const c = shots(page.level, place);
  const style = document.createElement("style"); style.textContent = CSS;
  const box = document.createElement("div"); box.id = "film";
  box.innerHTML = `<div class="over" data-dip style="background:#000"></div><div class="over" data-flash style="background:#fff6e0"></div><div data-words></div>`;
  document.head.append(style); document.body.append(box);
  const layer = (sel: string) => box.querySelector<HTMLElement>(sel)!;
  const dip = layer("[data-dip]"), flash = layer("[data-flash]"), words = layer("[data-words]");

  let ms = performance.now(), on: (typeof TAKES)[number] | null = null, last = 0, car = false, fell = false;
  const wear = (roadster: boolean) => { if (roadster !== car) page.swap(); car = roadster; };
  const swapped = (t: number) => c.scene.cues.some(([at, cue]) => cue === "swap" && t >= at - 1e-6);
  const camAt = (t: number): FilmCam => { const s = c.reel.at(t); return { from: [s.from.x, s.from.y, s.from.z], at: [s.at.x, s.at.y, s.at.z], fov: s.fov ?? 45, roll: s.roll }; };
  const draw = (t: number): Seen => {
    const take = takeAt(t), cam = camAt(Math.max(take.start, t));
    // A new shot, or a jump inside one: ride the line up to here from its start, then let the ground near the camera fill in.
    if (take !== on || Math.abs(t - last - 1 / 30) > 0.01) {
      on = take; fell = false; page.driver.stop(); wear(swapped(t));
      page.put(take.ride.at, ms); void page.driver.ride(take.ride.moves.map(holdOf));
      const lead = take.from + (t - take.start) * take.slow;
      for (let k = Math.ceil(lead * 30); k > 0; k--) { ms += lead * 1000 / Math.ceil(lead * 30); page.draw(ms, cam); fell ||= page.state().bail > 0; }
      for (let k = 0; k < 40; k++) page.draw(ms, cam);
    } else { wear(swapped(t)); ms += FRAME * take.slow; page.draw(ms, cam); }
    last = t;
    const l = c.scene.look?.(t), join = c.reel.at(t), s = page.state();
    dip.style.opacity = String(Math.max(join.dip, l?.dip ?? 0)); flash.style.opacity = String(Math.max(join.flash, l?.flash ?? 0));
    const card = c.scene.cards?.find(([a, b]) => t >= a && t < b);
    const html = card ? `<div class="${card[2].kind ?? "say"}">${card[2].text}${card[2].sub ? `<small>${card[2].sub}</small>` : ""}</div>` : "";
    if (words.dataset.html !== html) { words.innerHTML = html; words.dataset.html = html; }
    if (card) {
      const u = Math.min(1, (t - card[0]) / 0.16), e = 1 - (1 - u) ** 3;
      words.style.opacity = String(Math.min(e, (card[1] - t) / 0.1)); words.style.transform = `translateX(${(1 - e) * -60}px)`;
    }
    const trick = document.getElementById("trick")!;
    const combo = document.getElementById("combo")!, quiet = t < T.drop || t >= T.swap; // no calls over the opening, nor the board's last score over the car
    const over = s.air && /slide|grind|50-50/i.test(trick.textContent ?? ""); // a grind's name goes when the board leaves the rail
    if (quiet || over) trick.style.opacity = "0";
    combo.style.opacity = quiet || over || !combo.textContent ? "0" : "1";
    return { air: s.air, grind: s.grind >= 0, bail: fell || s.bail > 0, trick: trick.style.opacity === "0" ? "" : trick.textContent ?? "" };
  };
  /** Draws second `t` and answers once it is on the screen. */
  return (t: number) => new Promise<Seen>((ok) => requestAnimationFrame(() => { const seen = draw(t); requestAnimationFrame(() => ok(seen)); }));
}
