import { expect, test } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { depths, DEVICES, flow, type Stop } from "../src/flow.ts";
import { FlowData, Found, Saved, Shot, Words } from "../src/flow-shapes.ts";
import { check } from "../src/guard.ts";

const stops: Stop[] = [
  { id: "home", part: "", name: "Home", why: "", to: [{ say: "Shop", id: "shop" }, { say: "Help", id: "help" }] },
  { id: "shop", part: "", name: "Shop", why: "", to: [{ say: "Pay", id: "pay" }, { say: "Home", id: "home" }] },
  { id: "pay", part: "", name: "Pay", why: "", to: [{ say: "Help", id: "help" }] },
  { id: "help", part: "", name: "Help", why: "" },
  { id: "error", part: "", name: "Something broke", why: "" },
];

test("a screen is as deep as the fewest presses that reach it, and one no button leads to has no depth", () => {
  expect([...depths(stops)]).toEqual([["home", 0], ["shop", 1], ["help", 1], ["pay", 2]]);
});

test("the page gets the flow with its pictures, saves a line, and refuses another site's save", async () => {
  const shots = await mkdtemp(join(tmpdir(), "flow-"));
  await writeFile(join(shots, "home-phone.jpg"), "x");
  await writeFile(join(shots, "home-phone.json"), JSON.stringify({ words: 12, buttons: 3 }));
  const saves: unknown[] = [], kiosk = { id: "kiosk", name: "Kiosk", w: 1080, h: 1920, mobile: true };
  await writeFile(join(shots, "home-kiosk.jpg"), "x");
  const app = flow({ title: "Shop", stops, devices: [DEVICES.phone, kiosk], shots, words: async () => new Map([["home", [{ key: "k", label: "go", text: "Buy", twins: 0 }]]]), save: async (...a) => { saves.push(a); return { ok: true, places: 1 }; } });
  const got = FlowData(await (await app(new Request("http://localhost/flow.json"))).json());
  expect(got.stops[0]).toMatchObject({ id: "home", lines: 1, depth: 0, canShoot: false, pics: { phone: { seen: { words: 12, buttons: 3 } }, kiosk: { seen: null } } });
  expect(got.devices).toEqual([DEVICES.phone, kiosk]);
  expect(got.stops[4]!.depth).toBeNull();
  const post = (origin: string, type = "application/json", body: unknown = { key: "k", was: "Buy", now: "Get", everywhere: false }) =>
    app(new Request("http://localhost/save", { method: "POST", headers: { origin, "content-type": type }, body: JSON.stringify(body) }));
  expect([(await post("http://evil.example")).status, (await post("http://localhost", "text/plain")).status, (await post("http://localhost", "application/json", { key: 1 })).status]).toEqual([403, 403, 400]);
  expect(await (await post("http://localhost")).json()).toEqual({ ok: true, places: 1 });
  expect(saves).toEqual([["k", "Buy", "Get", false]]);
  expect((await app(new Request("http://localhost/shot/..%2Fhome-phone.jpg"))).status).toBe(404);
});

test("a reply in the wrong shape is refused, and a right one is read", () => {
  const stop = { id: "home", part: "", name: "Home", why: "", lines: 1, depth: null, canShoot: false, pics: {} }, devices = [DEVICES.phone];
  expect(check(FlowData, { title: "Shop", devices, stops: [stop] })?.stops[0]?.id).toBe("home");
  for (const v of [null, { title: "Shop", devices, stops: [] }, { title: "Shop", devices: [], stops: [stop] }, { title: "Shop", devices: [{ ...DEVICES.phone, id: "../phone" }], stops: [stop] }, { title: "Shop", devices, stops: [{ ...stop, depth: "0" }] }, { title: "Shop", devices, stops: [{ ...stop, to: [{ say: "Go" }] }] }]) expect(check(FlowData, v)).toBeNull();
  expect(check(Shot, { no: "no camera" })).toEqual({ no: "no camera" });
  expect(check(Shot, { stop: { id: "home" } })).toBeNull();
  expect([check(Saved, { ok: true, places: 2 }), check(Saved, { ok: false, no: "Keep {n}" })]).toEqual([{ ok: true, places: 2 }, { ok: false, no: "Keep {n}" }]);
  for (const v of [{ ok: true }, { ok: false }, { ok: "yes", places: 1 }, "saved"]) expect(check(Saved, v)).toBeNull();
  expect(check(Words, [{ key: "k", label: "go", text: 4, twins: 0 }])).toBeNull();
  expect(check(Found, { total: 1, hits: "none" })).toBeNull();
});
