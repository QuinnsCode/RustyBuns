// The studio's journey, through the same server and editor the page runs: list the games, open Fleet Commander's
// launch scene, scrub it, move a camera key, add a light, have a bad edit refused, save, and find exactly that edit in
// the file on disk. The scenes are a copy in a temp folder, so the real ones are never written.
import { afterAll, expect, test } from "bun:test";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { STORY } from "../../fleet-commander/src/story/anchors.ts";
import { Cinema } from "../src/cinema.ts";
import { Edit, type Vec } from "../src/edit.ts";
import { arms, drag, FreeCamera, grab, project, vec, viewOf, type View } from "../src/handles.ts";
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
type Said = { take?: { n: number; kind: string; says: string }; line?: { who: string; text: string } | null; camera?: { from: number[] }; lights?: { name: string; at: number[] }[]; clips?: { on: string; clip: string; through: number; weight: number }[] };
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

/** Presses the pixel `from` in the view, drags to `to` in three moves and lets go, as the page does. */
function dragged(edit: Edit, cinema: Cinema, v: View, picked: string | null, from: { x: number; y: number }, to: { x: number; y: number }, take: number, clip: number | null = null): string | null {
  const on = grab(v, edit.handles(cinema.t, take, clip), picked, from.x, from.y);
  if (!on) return null;
  const at = drag(v, on.handle.at, on.part, from.x, from.y);
  [0.3, 0.7, 1].forEach((k, i) => {
    expect(edit.set(on.handle.path, on.handle.value(at(from.x + (to.x - from.x) * k, from.y + (to.y - from.y) * k)), i > 0)).toEqual([]);
    cinema.reload();
  });
  return on.handle.id;
}

test("add a clip, scrub it, drag a camera key and a light in the view, save: the file changes by exactly those lines", async () => {
  const open = async () => new Edit("fleet-commander", "bridge-establish", (await call("/api/scene?app=fleet-commander&id=bridge-establish")).body, STORY);
  const before = file("bridge-establish"), edit = await open(), cinema = new Cinema();
  cinema.play(edit, 2);

  // The Commander salutes from second 2; scrubbed, it fades in, holds and is gone.
  expect(edit.addClip(cinema.t, "commander", "salute")).toBe(0);
  cinema.reload();
  const clips = (t: number) => { cinema.hold(t); return said(cinema).clips; };
  expect(clips(1.9)).toEqual([]);
  expect(clips(3)).toEqual([{ on: "commander", clip: "salute", through: 0.5, weight: 1 }]);
  expect(clips(3.9)![0]!.weight).toBeLessThan(0.5);
  expect(clips(5)).toEqual([]);
  expect([...edit.live(3)]).toContain("clip.0");
  // Nobody without that clip gets it, and nothing changes.
  expect(edit.addClip(1, "table", "salute")).toEqual(['clips.1.clip: "table" has no clip "salute" (it only moves)']);
  expect(edit.list.clips).toHaveLength(1);

  // Stand back from the take and drag the dolly's end along its x arm, by the pixels that are 1.5 m there. Where it ends
  // is the scene's own business: read it, so a new camera path there doesn't break this.
  const endOf = (e: Edit) => e.keys().find((k) => k.take === 0 && k.field === "to")!.at;
  const end = endOf(edit), aside: Vec = [Math.round((end[0] + 1.5) * 100) / 100, end[1], end[2]], written = (at: Vec) => `"to": [ ${at.join(", ")} ]`;
  expect(before).toContain(written(end));
  cinema.hold(5.5);
  const undragged = said(cinema).camera!.from[0]!;
  cinema.hold(2);
  const cam = new FreeCamera();
  cam.frame(edit.handles(cinema.t, 0).map((k) => k.at));
  const v = viewOf(cam.shot(), 1000, 600), to = edit.handles(cinema.t, 0).find((k) => k.id === "key.0.to")!;
  expect(to.at).toEqual(end);
  const tip = arms(v, to.at).find((a) => a.part === "x")!.tip, slid: Vec = [tip[0] + 1.5, tip[1], tip[2]];
  expect(dragged(edit, cinema, v, "key.0.to", project(v, tip)!, project(v, slid)!, 0)).toBe("key.0.to");
  const moved = endOf(edit);
  expect(moved).toEqual(aside);
  cinema.hold(5.5);
  expect(said(cinema).camera!.from[0]).toBeGreaterThan(undragged + 0.8);
  // One drag is one undo.
  edit.undo();
  expect(endOf(edit)).toEqual(end);
  expect(edit.moveKey({ path: ["takes", 0, "to"] }, moved)).toEqual([]);

  // A light on the Commander, dragged by its dot, stays on them and stands off by the drag.
  expect(edit.addLamp("commander")).toBe(0);
  cinema.reload();
  cinema.hold(2);
  const dot = project(v, vec(edit.compiled.point("commander", 2)))!;
  expect(dragged(edit, cinema, v, null, dot, { x: dot.x, y: dot.y - 80 }, 0)).toBe("light.0");
  const lamp = edit.list.look!.lights![0]!.at;
  expect(lamp).toMatchObject({ on: "commander" });
  expect(said(cinema).lights![0]!.at[1]).toBeGreaterThan(0.5);
  // A press on empty space takes hold of nothing.
  expect(grab(v, edit.handles(2, 0), null, 3, 3)).toBeNull();

  expect((await call("/api/scene?app=fleet-commander&id=bridge-establish", { method: "PUT", body: edit.text() })).status).toBe(200);
  const after = file("bridge-establish"), had = new Set(before.split("\n")), has = new Set(after.split("\n"));
  expect(after.split("\n").filter((l) => !had.has(l))).toEqual([
    expect.stringContaining(written(aside)),
    '  "clips": [',
    '    { "on": "commander", "clip": "salute", "at": 2, "seconds": 2, "mask": "upper", "fadeIn": 0.35, "fadeOut": 0.35 }',
    expect.stringMatching(/^ {2}"look": \{ "lights": \[ \{ "name": "lamp-1", "at": \{ "on": "commander", "offset": \[ [-0-9., ]+ \] \}, "color": "#ffd8a0", "intensity": 40 \} \] \}$/),
  ]);
  expect(before.split("\n").filter((l) => !has.has(l))).toEqual([expect.stringContaining(written(end)), "  ]"]);
  expect((await open()).list.clips).toEqual(edit.list.clips);
});

test("a hangar with no cast name gets one with its doors' clip; a film's ships take none", async () => {
  const open = async (id: string) => new Edit("fleet-commander", id, (await call(`/api/scene?app=fleet-commander&id=${id}`)).body, STORY);
  const drill = await open("drill-lesson");
  expect(drill.addClip(1, "hangar", "doors.close")).toBe(0);
  expect(drill.list.cast.hangar).toBe("drill.floor");
  expect(drill.compiled.playing("drill.floor", 13).map((p) => p.clipTime)).toEqual([1, 1]);
  drill.undo();
  expect(drill.dirty).toBe(false);
  expect((await open("launch-reveal")).addClip(1)).toEqual(["nobody in this scene takes clips"]);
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
