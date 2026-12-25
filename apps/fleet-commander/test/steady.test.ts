// The owner, 2026-12-24: the ships were "too jittery and position swappy", and shots came from nowhere. A ship or a craft
// that jumps, or spins on the spot, between two frames fails here, and so does a round with no ship to have fired it.
import { expect, test } from "bun:test";
import { FILMS as ALL } from "../src/cinema/films/index.ts";
import { flightOf } from "../src/cinema/flock.ts";
import { poseOf } from "../src/cinema/staging.ts";

// The short set pieces are left out: ships jump into those, on purpose.
const FILMS = Object.fromEntries(["alkatra", "byrne", "corvanth", "datrino", "dead-water", "the-crossfire", "the-long-run", "our-end", "the-armada"].map((id) => [id, ALL[id]!]));
const FRAME = 1 / 30, turned = (a: readonly number[], b: readonly number[]) => (Math.acos(Math.min(1, a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!)) * 180) / Math.PI;

test("nothing in a film jumps or spins between two frames", () => {
  for (const [id, film] of Object.entries(FILMS)) {
    for (const a of film.actors) for (let t = 0; t < (a.breaks?.at ?? 240); t += 0.5) {
      const p = poseOf(a, t), q = poseOf(a, t + FRAME), r = poseOf(a, t + 2 * FRAME);
      const jolt = Math.hypot(r.x - 2 * q.x + p.x, r.y - 2 * q.y + p.y, r.z - 2 * q.z + p.z);
      expect([id, a.id, t, jolt < 1.5, Math.abs(q.yaw - p.yaw) < 0.05]).toEqual([id, a.id, t, true, true]);
    }
    for (const f of film.flights ?? []) for (let t = 0; t < 200; t += 0.25) {
      const a = flightOf(f, 0, t), b = flightOf(f, 0, t + FRAME);
      expect([id, f.id, t, turned(a.nose, b.nose) < 12]).toEqual([id, f.id, t, true]);
    }
  }
});

test("every round has a ship or a craft behind it", () => {
  for (const [id, film] of Object.entries(FILMS)) for (const v of film.volleys ?? []) {
    if ("on" in v.from) continue;
    const from = v.from, near = (film.ranks ?? []).some((r) => r.at.some((p) => Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]) < 1400));
    const flown = (film.flights ?? []).some((f) => Array.from({ length: f.count }, (_, i) => flightOf(f, i, v.start).at).some((p) => Math.hypot(p[0] - from[0], p[1] - from[1], p[2] - from[2]) < 70));
    expect([id, v.gun, v.start, near || flown]).toEqual([id, v.gun, v.start, true]);
  }
});
