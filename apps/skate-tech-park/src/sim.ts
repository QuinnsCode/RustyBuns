// The ride as a pure fixed-step simulation: no three.js, no DOM, so the tests drive it headless
// and the page only draws what it says. One giant fingerboard, one physics.
//
// The rocket roadster is a skin over that board: its ten cold-gas thrusters (four at the back, four
// under the corners, two at the nose) fire in time with what the board does, as if the rockets did
// the tricks. `firing` is derived from the board's state after each step and never feeds back, so
// swapping skins changes nothing in the ride.
import { clamp, clamp01 } from "@rustybuns/util";
import { across, GRIND_NAME, GRIND_POINTS, type GrindKind, grindFor, LEDGE_NAME, landing, leanStep, type Nose, restOf, STALL_NAME, STALL_POINTS, stallFor, tippiness } from "./grinds.ts";
import { BOARD, FOOT, hitObstacle, type Level, nextRail, onRail, type Rail, railY } from "./level.ts";
import { clears } from "./levels/pieces.ts";
import { plaza } from "./levels/plaza.ts";
import { type Flick, flickLong, sideOf, type Stance, TRICKS, WITH_HALF_TURN } from "./tricks.ts";

export type { Flick, Stance };

export const DT = 1 / 60;
const G = 20; // gamey gravity: snappier than 9.8

/** How many times bigger the board is than the one these numbers were cut for. Lengths grow by
 * SCALE, so under the same gravity speeds and times grow by its square root (`T`): an ollie goes
 * SCALE times as high and hangs T times as long, and a trick takes T times as long to turn. */
export const SCALE = 2; // a toy twice the size: 3 and up need the trick and rail journeys retimed
const T = Math.sqrt(SCALE);

/** Which skin is drawn. step() never reads it: the same inputs give the same ride in either. */
export type Mode = "skate" | "car";

export type Input = {
  throttle: number; // -1..1
  steer: number; // -1..1, left is +
  jump: boolean; // ollie, on press
  nollie: boolean; // the ollie off the nose: the front foot pops it and the back foot drags it level (on press)
  noComply?: boolean; // the front foot steps off and plants, the back foot pops a lower air (on press, from the ground; else an ollie). With a grab held it is a boneless; from a stall or a ledge, a footplant
  boost: boolean; // rear jets: speed on the ground and a pump through a transition (held); nothing in the air
  flip: boolean; // board: kickflip (on press, in the air); shorthand for flick "kickflip"
  flick: Flick | null; // board: a flick trick, on press, in the air (the gesture layer resolves a drag or stick into this)
  fan: boolean; // the suction fan, held: sticks the board to banks and walls at speed
  manual: -1 | 0 | 1; // held on the ground: 1 balances on the back wheels (manual), -1 on the front (nose manual); held in the air it is a grab, 1 of the tail, -1 of the nose (with the stick held, a rail); at the catch of a bar or a coping it holds that end high
};

export const IDLE: Input = { throttle: 0, steer: 0, jump: false, nollie: false, boost: false, flip: false, flick: null, fan: false, manual: 0 };

// Pushing is gentle and tops out at a speed you can steer at (about 70 km/h at SCALE 2). The jets and
// a downhill carry the board past it, up to the jets' own top speed, and once they stop only the wheels and
// the air (ROLL, DRAG) take the extra back.
const TUNE = { accel: 3, brake: 14, top: 11.5 * T, turn: 2.2 / T, airSpin: 7 / T };
// The rocket jets, in the board's own numbers.
export const JETS = {
  boost: 24, // m/s² from the rear jets: from a push's top to the jets' own in about a second, and up a hillside cut to a gap's launch
  boostTop: 24 * T, // about 120 km/h: fast enough for every gap's line (28 to 32 m/s), not so fast a wall throws the board a hundred metres up
  fanTop: 0.6, // the fan holds it to this share of top speed
  fanPull: 26, // m/s² extra downward in the air with the fan on
  fanStep: 1.6, // metres: with the fan on, a kerb, box side or stair this low is driven up
  pop: 0.25, // seconds the lift jets burn on an ollie, and the cushion burst on a landing
  landBurst: 0.15,
};
const BOOST = JETS.boost;
const BOOST_TOP = JETS.boostTop;
const JET_EASE = 0.7; // share of the top speed the jets push flat out to; from there the push eases off to nothing at the top, so the last of the speed comes in slowly
/** How much of the jets' push is left at speed `v`: all of it up to JET_EASE of the top, none at the top. Past it (a downhill) it
 * goes below nothing: the air holds the board back harder the further over it is, so no speed is a wall it runs into. */
const jetsAt = (v: number) => Math.min(1, (BOOST_TOP - Math.abs(v)) / (BOOST_TOP * (1 - JET_EASE)));
const JET_FADE = 0.8; // radians (46 degrees, a wall: WALL): a gap's kicker curves up to about here and needs every bit of the push to clear, so the jets only start to bleed off past it
const JET_OFF = 0.9; // radians (52 degrees): by here, up the wall, they have let go
/** How much of the jets' push is left with the deck `rise` radians up the way it rolls: all of it on a run-up, none up a steep face. */
const jetsOnFace = (rise: number) => clamp01((JET_OFF - rise) / (JET_OFF - JET_FADE));
/** How far the ground pokes up through the leading half of the deck (the nose, or the tail riding fakie, and both edges). The deck is the
 * plane through the wheels at `y` rising `pitch` per metre ahead, tilted across as the ground under its two halves is (the
 * gentler half, so a box side under one edge is not taken for a sidehill), and tilted it covers less ground. On an even slope
 * nothing pokes through however the board turns; a box side pokes through by its height. */
function poke(level: Level, x: number, z: number, yaw: number, y: number, pitch: number, dir: number) {
  const sn = Math.sin(yaw), cs = Math.cos(yaw), k = 1 / Math.sqrt(1 + pitch * pitch), w = FOOT.halfWid;
  const left = (y - level.height(x - cs * w, z + sn * w)) / w, right = (level.height(x + cs * w, z - sn * w) - y) / w;
  const roll = left * right > 0 ? Math.sign(left) * Math.min(Math.abs(left), Math.abs(right)) : 0;
  let most = 0;
  for (const a of [0, 0.5, 1].map((u) => u * FOOT.halfLen * k * dir)) for (const c of [-w, 0, w]) most = Math.max(most, level.height(x + sn * a + cs * c, z + cs * a - sn * c) - (y + pitch * a + roll * c));
  return most;
}

/** A face the deck met: where along it (`a` metres out from the middle), the point, and the normal out of the face. */
type Face = { a: number; x: number; z: number; n: [number, number] };

/** The nearest face the deck meets running out from its middle along (ux, uz), out to `reach` metres, on its middle line and
 * both edges: a rise of more than `kerb` in one 10 cm stride that stands more than `kerb` above the deck there, with the deck
 * clear of the floor just before it. The deck is the plane through (x, y, z) rising `slope` per metre ahead and `roll` per metre
 * to the right. A transition curving up into the deck's line is ridden, not hit (the floor is already above the deck before
 * its steep part), and a box side, a ledge, a rock or a riser is hit by the whole drawn deck, nose and tail, not only its middle. */
function faceAhead(level: Level, x: number, z: number, ux: number, uz: number, y: number, slope: number, roll: number, reach: number, kerb: number): Face | null {
  const rx = uz, rz = -ux; // to the right of the way it runs
  let best: { a: number; x: number; z: number } | null = null;
  for (const c of [0, -FOOT.halfWid, FOOT.halfWid]) {
    let prev = level.height(x + rx * c, z + rz * c), rose = false; // `rose`: the floor jumped up under the deck and has not dropped since (the edge of a log or a rock that keeps rounding up)
    for (let a = 0.1; a <= reach + 1e-9 && (!best || a < best.a); a += 0.1) {
      const qx = x + ux * a + rx * c, qz = z + uz * a + rz * c, h = level.height(qx, qz), deck = y + slope * a + roll * c;
      if (h - prev > kerb && prev - (deck - slope * 0.1) <= kerb && sharp(level, qx, qz, ux, uz, prev, h) > kerb / 2) rose = true;
      else if (prev - h > kerb) rose = false;
      if (rose && h - deck > kerb) { best = { a, x: qx, z: qz }; break; }
      prev = h;
    }
  }
  if (!best) return null;
  const [gx, gz] = gradient(level, best.x, best.z), g = Math.hypot(gx, gz);
  return { ...best, n: g > 0.5 ? [-gx / g, -gz / g] : [-ux, -uz] };
}

/** The most the floor rises in any third of the 10 cm stride ending at (x, z) along (ux, uz): a step rises nearly all of it in one, where a transition's steep end still curves through all three. */
function sharp(level: Level, x: number, z: number, ux: number, uz: number, from: number, to: number) {
  const a = level.height(x - ux * 0.067, z - uz * 0.067), b = level.height(x - ux * 0.033, z - uz * 0.033);
  return Math.max(a - from, b - a, to - b);
}

/** The most the floor rises in any 10 cm of the way from (x0, z0) to (x, z), `d` metres. */
function steepest(level: Level, x0: number, z0: number, x: number, z: number, d: number) {
  const n = Math.max(1, Math.ceil(d / 0.1));
  let most = 0, prev = level.height(x0, z0);
  for (let i = 1; i <= n; i++) { const h = level.height(x0 + ((x - x0) * i) / n, z0 + ((z - z0) * i) / n); most = Math.max(most, h - prev); prev = h; }
  return most;
}

/** In the air: the face the flat deck at height `y` has just moved into, from the middle out to both tips, or the one the
 * middle itself crossed coming from (x0, z0). Null when the whole deck is clear. */
function airFace(level: Level, x: number, z: number, x0: number, z0: number, yaw: number, y: number): Face | null {
  const h0 = level.height(x0, z0), h = level.height(x, z), d = Math.hypot(x - x0, z - z0);
  if (h - h0 > RISER && h > y + RISER && steepest(level, x0, z0, x, z, d) > RISER / 2) { // the middle went through the side of something (a step, not up the steep end of a ramp)
    const [gx, gz] = gradient(level, x, z), g = Math.hypot(gx, gz);
    return { a: 0, x, z, n: g > 0.5 ? [-gx / g, -gz / g] : [(x0 - x) / (d || 1), (z0 - z) / (d || 1)] };
  }
  const sn = Math.sin(yaw), cs = Math.cos(yaw);
  const ahead = faceAhead(level, x, z, sn, cs, y, 0, 0, BOARD.halfLen, RISER), behind = faceAhead(level, x, z, -sn, -cs, y, 0, 0, BOARD.halfLen, RISER);
  return ahead && behind ? (ahead.a <= behind.a ? ahead : behind) : ahead ?? behind;
}

