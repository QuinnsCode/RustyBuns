// Two friends in one room (together-kit.ts): one rides the Shay, and the other sees them up on the flatcar with their
// line-up, the train under them, for no more messages than a walk takes.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, waitFor } from "../../../scripts/chrome.ts";
import { delta, Ghost, quantise, SEND_MS } from "../src/net/party.ts";
import { eveningOf, spotAt } from "../src/world/evenings.ts";
import { CASS, HALT, lineAt, onBoards, SHAY_N, upAt } from "../src/world/shay.ts";
import { noise, together, until, type Page } from "./together-kit.ts";

setDefaultTimeout(240_000); // slow: two pages open the whole world together in headless Chrome
const STORY = "shay-up-the-grade";

test("a friend's place on the line is read off where they are, and only while they say the train has them", () => {
  for (const s of [HALT, 90, 170, 230]) { const p = lineAt(s); expect(upAt(Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10)).toBeCloseTo(s, 0); }
  expect(upAt(CASS.x + 60, CASS.z)).toBeUndefined();
  const p = lineAt(90), on = quantise(SHAY_N, p.x, p.z, p.yaw, "hodag", [], true, 3, true), ada = new Ghost("a", "Ada");
  ada.hear(on, 0); expect(ada.at(1000)?.train).toBe(true);
  // it is said once, with the move that went out anyway, and once more when you get off
  expect(delta(on, quantise(SHAY_N, p.x + 1, p.z, p.yaw, "hodag", [], true, 3, true))).toEqual({ x: on.x + 10 });
  ada.hear(delta(on, quantise(SHAY_N, p.x, p.z, p.yaw, "hodag", [], true, 3, false))!, 1100); expect(ada.at(2000)?.train).toBe(false);
});

test.skipIf(!chromePath())("a friend rides the Shay: you see them, their beasts and the train go up the line, and all come down again", () => together(async ({ open }) => {
  const e = eveningOf(STORY)!, driver = spotAt(e, e.steps[0]!.spots[0]!)!, train = "mythicMasters.evenings.train()", company = "mythicMasters.world.company()";
  const ready = async (lead: string, x: number, z: number): Promise<Page> => {
    const t = await open(lead);
    await waitFor(t, "the world", "!!mythicMasters.world.state()", 60_000);
    await t.eval(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"]); mythicMasters.journey.state().party[2].id = "jersey-devil"; mythicMasters.world.enter(); mythicMasters.director.skip(); mythicMasters.world.peace(true); mythicMasters.world.beat(1); mythicMasters.journey.clearTo(${SHAY_N}, 4); mythicMasters.world.teleport(${x}, ${z})`);
    return t;
  };
  const bo = await ready("squonk", CASS.x + 14, CASS.z), ada = await ready("hodag", driver.x, driver.z);
  const sheet = `(mythicMasters.director.skip(), document.querySelector("#factionTalk").innerText)`, press = (q: string) => ada.eval(`document.querySelector("#factionTalk ${q}").click()`);
  await waitFor(ada, "the driver", `${sheet}.includes("This is a Shay")`, 60_000, `JSON.stringify([${sheet}, mythicMasters.world.state()])`);
  await waitFor(bo, "Ada at Cass, on her feet", `${company}.length === 1 && !${company}[0].aboard`, 30_000, `JSON.stringify([${company}, mythicMasters.world.online()])`);
  await press("[data-r=yes]"); await press("[data-go]");
  await waitFor(bo, "Ada carried up the line, and the train with her", `${company}[0]?.aboard && ${train}.s > ${HALT + 25}`, 60_000, `JSON.stringify([${company}, ${train}])`);
  // every one of hers on the boards beside her, not on the ground under the trestle; the train is where she is, and Bo is not on it
  const seen = await bo.eval<{ s: number; aboard: boolean; y: number; over: number; team: { x: number; y: number; z: number }[] }>(`(() => { const c = ${company}[0], t = ${train}; return { s: t.s, aboard: t.aboard, y: c.y, over: c.over, team: c.team }; })()`), on = onBoards(seen.s, () => 0);
  expect(seen.aboard).toBe(false);
  expect(seen.over).toBeGreaterThan(2);
  expect(seen.team).toHaveLength(3);
  for (const b of seen.team) { expect(b.y - seen.y).toBeGreaterThan(-1); expect(b.y - seen.y).toBeLessThan(3); /* the flier hovers 2 m up */ expect(Math.hypot(b.x - on.x, b.z - on.z)).toBeLessThan(6.6); }
  // no more messages than a walk: one every SEND_MS at most
  const sent = await ada.eval<number>(`(async () => { const was = WebSocket.prototype.send; let n = 0; WebSocket.prototype.send = function (d) { n++; return was.call(this, d); }; await new Promise((r) => setTimeout(r, 5000)); WebSocket.prototype.send = was; return n; })()`); // sleep: a rate can only be counted over a stretch of time
  expect(sent).toBeGreaterThan(0); expect(sent).toBeLessThanOrEqual(5000 / SEND_MS + 2);
  await ada.eval(`document.querySelector("aside.coop-ask:not([hidden]) button").click()`);
  await until(() => bo.eval<{ c: { aboard: boolean }[]; s: number }>(`({ c: ${company}, s: ${train}.s })`), (v) => v.c.length === 1 && !v.c[0]!.aboard && v.s === HALT, 60_000);
  expect(noise(ada, bo)).toEqual([]);
}));
