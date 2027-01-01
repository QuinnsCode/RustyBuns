// Where a camera stands so you see the thing the moment is about (#8482). The words take part of the picture (a name, a
// caption, a case file, a page of the Book); what is left is the `Clear` part, and `fit` stands the camera where the whole
// subject is inside it. The case file and "Identified" (src/casefile.ts) circle the creature with `reveal`; out on the
// trail `turnTo` turns the camera to a thing, and its page opens after that, beside it.
//
// Pure functions of the second and the screen: no three.js and no DOM, so a test and the page see the same shot.
import { wrapAngle } from "@rustybuns/util/angle";
import { clamp, lerp, smoothstep as smooth, type Cam, type Vec3 } from "@rustybuns/util";
import type { Scene, StageShot } from "./director.ts";

export interface Screen { w: number; h: number }
/** The part of the screen the words leave free, as shares of it from the top left. */
export interface Clear { left: number; right: number; top: number; bottom: number }
/** What to show: its feet, how tall it is, how far it reaches from its middle, and which way it faces (0 is +x, like a fighter). */
export interface Subject3 { at: Vec3; tall: number; reach: number; yaw: number }
/** Who is looking, and through what. */
export interface View {
  yaw: number; reach: number; screen: Screen;
  /** Where you stand: the camera never looks at it through your back. */
  you?: Vec3;
  /** Who walks with you, and how far each reaches: not looked through either, where there is a side without them. */
  pack?: readonly { x: number; z: number; reach: number }[];
  /** The camera stays this near the middle of the ring, clear of the trees round it. */
  within?: number;
  /** Reduced motion: one held camera. */
  still?: boolean;
}
export const PLAIN: View = { yaw: 0, reach: 1, screen: { w: 1280, h: 720 } };
/** How far a body reaches from its middle, nose to tail: the ring's round is only what it is bumped by. */
export const reachOf = (b: { height: number; radius: number }) => Math.max(b.radius * 1.5, b.height * 0.5);

const share = (px: number, of: number) => clamp(px / of, 0, 1);
/** Never less than this much of the picture, however small the screen. */
const LEAST = 0.16;
/** What a held scene's words leave (.cine in styles.css): the bars, the name, the caption, and a file `rows` long (0: none). */
export function clearOf({ w, h }: Screen, rows = 0): Clear {
  if (w > h && h <= 480) return { left: 0.78, right: 0.98, top: 0.14, bottom: 0.84 }; // a phone on its side: the words have the middle, the right is free
  const bar = h * 0.11, phone = w <= 600, caption = h - bar - 64 - (phone ? 96 : 84), name = bar + h * 0.07 + clamp(w * 0.08, 36, 72) + 30;
  // on a phone the file is across the top and the name sits on the caption; anywhere wider the file is down the left
  const top = phone && rows ? bar + 70 + 52 + rows * 19 : name, bottom = phone && rows ? caption - 72 : caption;
  const t = share(top, h), b = Math.max(t + LEAST, share(bottom, h));
  return { left: !phone && rows ? share(384, w) : 0.05, right: 0.95, top: t, bottom: b };
}
/** What a page set beside the view leaves (.booktalk.beside): it is down the right of a wide screen, along the foot of a tall one. */
export const besidePage = ({ w, h }: Screen): Clear => w > h ? { left: 0.04, right: Math.max(0.36, 1 - share(600, w)), top: 0.1, bottom: 0.92 } : { left: 0.04, right: 0.96, top: 0.09, bottom: Math.max(0.3, 1 - share(490, h)) };

/** The camera `round` radians round `s` (0 is +x) and `up` radians over it, with all of `s` inside `c`. `fov` is the lens, upright, in degrees; `back` stands it that many times as far off. */
export function fit(s: Subject3, c: Clear, screen: Screen, fov: number, round: number, up: number, back = 1): StageShot {
  const lens = Math.tan(fov * Math.PI / 360), wide = lens * screen.w / screen.h, dir = { x: Math.cos(round) * Math.cos(up), y: Math.sin(up), z: Math.sin(round) * Math.cos(up) };
  const high = s.tall / 2 * Math.cos(up) + s.reach * 0.6 * Math.sin(up);
  const far = (Math.max(high / (lens * (c.bottom - c.top)), s.reach / (wide * (c.right - c.left))) + s.reach * 0.2) * back;
  const mid = { x: s.at.x, y: s.at.y + s.tall / 2, z: s.at.z };
  // look past it, so that its middle lands on the middle of the clear part
  const across = (c.left + c.right - 1) * wide * far, over = (1 - c.top - c.bottom) * lens * far, lean = Math.sin(up) * over;
  return {
    from: { x: mid.x + dir.x * far, y: mid.y + dir.y * far, z: mid.z + dir.z * far },
    at: { x: mid.x - Math.sin(round) * across + Math.cos(round) * lean, y: mid.y - Math.cos(up) * over, z: mid.z + Math.cos(round) * across + Math.sin(round) * lean }, mix: 1, fov,
  };
}