/** Is any part of the deck (nose, tail, edges) behind a face from the middle: a rise too sharp for its length, as the ground check counts a wall?
 * The face's outward normal (flat, pointing back off it) when it is, null when the deck is clear. */
function deckInFace(level: Level, x: number, z: number, yaw: number): [number, number] | null {
  const sn = Math.sin(yaw), cs = Math.cos(yaw);
  for (const a of [-1, -0.5, 0.5, 1].map((k) => k * FOOT.halfLen)) for (const c of [-FOOT.halfWid, 0, FOOT.halfWid]) {
    const n = Math.max(1, Math.ceil(Math.hypot(a, c) / 0.1)), rx = sn * a + cs * c, rz = cs * a - sn * c, r = Math.hypot(rx, rz) || 1;
    let prev = level.height(x, z);
    for (let i = 1; i <= n; i++) {
      const px = x + rx * i / n, pz = z + rz * i / n, h = level.height(px, pz);
      if (h - prev > Math.max(STEP, 0.1 * MAX_SLOPE)) {
        const [gx, gz] = gradient(level, px, pz), g = Math.hypot(gx, gz);
        return g > 0.5 ? [-gx / g, -gz / g] : [-rx / r, -rz / r];
      }
      prev = h;
    }
  }
  return null;
}

/** Flying into the side of a kit piece, or coming down with the deck half in it: how that side takes the board (`?feel=a|b|c`). In every one
 * the part of the velocity into the side is lost and the rest carries on along it; landing, the board turns to follow, and square on
 * past SLAM the rider is thrown. `scrub` is the share of the speed along the side the wheels keep as they rub it, `rebound`
 * the share of the speed into it that bounces back out. */
export const SIDE_FEELS = {
  a: { scrub: 1, rebound: 0 }, // a clean glance: all of the speed along the side kept
  b: { scrub: 0.75, rebound: 0 }, // the wheels scrub along it
  c: { scrub: 0.9, rebound: 0.3 }, // a knock off it
} as const;
export type SideFeel = keyof typeof SIDE_FEELS;
let sideFeel: SideFeel = "c"; // the judge's pick in #6114 round 6 (c > b > a)
/** Pick the side-of-a-piece feel (main.ts reads `?feel=`); anything else keeps the default. */
export const setFeel = (k: string | null) => { sideFeel = (["a", "b", "c"] as const).find((f) => f === k) ?? sideFeel; return sideFeel; };
/** The board's flat velocity meets a side with outward normal `n` under the chosen feel: the part into it lost (some bounced back
 * out), the part along it scrubbed. Returns the speed it had into the side (0 when it was already moving along or away). */
function offSide(s: State, [nx, nz]: [number, number]) {
  const into = Math.max(0, -(s.vx * nx + s.vz * nz));
  const { scrub, rebound } = SIDE_FEELS[sideFeel], out = rebound * into;
  s.vx = (s.vx + nx * into) * scrub + nx * out; s.vz = (s.vz + nz * into) * scrub + nz * out;
  return into;
}

/** The steepest the face gets over the last `back` metres the board rode to (x, z), along the heading: where a
 * transition curves up to the coping, so a board leaving it is thrown along the face at the lip, not along the coarse
 * average of its last stride (which reads a vertical lip as 70 degrees and throws the board out over the deck). */
function faceAngle(level: Level, x: number, z: number, sx: number, sz: number, back: number) {
  const d = 0.02, from = level.height(x - sx * back, z - sz * back);
  if (level.height(x, z) - from < 2 * back) return 0; // a kerb or stair riser is a step, not a face: a face keeps rising
  let best = 0, prev = from;
  for (let u = -back + d; u <= 1e-9; u += d) { // only what it has ridden: a stair riser just ahead is a wall to meet, not a lip to fly off
    const h = level.height(x + sx * u, z + sz * u);
    best = Math.max(best, Math.atan2(h - prev, d));
    prev = h;
  }
  return best;
}

const MAX_SLOPE = 3; // a rise steeper than this (about 72 degrees) in one stride is a wall, not a ramp
const CARVE = 0.8; // how much speed stiffens the board's turn: at top speed it turns 1/(1+CARVE) as tight
const CARVE_SLIP = 0.5; // a carve scrubs this share of its sideways pull (speed x turn rate): the wheels skid a little across the way they roll, less the slower it goes below a push's top speed. The parks' gaps are cut to a run-up that loses this much steering at the launch
const DRIFT = 0.8; // rad/s the board falls toward downhill per unit of cross slope
// Legs pump with one stroke: standing up through a curve does work against the floor pressing back (v²/R), so the speed gained is
// v/R for each metre the legs straighten. The stroke is a leg's reach, so a pump gives a share of the board's energy set by the
// curve's radius (2 x stroke / R) at any speed: a real mini ramp gives about a quarter per wall, a wide shallow bowl much less.
const STROKE = 0.56 * 2 * BOARD.halfLen; // metres the legs straighten from a crouch (0.45 m on a 0.8 m board)
const STROKE_RATE = STROKE / (1.4 * Math.sqrt((2 * BOARD.halfLen) / G)); // m/s: a stroke takes 0.4 s on a real board
// (3 g on top of body weight is about 4 body weights in all: what a trained rider's legs push flat out in a squat. At 2.5 g a vert
// ramp's bottom, where the curve's load also slows the wheels, pressed past it and no air was ever held)
const LEG_PRESS = 3 * G; // m/s²: the most the legs can hold on top of the rider's own weight; the harder the floor presses, the slower they straighten (a muscle's force against its speed), down to not at all
const LIGHT = 0.1 * G; // m/s²: with the floor pressing back less than this (flat ground, the top of a wall) the legs fold back into the crouch
const PUMP = 0.6; // board: speed gained per radian the ground curves up ahead, as a share of speed, while pumping
const WALL = 0.8; // radians: a rider this far up a curve who meets a sharper rise is on a wall, and flies off it
const LIP_PUSH = 0.3; // share of its speed a pushing board keeps toward the deck as it leaves a vertical wall, so it clears the coping instead of climbing the face
const VERT = 1.35; // radians: a wall this steep is vertical
const LEAN = 0.2; // m/s a board leaves a vertical wall drifting back toward it: whatever the air, it comes down on the face just under the coping
// metres: the highest a vert air rises over the lip. Up a vertical face at the jets' top speed the legs cannot hold the curve's
// press (several g), so the rider sinks into it and the wheels scrub off what would throw the board 30 m up; a big vert air, not a launch
const VERT_AIR = 3 * SCALE;
const SHEER = 1.25; // radians: a face this steep (a vertical ramp, a cliff) stops a board in the air; anything gentler it lands on and climbs
const STEP = 0.2; // a kerb or stair this low is always rideable
const FLAT = 0.2; // radians (11 degrees): rolling no steeper than this, a riser the wheels roll up is a step, not the foot of a wall
const RISER = 0.3; // a stair riser this low the wheels roll up at speed (a stride's `sharp`), so to the deck it is no face
const CURVED = 0.02; // 1/m: ground curving up this tightly along the heading is a transition, where a foot can't push (a plain slope is no curve)
const COYOTE = 0.12; // seconds after the wheels leave the ground that an ollie still pops
const ROLL_OVER = SCALE; // metres: pushing on carries the board over the coping onto the deck only when it would rise no higher than this above it; faster is a vert air (a vert air is a couple of metres, so this stays under it)
// W/kg -> m²/s³: the most a rider's legs put out pushing, held for minutes. 2 W/kg is about 150 W from a 75 kg adult at a
// steady effort (an estimate from sustained-power figures for recreational riders; no paper measures a skate push).
// Froude-scaled to this world: power per kg goes as g^1.5 L^0.5 (a real 0.8 m board under 9.81 m/s²).
const PUSH_POWER = 2 * (G / 9.81) ** 1.5 * Math.sqrt((2 * BOARD.halfLen) / 0.8);
const PUSH_STEEP = 0.6; // radians: a transition steeper than this can't be pushed up, only pumped (a foot can't reach the ground on a wall)

export const FLICK_TIME = 0.24 * T;
/** How long a flick takes: a 360 comes round slower. */
export const flickTime = (k: Flick) => FLICK_TIME * (flickLong(k) ? 1.4 : 1);
// The ollie's pop, measured: three filmed flat-ground ollies (scripts/judge/reference.json, ollieAir) hang 0.382 s on a
// real 0.8 m board under 9.81 m/s², a 0.18 m rise. Froude-scaled, times go as sqrt(L/g); the pop is the speed off the
// tail that hangs that long under this world's gravity (v = g t / 2).
const OLLIE_AIR = 0.382 * Math.sqrt(((2 * BOARD.halfLen) / 0.8) * (9.81 / G));
const OLLIE = (G * OLLIE_AIR) / 2; // m/s up off the tail
const SPIN_EASE = 0.12; // seconds for a spin in the air to build to what the steering asks, or to slow when let go
/** An ollie's pop, in the board's own time: the back foot snaps the tail down so the nose kicks up
 * `angle` radians in `snap` seconds, then the front foot drags up the grip and levels it out over
 * `level` seconds. The board flattens itself; nobody has to catch it. */
export const POP = { angle: 0.5, snap: 0.07 * T, level: 0.32 * T };
const REVERT_TIME = 0.25; // seconds a revert pivots the board half way round on the wheels
const REVERT_POINTS = 100;
const NOLLIE_BONUS = 100; // popping off the nose is the harder way round
const COMPLY_POP = 0.75; // a no-comply's pop against an ollie's: one foot on the ground, so a lower, shorter air
const COMPLY_PLANT = 0.12 * T; // seconds the front foot stays planted as a no-comply leaves the ground, the board turning on it (an estimate)
const COMPLY_BONUS = 50;
const PLANT_BONUS = 150; // a footplant: the foot found the coping or the ledge, not the flat
const CATCH = 0.3; // land with less than this share of a flick left and the board is caught flat, not a bail
const CHAIN_WINDOW = 3; // seconds on the ground between tricks before the chain ends
const CHAIN_MAX = 8;
const SLOPE = 1.5; // lean the bar's grade pulls toward, per unit of grade
const LINK = 1.5; // a trick of a different kind from the last in the chain (grind, manual, air) scores this much more

