// The Liberation's Hive carrier, and what it is named for: down each side of a bare truss hangs a stack of pipe, cut to
// length and strapped in a frame, and every pipe is a berth with a sled for a craft in it or a lid on it. More of them hang outside,
// above and below, on arms. The head is off an ore hauler, the engines are the navy's, and there is a crane to move it all
// about. Metres; x to the nose, y up, z to starboard. Where the craft hang is the game's own (`HIVE`): the films let go of
// them there.
import { HIVE } from "../../view/sheets.ts";
import { type Kit, type P, type Solid, away, push } from "./kit.ts";
import { bar, block, bracket, edge, girder, ibeam, lamp, mark, pipes, ring, slab, slit, stolen, thruster } from "./graft.ts";
import { hose, loom } from "./guns.ts";
import { body } from "./pods.ts";
import { DRIVES } from "./specs.ts";

const { cradles: RACK, combs: COMB } = HIVE;
/** A stack: its ends, the wall it is hung by and the wall its berths open in, and half its height. */
const X0 = COMB.from, X1 = COMB.to, IN = COMB.z - COMB.wide / 2, OUT = COMB.z + COMB.wide / 2, TALL = COMB.high / 2;
/** A berth: its pipe's radius, and how far apart they are along the stack and up it. */
const R = 28.5, STEP = (X1 - X0) / HIVE.cells.columns, RISE = 58;
const PAINT: readonly Solid[] = ["armour", "armour", "band", "armour", "metal", "olive", "primer", "haze"];

/** One berth on side `s`: a pipe with a flanged mouth. What is in it: the sled a craft rides out on under a work light, a lid, or nothing. */
function berth(k: Kit, x: number, y: number, s: 1 | -1) {
  const at: P = [x, y, s * IN], out: P = [0, 0, s], l = OUT - IN, coat = PAINT[Math.floor(k.r() * PAINT.length)]!, what = k.r();
  // From very far off: a pipe, and what shuts it or the dark in it.
  if (!k.detail) { k.lathe(coat, at, out, [[2, R], [l, R]]); const c = (i: number): P => { const a = (i / 8) * Math.PI * 2; return [x + Math.cos(a) * R, y + Math.sin(a) * R, s * OUT]; }, lid = what < 0.34 ? PAINT[Math.floor(k.r() * PAINT.length)]! : "dark"; for (const [a, b, d, e] of [[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]] as const) k.quad(lid, away([c(a), c(b), c(d), c(e)], [x, y, 0])); return; }
  k.lathe(coat, at, out, [[2, R], [l * 0.45, R]], 32); k.lathe(k.r() < 0.4 ? "armour" : coat, at, out, [[l * 0.45, R], [l - 12, R]], 32); k.lathe("weld", at, out, [[l * 0.45 - 0.8, R], [l * 0.45, R + 0.7], [l * 0.45 + 0.8, R]], 32);
  k.lathe("frame", at, out, [[l - 12, R], [l - 12, R + 2.4], [l, R + 2.4], [l + 1.5, R - 1.5], [l + 1.5, R - 4.5]], 32);
  for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * Math.PI * 2, bx = x + Math.cos(a) * (R - 0.4), by = y + Math.sin(a) * (R - 0.4), bz = s * (OUT + 2.6);
    k.near(() => k.tube("metal", [bx, by, s * (OUT + 0.8)], [bx, by, bz], 1.2, 1.2, 6, true)); if (!k.fine) k.quad("metal", away([[bx - 1.1, by - 1.1, bz], [bx + 1.1, by - 1.1, bz], [bx + 1.1, by + 1.1, bz], [bx - 1.1, by + 1.1, bz]], [bx, by, 0]), { tone: [0.5, 0.5] }); }
  if (what < 0.34) {
    // Shut: a dished lid on a hinge, with a bar across it.
    const c = PAINT[Math.floor(k.r() * PAINT.length)]!; k.lathe(c, at, out, [[l - 3, R - 4.5], [l, R - 5], [l + 4, R * 0.55], [l + 5, 0]], 32); bar(k, [x - R * 0.72, y, s * (OUT + 4.6)], [x + R * 0.72, y, s * (OUT + 4.6)], 4.4, 3, "metal", [0, 0, s]); k.block("dark", x, y + R - 1, s * (OUT + 1), 13, 6, 6, 0.5);
    return;
  }
  k.lathe("dark", at, out, [[l + 1.5, R - 4.5], [30, R - 4.5]], 32, { inside: true }); k.lathe("dark", at, out, [[30, R - 4.5], [30, 0]], 32);
  // Two rails it runs out on, and a light in the roof.
  for (const e of [1, -1]) bar(k, [x + e * 10, y - R * 0.62, s * (IN + 32)], [x + e * 10, y - R * 0.62, s * (OUT - 1)], 2.4, 3, "metal");
  k.quad("bay", away([[x - 7, y + R * 0.74, s * (OUT - 34)], [x + 7, y + R * 0.74, s * (OUT - 34)], [x + 7, y + R * 0.74, s * (OUT - 24)], [x - 7, y + R * 0.74, s * (OUT - 24)]], [x, y + R, s * OUT]));
  // The sled: a plate that shoves, two jaws that open to any width of craft, and a hose for each. No craft of its own.
  if (what > 0.52) { const c: Solid = k.r() < 0.5 ? "primer" : "olive", z = s * (OUT - 40); k.block("frame", x, y - R * 0.5, z, 30, 4, 46, 0.6); k.block(c, x, y - 2, s * (OUT - 66), 34, 30, 6, 1); for (const e of [1, -1]) { k.block(c, x + e * 15, y - 8, z, 5, 14, 30, 0.8); bar(k, [x + e * 15, y - 2, z + s * 14], [x + e * 9, y + 6, z + s * 16], 4, 5, "metal", [0, 0, s]); k.tube("dark", [x + e * 12, y + 10, s * (OUT - 66)], [x + e * 17, y - 1, z], 1.4, 1.4, 6); } k.lamp(x, y - R * 0.36, s * (OUT - 18), 1.1); }
}

