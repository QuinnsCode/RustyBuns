// What's added to a room (src/studio/addables.ts) off the wire: the `added` edit takes the catalog's things and
// refuses anything else, a saved room keeps them, an undo leaves them standing, and Cmd+K's words find the thing.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { addableNamed, ADDABLE_IDS, tooMuch, type Added } from "../src/studio/addables.ts";
import { copied } from "../src/studio/arrange-plan.ts";
import { addedThing } from "../src/studio/added-3d.ts";
import { useKit } from "../src/studio/look.ts";
import { PICKS } from "../src/join-picks.ts";
import { apply, decodeOp, sanitize } from "../src/project.ts";
import { demoProject } from "../src/presets.ts";

const drum: Added = { key: "drum-machine-1", id: "drum-machine", form: "3d", at: [1, -2], yaw: 0.5 };

test("the added edit takes a catalog thing and refuses the wrong shape", () => {
  expect(decodeOp({ t: "added", added: [drum] })).toEqual({ t: "added", added: [drum] });
  // not in the catalog, a form that isn't one, a key with spaces: each dropped, never applied
  const bad = [{ ...drum, id: "flamethrower" }, { ...drum, form: "hologram" }, { ...drum, key: "no spaces here" }, { ...drum, at: [1] }];
  expect(decodeOp({ t: "added", added: bad })).toEqual({ t: "added", added: [] });
});

test("a saved room keeps what's added, and an undo leaves it standing", () => {
  const p = apply(demoProject(), { t: "added", added: [drum] });
  expect(sanitize(JSON.parse(JSON.stringify(p)))?.added).toEqual([drum]);
  expect(apply(p, { t: "replace", project: demoProject() }).added).toEqual([drum]);
  expect(apply(p, { t: "added", added: [] }).added).toBeUndefined();
});

test("a saved setup goes in whole, one nobody can read costs only itself, and a room has a limit to how big they get", () => {
  const board = { name: "Mine", pedals: [{ id: "p1", box: "fuzz" as const, x: 300, y: 60, on: true, knobs: [7] }], cables: [{ from: "in", to: "p1" }, { from: "p1", to: "out" }] };
  const amp: Added = { key: "amp-1", id: "amp-pedals", form: "3d", at: [0, 0], yaw: 0, setup: { name: "Mine", device: { id: "b", on: true, kind: "pedals", board } } };
  expect(decodeOp({ t: "added", added: [amp] })).toEqual({ t: "added", added: [amp] });
  expect(decodeOp({ t: "added", added: [drum, { ...amp, setup: { name: "Mine", device: { kind: "toaster" } } }] })).toEqual({ t: "added", added: [drum] });
  // 300 pedals on one board: one fits, a room full of copies doesn't
  const big: Added = { ...amp, setup: { name: "Big", device: { id: "b", on: true, kind: "pedals", board: { ...board, pedals: Array.from({ length: 300 }, (_, i) => ({ ...board.pedals[0]!, id: `p${i}` })) } } } };
  expect(tooMuch([big])).toBeNull();
  const room = Array.from({ length: 12 }, (_, i) => ({ ...big, key: `amp-${i}` }));
  expect(tooMuch(room)).toContain("too big");
  expect(copied(room, "amp-0", "amp-new", { w: 20, d: 20, up: 3 })).toHaveProperty("why");
});

test("every join pick names a catalog thing, and Cmd+K's words find them", () => {
  for (const pick of Object.values(PICKS)) for (const id of pick.items) expect(new Set<string>(ADDABLE_IDS).has(id), id).toBe(true);
  expect(addableNamed("add drum machine")?.id).toBe("drum-machine");
  expect(addableNamed("QDAW")?.id).toBe("qdaw-screen");
  expect(addableNamed("add the kit")?.id).toBe("kit");
  expect(addableNamed("nothing like it")).toBeNull();
});

test("a pair of monitors stands apart, each at its own side", () => {
  useKit(() => new THREE.MeshStandardMaterial()); // flat: no canvas to paint on here
  const pair = addedThing({ key: "m", id: "monitors", form: "3d", at: [0, 0], yaw: 0 });
  expect(new THREE.Box3().setFromObject(pair).getSize(new THREE.Vector3()).x).toBeGreaterThan(1.6);
});