export { grindKind, type GrindKind } from "./grinds.ts";
// what slows a coasting board (Kogelbauer et al. 2024, the judge's coastDistance): rolling 0.016 g, and air 0.004 v² per metre for a
// 0.8 m deck, Froude-scaled to this board (a bigger board's drag per metre is smaller by the length ratio), so a hill gives back what it would
const ROLL = 0.016 * G; // m/s² the wheels lose rolling on flat ground; rolling resistance goes with the wheels' load, so it is this times the load in g
// the most load a curve puts on the wheels, in g: dropping in from the coping of a round wall gives 3 g at the bottom (g + v²/R with v² = 2gR),
// so a sharper reading is the height stencil straddling a kerb or a step's edge, not a curve the wheels ride
const LOAD_MAX = 3;
const DRAG = (0.004 * 0.8) / (2 * BOARD.halfLen); // per metre: the air's share, growing with the square of speed
const MANUAL_MIN = 2; // m/s: slower than this and the board just drops back onto its wheels
const MANUAL_POINTS = 150; // a second
const GRAB_POINTS = 200; // a second held in the air
const GRAB_MIN = 0.25; // seconds: a shorter grab is a tap of the hand, not a trick
const TWEAK = 0.6; // seconds: a rail grab held this long is tweaked out (a melon into a method, a mute into a japan)
const STALL_REACH = 0.6; // metres: a vert air whose apex is this close above the coping catches it instead of dropping back down the wall
const STALL_FALL = Math.sqrt(2 * G * STALL_REACH); // m/s down at the coping, from that apex
const STALL_MAX = 4; // seconds on the coping before the board drops back in on its own
const STALL_OUT = 0.3; // m/s a stall drops back toward the wall it came up, so it comes down on the face
const PLANT_OUT = 2; // m/s a footplant's foot shoves the board back in off the coping, clear of it, so it lands on the wall
const STALL_TIPPY = 1.2; // a stall stands still, so it tips like a slow grind
const STALL_HOLD = 100; // points a second held
const WALL_MIN = 3; // m/s along a sheer face: slower than this the board just stops against it
const WALL_MAX = 1; // seconds a wallride lasts before the wheels lose the face
const WALL_POINTS = 400; // a second on the wall
const WALL_LEAST = 0.15; // seconds: a shorter touch of the wall is no trick
const WALL_GAP = 0.4; // metres the board's middle rides out from the face, its wheels on the wall

/** Which thruster groups burn this step: all derived from the board. `roll` is the corner jets firing unevenly through a flip (+1 kickflip, -1 heelflip). */
export type Firing = { rear: boolean; lift: boolean; spin: -1 | 0 | 1; roll: -1 | 0 | 1 };

/** Where a foot works the board: the back foot pops the tail or scoops it (a shove-it), the front foot
 * drags to the nose to level an ollie or flicks off one side of it. Left is the board's own left. */
export type Spot = "tail" | "nose" | "nose-left" | "nose-right" | "ground" | "coping" | "ledge"; // ground: beside the nose, where a no-comply's front foot plants; coping or ledge, a footplant's
export type Foot = { foot: "back" | "front"; at: Spot };

export type State = {
  t: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  yaw: number; // forward is (sin yaw, cos yaw)
  lip: number; // radians the board points up the wall it left, easing level in the air (0 off the ground)
  pitch: number; // radians the ground rises ahead of the rider (nose up is +)
  roll: number; // radians the ground rises to the rider's right (leaning left is +)
  speed: number; // signed, along yaw, while on the ground
  air: boolean;
  airTime: number;
  spun: number; // radians turned in this air
  spin: number; // rad/s the board is turning: carried off the ground from a carve, built and slowed by steering in the air
  flipT: number; // seconds left in the current flick trick
  flipKind: Flick; // which one (for the view)
  tricks: Flick[]; // flick tricks finished in this air
  grind: number; // -1, or the rail being ground
  grindTime: number;
  grindKind: GrindKind;
  grindOff: number; // radians the board sits across the bar (boardslide), for the view
  balance: number; // -1..1 on a grind or a manual; at either end the rider falls off
  lean: number; // how fast it is tipping, per second
  push: number; // the correction the body has made so far, lagging the stick
  grindAt: number; // -1 tail tip to 1 nose tip: the part of the deck over the bar
  grindSide: number; // which way the grind rests over
  grindSpun: number; // radians the rider had turned in the air before catching the bar (a 180 in names it)
  grab: -1 | 0 | 1; // the hand on the board in the air: 1 holds the tail (the back hand), -1 the nose (the front)
  grabRail: -1 | 0 | 1; // which rail that hand went to instead, picked by the stick: 1 the toe side, -1 the heel side, 0 the end itself
  grabTime: number; // seconds the current grab has been held
  grabs: Grab[]; // grabs let go of in this air
  grindNose: Nose; // the pitch held onto a bar or a coping: the manual keys at the catch (nose up names a bluntslide, a blunt)
  stall: boolean; // the grind is a stall: stood on the coping at the top of a wall, dropped back down it
  wall: number; // seconds riding along a sheer face, -1 off it
  wallN: [number, number]; // the face's normal, pointing out of it, while on a wall
  stance: Stance; // which foot is forward: names every spin frontside or backside
  switched: boolean; // landed fakie after a half turn: the other foot is forward until the board rolls forward again
  revert: number; // seconds left in a revert (a half turn on the wheels after a landing); 0 when not reverting
  revertDir: -1 | 1; // which way it pivots
  launch: { x: number; z: number }; // where it last left the ground, to tell a named gap's landing
  manual: -1 | 0 | 1; // which manual is being held, if any
  manualTime: number; // seconds in it
  setDown: boolean; // a manual's lifted wheels came back down with the key still held: it lifts again only once the key is let go
  stroke: number; // metres the legs have straightened in this pump (0 is crouched, ready for the next)
  chain: number; // tricks landed in a row; the score multiplier
  chainT: number; // seconds left to extend it
  combo: string[]; // the tricks in the running chain, in order
  comboScore: number; // what the running chain has scored so far
  comboKind: TrickKind | null; // what the last trick in it was
  fan: boolean; // the suction fan is on
  popped: number; // m²/s²: what the pop added to this air's upward speed squared (the readout leaves it out)
  over: number | null; // the height of the edge the nose has caught and the board is riding up over, null when it isn't
  jetT: number; // seconds the lift jets still burn (an ollie, a landing)
  firing: Firing;
  popT: number; // seconds since the last ollie's pop, or -1 once the board is level again
  nollie: boolean; // this air was popped off the nose
  comply: boolean; // this air was a no-comply: the front foot planted on the ground for the pop
  plant: boolean; // ...and the foot planted on a coping or a ledge, not the flat: a footplant
  feet: Foot[]; // what the feet did this step, for the view
  plateDown: boolean;
  bail: number; // seconds left on the floor
  tumbleDir: 1 | -1; // which way the fall rolls
  score: number;
  last: { name: string; points: number } | null;
  prevJump: boolean;
  prevFlip: boolean;
  prevFlick: boolean;
  planted?: boolean; // a foot on the ground at a start: the board stays put, on a slope too, until the rider does anything
};

/** A board at rest at (x, z). `planted`: the rider stands with a foot down, as at a spawn, so it doesn't roll off down the
 *  hill before the first key; the first input lifts it. */
