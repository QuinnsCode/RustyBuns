// The films' ships are hard to kill (the owner, 2026-12-24): a shield first, then plating that sheds what gets past it,
// and only then the hit that ends her. A ship with nothing left to take away, or killed by the first salvo, fails here.
import { expect, test } from "bun:test";
import { FILMS } from "../src/cinema/films/index.ts";
import { poseOf, shareOf } from "../src/cinema/staging.ts";

const SPEED = { bolt: 620, heat: 620, torp: 150, ballista: 1250, missile: 235 };
const THE_WAR = ["alkatra", "byrne", "corvanth", "datrino", "the-long-run", "our-end", "the-crossfire"] as const;

test("in the war's films no ship goes down until her shield and then her plating have been beaten in", () => {
  let ships = 0;
  for (const id of THE_WAR) {
    const film = FILMS[id]!, by = new Map(film.actors.map((a) => [a.id, a]));
    for (const a of film.actors) {
      if (!a.breaks) continue;
      const end = a.breaks.at, shield = a.shield?.until ?? -Infinity, armor = a.armor ?? -Infinity;
      expect([id, a.id, shield < armor && armor < end]).toEqual([id, a.id, true]);
      // When each round gets to her. A beam counts for each second it is held.
      const lands = (film.volleys ?? []).flatMap((v) => {
        if (!("on" in v.to) || v.to.on !== a.id || v.miss || v.gun === "pdc" || v.gun === "flak") return [];
        const out: number[] = [];
        for (let t = v.start; t < v.end; t += v.gun === "phase" ? 1 : v.every) {
          if (v.gun === "phase" || v.gun === "lance") { out.push(t); continue; }
          const p = "on" in v.from ? poseOf(by.get(v.from.on)!, t) : { x: v.from[0], y: v.from[1], z: v.from[2] }, q = poseOf(a, t);
          out.push(t + Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / (v.fast ?? SPEED[v.gun]));
        }
        return out;
      }).filter((t) => t < end);
      expect([id, a.id, lands.filter((t) => t < shield).length >= 4]).toEqual([id, a.id, true]);
      expect([id, a.id, lands.filter((t) => t >= shield && t < armor).length >= 4]).toEqual([id, a.id, true]);
      expect([id, a.id, end - Math.min(...lands) >= 12]).toEqual([id, a.id, true]);
      ships++;
    }
  }
  expect(ships).toBeGreaterThanOrEqual(11);
});

test("each of our heavy weapons does its own work: rods and breaching missiles are for a ship with no shield left", () => {
  let rods = 0;
  for (const [id, film] of Object.entries(FILMS)) {
    const by = new Map(film.actors.map((a) => [a.id, a]));
    for (const v of film.volleys ?? []) {
      if (v.side !== "navy" || v.miss || !("on" in v.to) || (v.gun !== "ballista" && v.gun !== "missile") || v.tip === "ion" || v.tip === "cluster") continue;
      const up = by.get(v.to.on)!.shield?.until ?? -Infinity, p = "on" in v.from ? poseOf(by.get(v.from.on)!, v.start) : { x: v.from[0], y: v.from[1], z: v.from[2] }, q = poseOf(by.get(v.to.on)!, v.start);
      const lands = v.start + Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / SPEED[v.gun];
      expect([id, v.to.on, v.gun, v.start, lands >= up]).toEqual([id, v.to.on, v.gun, v.start, true]);
      if (v.gun === "ballista") rods++;
    }
  }
  expect(rods).toBeGreaterThan(10);
});

test("a ship never spends more than its reactors make", () => {
  let ships = 0;
  for (const [id, film] of Object.entries(FILMS)) for (const a of film.actors) {
    if (!a.power) continue;
    ships++;
    for (let t = 0; t < 280; t += 0.25) { const s = shareOf(a.power, t); expect([id, a.id, t, s.shield + s.drive + s.guns <= a.power.cores + 1e-6]).toEqual([id, a.id, t, true]); }
  }
  expect(ships).toBeGreaterThan(3);
});
