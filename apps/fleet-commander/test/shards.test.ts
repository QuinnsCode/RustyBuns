import { expect, test } from "bun:test";
import * as THREE from "three";
import { CAP, Fire, type Shard } from "../src/cinema/fx.ts";

const piece = (over: Partial<Shard>): Shard => ({ at: [0, 0, 0], vel: [0, 0, 0], born: 0, life: 9, size: [6, 1, 4], spin: 1, heat: 0.5, seed: 0.3, tint: 0xffffff, ...over });
/** The seconds the pieces still in the air were born, whichever shape's pool they are in. */
const alive = (f: Fire) => f.solid.children.flatMap((m) => {
  const a = m instanceof THREE.Mesh && m.geometry instanceof THREE.InstancedBufferGeometry ? m.geometry : undefined, time = a?.getAttribute("aTime");
  return a && time ? Array.from({ length: a.instanceCount }, (_, i) => i).filter((i) => time.getY(i) > 0).map((i) => time.getX(i)) : [];
});

test("past the cap the oldest wreckage goes, whatever its shape, and the newest always shows", () => {
  const f = new Fire(), extra = 500;
  // Ice first, then metal of every size: the shapes' pools fill unevenly.
  for (let i = 1; i <= CAP.shards + extra; i++) f.shard(piece(i <= 3000 ? { born: i, size: [1.4, 1, 1], heat: 0 } : { born: i, size: [(i % 90) / 10, 0.5, (i % 50) / 10], seed: (i * 0.618) % 1 }));
  f.at(1, new THREE.Vector3());
  const born = alive(f).sort((a, b) => a - b);
  expect(born.length).toBe(CAP.shards);
  expect(born[0]).toBe(extra + 1);
  expect(born.at(-1)).toBe(CAP.shards + extra);
});