export function start(x = 0, z = -20, yaw = 0, level: Level = plaza, planted = false): State {
  return {
    ...(planted ? { planted } : {}),
    t: 0, x, y: level.height(x, z), z, vx: 0, vy: 0, vz: 0, yaw, lip: 0, pitch: 0, roll: 0, speed: 0,
    air: false, airTime: 0, spun: 0, spin: 0, flipT: 0, flipKind: "kickflip", tricks: [], grind: -1, grindTime: 0,
    grindKind: "50-50", grindOff: 0, balance: 0, lean: 0, push: 0, grindAt: 0, grindSide: 1, grindSpun: 0, grab: 0, grabRail: 0, grabTime: 0, grabs: [], grindNose: 0, stall: false, wall: -1, wallN: [0, 1], stance: "regular", switched: false, revert: 0, revertDir: 1,
    launch: { x, z }, manual: 0, manualTime: 0, setDown: false, stroke: 0, chain: 0, chainT: 0, combo: [], comboScore: 0, comboKind: null, fan: false, popped: 0, over: null, jetT: 0,
    firing: { rear: false, lift: false, spin: 0, roll: 0 }, popT: -1, nollie: false, comply: false, plant: false, feet: [], plateDown: false,
    bail: 0, tumbleDir: 1, score: 0, last: null, prevJump: false, prevFlip: false, prevFlick: false,
  };
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** How far the board's nose is up over its path from an ollie's pop: up fast as the tail snaps, then eased level. A nollie is the same pop the other way: the tail kicks up (negative). */
/** The board's speed in km/h: along its wheels on the ground, its whole flight in the air (rising, it slows; falling, it speeds up),
 * less what an ollie's pop put in: a hop on the flat reads the speed it rolls at. */
export const kmh = (s: Pick<State, "air" | "bail" | "speed" | "vx" | "vy" | "vz" | "popped">): number => Math.round(Math.abs(s.air || s.bail > 0 ? Math.sqrt(s.vx ** 2 + s.vz ** 2 + Math.max(0, s.vy ** 2 - (s.bail > 0 ? 0 : s.popped))) : s.speed) * 3.6); // a fall's slide lives in vx/vz

export function noseUp(s: Pick<State, "popT" | "nollie">): number {
  if (s.popT < 0) return 0;
  const way = s.nollie ? -1 : 1;
  if (s.popT < POP.snap) return way * POP.angle * (s.popT / POP.snap);
  const u = (s.popT - POP.snap) / POP.level;
  return u >= 1 ? 0 : way * POP.angle * (1 - u) ** 2;
}

/** The pops. A no-comply needs somewhere to put the foot: the flat (`on` "ground"), or a coping or a ledge the board
 * stands on, where it is a footplant. Off a round bar there is nowhere, so it is an ollie. */
export type PopKind = "ollie" | "nollie" | "no-comply" | "footplant";
const popOf = (inp: Input, on: Spot | null): PopKind =>
  inp.nollie ? "nollie" : !inp.noComply || on === null ? "ollie" : on === "ground" ? "no-comply" : "footplant";

/** The ollie: the tail snaps (the nose, on a nollie), the lift jets burn, and the board leaves the ground. On a
 * no-comply the front foot steps off beside the nose and plants first, and the pop is lower. */
function pop(s: State, kind: PopKind, on: Spot = "ground") {
  const comply = kind === "no-comply" || kind === "footplant";
  s.plant = kind === "footplant";
  const before = s.vy;
  s.vy = Math.max(0, s.vy) + OLLIE * (comply ? COMPLY_POP : 1); s.jetT = JETS.pop; s.popT = 0; s.nollie = kind === "nollie"; s.comply = comply; // off a kicker's lip the pop adds to the climb
  if (comply) s.feet.push({ foot: "front", at: s.plant ? on : "ground" });
  s.feet.push(s.nollie ? { foot: "front", at: "nose" } : { foot: "back", at: "tail" });
  takeOff(s);
  s.popped = s.vy ** 2 - before ** 2;
}

/** The yaw to draw: mid-revert the board is part way round its half turn, though the sim only turns
 * `yaw` (its heading of travel) once the pivot is done. */
export const shownYaw = (s: Pick<State, "yaw" | "revert" | "revertDir">): number =>
  s.revert > 0 ? s.yaw + s.revertDir * Math.PI * (1 - s.revert / REVERT_TIME) : s.yaw;

export type TrickKind = "air" | "grind" | "manual" | "lip" | "wall" | "revert";

function endChain(s: State) {
  s.chain = 0; s.chainT = 0; s.combo = []; s.comboScore = 0; s.comboKind = null;
}

/** Score a trick; each one landed within the window of the last is multiplied by how long the chain is,
 * and more again if it is a different kind of trick from the one before (grind to manual to air). */
function award(s: State, name: string, points: number, kind: TrickKind) {
  if (s.chainT <= 0) endChain(s);
  const linked = s.comboKind !== null && s.comboKind !== kind;
  s.chain = s.chain > 0 ? Math.min(CHAIN_MAX, s.chain + 1) : 1;
  s.chainT = CHAIN_WINDOW;
  const total = Math.round(points * s.chain * (linked ? LINK : 1));
  s.combo.push(name); s.comboScore += total; s.comboKind = kind;
  s.last = { name: s.chain > 1 ? `${name} x${s.chain}${linked ? " link" : ""}` : name, points: total };
  s.score += total;
}

export const BAIL_TIME = 1.2;
const SKID = 2.4; // per second: how fast a fall's slide bleeds off on the ground
// m/s into the ground: the hardest landing the legs soak up and ride away from. The biggest street drops landed onto flat are stair
// sets of about 4 m on a 0.8 m board (the judge's dropLimit), Froude-scaled to this one; a bank or a transition under the landing
// takes the fall along it, so only the part square into the ground counts
const LAND_MAX = Math.sqrt(2 * G * (4 / 0.8) * 2 * BOARD.halfLen);

/** Fall: wipe the chain and keep the momentum, so the rider slides and tumbles on (`vx`/`vz` carry on),
 * then gets back up after `BAIL_TIME`. */
function bail(s: State, name: string) {
  s.bail = BAIL_TIME;
  s.tumbleDir = Math.sin(s.yaw) * s.vz - Math.cos(s.yaw) * s.vx >= 0 ? 1 : -1; // roll toward the side it was sliding
  s.speed = 0;
  s.flipT = 0; s.popT = -1; s.revert = 0; s.grind = -1; s.stall = false; s.wall = -1; s.manual = 0; s.grab = 0; s.grabRail = 0; endChain(s);
  s.last = { name, points: 0 };
}

/** How the fall looks `bail` seconds in: a roll over the ground that eases to lying flat, the body hopping
 * as it hits, then standing back up. `roll` is radians about the board's length. */
export function tumble(s: Pick<State, "bail" | "tumbleDir">): { roll: number; hop: number } {
  const u = clamp(1 - s.bail / BAIL_TIME, 0, 1);
  const ease = (x: number) => 1 - (1 - clamp(x, 0, 1)) ** 3;
  const LIE = 1.3;
  if (u < 0.75) {
    const p = u / 0.75;
    return { roll: s.tumbleDir * (LIE + 2 * Math.PI) * ease(p), hop: 0.4 * Math.abs(Math.sin(p * Math.PI * 3)) * (1 - p) };
  }
  return { roll: s.tumbleDir * LIE * (1 - ease((u - 0.75) / 0.25)), hop: 0 };
}

/** How square on a face has to be met to stop the board dead: anything more glancing slides along it. */
const GLANCE = 0.55;
/** Hard enough into a face, square on, the rider is thrown off: faster than pushing goes, so only a boosted run slams. */
const SLAM = 12 * T;

const CROSS_FAST = 6 * T; // m/s: flying faster than this straight across a bar, the board goes on over it
const CROSSING = 0.35; // share of its speed that has to run along a bar for a fast board to lock onto it (within 70 degrees of its line)
const LOW = OLLIE ** 2 / (2 * G); // metres: an edge no higher than an ollie rises is low: the nose rides up it and the board hops on over
const CLIP_KEEP = 0.8; // share of its speed the board keeps, clipping a low edge
const VAULT_KEEP = 0.5; // and going end over end across a taller one
const HOP = 2.5; // m/s up as it comes off the edge

/** The deck met an edge near square and faster than pushing goes, moving (ux, uz) at `v`. The nose catches it and the rest of the board comes up over it: over a
 * low one the board hops and rides on, and over one up to half a board above it (a board stopped by its nose swings its middle up that
 * far) it goes end over end, the rider thrown on over the top. False for a taller face, a glancing touch or a slower one. */
function overEdge(s: State, f: Face, ux: number, uz: number, v: number, level: Level): boolean {
  const square = -(ux * f.n[0] + uz * f.n[1]);
  if (square < GLANCE || v * square <= SLAM) return false; // at pushing speed an edge is still a stop: that is what an ollie is for
  let top = -Infinity;
  for (let a = 0; a <= BOARD.halfLen; a += 0.1) top = Math.max(top, level.height(f.x + ux * a, f.z + uz * a));
  const rise = top - s.y, low = rise <= LOW;
  if (rise > BOARD.halfLen) return false;
  const out = v * (low ? CLIP_KEEP : VAULT_KEEP), way = Math.max(0, (f.x - s.x) * ux + (f.z - s.z) * uz);
  if (!s.air) takeOff(s);
  s.speed = 0; s.over = top + 0.05;
  s.vx = ux * out; s.vz = uz * out; s.vy = Math.max(0, s.over - s.y) / Math.max(way / out, DT); // up onto it by the time the middle gets there
  if (low) s.pitch = Math.atan(rise / BOARD.halfLen) * (Math.sin(s.yaw) * ux + Math.cos(s.yaw) * uz >= 0 ? 1 : -1); // the leading end up on the edge
  else bail(s, "Bail: over the front");
  return true;
}

/** One step of riding up over an edge: up the straight line `overEdge` set, then off the top with a hop. */
function climbOver(s: State) {
  s.x += s.vx * DT; s.z += s.vz * DT; s.y += s.vy * DT;
  if (s.over !== null && s.y >= s.over - 1e-6) { s.y = s.over; s.vy = HOP; s.over = null; }
}

/** The deck's leading end met a face on the ground. The collision is inelastic: the part of the speed into the face is
 * gone (no rebound), and what runs along it carries on, the board turned to follow the face. Square on, the board stops
 * with its nose at the face, and fast enough the rider is thrown. */
function meetFace(s: State, f: Face, ux: number, uz: number, dir: number, level: Level) {
  const into = -(ux * f.n[0] + uz * f.n[1]);
  if (into < GLANCE) {
    const tx = ux + f.n[0] * into, tz = uz + f.n[1] * into, tl = Math.hypot(tx, tz) || 1;
    s.yaw = Math.atan2((dir * tx) / tl, (dir * tz) / tl);
    s.speed *= tl;
    const d = (s.x - f.x) * f.n[0] + (s.z - f.z) * f.n[1], clear = BOARD.halfWid + 0.1; // the edge off the face, not in it
    if (d < clear) { s.x += f.n[0] * (clear - d); s.z += f.n[1] * (clear - d); s.y = level.height(s.x, s.z); }
    s.vx = Math.sin(s.yaw) * s.speed; s.vz = Math.cos(s.yaw) * s.speed;
    return s;
  }
  if (overEdge(s, f, ux, uz, Math.abs(s.speed), level)) return s;
  if (Math.abs(s.speed) * into > SLAM) { // thrown: the board knocks back off the face, as off a piece's side in the air, and the fall slides on (`skid` bleeds it off)
    const v = Math.abs(s.speed);
    s.vx = ux * v; s.vz = uz * v; s.vy = 0; offSide(s, f.n);
    bail(s, "Bail: hit the wall");
    return s;
  }
  s.speed = 0; s.vx = s.vz = 0; s.vy = 0;
  return s;
}

/** Run into something solid: stop against it (no rebound, so pushing on never jitters the board back and forth), and bail if it was fast and the thing was worth a name. */
function crash(s: State, name: string | null) {
  s.vy = 0;
  if (name && Math.abs(s.speed) > 6 * T) { bail(s, name); s.vx = s.vz = 0; return s; }
  s.speed = 0; s.vx = s.vz = 0;
  return s;
}

/** Set the board back on all four wheels: a manual held for more than half a second is a trick. */
function endManual(s: State) {
  if (s.manualTime > 0.5) award(s, s.manual > 0 ? "Manual" : "Nose manual", Math.round(s.manualTime * MANUAL_POINTS), "manual");
  s.manual = 0; s.manualTime = 0;
}

/** The hand lets go: a grab held long enough counts toward this air. */
function letGo(s: State) {
  if (s.grab && s.grabTime >= GRAB_MIN) s.grabs.push({ kind: s.grab, rail: s.grabRail, seconds: s.grabTime });
  s.grab = 0; s.grabRail = 0; s.grabTime = 0;
}

export type Grab = { kind: -1 | 1; rail: -1 | 0 | 1; seconds: number };

/** The side of the board the rider's toes are on, in the sim's own frame (left is +): the way a backside turn swings the nose. */
/** The foot that is forward now: switch is the other foot from the layout's stance. */
export const footForward = (s: Pick<State, "stance" | "switched">): Stance => (s.switched ? (s.stance === "regular" ? "goofy" : "regular") : s.stance);
export const toeSide = (stance: Stance) => (stance === "regular" ? 1 : -1);

/**
 * What a grab is called: an end of the board (the manual keys alone), or a rail by which hand went to it and which side. The back hand
 * on the toe side is an indy, on the heel side a stalefish; the front hand a mute or a melon, tweaked out into a japan or a method when held.
 */
export function grabName(g: Grab): string {
  if (!g.rail) return g.kind > 0 ? "tail grab" : "nose grab";
  if (g.kind > 0) return g.rail > 0 ? "indy" : "stalefish";
  if (g.rail > 0) return g.seconds >= TWEAK ? "japan" : "mute";
  return g.seconds >= TWEAK ? "method" : "melon";
}

/** A wallride ends: along the face long enough, it is a trick. */
function leaveWall(s: State) {
  if (s.wall >= WALL_LEAST) award(s, "Wallride", Math.round(s.wall * WALL_POINTS), "wall");
  s.wall = -1;
}

function takeOff(s: State) {
  if (s.manual) endManual(s);
  s.air = true;
  s.launch = { x: s.x, z: s.z };
  s.airTime = 0; s.popped = 0; s.spun = 0; s.tricks = []; s.grabs = []; s.wall = -1; s.revert = 0; s.stroke = 0; // the legs fold back in the air
}

function land(s: State, level: Level, steer: number, brake: boolean) {
  s.lip = 0;
  // The ground takes the part of the velocity into it; the part along it carries on as speed, so a drop into a
  // transition or down a slope rolls away fast, and a fall straight onto flat ground stops. What faces along the
  // heading is the speed; landed across the heading it is a bail.
  const sideways = (x: number, z: number) => { const o = Math.abs(wrap(Math.atan2(x, z) - s.yaw)); return Math.hypot(x, z) >= 2 && o > 0.9 && o < Math.PI - 0.9; };
  const flewSideways = sideways(s.vx, s.vz); // the way it flew against the way it points: the rider's doing
  const [gx, gz] = gradient(level, s.x, s.z), into = (s.vy - gx * s.vx - gz * s.vz) / (1 + gx * gx + gz * gz);
  const impact = -into * Math.sqrt(1 + gx * gx + gz * gz); // the speed square into the ground
  const vx = s.vx + gx * into, vz = s.vz + gz * into, vy = s.vy - into;
  if (!flewSideways && sideways(vx, vz)) { // flown straight but sent across by a steep landing: the trucks swing the board down the fall line
    const v = Math.atan2(vx, vz);
    s.yaw = Math.abs(wrap(v - s.yaw)) < Math.PI / 2 ? v : wrap(v + Math.PI);
  }
  s.vx = vx; s.vz = vz; // a fall slides on along the ground
  s.y = level.height(s.x, s.z); s.vy = 0; s.air = false; s.popT = -1;
  const nollie = s.nollie, comply = s.comply, plant = s.plant; s.nollie = false; s.comply = false; s.plant = false;
  if (s.airTime > 0.2) s.jetT = JETS.landBurst;
  const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), a = gx * fx + gz * fz;
  s.pitch = Math.atan(a); s.roll = Math.atan(gx * fz - gz * fx);
  const along = (vx * fx + vz * fz + vy * a) / Math.sqrt(1 + a * a); // along the surface under the heading
  if (s.flipT > 0 && s.flipT < flickTime(s.flipKind) * CATCH) { s.flipT = 0; s.tricks.push(s.flipKind); } // nearly round: it lands bolts
  if (s.flipT > 0) return bail(s, "Bail: still flipping");
  if (flewSideways) return bail(s, "Bail: landed sideways");
  if (impact > LAND_MAX && !level.gaps?.some((g) => clears(g, s.launch, s))) return bail(s, "Bail: too big a drop"); // the legs fold: no rider rolls away from that onto flat
  letGo(s); // a grab held down to the ground still counts; keep holding the key and the landing is a manual
  s.speed = along; // (slowly, onto a wall: it just rolls off whichever way it faces)
  if (s.wall >= 0) return leaveWall(s); // down off a wallride: the wall was the trick
  if (s.airTime < 0.35) return;
  const turns = Math.round(Math.abs(s.spun) / Math.PI) * 180;
  const parts: string[] = [];
  const big = turns === 180 && s.tricks.length === 1 ? WITH_HALF_TURN[s.tricks[0]!] : undefined; // a tre flip (or a 360 shove-it) with the rider turning 180 too
  if (turns >= 180) parts.push(sideOf(s.spun, footForward(s))); // which way the rider turned, against their stance
  if (turns >= 180 && !big) parts.push(String(turns));
  const boneless = comply && s.grabs.length > 0; // the hand carried the board while the foot was down: the grab is the boneless
  if (comply) parts.push(plant ? (boneless ? "fastplant" : "footplant") : boneless ? "boneless" : "no-comply"); // a hand on the board while the foot is on the coping: a fastplant
  if (big) parts.push(big);
  else for (const t of new Set(s.tricks)) {
    const n = s.tricks.filter((x) => x === t).length;
    parts.push(n > 1 ? `${n}x ${t}` : t);
  }
  if (!boneless) for (const name of new Set(s.grabs.map(grabName))) parts.push(name);
  const odd = (turns / 180) % 2 === 1;
  s.switched = odd && s.speed < 0; // a half turn that lands rolling backwards is the other foot forward; rolling forward again clears it
  if (s.switched) parts.unshift("switch");
  else if (s.speed < 0) parts.push("fakie");
  if (nollie) parts.unshift("nollie");
  const held = s.grabs.reduce((n, g) => n + g.seconds, 0);
  const points = Math.round(s.airTime * 100 + (turns / 180) * 250 + s.tricks.reduce((n, t) => n + TRICKS[t].points, 0) + held * GRAB_POINTS + (nollie ? NOLLIE_BONUS : 0) + (plant ? PLANT_BONUS : comply ? COMPLY_BONUS : 0));
  award(s, parts.length ? parts.join(" ") : "Air", points, "air");
  if (steer && brake && turns === 0) { s.revert = REVERT_TIME; s.revertDir = steer > 0 ? 1 : -1; } // steer and brake together as the wheels touch, short of a spin: pivot out of it (steer alone is just carving on)
}

