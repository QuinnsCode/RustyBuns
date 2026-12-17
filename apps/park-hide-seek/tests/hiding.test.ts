import { expect, test } from "bun:test";
import { check } from "@rustybuns/util/guard";
import { loadZoneData, zoneById } from "../src/zones/zone.ts";
import { canSee, clearSky, seenFrom } from "../src/hunt/sim.ts";
import { Hunt, ServerMsg } from "../src/hunt/game.ts";
import { TICK_MS } from "../src/room.ts";

await loadZoneData("mariposa-grove");
const z = zoneById("mariposa-grove");
const bush = z.props.find((p) => p.kind === "bush" && z.slope(p.x, p.y) < 0.2)!;

test("a camper's 'seen from' readout is the range the host's sight rule uses", () => {
  const ways = [{ crouch: false }, { crouch: true }, { crouch: true, prone: true }];
  for (const tod of ["day", "dusk", "night"] as const) for (const way of ways) for (const spot of [bush, { x: bush.x + 12, y: bush.y }]) {
    const me = { x: spot.x, y: spot.y, ...way };
    const { open, torch } = seenFrom(z, clearSky(tod), me);
    // A ranger just past the readout can't see you, with or without a flashlight past the beam's figure.
    const at = (d: number, light: boolean) => canSee(z, tod, { x: me.x + d, y: me.y, yaw: -Math.PI / 2, crouch: false, role: "ranger", light }, me);
    expect(at(open + 0.3, false)).toBe(false);
    if (torch != null) expect(at(torch + 0.3, true)).toBe(false);
    else expect(tod).toBe("day");
  }
  // Crouched in the bush: a few metres by day; at night a flashlight finds you from 10.
  expect(seenFrom(z, clearSky("day"), { x: bush.x, y: bush.y, crouch: true }).open).toBe(3.5);
  expect(seenFrom(z, clearSky("night"), { x: bush.x, y: bush.y, crouch: true }).torch).toBe(10);
  expect(seenFrom(z, clearSky("day"), { x: bush.x, y: bush.y, crouch: false }).open).toBe(90);
});

test("a ranger's view counts a camper caught out of their sight, so the HUD can say how many are still hiding", () => {
  const g = new Hunt(3);
  let now = 1_000_000;
  g.join("h", "Host", now, { host: true });
  g.join("a", "Ash", now);
  g.join("b", "Bo", now);
  g.handle("h", { t: "settings", zone: "mariposa-grove" }, now);
  g.handle("h", { t: "start" }, now);
  g.tick(now += TICK_MS);
  const r = g.round!;
  const [ranger] = r.rangers;
  const campers = [...r.actors.values()].filter((a) => a.role === "camper");
  expect(campers.length).toBe(2);
  campers[0].caughtAt = now;
  const v = check(ServerMsg, { t: "view", view: g.view(ranger, now) });
  expect(v?.view.round?.out).toEqual([campers[0].id]);
});
