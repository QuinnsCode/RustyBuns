import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { CAVES } from "../src/world/caves.ts";
import { buildRock } from "../src/world/cave-view.ts";

/** What the cave itself hands the renderer as you come into its great room: every mesh and cloud of points showing, and
 *  their triangles. You, your beast and the wild ones are on top of this (scripts/cave-shots.ts weighs the whole frame). */
function greatRoom(c: NonNullable<ReturnType<typeof CAVES.get>>) {
  const rock = buildRock(c), h = c.chambers.find((x) => x.great)!;
  const way = c.tunnels.find((t) => t.kind !== "slope" && t.kind !== "mouth" && Math.hypot(t.pts.at(-1)!.x - h.x, t.pts.at(-1)!.z - h.z) < h.r)!;
  rock.tick(0, 0, way.pts.at(-1)!);
  let calls = 0, triangles = 0;
  rock.group.traverseVisible((o) => {
    if (o instanceof THREE.Points) calls++;
    if (!(o instanceof THREE.Mesh)) return;
    const g: THREE.BufferGeometry = o.geometry;
    calls++;
    triangles += (Math.min(g.drawRange.count, (g.index ?? g.getAttribute("position")).count) / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1);
  });
  rock.dispose();
  return { calls, triangles };
}

describe("what a cave's great room costs to draw (#8527)", () => {
  // the whole frame is to stay under 150k triangles; in region 8 the people and beasts in it take 68k of that
  test.each([...CAVES.values()].map((c) => [c.n, c] as const))("cave %i", (n, c) => {
    const cost = greatRoom(c);
    expect(cost.calls).toBeLessThanOrEqual(12);
    expect(cost.triangles).toBeLessThanOrEqual(n === 8 ? 82_500 : 120_000);
  });
});

// the walls change meshes in the great room, and view.ts only counts a hit on a mesh that is showing
test("the camera still meets the great room's wall", () => {
  for (const c of CAVES.values()) {
    const rock = buildRock(c), h = c.chambers.find((x) => x.great)!;
    rock.tick(0, 0, { x: h.x, y: h.y, z: h.z });
    const ray = new THREE.Raycaster(new THREE.Vector3(h.x + h.r, h.y + 2, h.z), new THREE.Vector3(1, 0, 0), 0, 12);
    expect(ray.intersectObject(rock.group, true).some((hit) => hit.object.visible)).toBe(true);
    rock.dispose();
  }
});