/** The floor's rise per metre in x and z, by central difference. */
function gradient(level: Level, x: number, z: number): [number, number] {
  const e = 0.25;
  return [(level.height(x + e, z) - level.height(x - e, z)) / (2 * e), (level.height(x, z + e) - level.height(x, z - e)) / (2 * e)];
}

/** The slide of a fall: carry on along the old heading, bleeding speed, stopping dead at a wall or a tree. Thrown in the
 * air (off the side of something), the rider drops to the ground first and slides once there. */
function skid(s: State, level: Level) {
  if (s.over !== null) return climbOver(s);
  const k = Math.exp(-SKID * DT);
  if (s.y > level.height(s.x, s.z) + STEP) { s.vy -= G * DT; s.y += s.vy * DT; } else { s.vx *= k; s.vz *= k; s.vy = 0; }
  const nx = s.x + s.vx * DT, nz = s.z + s.vz * DT, b = level.bounds, h = level.height(nx, nz);
  if (hitObstacle(level, nx, nz, s.y) || h - s.y > STEP || nx < b.minX || nx > b.maxX || nz < b.minZ || nz > b.maxZ) { s.vx = s.vz = 0; return; }
  s.x = nx; s.z = nz;
  if (s.y <= h + STEP) { s.y = h; s.vy = 0; s.air = false; }
}

/** One fixed step on `level` (the plaza unless told otherwise). Mutates and returns `s`. */
export function step(s: State, inp: Input, level: Level = plaza): State {
  const moved = inp.throttle || inp.steer || inp.jump || inp.nollie || inp.noComply || inp.boost || inp.flip || inp.flick || inp.fan || inp.manual;
  if (!s.planted || moved) { s.planted = false; return advance(s, inp, level); }
  // the foot is down: the step still sets the board to the ground's pitch and roll, but it doesn't roll anywhere
  const { x, z, yaw } = s;
  advance(s, inp, level);
  return Object.assign(s, { x, z, yaw, y: level.height(x, z), vx: 0, vy: 0, vz: 0, speed: 0, spin: 0, air: false });
}

