// The scene folder action: it reads downloaded files, and only from inside the scenes folder.
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const outer = mkdtempSync(join(tmpdir(), "splat-scenes-"));
const root = join(outer, "SplatRooms");
mkdirSync(join(root, "room"), { recursive: true });
// One folder up from the scenes folder: a labels.json a read must never reach.
writeFileSync(join(outer, "labels.json"), JSON.stringify([{ ins_id: "x", label: "outside" }]));
writeFileSync(join(root, "room", "labels.json"), JSON.stringify([null, { ins_id: "m", label: "mug" }, { ins_id: 7 }]));
writeFileSync(join(root, "room", "structure.json"), JSON.stringify({ walls: [{ location: [[0, 0]] }, { location: [[0, 0], [1, 0]] }] }));
process.env.SPLAT_ROOMS_DIR = root;
const { listScenes, readScene } = await import("../src/actions/scenes.ts");

test("a scene id never climbs out of the scenes folder", async () => {
  await expect(readScene("..")).rejects.toThrow("bad scene id");
  await expect(readScene(".")).rejects.toThrow("bad scene id");
});

test("rows in the wrong shape are left out, not trusted", async () => {
  const { scenes } = await listScenes();
  expect(scenes.map((s) => [s.id, s.objects])).toEqual([["room", 1]]);
  const scene = await readScene("room");
  expect(scene.objects).toEqual([{ ins_id: "m", label: "mug" }]);
  expect(scene.structure?.walls).toEqual([{ location: [[0, 0], [1, 0]] }]);
  expect(scene.occupancy).toBeNull();
});