/** One stack, hung on side `s`. */
function stack(k: Kit, s: 1 | -1) {
  for (const [j, y] of [RISE, 0, -RISE].entries()) for (let i = 0; i < HIVE.cells.columns - (j % 2); i++) berth(k, X0 + STEP * (i + (j % 2 ? 1 : 0.5)), y, s);
  k.quad("dark", away([[X0, -TALL, s * (IN + 74)], [X1, -TALL, s * (IN + 74)], [X1, TALL, s * (IN + 74)], [X0, TALL, s * (IN + 74)]], [0, 0, 0]));
  // What holds the pipe together: a chord down every edge, posts at the ends and between, straps over the top.
  for (const y of [1, -1]) for (const z of [IN + 5, OUT - 6]) bar(k, [X0 - 6, y * (TALL - 4), s * z], [X1 + 6, y * (TALL - 4), s * z], 11, 11);
  for (const x of [X0 - 1, X1 + 1]) { for (const z of [IN + 5, OUT - 6]) ibeam(k, [x, -TALL, s * z], [x, TALL, s * z], 12, 14, "frame", [1, 0, 0]); ibeam(k, [x, -TALL + 6, s * IN], [x, TALL - 6, s * OUT], 9, 10, "frame", [1, 0, 0]); }
  for (let i = 0; i <= 4; i++) { const x = X0 + ((X1 - X0) * i) / 4; for (const y of [1, -1]) bar(k, [x, y * (TALL - 2), s * IN], [x, y * (TALL - 2), s * OUT], 12, 8, "frame", [0, 1, 0]); ibeam(k, [x, -TALL, s * (IN + 2)], [x, TALL, s * (IN + 2)], 11, 10, "frame", [1, 0, 0]); }
  // Plate over it and under it, in lengths off five different ships; one has never been found.
  const skins: readonly (Solid | null)[] = s > 0 ? ["olive", "armour", "haze", "armour", "band"] : ["armour", "band", "armour", null, "olive"];
  skins.forEach((coat, i) => { const a = X0 + ((X1 - X0) * i) / 5 + 1.5, b = X0 + ((X1 - X0) * (i + 1)) / 5 - 1.5; for (const y of [1, -1]) if (coat || y < 0) slab(k, away([[a, y * TALL, s * (IN - 3)], [b, y * TALL, s * (IN - 3)], [b, y * TALL, s * (OUT + 2)], [a, y * TALL, s * (OUT + 2)]], [0, 0, s * COMB.z]), 5, { coat: y > 0 ? coat ?? "armour" : "armour", over: 5200 }); });
  // A shield of plate across its bow, where the shooting comes from.
  slab(k, away([[X1 + 12, -TALL + 4, s * (IN + 8)], [X1 + 12, -TALL + 4, s * (OUT - 4)], [X1 + 4, TALL - 2, s * (OUT - 4)], [X1 + 4, TALL - 2, s * (IN + 8)]], [0, 0, s * COMB.z]), 7, { coat: s > 0 ? "armour" : "haze", over: 3000 });
  arms(k, s);
}

