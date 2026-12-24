// The films' ships are hard to kill (the owner, 2026-12-24): a shield first, then plating that sheds what gets past it,
// and only then the hit that ends her. A ship with nothing left to take away, or killed by the first salvo, fails here.
import { expect, test } from "bun:test";
import { FILMS } from "../src/cinema/films/index.ts";
import { poseOf } from "../src/cinema/staging.ts";

const SPEED = { bolt: 620, heat: 620, torp: 150 };
const THE_WAR = ["alkatra", "byrne", "corvanth", "datrino", "the-long-run", "our-end"] as const;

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
          if (v.gun !== "bolt" && v.gun !== "heat" && v.gun !== "torp") { out.push(t); continue; }
          const p = "on" in v.from ? poseOf(by.get(v.from.on)!, t) : { x: v.from[0], y: v.from[1], z: v.from[2] }, q = poseOf(a, t);
          out.push(t + Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) / SPEED[v.gun]);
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