/** The side to see it from: near its face, not through you, and inside the ring, from the first of its `shots` to the last. */
function sideOf(s: Subject3, v: View, shots: (round: number, way: number) => StageShot[]): { round: number; way: number } {
  const you = v.you && Math.hypot(v.you.x - s.at.x, v.you.z - s.at.z), at = v.you ? Math.atan2(v.you.z - s.at.z, v.you.x - s.at.x) : 0;
  const block = you ? Math.asin(Math.min(1, 1.9 / you)) : 0;
  /** Whether one of your pack stands on the line from the camera to `s`, or the camera in it. */
  const hidden = (from: Vec3) => !!v.pack?.some((p) => {
    const dx = s.at.x - from.x, dz = s.at.z - from.z, k = clamp(((p.x - from.x) * dx + (p.z - from.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    return Math.hypot(from.x + dx * k - p.x, from.z + dz * k - p.z) < p.reach;
  });
  for (const past of v.pack?.length ? [false, true] : [true]) for (let off = 0.4; off < Math.PI; off += 0.2) for (const way of [1, -1]) {
    const round = s.yaw + off * way;
    if (shots(round, way).every(({ from }) => {
      if (!past && hidden(from)) return false;
      const off0 = Math.atan2(from.z - s.at.z, from.x - s.at.x) - at;
      return (!you || Math.abs(wrapAngle(off0)) >= block) && (v.within === undefined || Math.hypot(from.x, from.z) <= v.within);
    })) return { round, way };
  }
  return { round: s.yaw + 0.4, way: 1 };
}

/** Round the subject and in, `turn` radians over `seconds`, all of it clear of the words the whole way; the last fifth gives the view back. */
export function reveal(s: Subject3, clear: Clear, v: View, o: { seconds: number; turn: number }): (t: number) => StageShot {
  const fov = v.screen.w < v.screen.h ? 62 : 50, UP = 0.2;
  const on = (round: number, e: number) => fit(s, clear, v.screen, fov, round, UP, 1 + 0.18 * (1 - e)), { round, way } = sideOf(s, v, (r, w) => [on(r, 1), on(r + w * o.turn, 0)]);
  return (t) => {
    const u = clamp(t / o.seconds, 0, 1), e = v.still ? 1 : smooth(u);
    return { ...on(round + way * o.turn * (1 - e), e), mix: v.still ? (u < 1 ? 1 : 0) : 1 - smooth((u - 0.8) / 0.2) };
  };
}

/** A fight's last moment held still: the camera backs off `s` while the lens narrows, so it keeps its size and the world swells
 *  behind it. All of it stays between the bar and the caption. One that fell off the ring is seen from over the lip. */
export function vertigo(s: Subject3, v: View): (u: number) => Cam {
  const clear = { ...clearOf(v.screen), top: 0.14 }, up = s.at.y < -0.3 ? 0.8 : 0.2;
  const on = (round: number, u: number) => fit(s, clear, v.screen, lerp(58, 34, u), round, up, 1.2), { round } = sideOf(s, v, (r) => [on(r, 0), on(r, 1)]);
  return (u) => { const { from, at, fov } = on(round, v.still ? 1 : smooth(u)); return { from, at, fov: fov ?? undefined }; };
}

/** How a thing on the trail fills the view by its own size (road-view.ts `size`): never nearer than a chair needs, and one that lies on the ground is seen from over it. */
export const ownSize = ({ tall, reach }: { tall: number; reach: number }) => ({ tall: Math.max(tall, 1), reach: Math.max(reach, 0.7), up: tall < 0.6 ? 0.55 : 0.16 });

/** Seconds the camera takes to turn to a thing on the trail, and to rest on it before its page opens. */
const TURN = 1, REST = 0.9;
/** The same for someone you have met before. */
const TURN_AGAIN = 0.35, REST_AGAIN = 0.1;
/** The camera leaves your back and turns to `s`, beside where its page will be. The page opens as this ends, with the view held. */
export function turnTo(s: Subject3, v: View, up: number, lens: number, floor: (x: number, z: number) => number, again = false): Scene {
  const clear = besidePage(v.screen), stand = (round: number) => { const f = fit(s, clear, v.screen, lens, round, up); return { ...f, from: { ...f.from, y: Math.max(f.from.y, floor(f.from.x, f.from.z) + 0.8) } }; };
  const shot = stand(sideOf(s, v, (r) => [stand(r)]).round), turn = v.still ? 0 : again ? TURN_AGAIN : TURN;
  return { id: "turn", seconds: turn + (again ? REST_AGAIN : REST), skip: true, hold: true, bars: 0, tape: 0, freeze: 0, lines: [], shot: (t) => ({ ...shot, fov: undefined, mix: turn ? smooth(t / turn) : 1 }) };
}