function advance(s: State, inp: Input, level: Level): State {
  const tune = TUNE;
  const pops = inp.jump || inp.nollie || !!inp.noComply, pressed = pops && !s.prevJump;
  const flipPressed = inp.flip && !s.prevFlip;
  const flick = inp.flick ?? (flipPressed ? "kickflip" : null);
  const flickPressed = flick !== null && (!inp.flick || !s.prevFlick);
  s.prevJump = pops; s.prevFlip = inp.flip; s.prevFlick = inp.flick !== null;
  s.t += DT;
  s.firing = { rear: false, lift: false, spin: 0, roll: 0 };
  s.feet = [];
  if (s.popT >= 0) {
    const was = s.popT;
    s.popT += DT;
    if (was < POP.snap && s.popT >= POP.snap) s.feet.push(s.nollie ? { foot: "back", at: "tail" } : { foot: "front", at: "nose" }); // the other foot drags it level
    if (s.popT > POP.snap + POP.level) s.popT = -1;
  }

  if (s.chainT > 0 && !s.air && s.grind < 0 && !s.manual && (s.chainT -= DT) <= 0) endChain(s); // the clock only runs on the ground, and a held manual keeps the chain alive
  if (s.bail > 0) {
    s.bail -= DT;
    s.plateDown = false;
    s.fan = false;
    skid(s, level);
    return s;
  }

  const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw);
  if (s.jetT > 0) { s.jetT = Math.max(0, s.jetT - DT); s.firing.lift = true; } // an ollie's pop, a landing's cushion
  const boosting = inp.boost;
  s.plateDown = boosting;
  s.fan = inp.fan;

  if (s.grind >= 0 && s.stall) {
    // a stall: stood still on the coping, the lean held like a grind's, an end held high as it was caught. A pop or a pull back
    // (brake) drops it back down the wall it came up, fakie; left too long or tipped over, it falls.
    const r = level.rails[s.grind], o = onRail(r, s.x, s.z);
    s.grindTime += DT; s.speed = 0;
    leanStep(s, 0, STALL_TIPPY, 0, inp.steer, DT);
    if (Math.abs(s.balance) >= 1) {
      const side = Math.sign(s.balance) * (BOARD.halfWid + 0.2);
      s.x += fz * side; s.z -= fx * side;
      s.y = level.height(s.x, s.z); s.vx = s.vz = 0; bail(s, "Bail: fell off the coping");
      return s;
    }
    if (pressed || inp.throttle < 0 || s.grindTime > STALL_MAX) {
      const turns = Math.round(Math.abs(s.grindSpun) / Math.PI) * 180, kind = stallFor(wrap(s.yaw - Math.atan2(o.dx, o.dz)), s.grindAt, s.grindSpun, s.grindNose);
      const name = STALL_NAME[kind];
      award(s, turns >= 180 ? `${sideOf(s.grindSpun, footForward(s))} ${name.charAt(0).toLowerCase()}${name.slice(1)}` : name, Math.round(STALL_POINTS[kind] + s.grindTime * STALL_HOLD + (turns / 180) * 150), "lip");
      // back down the wall: the side of the coping where the ground falls away
      const nx = -o.dz, nz = o.dx, drop = level.height(s.x + nx * 0.6, s.z + nz * 0.6) < level.height(s.x - nx * 0.6, s.z - nz * 0.6) ? 1 : -1;
      s.grind = -1; s.stall = false; s.grindNose = 0;
      s.x += nx * drop * 0.3; s.z += nz * drop * 0.3;
      const popKind = pressed ? popOf(inp, "coping") : null, out = popKind === "footplant" ? PLANT_OUT : STALL_OUT;
      s.vx = nx * drop * out; s.vz = nz * drop * out; s.vy = 0;
      if (popKind) pop(s, popKind, "coping"); else takeOff(s);
    }
    return s;
  }

  if (s.grind >= 0) {
    const r = level.rails[s.grind];
    const ledge = r.kind === "ledge"; // a ledge is smooth: it slides further and forgives more
    s.grindTime += DT;
    const slide = (ledge ? 0.12 : 0.25) * G * DT; // sliding friction: a constant deceleration, not a share of speed
    s.speed = Math.abs(s.speed) <= slide ? 0 : s.speed - Math.sign(s.speed) * slide;
    { // a lean to hold: the kind sets where it balances and how it tips, the bar's slope pulls it, speed steadies it
      const o = onRail(r, s.x, s.z), grade = (((r.y2 ?? r.y) - r.y) / o.len) * (fx * o.dx + fz * o.dz);
      leanStep(s, s.grindSide * restOf(s.grindKind) - Math.max(-0.5, Math.min(0.5, SLOPE * grade)), tippiness(s.grindKind) * (ledge ? 0.5 : 1), s.speed, inp.steer, DT);
    }
    s.x += fx * s.speed * DT; s.z += fz * s.speed * DT;
    const t = onRail(r, s.x, s.z).t, y0 = s.y;
    s.y = railY(r, t);
    const v2 = s.speed * s.speed - 2 * G * (s.y - y0); // a bar down the stairs speeds the slide up; one climbing slows it
    s.speed = Math.sign(s.speed) * Math.sqrt(Math.max(0, v2));
    if (Math.abs(s.balance) >= 1) {
      const side = Math.sign(s.balance) * (BOARD.halfWid + 0.2); // off the bar's line, the whole deck clear of its posts, so the fall doesn't land inside one and pin the board
      s.x += fz * side; s.z -= fx * side;
      s.y = level.height(s.x, s.z); s.vx = fx * s.speed; s.vz = fz * s.speed; bail(s, `Bail: fell off the ${ledge ? "ledge" : "rail"}`);
      return s;
    }
    s.firing.rear = s.speed > 1; // the jets hold the slide
    const next = !pressed && (t < 0 || t > 1) && s.speed > 0.5 ? nextRail(level.rails, s.grind, t > 1) : null;
    if (next) { // a bent bar: round the joint and on along the next segment, keeping the grind going
      const q = level.rails[next.i]!, o = onRail(q, s.x, s.z), turn = Math.abs(wrap(Math.atan2(next.dir * o.dx, next.dir * o.dz) - s.yaw));
      if (turn < 1.8) {
        const e = next.dir > 0 ? q.a : q.b;
        s.grind = next.i; s.yaw = Math.atan2(next.dir * o.dx, next.dir * o.dz); s.x = e.x; s.z = e.z; s.y = railY(q, next.dir > 0 ? 0 : 1);
        return s;
      }
    }
    if (pressed || t < 0 || t > 1 || Math.abs(s.speed) < 0.5) { // off either end, popped off, or stalled on a climbing bar
      if (s.grindTime > 0.2) { // spun into it from the air (a 180 onto the bar) and the turn names it too, by its side
        const turns = Math.round(Math.abs(s.grindSpun) / Math.PI) * 180, name = (ledge ? LEDGE_NAME : GRIND_NAME)[s.grindKind];
        award(s, turns >= 180 ? `${sideOf(s.grindSpun, footForward(s))} ${turns} ${name.charAt(0).toLowerCase()}${name.slice(1)}` : name, Math.round(s.grindTime * GRIND_POINTS[s.grindKind] + (turns / 180) * 150), "grind");
      }
      s.grind = -1; s.grindNose = 0;
      if (!pressed && t >= 0 && t <= 1) { const side = (Math.sign(s.balance) || 1) * (BOARD.halfWid + 0.2); s.x += fz * side; s.z -= fx * side; } // stalled on the bar: it steps off the side rather than dropping back onto it
      s.vx = fx * s.speed; s.vz = fz * s.speed;
      s.vy = 0;
      if (pressed) { const on = ledge ? "ledge" : null; pop(s, popOf(inp, on), on ?? "ground"); } else takeOff(s);
    }
    return s;
  }

  if (!s.air) {
    // a manual: balance on two wheels. It drifts toward tipping over; push or brake to hold it
    if (!inp.manual) s.setDown = false;
    if (inp.manual && !s.manual && !s.setDown && Math.abs(s.speed) > MANUAL_MIN) { s.manual = inp.manual; s.manualTime = 0; s.balance = 0; s.lean = 0.6; s.push = 0; } // the pop that lifts the wheels tips it a little
    if (s.manual) {
      s.manualTime += DT;
      s.speed *= 1 - 0.1 * DT;
      leanStep(s, 0.05, 1, s.speed, inp.throttle * s.manual, DT); // pushing or braking tips the nose and tail back
      // tipped back toward the low end, the lifted wheels just come down and it rolls on; only past the high end does the board loop out from under the rider
      if (s.balance <= -1) { s.setDown = true; endManual(s); }
      else if (inp.manual !== s.manual || Math.abs(s.speed) < MANUAL_MIN) endManual(s);
      else if (s.balance >= 1) { s.vx = fx * s.speed; s.vz = fz * s.speed; bail(s, `Bail: lost the ${s.manual > 0 ? "manual" : "nose manual"}`); return s; }
    }
    const thr = s.manual ? 0 : inp.throttle; // on a manual, W and S only shift the rider's weight: no foot is down to push or drag
    const push = s.fan ? tune.top * JETS.fanTop : tune.top; // what pushing alone reaches
    const fakie = s.speed < -1, k = 0.5, curve = (level.height(s.x + fx * k, s.z + fz * k) - 2 * level.height(s.x, s.z) + level.height(s.x - fx * k, s.z - fz * k)) / (k * k),
      foot = Math.abs(s.pitch) < PUSH_STEEP && curve < CURVED, // a foot only reaches the ground off a wall, or a curve up one
      // pushing up a rise the legs dig in harder, but only as hard as their power allows at this speed (force = power / speed): at a
      // cruise the flat push already is that power, so a rise just takes its pull back; slowed to a crawl, the rider makes up the slope and climbs it slowly
      uphill = (way: number) => Math.min(G * Math.sin(Math.max(0, s.pitch * way)), Math.max(0, PUSH_POWER / Math.max(Math.abs(s.speed), 0.1) - tune.accel));
    if (fakie) { // rolling backwards (back down off a wall): push on the way it rolls, and S brakes
      if (thr < 0) s.speed = Math.min(0, s.speed - thr * tune.brake * DT);
      else if (thr > 0 && foot && s.speed > -push * 0.5) s.speed -= thr * (tune.accel + uphill(-1)) * DT; // pushing fakie only goes so fast
    } else if (thr < 0 && s.speed > 0) s.speed += thr * tune.brake * DT;
    else if (foot && (thr > 0 ? s.speed < push : thr < 0 && s.speed > -push * 0.5)) s.speed += thr * (tune.accel + uphill(Math.sign(thr))) * DT;
    if (boosting) s.speed += BOOST * Math.max(0, jetsAt(s.speed)) * jetsOnFace(s.pitch * Math.sign(s.speed || 1)) * DT; // up a face the jets bleed off and let go, rather than fire it up into the sky
    // past what pushing reaches (a downhill, or the jets let go) only the wheels and the air slow it, as when coasting. The wheels lose
    // more the harder they are pressed: the floor's tilt (cos) plus a curve's v²/R, 2 g at the bottom of a mini ramp, less over a crest
    const tilt = Math.tan(s.pitch), load = clamp(1 / Math.sqrt(1 + tilt * tilt) + (s.speed * s.speed * curve) / (1 + tilt * tilt) ** 1.5 / G, 0, LOAD_MAX);
    if (!boosting && (!thr || Math.abs(s.speed) > push)) s.speed -= Math.sign(s.speed) * Math.min(Math.abs(s.speed), (ROLL * load + DRAG * s.speed * s.speed) * DT);
    s.speed += Math.sign(s.speed) * BOOST * Math.min(0, jetsAt(s.speed)) * DT; // over the top speed the air wins, forwards or fakie
    if (s.fan) s.speed = clamp(s.speed, -push, push);
    const dir = Math.sign(s.speed || 1);
    const [gx, gz] = gradient(level, s.x, s.z);
    const along = gx * fx + gz * fz, across = gx * fz - gz * fx; // rise ahead, and to the right
    const pitched = Math.atan(along) - s.pitch;
    s.roll = Math.atan(across); // (pitch is the wheels' own track, kept from the last step: it follows a curve where the gradient overshoots)
    // pumping: weight the board as the floor curves up under it and the curve gives back speed
    // held through a transition, a push is a pump: the jets in proportion to speed for as long as they fire, the legs one stroke (STROKE) and then they are straight
    const curved = Math.max(0, pitched * dir);
    if (inp.boost) s.speed += dir * PUMP * Math.abs(s.speed) * curved * Math.max(0, jetsAt(s.speed));
    else {
      const v = Math.abs(s.speed), press = Math.min(LEG_PRESS, (v * v * Math.max(0, curve)) / (1 + along * along) ** 1.5); // m/s²: how hard the curve presses the floor back at the board (v²/R)
      if (press < LIGHT) s.stroke = Math.max(0, s.stroke - STROKE_RATE * DT);
      else if (inp.throttle > 0) { const reach = Math.min(STROKE - s.stroke, STROKE_RATE * (1 - press / LEG_PRESS) * DT); s.stroke += reach; s.speed += (dir * press * reach) / v; }
    }
    const yaw0 = s.yaw; // where the footprint was before it turned: turning into a wall is meeting the wall
    { // the board carves: weight over the trucks, tighter when fast, and it falls toward downhill
      const load = Math.abs(s.speed) / tune.top;
      const steer = s.revert > 0 ? 0 : inp.steer; // a revert's pivot is not a carve
      const turn = steer * tune.turn * Math.min(1, Math.abs(s.speed) / (3 * T)) / (1 + CARVE * load); // rad/s
      s.yaw += turn * dir * DT;
      s.yaw -= DRIFT * across * DT * Math.min(1, Math.abs(s.speed) / (3 * T)) * dir;
      s.speed *= 1 - CARVE_SLIP * Math.min(1, load) * Math.abs(turn) * DT;
    }
    s.firing.rear = boosting || (inp.throttle > 0 && s.speed < tune.top);
    s.spin = (s.yaw - yaw0) / DT; // a carve's turn carries into the air off a lip

    const sx = Math.sin(s.yaw), sz = Math.cos(s.yaw);
    const blocker = hitObstacle(level, s.x + sx * s.speed * DT, s.z + sz * s.speed * DT, s.y, s.yaw);
    if (blocker) { s.yaw = yaw0; return crash(s, blocker.kind === "post" ? "Hit a rail post" : "Hit a tree"); }
    // Ride the surface in 10 cm strides, so the slope under the board is fresh at every one. `speed` is along the
    // surface: a stride covers less ground the steeper it climbs, and the height it gains or loses is paid for out
    // of speed (v² - 2gh), so a transition gives back on the way down exactly what it took on the way up.
    const n = Math.max(1, Math.ceil(Math.abs(s.speed * DT) / 0.1)), dt = DT / n;
    let slope = Math.tan(s.pitch) * dir; // the rise per metre along the path the board is riding
    let vy = s.vy;
    const kerb = s.fan ? JETS.fanStep : STEP; // the fan sucks it up a kerb or box side this high
    const offTheLip = (v: number, steep0: number) => { // up the face and out over the coping: it keeps a share of its speed toward the deck, so it clears the lip instead of climbing the face
      const face = faceAngle(level, s.x, s.z, sx * dir, sz * dir, 0.3), steep = Math.max(steep0, face); // vert is the face it rode, not a riser it met
      const roll = inp.throttle > 0 && (v * Math.sin(steep)) ** 2 / (2 * G) <= ROLL_OVER; // only just reaching the coping, a push rolls it over onto the deck
      const vert = face > VERT && !roll;
      if (vert) v = Math.min(v, Math.sqrt(2 * G * VERT_AIR)); // no higher than a big vert air
      const c = vert ? -LEAN / Math.max(v, 1) : Math.max(Math.cos(steep), LIP_PUSH); // a true vert wall throws it straight up and a hair back over the face so it drops back in
      s.vx = sx * v * c * dir; s.vz = sz * v * c * dir; s.vy = v * Math.sqrt(1 - c * c);
      takeOff(s);
      s.lip = Math.min(steep, 1.4) * dir;
      return s;
    };
    let wallPrev = poke(level, s.x, s.z, yaw0, s.y, slope * dir, dir);
    // The whole drawn deck meets a face: turned into one standing still, it backs off until the deck is clear; rolling at
    // one, the nose (the tail, fakie) stops at it, so the board never sits inside a box, a ledge or a rock.
    const ux = sx * dir, uz = sz * dir, rollK = Math.tan(s.roll), riser = Math.max(kerb, RISER);
    const level0 = Math.atan(Math.abs(slope)) < WALL; // up or down the steep of a transition, the wall rules have it
    if (level0) for (let k = 0; k < 12; k++) {
      const inside = BOARD.halfLen - 0.05; // resting with the nose against a face is fine; a deck turned into one backs off
      const f = faceAhead(level, s.x, s.z, ux, uz, s.y, slope, rollK, inside, riser) ?? faceAhead(level, s.x, s.z, -ux, -uz, s.y, -slope, -rollK, inside, riser);
      if (!f) break;
      const bx = s.x + f.n[0] * 0.1, bz = s.z + f.n[1] * 0.1;
      if (Math.abs(level.height(bx, bz) - s.y) > kerb) break; // backing off never climbs or drops anything
      s.x = bx; s.z = bz; s.y = level.height(bx, bz);
    }
    const lead = level0 ? faceAhead(level, s.x, s.z, ux, uz, s.y, slope, rollK, BOARD.halfLen + Math.abs(s.speed * DT) + 0.1, riser) : null;
    let gone = 0; // metres ridden so far this step, toward the face ahead
    for (let i = 0; i < n; i++) {
      const v0 = s.speed, run = v0 * dt / Math.sqrt(1 + slope * slope);
      if (lead && gone + Math.abs(run) + BOARD.halfLen >= lead.a) return meetFace(s, lead, ux, uz, dir, level);
      gone += Math.abs(run);
      const px = s.x + sx * run, pz = s.z + sz * run, h = level.height(px, pz);
      vy = Math.abs(v0) * slope / Math.sqrt(1 + slope * slope); // the board's own climb, along the surface it was on
      if (h < s.y + vy * dt - G * dt * dt / 2 - 0.004 && !s.fan) { // the floor fell away faster than the board falls: off a lip, an edge or a crest (the fan holds it down)
        if (Math.atan(slope) >= WALL && vy > 0) return offTheLip(Math.abs(v0), Math.atan(slope)); // over the top of a vert wall
        s.vx = sx * (run / dt); s.vz = sz * (run / dt); s.vy = vy;
        takeOff(s);
        break;
      }
      const wall = poke(level, px, pz, s.yaw, h, slope * dir, dir); // a box side meeting the nose, tail or an edge
      const climbing = Math.atan(slope) >= WALL, sharp = Math.max(kerb, Math.abs(run) * MAX_SLOPE);
      if (!climbing && Math.atan(slope) < 0.4 && wall - wallPrev > sharp) { s.yaw = yaw0; return crash(s, null); } // the board stays as it was, not turned into the wall
      wallPrev = wall;
      if (h - s.y > sharp) {
        // a rise this sharp from flat is a wall (the side of a box); met while already climbing a curve, it is the lip of a vert wall
        // (high on a curve the deck's ends overhang it, so only the wheels' own track says where the lip is)
        if (!climbing) { s.yaw = yaw0; return crash(s, null); }
        return offTheLip(Math.abs(v0), Math.max(Math.atan(slope), Math.atan((h - s.y) / Math.max(1e-6, Math.abs(run)))));
      }
      const dh = h - s.y, v2 = v0 * v0 - 2 * G * dh;
      // A face is judged over a fixed 10 cm, not this substep: a substep shortens as the slope climbs, so up a rounded foot
      // into a steep side each one rose under STEP / 2 and the board rode the slab's side as a ramp. It must go from flat to
      // wall-steep inside 30 cm: a transition has already curved up by then and is ridden.
      const rise = h - level.height(px - ux * 0.1, pz - uz * 0.1), sudden = Math.atan(rise / 0.1) >= WALL && Math.abs(level.height(px - ux * 0.3, pz - uz * 0.3) - s.y) < STEP / 2; // the board still level with the ground 30 cm back: up a transition that ground is below it
      if ((Math.atan(dh / Math.max(1e-6, Math.abs(run))) >= WALL && dh > STEP / 2) || sudden) { // wall-steep with the back wheels still on the flat, and still rising past a riser: the side of a slab, a face, not a ramp
        const bx = px - ux * 2 * FOOT.halfLen, bz = pz - uz * 2 * FOOT.halfLen, back = (level.height(bx, bz) - level.height(bx - ux * 0.1, bz - uz * 0.1)) / 0.1;
        if (Math.atan(Math.abs(back)) < FLAT && level.height(px + ux * 0.3, pz + uz * 0.3) - h > Math.max(kerb, RISER)) {
          const [gx, gz] = gradient(level, px, pz), g = Math.hypot(gx, gz);
          return meetFace(s, { a: gone, x: px, z: pz, n: g > 0.5 ? [-gx / g, -gz / g] : [-ux, -uz] }, ux, uz, dir, level);
        }
      }
      if (v2 > 0 && v0 !== 0) s.speed = Math.sign(v0) * Math.sqrt(v2);
      else { const [gx, gz] = gradient(level, px, pz), a = gx * sx + gz * sz; s.speed = v0 - G * (a / Math.sqrt(1 + a * a)) * dt; } // at rest or turning back: the slope pulls it downhill
      // A stair or kerb rolled up from the flat is a bump, not the start of a wall: read as a slope it is a 70 degree face, and the
      // flat tread after it would throw the board off it like a vert lip, every bit of its speed turned upward (30 m at 120 km/h).
      const step = Math.atan(Math.abs(slope)) < FLAT && Math.atan(dh / Math.max(1e-6, Math.abs(run))) >= WALL;
      if (Math.abs(run) > 1e-4 && !step) slope = dh / Math.abs(run);
      s.x = px; s.z = pz; s.y = h;
    }
    if (s.revert > 0 && !s.air) { // the pivot takes REVERT_TIME on the wheels, then the board is round and the rider rolls on the way they were going: fakie
      s.revert -= DT;
      if (s.revert <= 0) { s.revert = 0; s.yaw += s.revertDir * Math.PI; s.speed = -s.speed; award(s, "Revert", REVERT_POINTS, "revert"); }
    }
    if (!s.air) {
      s.vx = sx * s.speed / Math.sqrt(1 + slope * slope); s.vz = sz * s.speed / Math.sqrt(1 + slope * slope); s.vy = vy;
      if (Math.abs(s.speed * DT) > 0.01) s.pitch = Math.atan(slope * dir);
      else { const [gx, gz] = gradient(level, s.x, s.z); s.pitch = Math.atan(gx * sx + gz * sz); } // standing still: the ground's own slope
    }
    if (!s.air && pressed) {
      if (s.pitch * dir >= WALL && s.speed * dir > 0) { s.speed += dir * OLLIE * 0.5; s.jetT = JETS.pop; s.popT = 0; s.feet.push({ foot: "back", at: "tail" }); } // up a steep wall the pop drives it on up the face, for a higher air off the lip
      else pop(s, popOf(inp, "ground"));
    }
  }

  if (s.air) {
    if (pressed && s.popT < 0 && s.airTime < COYOTE && s.flipT <= 0 && !s.tricks.length) pop(s, popOf(inp, null)); // the wheels only just left a bump or a lip: the tail still reaches it
    s.airTime += DT;
    if (s.lip) s.lip = Math.max(0, Math.min(s.lip, Math.atan2(s.vy, Math.hypot(s.vx, s.vz)))); // nose along its path off the wall, levelling as it turns over
    if (s.over !== null) { climbOver(s); return s; }
    s.vy -= (G + (s.fan ? JETS.fanPull : 0)) * DT;
    if (!s.lip) s.pitch *= Math.exp(-DT / 0.12); // the nose comes level in the air instead of keeping the wall's angle until it lands
    // (the jets push only on the ground: held in the air they do nothing, so a boost is speed into a line, never a warp along it)
    // A no-comply turns on the planted front foot: the back foot carries the board round while that foot is still on the
    // ground, so the turn is already at full rate as the wheels leave, and the plant's moment turns it twice as fast.
    const plant = s.comply && s.airTime < COMPLY_PLANT;
    if (plant) s.spin = inp.steer * tune.airSpin * 2;
    else s.spin += (inp.steer * tune.airSpin - s.spin) * Math.min(1, DT / SPIN_EASE); // the board has weight: a spin winds up and winds down
    s.yaw += s.spin * DT; s.spun += s.spin * DT;
    if (inp.steer) s.firing.spin = inp.steer > 0 ? 1 : -1;
    if (flickPressed && flick && s.flipT <= 0) {
      letGo(s); // the hand comes off for the feet to flick
      s.flipT = flickTime(flick); s.flipKind = flick;
      const { board, flip } = TRICKS[flick];
      if (board) s.feet.push({ foot: "back", at: "tail" });
      if (flip) s.feet.push({ foot: "front", at: flip > 0 ? "nose-left" : "nose-right" });
    }
    // a grab: the manual keys in the air hold the tail or the nose, once the board has stopped flipping; the stick held too moves
    // the hand to a rail, the toe side or the heel side by the stance; let go and it counts
    if (inp.manual !== s.grab) letGo(s);
    if (inp.manual && s.flipT <= 0) {
      if (!s.grab) { s.grab = inp.manual; s.grabTime = 0; }
      if (inp.steer) s.grabRail = inp.steer * toeSide(footForward(s)) > 0 ? 1 : -1;
      s.grabTime += DT;
    }
    if (s.flipT > 0) {
      const { board, flip } = TRICKS[s.flipKind];
      if (board) s.firing.spin = board > 0 ? 1 : -1; // the nose jets turn it
      if (flip) { s.firing.lift = true; s.firing.roll = flip > 0 ? 1 : -1; } // the corners fire unevenly
      s.flipT -= DT; if (s.flipT <= 0) { s.flipT = 0; s.tricks.push(s.flipKind); } }
    const hit = hitObstacle(level, s.x + s.vx * DT, s.z + s.vz * DT, s.y + s.vy * DT, s.yaw);
    if (hit) { s.vx = s.vz = 0; s.speed = 0; } // thrown against the trunk: drop down it
    const x0 = s.x, z0 = s.z;
    s.x += s.vx * DT; s.y += s.vy * DT; s.z += s.vz * DT;

    { // dropping onto a rail starts a grind; a bar climbing faster than you fall meets you from below just the same
      // Straight back down a vert wall the board drops past the coping, not onto it, unless it only just reached the lip and nobody
      // is pushing it over onto the deck: then it is a stall, caught on the coping
      const stalling = s.vy < 0 && s.vy > -STALL_FALL && inp.throttle <= 0 && s.airTime > 0.3 && !s.plant; // a footplant is on its way back in, not up to the coping again
      const alongBar = (r: Rail) => { const o = onRail(r, s.x, s.z); return Math.abs(s.vx * o.dx + s.vz * o.dz); };
      const i = level.rails.findIndex((r) => {
        const o = onRail(r, s.x, s.z), climb = (((r.y2 ?? r.y) - r.y) / o.len) * (s.vx * o.dx + s.vz * o.dz); // the bar's own rise under you, m/s
        if (r.kind === "coping" && alongBar(r) < 2 && !stalling) return false;
        const flat = Math.hypot(s.vx, s.vz);
        if (r.kind !== "coping" && flat > CROSS_FAST && alongBar(r) < CROSSING * flat) return false; // flying across the bar, not along it: over it and on
        return s.vy < Math.max(0, climb) && landing(r, s.x, s.z, s.yaw, 1) !== null && Math.abs(s.y - railY(r, o.t)) < 0.25 + Math.max(0, climb - s.vy) * DT;
      });
      if (i >= 0 && s.flipT <= 0) {
        const r = level.rails[i], o = onRail(r, s.x, s.z);
        const dir = s.vx * o.dx + s.vz * o.dz >= 0 ? 1 : -1; // ride the way you came in
        // the angle and the part of the deck over the bar name the grind; the manual keys at the catch hold an end high
        const lg = landing(r, s.x, s.z, s.yaw, dir)!, rel = lg.rel;
        const stall = r.kind === "coping" && alongBar(r) < 2;
        s.grindNose = inp.manual;
        s.grindKind = grindFor(rel, lg.at, s.grindNose); s.grindAt = lg.at;
        s.grindOff = !stall && across(s.grindKind) ? Math.PI / 2 : 0;
        s.grindSide = Math.sign(rel) || 1; s.grindSpun = s.spun; letGo(s);
        const d = o.dx * (s.z - r.a.z) - o.dz * (s.x - r.a.x); // landing off the bar's line starts it rocking that way
        s.balance = 0; s.push = 0; s.lean = (stall ? 0.3 : 0.5) * s.grindSide + 0.4 * Math.max(-1, Math.min(1, d / BOARD.halfWid));
        s.grind = i; s.grindTime = 0; s.popT = -1; s.spin = 0; s.lip = 0; s.stall = stall; // locked onto the bar, flat
        s.x = r.a.x + (r.b.x - r.a.x) * o.t; s.z = r.a.z + (r.b.z - r.a.z) * o.t;
        s.y = railY(r, o.t); s.vy = 0;
        s.speed = stall ? 0 : Math.max(3, Math.abs(s.vx * o.dx + s.vz * o.dz));
        if (!stall) s.yaw = Math.atan2(dir * o.dx, dir * o.dz); // a stall keeps the way the board came up the wall
        s.air = false;
        return s;
      }
    }
    const face = Math.atan(Math.hypot(...gradient(level, s.x, s.z))) >= WALL ? null : airFace(level, s.x, s.z, x0, z0, s.yaw, s.y); // over the steep of a transition the vert rules below have it: the deck there lies up the wall, not flat
    if (face && s.vx * face.n[0] + s.vz * face.n[1] >= 0) { // coming down past an edge with the nose or tail over the top: it slides off, never through
      for (let k = 0, f: Face | null = face; f && k < 12; k++, f = airFace(level, s.x, s.z, s.x, s.z, s.yaw, s.y)) { s.x += f.n[0] * 0.1; s.z += f.n[1] * 0.1; }
    } else if (face) {
      // the deck (nose, tail, edges or middle) met a face: the board stops against it, never inside it. The collision is
      // inelastic: the part of the velocity into the face is lost, the rest carries on, and going along the face fast
      // enough it rides it, the deck turned to lie on the wall. Square into it faster than SLAM (as on the ground) the rider is
      // thrown instead, knocked back off it, and falls the rest of the way
      s.x = x0; s.z = z0;
      const [nx, nz] = face.n, va = s.vx * -nz + s.vz * nx; // along the face
      const slam = -(s.vx * nx + s.vz * nz) > SLAM, flat = Math.hypot(s.vx, s.vz);
      if (flat > 0 && s.wall < 0 && overEdge(s, face, s.vx / flat, s.vz / flat, flat, level)) return s;
      if (!slam && Math.abs(va) >= WALL_MIN && s.y > level.height(s.x, s.z) + STEP) {
        const ax = -nz, az = nx, d = (s.x - face.x) * nx + (s.z - face.z) * nz;
        s.x += nx * (WALL_GAP - d); s.z += nz * (WALL_GAP - d); // the wheels against the wall
        s.vx = ax * va; s.vz = az * va; s.speed = 0;
        s.yaw = Math.atan2(ax * Math.sign(va), az * Math.sign(va));
        if (s.wall < 0) s.wall = 0;
        s.wallN = face.n;
      } else {
        offSide(s, face.n); s.speed = 0;
        if (s.wall >= 0) leaveWall(s);
        for (let k = 0; k < 12; k++) { // still touching it (turned into a corner): out along the face's normal until the deck is clear
          const f = airFace(level, s.x, s.z, s.x, s.z, s.yaw, s.y);
          if (!f) break;
          s.x += f.n[0] * 0.1; s.z += f.n[1] * 0.1;
        }
        if (slam) { bail(s, "Bail: hit the wall"); return s; }
      }
    } else if (s.wall >= 0) {
      const [nx, nz] = s.wallN, reach = WALL_GAP + 0.3;
      s.wall += DT;
      if (s.wall > WALL_MAX || level.height(s.x - nx * reach, s.z - nz * reach) < s.y + STEP) { // the wheels lose the face, or it ran out
        leaveWall(s);
        const out = BOARD.halfWid + 0.1 - WALL_GAP, ox = s.x + nx * out, oz = s.z + nz * out; // the deck off the face it lay on, not through its end
        if (level.height(ox, oz) < s.y + STEP) { s.x = ox; s.z = oz; }
      }
    }
    const h = level.height(s.x, s.z);
    if (s.y < h && s.vy > 0) {
      const [gx, gz] = gradient(level, s.x, s.z);
      if (Math.atan(Math.hypot(gx, gz)) >= SHEER) { // flew into a wall: the surface stops the board, it never passes through (a gentler slope is landed on below)
        const k = (s.vy - gx * s.vx - gz * s.vz) / (1 + gx * gx + gz * gz);
        if (k < 0) { s.vx += gx * k; s.vz += gz * k; s.vy -= k; } // keep only the part of the velocity along the surface
        s.y = h;
        if (s.vy > 0 && s.vy < 0.5) s.vy = 0;
      }
    }
    if (s.y <= h && s.vy <= 0) {
      const [gx, gz] = gradient(level, s.x, s.z);
      if (s.wall >= 0) { const out = BOARD.halfWid + 0.1 - WALL_GAP; s.x += s.wallN[0] * out; s.z += s.wallN[1] * out; } // down off the wall: the deck clear of its foot
      const side = Math.atan(Math.hypot(gx, gz)) < WALL ? deckInFace(level, s.x, s.z, s.yaw) : null; // (back onto a transition's own face the deck lies along the wall: that's a re-entry)
      let slam = false;
      if (side) { // landed with the deck in the side of something: out beside it, and on along it with what the side leaves
        for (let i = 0, f: [number, number] | null = side; f && i < 80; i++, f = deckInFace(level, s.x, s.z, s.yaw)) { s.x += f[0] * 0.1; s.z += f[1] * 0.1; }
        const into = offSide(s, side);
        slam = into > SLAM;
        if (Math.hypot(s.vx, s.vz) >= 2) { const v = Math.atan2(s.vx, s.vz); s.yaw = Math.abs(wrap(v - s.yaw)) < Math.PI / 2 ? v : wrap(v + Math.PI); } // the trucks swing it to follow
      }
      land(s, level, inp.steer, inp.throttle < 0);
      if (slam && s.bail <= 0) bail(s, "Bail: hit the side"); // square into it fast: thrown, sliding on along it
    }
  }

  const b = level.bounds;
  if (s.x < b.minX || s.x > b.maxX || s.z < b.minZ || s.z > b.maxZ) { // the wall
    s.x = clamp(s.x, b.minX, b.maxX); s.z = clamp(s.z, b.minZ, b.maxZ);
    s.speed *= -0.3; s.vx *= -0.3; s.vz *= -0.3;
  }
  return s;
}
