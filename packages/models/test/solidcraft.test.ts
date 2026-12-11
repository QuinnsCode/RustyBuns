// A cabinet as a SolidCraft script (#7911) builds the cabinet you see: every panel where the model has it, at its size,
// in SolidCraft's millimetres with Z up, and each driver's cutout cut through the baffle where that driver sits.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { cabinet, solidcraftScript, type CabinetSpec } from "../src/speaker.ts";

const SPEC: CabinetSpec = {
  id: "two-way", size: [0.32, 0.55, 0.3], wall: 0.018, braces: 2,
  drivers: [{ driver: { dia: 0.2, cutout: 0.185, id: "w8" }, at: [0.16, 0.2] }, { driver: { dia: 0.1, cutout: 0.075, id: "t1" }, at: [0.16, 0.44], top: true }],
  alignment: { kind: "vented", ports: { dia: 0.05, length: 0.16, count: 1 } }, opening: [0.16, 0.07],
};

/** Our metres (y up, baffle toward +z) as SolidCraft's millimetres (z up, baffle toward -y). */
const toCad = (v: THREE.Vector3) => [v.x * 1000, -v.z * 1000, v.y * 1000];
/** A point param as numbers. */
const nums = (v: unknown): number[] => (Array.isArray(v) ? v.map(Number) : []);

test("each panel in the SolidCraft script sits where the cabinet model has it, at its size, and the cutouts line up", () => {
  const model = cabinet(SPEC), { commands } = solidcraftScript(SPEC);
  model.updateMatrixWorld(true);
  const boxes = commands.filter((c) => c.command === "solid.box" && c.params.operation === undefined);
  expect(boxes.map((c) => c.params.name)).toEqual(["side-left", "side-right", "top", "bottom", "front", "back", "brace-1", "brace-2"]);
  for (const c of boxes) {
    const part = model.getObjectByName(String(c.params.name))!;
    const b = new THREE.Box3().setFromObject(part), size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3());
    const center = nums(c.params.center), want = toCad(mid);
    for (let k = 0; k < 3; k++) expect(center[k]!).toBeCloseTo(want[k]!, 0);
    expect(Number(c.params.length)).toBeCloseTo(size.x * 1000, 0);
    expect(Number(c.params.width)).toBeCloseTo(size.z * 1000, 0);
    expect(Number(c.params.height)).toBeCloseTo(size.y * 1000, 0);
  }
  // the driver cutouts: cut through the baffle, centred on each driver, as wide as its cutout
  const cuts = commands.filter((c) => c.command === "solid.cylinder" && String(c.params.name).endsWith("-cutout"));
  expect(cuts).toHaveLength(2);
  cuts.forEach((c, i) => {
    expect(c.params).toMatchObject({ operation: "cut", targets: ["front"], axis: "Y", diameter: SPEC.drivers[i]!.driver.cutout * 1000 });
    const driver = model.getObjectByName(`driver-${i}`)!.getWorldPosition(new THREE.Vector3()), base = nums(c.params.base);
    expect(base[0]!).toBeCloseTo(toCad(driver)[0]!, 0);
    expect(base[2]!).toBeCloseTo(toCad(driver)[2]!, 0);
    // from just outside the baffle's face, through its thickness
    expect(base[1]!).toBeLessThan(-SPEC.size[2] * 500);
    expect(Number(c.params.height)).toBeGreaterThan(SPEC.wall * 1000);
  });
  // the vent: a hole in the baffle, a tube its length behind it, and the tube's bore cut out of the tube alone
  expect(commands.filter((c) => String(c.params.name).startsWith("port-0")).map((c) => [c.params.name, c.params.targets ?? null])).toEqual([["port-0-hole", ["front"]], ["port-0", null], ["port-0-bore", ["port-0"]]]);
});
