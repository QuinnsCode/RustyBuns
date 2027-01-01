import { expect, test } from "bun:test";
import { Friend } from "../src/friend.ts";
import { NET, really, updates } from "../pieces/samples/walker.ts";

const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

test("from five late and lost updates a second, a friend walks close to where they were, without the big jumps", () => {
  const f = new Friend(NET.behind, NET.coast), post = updates(30_000);
  let next = 0, was = really(0), heard = was, walked = 0, truly = 0, jumped = 0, off = 0;
  for (let t = 1000; t < 29_000; t += 1000 / 60) {
    const before = heard;
    for (let u = post[next]; u && u.at <= t; u = post[++next]) { f.hear(u, u.at, u.moving); heard = u; }
    const here = { ...f.at(t)!, moving: true };
    if (t > 1100) { walked = Math.max(walked, far(here, was)); jumped = Math.max(jumped, far(heard, before)); }
    truly = Math.max(truly, far(really(t), really(t - 1000 / 60)));
    off = Math.max(off, far(here, really(t - NET.behind - 70)));   // an update is on its way for 40 to 100 ms
    was = here;
  }
  expect(jumped).toBeGreaterThan(truly * 10);
  expect(walked).toBeLessThan(truly * 5);
  expect(off).toBeLessThan(1.2);
});

test("a late update coasts a moment and no more, and one who stopped stays put", () => {
  const at = (moving: boolean, now: number) => { const f = new Friend(250, 300); f.hear({ x: 0, z: 0, yaw: 0 }, 0, true); f.hear({ x: 2, z: 0, yaw: 0 }, 200, moving); return f.at(now + 250)?.x; };
  expect([at(true, 100), at(true, 300), at(true, 500), at(true, 9000)]).toEqual([1, 3, 5, 5]);
  expect([at(false, 100), at(false, 300), at(false, 9000)]).toEqual([1, 2, 2]);
});

test("they turn the short way round, and don't glide to a new place", () => {
  const f = new Friend(250, 300);
  expect(f.at(0)).toBeNull();
  f.hear({ x: 0, z: 0, yaw: 3 }, 0, true);
  f.hear({ x: 0, z: 0, yaw: -3 }, 200, true);
  expect(Math.cos(f.at(350)!.yaw)).toBeCloseTo(-1, 5);
  f.forget();
  f.hear({ x: 500, z: 0, yaw: 0 }, 400, true);
  expect(f.at(401)!.x).toBe(500);
});