/** The arms its other craft hang from, over and under a stack: a pair of rails, and a post with a claw either side of each craft. */
function arms(k: Kit, s: 1 | -1) {
  const tip = RACK.y + 8, a = RACK.from - RACK.pitch / 2, b = a + RACK.count * RACK.pitch;
  for (const up of [1, -1]) for (const e of [1, -1]) {
    const z = s * RACK.z + (e * RACK.apart) / 2; ibeam(k, [a - 8, up * (TALL + 6), z], [b + 8, up * (TALL + 6), z], 8, 9);
    for (let i = 0; i <= RACK.count; i++) {
      const x = a + i * RACK.pitch; bar(k, [x, up * (TALL + 6), z], [x, up * tip, z], RACK.prong, 7, "frame", [1, 0, 0]);
      for (const f of [1, -1]) if (i + f >= 0 && i + f <= RACK.count) bar(k, [x, up * (tip - 1.5), z], [x + f * 13, up * (tip - 1.5), z], 4, 3.4, "metal");
      if (e * s > 0) { k.block(i % 3 ? "band" : "primer", x, up * (tip + 1), z, RACK.prong + 1.5, 4, 8.5, 0.5); if (i % 2) k.lamp(x, up * (tip + 4), z, 1.5); }
    }
  }
}

export function hive(k: Kit) {
  k.seamless = true;
  // ---- the bone: a truss off a dry dock, with her fuel and everything else that wouldn't fit anywhere ----
  girder(k, -400, 456, 0, 0, 132, 124, 9, 15, [6]);
  body(k, { x0: -366, x1: -136, y: 4, z: 0, h: 92, w: 92, coat: "primer", bare: true }); body(k, { x0: -56, x1: 136, y: 10, z: 24, h: 66, w: 62, coat: "band", bare: true }); body(k, { x0: -50, x1: 128, y: -20, z: -30, h: 56, w: 52, coat: "armour", out: -1, bare: true });
  pipes(k, [[-396, -44, 0], [450, -44, 0]], 3, 6, [0, 0, 1]); pipes(k, [[150, 26, -34], [452, 26, -34]], 2, 9, [0, 1, 0], "armour");
  // ---- the engines ----
  k.block("frame", -392, 0, 0, 18, 176, 292, 2); for (const y of [1, -1]) ibeam(k, [-398, y * 76, -150], [-398, y * 76, 150], 20, 22, "frame", [1, 0, 0]);
  DRIVES.hive.forEach(([x, y, z, r], i) => {
    if (i < 2) return stolen(k, x, y, z, r, 112, 164, 134, [z > 0 ? 1 : -1]);
    // And one of their own on the end of each stack, on a tank off a tug.
    const s = Math.sign(z); thruster(k, x, y, z, r, 18); body(k, { x0: -553, x1: -436, y, z, h: 102, w: 104, coat: s > 0 ? "olive" : "band", out: s > 0 ? 1 : -1, bare: true }); for (const a of [0.8, 2.35, 3.9, 5.5]) bar(k, [-500, y + Math.cos(a) * 54, z + Math.sin(a) * 54], [X0 - 4, y + Math.cos(a) * 74, z + Math.sin(a) * 62], 9, 11);
    pipes(k, [[-470, y - 62, z], [X0 + 4, y - 62, z]], 2, 4, [0, 0, 1]);
  });
  // ---- the stacks, and the arms they are hung by: two deep beams, a brace, a tunnel for the crew ----
  for (const s of [1, -1] as const) {
    stack(k, s);
    for (const x of COMB.pylons) {
      for (const e of [1, -1]) { ibeam(k, [x + e * 34, 0, s * 58], [x + e * 34, 0, s * IN], 18, 108); bar(k, [x + e * 34, 58, s * 66], [x - e * 34, 58, s * (IN - 6)], 9, 9); bar(k, [x + e * 34, -58, s * 66], [x - e * 34, -58, s * (IN - 6)], 9, 9); }
      const a: P = [x, 18, s * 62], out: P = [0, 0, s]; k.lathe(x > 0 ? "olive" : "armour", a, out, [[0, 19], [IN - 62, 19]], 28); for (let i = 0; i < 5; i++) k.lathe("frame", a, out, [[14 + i * 27, 19], [14 + i * 27, 21.5], [19 + i * 27, 21.5], [19 + i * 27, 19]], 28);
      k.ports(away([[x - 15, 23, s * 96], [x - 15, 23, s * 164], [x - 15, 30, s * 164], [x - 15, 30, s * 96]], [x, 18, s * 130]), 1, 3); loom(k, [x + 20, -30, s * 62], [x + 20, -44, s * (IN - 2)], 3, 4, 16);
    }
    // Stores between them: boxes, of the sort every freighter carries, chained to the truss.
    for (const [x, y, l, coat] of s > 0 ? [[-206, 30, 118, "olive"], [-204, -34, 124, "primer"], [84, -34, 118, "haze"], [340, -30, 96, "band"]] as const : [[-204, -34, 122, "band"], [70, 30, 104, "primer"], [84, -34, 124, "armour"], [336, 26, 90, "olive"]] as const) {
      const z = s * 92; block(k, [ring(x - l / 2, z, 27, y - 27, y + 27), ring(x + l / 2, z, 27, y - 27, y + 27)], { coat, size: [60, 50], over: 5000 }); for (let i = 1; i < 9; i++) k.block(coat, x - l / 2 + (l * i) / 9, y, s * 120, 4, 48, 3, 0.4); for (const e of [-0.36, 0.36]) k.block("frame", x + e * l, y, z, 6, 60, 60, 0.8);
    }
    edge(k, [X0 + 20, TALL + 3, s * (IN + 3)], [X1 - 20, TALL + 3, s * (IN + 3)]);
    lamp(k, -120, 40, s * 70, 3); lamp(k, 170, -40, s * 70, 3);
  }
  // ---- on her back: decks for the guns, and the crane ----
  for (const [a, b, coat] of [[-236, -96, "armour"], [44, 196, "haze"], [262, 398, "armour"]] as const) for (const y of [1, -1]) { slab(k, away([[a, y * 84, -78], [b, y * 84, -78], [b, y * 84, 78], [a, y * 84, 78]], [0, 0, 0]), 9, { coat: y > 0 ? coat : "armour" }); for (const x of [a + 16, b - 16]) for (const e of [1, -1]) bar(k, [x, y * 76, e * 66], [x, y * 58, e * 58], 11, 11); }
  for (const e of [1, -1]) { edge(k, [48, 86, e * 74], [192, 86, e * 74]); edge(k, [-232, 86, e * 74], [-100, 86, e * 74]); }
  crane(k, -296);
  // ---- the head: an ore hauler's, cut off behind the wheelhouse ----
  const z = 10, head = [ring(452, z, 104, -86, 84), ring(566, z, 112, -92, 86), ring(634, z, 100, -76, 58, 92), ring(676, z, 62, -44, 14, 54)]; block(k, head, { coat: "band", over: 5200 });
  ibeam(k, [446, 0, z - 118], [446, 0, z + 118], 26, 168); for (const y of [-74, 62]) for (const e of [1, -1]) bar(k, [404, y * 0.8, e * 60], [462, y, z + e * 92], 16, 18, "armour");
  for (const s of [1, -1] as const) { const q = push(away([[466, -70, z + s * 107], [560, -74, z + s * 113], [560, 66, z + s * 113], [466, 64, z + s * 107]], [510, 0, z]), 6); slab(k, q, 8, { coat: s > 0 ? "haze" : "primer" }); mark(k, q, 0.5, 0.5, 92, 5); }
  slab(k, away([[574, -84, z - 96], [574, -84, z + 96], [640, -68, z + 84], [640, -68, z - 84]], [600, 0, z]), 9, { coat: "armour" });
  slit(k, 530, 82, z - 18, 104, 34, 112); edge(k, [470, 87, z + 88], [560, 88, z + 94]); edge(k, [470, 87, z - 88], [560, 88, z - 94]);
  // Her lamp, out to starboard of the neck.
  bracket(k, 392, 34, 172, 40, 58);
  hose(k, [430, 60, 40], [462, 70, 60], 5, 10); hose(k, [430, 60, -40], [462, 70, -60], 5, 12);
}

