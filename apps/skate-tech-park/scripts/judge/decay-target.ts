// The real pipeDecay target (reference.json): a point mass coasting in a round mini ramp, rolling mu x the wheel load (g cos + v²/R)
// plus air k v² per metre (Kogelbauer et al. 2024, the coastDistance split), in real units for a 0.8 m board.
// bun scripts/judge/decay-target.ts [radius L] [flat L] [mu] [k per m] [start share of wall]
const g = 9.81, L = 0.8; // m/s², m: a 31-32 in deck
const [Rl = 3, flatL = 14 / 4.4, mu = 0.016, k = 0.004, from = 0.5] = process.argv.slice(2).map(Number);
const R = Rl * L, half = (flatL * L) / 2; // the transition's radius (= wall height), half the flat bottom
const past = (s: number) => Math.abs(s) - half; // arc length up the transition
const yOf = (s: number) => (past(s) > 0 ? R * (1 - Math.cos(past(s) / R)) : 0);
const sinOf = (s: number) => (past(s) > 0 ? Math.sign(s) * Math.sin(past(s) / R) : 0);
const curv = (s: number) => (past(s) > 0 ? 1 / R : 0);
let s = 0, v = Math.sqrt(2 * g * from * R), side = 0, peak = 0;
const peaks: number[] = [], dt = 1e-4;
for (let t = 0; t < 40 && peaks.length < 4; t += dt) {
  const load = g * Math.sqrt(1 - sinOf(s) ** 2) + v * v * curv(s); // the floor's press on the wheels
  v += (-g * sinOf(s) - Math.sign(v) * (mu * load + k * v * v)) * dt;
  s += v * dt;
  const w = past(s) > 0 ? Math.sign(s) : 0;
  if (w && w !== side) { if (side) peaks.push(peak); side = w; peak = 0; }
  if (w) peak = Math.max(peak, yOf(s));
}
console.log(`peaks ${peaks.map((p) => (p / R).toFixed(3)).join(" ")} of the wall; decay a wall ${((peaks[3]! / peaks[0]!) ** (1 / 3)).toFixed(3)}`);
