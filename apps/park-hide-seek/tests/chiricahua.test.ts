// Echo Canyon's stone columns: they hide you, and nobody gets walled in by them.
import { expect, test } from "bun:test";
import { PARKS, loadZoneData, zoneById } from "../src/zones/zone.ts";
import { NATIONAL_PARKS } from "../src/parks/nps.ts";
import { canSee, clearLine } from "../src/hunt/sim.ts";
import { Room, TICK_MS } from "../src/room.ts";

await loadZoneData("chiricahua");
const z = zoneById("chiricahua");
const rocks = z.props.filter((p) => p.kind === "column" || p.kind === "balanced");

test("Chiricahua is the 64th park, in the lobby's list by its name", () => {
  expect(NATIONAL_PARKS).toHaveLength(64);
  expect(PARKS).toHaveLength(64);
  expect(PARKS.find((p) => p.code === "CHIR")?.name).toBe("Chiricahua");
});

test("a ranger can't see a camper through a column, and can past the side of it", () => {
  expect(rocks.filter((p) => p.kind === "column").length).toBeGreaterThan(150);
  expect(rocks.filter((p) => p.kind === "balanced").length).toBeGreaterThan(20);
  // A column on level ground with nothing else near the lines from 4 m south of it to 4 m north.
  const c = rocks.find((p) => p.kind === "column" && z.slope(p.x, p.y) < 0.25
    && z.near(p.x, p.y, 8).every((q) => q === p || Math.abs(q.x - p.x) > q.r + p.r + 1 || Math.abs(q.y - p.y) > 4 + q.r))!;
  const ranger = { x: c.x, y: c.y - 4, yaw: 0, crouch: false, role: "ranger" as const, light: false };
  expect(canSee(z, "day", ranger, { x: c.x, y: c.y + 4, crouch: false })).toBe(false);
  const x = c.x + c.r + 0.6;
  expect(canSee(z, "day", { ...ranger, x }, { x, y: c.y + 4, crouch: false })).toBe(true);
});

test("the rocks block a good share of 30 m looks, so there is somewhere to hide without a bush", () => {
  const looks = Array.from({ length: 400 }, (_, i) => {
    const a = i * 2.4, d = Math.sqrt(i / 400) * z.R * 0.8, x = Math.cos(a) * d, y = Math.sin(a) * d;
    return [x, y, x + Math.cos(i) * 30, y + Math.sin(i) * 30] as const;
  });
  const clear = () => looks.filter(([x, y, x1, y1]) => clearLine(z, x, y, z.height(x, y) + 1.6, x1, y1, z.height(x1, y1) + 1.1)).length;
  const now = clear(), tall = rocks.map((p) => p.tall);
  for (const p of rocks) p.tall = -99; // the same looks with the rocks laid flat
  const flat = clear();
  rocks.forEach((p, i) => { p.tall = tall[i]!; });
  expect(now / flat).toBeLessThan(0.75);
});

test("every bush on the main ground can be walked to from the cabin, between the rocks", () => {
  // A half-metre grid of where a person's middle can be: 0.35 m clear of anything solid.
  const S = 0.5, N = Math.ceil((2 * z.R) / S), cell = (v: number) => Math.round((v + z.R) / S), seen = new Uint8Array(N * N);
  const ok = (c: number, r: number) => {
    const x = c * S - z.R, y = r * S - z.R;
    return z.inside(x, y, 1) && z.reachable(x, y) && z.near(x, y, 6).every((p) => p.r <= 0 || Math.hypot(p.x - x, p.y - y) >= p.r + 0.35);
  };
  const st = z.station;
  const stack = Array.from({ length: 16 }, (_, k): [number, number] => [cell(st.x + Math.cos(k) * 5.5), cell(st.y + Math.sin(k) * 5.5)]);
  while (stack.length) {
    const [c, r] = stack.pop()!;
    if (c < 0 || r < 0 || c >= N || r >= N || seen[r * N + c] || !ok(c, r)) continue;
    seen[r * N + c] = 1;
    stack.push([c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]);
  }
  const bushes = z.props.filter((p) => p.kind === "bush" && z.reachable(p.x, p.y));
  const cutOff = bushes.filter((p) => {
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (seen[(cell(p.y) + dy) * N + cell(p.x) + dx]) return false;
    return true;
  });
  expect(bushes.length).toBeGreaterThan(150);
  expect(cutOff.map((p) => [Math.round(p.x), Math.round(p.y)])).toEqual([]);
});

test("bots play a whole match there, and no ranger stands stuck against a rock", () => {
  const room = new Room(11), g = room.game;
  let now = 1_000_000;
  g.join("h", "Host", now, { host: true });
  g.handle("h", { t: "settings", zone: "chiricahua" }, now);
  for (let i = 0; i < 4; i++) g.handle("h", { t: "bot", level: "normal" }, now);
  g.leave("h", now);
  g.hostId = g.players[0]!.id;
  g.handle(g.hostId, { t: "start" }, now);
  // A ranger on the hunt is always going somewhere: the longest any stays within 1.5 m of one spot.
  const spot = new Map<string, { x: number; y: number; at: number }>();
  let stuck = 0, moves = 0;
  while (g.phase !== "over" && now < 1_000_000 + 3_600_000) {
    now += TICK_MS;
    room.tick(now);
    if (g.phase !== "hunt") { spot.clear(); continue; }
    for (const a of g.round!.actors.values()) {
      if (a.role !== "ranger") continue;
      const s = spot.get(a.id);
      if (s && Math.hypot(a.x - s.x, a.y - s.y) <= 1.5) stuck = Math.max(stuck, now - s.at);
      else { spot.set(a.id, { x: a.x, y: a.y, at: now }); moves++; }
    }
  }
  expect(g.phase).toBe("over");
  expect(moves).toBeGreaterThan(200);
  expect(stuck).toBeLessThan(15_000);
}, 20_000);
