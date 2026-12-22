// The studio's journey, through the same server and editor the page runs: list the games, open Fleet Commander's
// launch scene, scrub it, move a camera key, add a light, have a bad edit refused, save, and find exactly that edit in
// the file on disk. The scenes are a copy in a temp folder, so the real ones are never written.
import { afterAll, expect, test } from "bun:test";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { STORY } from "../../fleet-commander/src/story/anchors.ts";
import { Cinema } from "../src/cinema.ts";
import { Edit } from "../src/edit.ts";
import { api, type Disk } from "../src/server.ts";

const FLEET = join(import.meta.dir, "../../fleet-commander/scenes");
const apps = mkdtempSync(join(tmpdir(), "stage-"));
cpSync(FLEET, join(apps, "fleet-commander/scenes"), { recursive: true });
afterAll(() => rmSync(apps, { recursive: true, force: true }));

const disk: Disk = { apps, story: async (app) => (app === "fleet-commander" ? STORY : null) };
const call = async (path: string, init: { method?: string; body?: string } = {}) => {
  const res = await api(new Request(`http://stage.local${path}`, init), disk);
  if (!res) throw new Error(`not Stage's: ${path}`);
  return { status: res.status, body: await res.json() };
};
const file = (id: string) => readFileSync(join(apps, "fleet-commander/scenes", `${id}.json`), "utf8");
type Said = { take?: { n: number; kind: string; says: string }; line?: { who: string; text: string } | null; camera?: { from: number[] }; lights?: { name: string; at: number[] }[] };
const said = (c: Cinema): Said => c.state();

test("open the launch scene, scrub it, move a camera key and a light, save: the file changes by exactly that", async () => {
  const games = await call("/api/games");
  expect(games.status).toBe(200);
  expect(JSON.stringify(games.body)).toContain('"id":"launch-reveal"');

  const opened = await call("/api/scene?app=fleet-commander&id=launch-reveal");
  const before = file("launch-reveal");
  const edit = new Edit("fleet-commander", "launch-reveal", opened.body, STORY);
  const cinema = new Cinema();
  cinema.play(edit, 0);

  // Scrub: the timeline and the camera agree on what plays when.
  expect([...edit.live(1)].filter((id) => id.startsWith("take."))).toEqual(["take.0"]);
  cinema.hold(5);
  expect(said(cinema).take).toMatchObject({ n: 2, kind: "track" });
  cinema.hold(3);
  expect(said(cinema).line).toEqual({ who: "Flight", text: "All wings away." });
  expect([...edit.live(10.5)]).toContain("take.3");

  // Move the first dolly's start key 3 m left: the camera moves with it.
  const key = edit.keys().find((k) => k.take === 0 && k.field === "from")!;
  expect(key.at).toEqual([118, -34, 52]);
  expect(edit.moveKey(key, [115, -34, 52])).toEqual([]);
  cinema.reload();
  cinema.hold(0);
  expect(said(cinema).camera?.from[0]).toBeCloseTo(115, 1);

  // A light at the wing: it follows the wing out from under the ship.
  const lamp = edit.addLamp("wing");
  expect(lamp).toBe(0);
  expect(edit.set(["look", "lights", 0, "color"], "#7fd8ff")).toEqual([]);
  cinema.reload();
  const x0 = said(cinema).lights![0]!.at[0]!;
  cinema.hold(7);
  expect(said(cinema).lights![0]!.at[0]!).toBeGreaterThan(x0 + 10);

  // An edit that breaks the scene is refused, and changes nothing.
  expect(edit.set(["takes", 0, "seconds"], 9)[0]).toContain("the takes add up to");
  expect(edit.set(["cast", "ours"], "nowhere")).toEqual(['cast.ours: the game has no anchor "nowhere"']);
  expect(edit.dirty).toBe(true);

  const saved = await call("/api/scene?app=fleet-commander&id=launch-reveal", { method: "PUT", body: edit.text() });
  expect(saved).toEqual({ status: 200, body: { saved: "apps/fleet-commander/scenes/launch-reveal.json", bytes: edit.text().length } });
  const after = file("launch-reveal");
  const had = new Set(before.split("\n")), gone = new Set(after.split("\n"));
  // New lines: the moved key's take and the look block. Gone: the take as it was, and the events' "]" (a comma now).
  expect(after.split("\n").filter((l) => !had.has(l))).toEqual([
    expect.stringContaining('"from": [ 115, -34, 52 ]'),
    '  "look": { "lights": [ { "name": "lamp-1", "at": "wing", "color": "#7fd8ff", "intensity": 40 } ] }',
  ]);
  expect(before.split("\n").filter((l) => !gone.has(l))).toEqual([expect.stringContaining('"from": [ 118, -34, 52 ]'), "  ]"]);

  // Opened again, it is the scene as edited.
  const again = new Edit("fleet-commander", "launch-reveal", (await call("/api/scene?app=fleet-commander&id=launch-reveal")).body, STORY);
  expect(again.keys()[0]!.at).toEqual([115, -34, 52]);
  expect(again.dirty).toBe(false);
});

test("saving an untouched scene writes the same bytes, for every Fleet scene", async () => {
  for (const f of readdirSync(FLEET)) {
    const id = f.slice(0, -5), was = file(id);
    const e = new Edit("fleet-commander", id, (await call(`/api/scene?app=fleet-commander&id=${id}`)).body, STORY);
    expect((await call(`/api/scene?app=fleet-commander&id=${id}`, { method: "PUT", body: e.text() })).status).toBe(200);
    expect(file(id)).toBe(was);
  }
});

test("the server refuses what isn't a scene of that game, and writes nothing", async () => {
  const was = file("hail");
  const put = (q: string, body: string) => call(`/api/scene?${q}`, { method: "PUT", body });
  expect((await put("app=fleet-commander&id=hail", "{ not json")).status).toBe(422);
  expect((await put("app=fleet-commander&id=hail", JSON.stringify({ ...JSON.parse(was), id: "hail-2" }))).body.problems).toEqual(['id: "hail-2" is not the file\'s name (hail)']);
  expect((await put("app=fleet-commander&id=hail", JSON.stringify({ ...JSON.parse(was), cast: { you: "nowhere" } }))).status).toBe(422);
  expect((await put("app=fleet-commander&id=..%2F..%2Fpackage", was)).status).toBe(400);
  expect((await put("app=..&id=hail", was)).status).toBe(404);
  expect((await call("/api/scene?app=fleet-commander&id=nope")).status).toBe(404);
  expect(file("hail")).toBe(was);
});
