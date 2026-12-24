// A deer, a fox or a far shape one friend scares off the trail runs for the whole party (#7219): through the page's own
// net module and the real Region Durable Object (scripts/party.ts), and the wrong shapes the room won't take.
import { afterAll, expect, setDefaultTimeout, test } from "bun:test";
import { serveParty } from "../scripts/party.ts";
import { Online } from "../src/net/online.ts";
import { parseEvent, stirNear, type TitanTold } from "../src/net/party.ts";
import { hear, lifeOf, step, type Mem } from "../src/world/trail-life.ts";

setDefaultTimeout(20_000);
const party = serveParty();
afterAll(() => party.stop());
const until = async (ok: () => boolean, ms = 3000) => { const end = Date.now() + ms; while (!ok()) { if (Date.now() > end) throw new Error("timed out"); await Bun.sleep(10); } };

test("a deer Ada scares off runs for Bo too; one from a region she isn't in, or a made-up id, goes nowhere", async () => {
  const heard: string[] = [];
  const join = (name: string) => new Online("STIR1", { opened: () => [1, 2, 3, 4, 5, 6], base: party.url, guest: { uid: `${name}-uid-0000`, name }, onStir: (id, h) => heard.push(`${name}: ${id} ${h}`) });
  const ada = join("Ada"), bo = join("Bo");
  try {
    // A step east each frame, by region 5's first stone, until each sees the other.
    let i = 0;
    await until(() => {
      ada.update(5, 13800 + i * 0.5, 5600, 0, "hodag", performance.now() + i * 250); bo.update(5, 13810 + i * 0.5, 5600, Math.PI, "squonk", performance.now() + i * 250); i++;
      return ada.nearby() && bo.nearby();
    });
    ada.stir("deer:1:0:0", 1); // region 1's deer, from region 5: not hers to scare
    ada.stir("deer:5:0:0", 1.25);
    await until(() => heard.includes("Bo: deer:5:0:0 1.25"));
    expect(heard).toEqual(["Bo: deer:5:0:0 1.25"]);
  } finally { ada.close(); bo.close(); }

  // The wrong shapes: not a trail thing, a kind that doesn't run, a short or long id.
  for (const id of ["125,50", "truck:5:0:0", "deer:5:0", "deer:5:0:0:9"]) expect(parseEvent({ e: "stir", id, h: 1 })).toBeNull();
  expect(parseEvent({ e: "stir", id: "fox:5:3:1", h: 99 })).toMatchObject({ h: 10 }); // a wild heading is held in range, as a flock's is
  expect(parseEvent({ e: "stir", id: "fox:5:3:1", h: 1 })).not.toBeNull();
  expect(stirNear("shade:5:3:0", { r: 5 })).toBe(true);
  expect(stirNear("shade:5:3:0", { r: 4 })).toBe(false);
});

test("heard on Bo's page, the deer runs the way it ran for Ada, and isn't sent back round again", () => {
  const deer = lifeOf(1).find((s) => s.kind === "deer")!, mem = new Map<string, Mem>(), far = { x: deer.x + 100, z: deer.z };
  expect(hear(deer, mem, 0, 0)).toBe(true);
  expect(hear(deer, mem, 0, 0.1)).toBe(false); // already running
  const p = step(deer, mem, far, 1, 1);
  expect(p.mode).toBe("flee");
  expect(p.ran).toBe(false); // it ran on Ada's page, so Bo's page doesn't tell the party again
  expect(p.x).toBeGreaterThan(deer.x + 5);
});

test("where Ada has the titan reaches Bo in her region; one far from her, or of the wrong shape, goes nowhere", async () => {
  const heard: TitanTold[] = [];
  const join = (name: string) => new Online("TITAN1", { opened: () => [1, 2, 3, 4, 5, 6], base: party.url, guest: { uid: `${name}-uid-0000`, name }, onTitan: (_id, told) => heard.push(told) });
  const ada = join("Ada"), bo = join("Bo");
  try {
    let i = 0;
    await until(() => {
      ada.update(5, 13800 + i * 0.5, 5600, 0, "hodag", performance.now() + i * 250); bo.update(5, 13810 + i * 0.5, 5600, Math.PI, "squonk", performance.now() + i * 250); i++;
      return ada.nearby() && bo.nearby();
    });
    const told: TitanTold = { w: "blue-ox", s: 30, x: 13900, z: 5700, y: 1.5, p: 0.25 };
    ada.titan({ ...told, x: 20000 });
    ada.titan(told);
    await until(() => heard.length > 0);
    expect(heard).toEqual([expect.objectContaining(told)]);
    for (const wrong of [{ w: "hodag" }, { s: "30" }, { x: undefined }, { z: null }]) expect(parseEvent({ e: "titan", ...told, ...wrong })).toBeNull();
  } finally { ada.close(); bo.close(); }
});