/** A travelling crane on rails along both stacks: what loads the berths when nobody is shooting. */
function crane(k: Kit, x: number) {
  const top = 150, z = IN + 12;
  for (const s of [1, -1]) { for (const e of [1, -1]) bar(k, [x + e * 34, TALL + 6, s * z], [x + e * 9, top - 10, s * (z - 6)], 9, 9, "primer", [1, 0, 0]); k.block("dark", x, TALL + 7, s * z, 88, 8, 13, 1); bar(k, [x + 22, TALL + 26, s * z], [x - 22, TALL + 26, s * z], 6, 6, "primer"); }
  for (const e of [1, -1]) ibeam(k, [x + e * 10, top, -z - 4], [x + e * 10, top, z + 4], 8, 17, "primer"); for (let i = 0; i < 13; i++) bar(k, [x - 9, top + 6, -z + (i * 2 * z) / 12], [x + 9, top + 6, -z + (i * 2 * z) / 12], 4, 4, "frame");
  k.block("band", x, top - 4, -64, 34, 22, 40, 1.4); k.block("dark", x, top - 17, -64, 22, 6, 24, 0.8); for (const e of [1, -1]) k.tube("metal", [x + e * 5, top - 18, -64], [x + e * 2, top - 44, -64], 0.8, 0.8, 6); k.block("primer", x, top - 48, -64, 11, 9, 7, 1);
  k.lamp(x, top - 22, -40, 2.4); k.lamp(x, top - 22, -88, 2.4);
}
