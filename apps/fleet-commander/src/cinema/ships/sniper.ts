// The Liberation's sniper. Somebody had a gun far too big for any ship they owned, so they strapped a rocket to it: a
// tanker's drum and two boosters lashed underneath, a crew cab off a dead tug hung on the side, and a searchlight on the
// barrel for a sight. When it fires, the drives burn to push back. Metres; x to the nose, y up, z to starboard.
import { type Kit, type P, type Solid, add as V, away, push } from "./kit.ts";
import { bar, block, edge, ibeam, lamp, mark, pipes, ring, slab, slit, tank, thruster } from "./graft.ts";
import { hose, loom, muzzle, ram, sleeve } from "./guns.ts";
import { DRIVES } from "./specs.ts";

/** The gun's line. */
const GY = 40;
/** A hoop of plate round a drum lying along x, with a bolted lug where its ends meet. */
/** A booster lying along x from `x0` to the tip of its nose at `x1`: a rolled tube in lengths, a scorched foot, a painted cone. */
function rocket(k: Kit, x0: number, x1: number, y: number, z: number, r: number, coat: Solid, step: number) {
  const nose = r * 2.1, end = x1 - nose, n = Math.max(2, Math.round((end - x0) / (step * 1.7)));
  k.hot(0.35, () => k.lathe("burn", [x0, y, z], [1, 0, 0], [[-6, 0], [-6, r * 0.8], [0, r], [22, r]], 48));
  for (let i = 0; i < n; i++) { const a = x0 + 22 + ((end - x0 - 22) * i) / n, b = x0 + 22 + ((end - x0 - 22) * (i + 1)) / n; k.lathe(i === n - 2 ? "olive" : i % 3 === 2 ? "armour" : coat, [a, y, z], [1, 0, 0], [[0, r], [b - a, r]], 48); k.lathe("weld", [b, y, z], [1, 0, 0], [[-0.9, r], [0, r + 0.8], [0.9, r]], 48); }
  k.lathe(coat === "primer" ? "band" : "primer", [end, y, z], [1, 0, 0], Array.from({ length: 9 }, (_, i): [number, number] => [(nose * i) / 8, r * Math.sqrt(1 - (i / 8) ** 1.7)]), 48);
  // The conduit down its side.
  k.block("dark", (x0 + end) / 2, y + r * 0.72, z + Math.sign(z || 1) * r * 0.72, end - x0 - 40, 8, 8, 1);
}
function hoop(k: Kit, x: number, y: number, z: number, r: number, w = 9) {
  k.lathe("frame", [x - w / 2, y, z], [1, 0, 0], [[0, r], [0, r + 4], [w, r + 4], [w, r]], 40);
  k.block("metal", x, y + r + 9, z, w * 0.8, 12, 16, 0.6); k.tube("metal", [x, y + r + 6, z - 12], [x, y + r + 6, z + 12], 1.8, 1.8, 8, true);
}

export function sniper(k: Kit) {
  k.seamless = true;
  // ---- the rocket ----
  tank(k, [-262, -92, 0], 98, 196, [1, 0, 0], "band", 4); rocket(k, -330, 176, -112, 0, 74, "haze", 40); mark(k, away([[-330, -40, 88], [-210, -40, 88], [-210, -130, 92], [-330, -130, 92]], [-262, -92, 0]), 0.5, 0.42, 74, 8);
  for (const s of [1, -1] as const) {
    const z = s * 158; rocket(k, -462, s > 0 ? 150 : 96, -30, z, 62, s > 0 ? "band" : "primer", 46); for (const x of [-420, -300, -180, -90]) hoop(k, x, -30, z, 63);
    // Lashed to the drum: struts from hoop to hoop, and to the gun's cradle above.
    for (const x of [-420, -300, -180, -90]) { ibeam(k, [x, -78, s * 90], [x, -46, s * 100], 12, 16, "frame", [1, 0, 0]); bar(k, [x, 0, s * 110], [x, 18, s * 74], 11, 11); }
    pipes(k, [[-450, -84, z * 0.98], [-120, -84, z * 0.98]], 2, 4.5, [0, 0, 1]);
  }
  for (const [x, y, z, r] of DRIVES.sniper) thruster(k, x, y, z, r, r > 45 ? 26 : 16);
  k.heat = 0.25; slab(k, away([[-456, -190, -100], [-456, -190, 100], [-456, 4, 100], [-456, 4, -100]], [-300, -92, 0]), 9, { over: 3000 }); k.heat = 0;
  // ---- the cradle: two long beams under the gun, on saddles over the drum, and a truss out ahead ----
  for (const s of [1, -1]) { ibeam(k, [-452, -30, s * 60], [350, -30, s * 60], 18, 30, "frame"); edge(k, [-440, -14, s * 92], [-60, -14, s * 92]); }
  for (const x of [-430, -330, -230, -130, -40, 60, 160, 260, 340]) ibeam(k, [x, -30, -60], [x, -30, 60], 12, 22, "frame");
  for (const x of [-420, -300, -180, -90]) for (const s of [1, -1]) k.block("frame", x, -8, s * 60, 26, 22, 26, 1);
  for (const s of [1, -1]) pipes(k, [[-60, -52, s * 44], [330, -52, s * 44]], 1, 8, [0, 0, 1], "armour");
  // ---- the gun ----
  // Its breech: the biggest single lump of steel any of them own, on rams as thick as a corvette's neck.
  block(k, [ring(-470, 0, 66, GY - 62, GY + 62), ring(-436, 0, 88, GY - 84, GY + 84), ring(-300, 0, 92, GY - 88, GY + 88), ring(-262, 0, 78, GY - 74, GY + 74)], { over: 4200, size: [60, 40], coat: "haze" });
  for (const x of [-420, -368, -316]) { k.block("frame", x, GY, 0, 15, 190, 196, 2); for (const s of [1, -1]) for (const y of [-60, 0, 60]) k.tube("metal", [x, GY + y, s * 97], [x, GY + y, s * 104], 6, 6, 8, true); }
  for (const s of [1, -1]) { ram(k, [-452, GY - 48, s * 112], [-120, GY - 40, s * 84], 14, 0.45); ram(k, [-452, GY + 44, s * 110], [-140, GY + 40, s * 84], 12, 0.5); }
  k.block("dark", -478, GY, 0, 20, 84, 84, 3); for (const s of [1, -1]) loom(k, [-476, GY + 20, s * 30], [-400, GY + 92, s * 56], 5, 4, -16);
  // The jacket, patched with whatever there was, and then nothing but bare coils to the mouth.
  const q = ring(-262, 0, 70, GY - 66, GY + 66), e = ring(40, 0, 64, GY - 60, GY + 60); block(k, [q, e], { over: 2600, size: [52, 34], coat: "band" });
  for (const s of [1, -1]) slab(k, push(away([[-226, GY - 44, s * 70], [-90, GY - 44, s * 68], [-90, GY + 48, s * 68], [-226, GY + 48, s * 70]], [-160, GY, 0]), 6), 7, { coat: s > 0 ? "primer" : "olive" });
  mark(k, push(away([[-226, GY - 44, 70], [-90, GY - 44, 68], [-90, GY + 48, 68], [-226, GY + 48, 70]], [-160, GY, 0]), 6), 0.5, 0.5, 78, 6);
  for (const x of [-60, 20]) k.block("frame", x, GY, 0, 12, 146, 152, 2);
  sleeve(k, GY, 0, 40, 486, 50, 38, 9, { coat: "haze", stages: true }); muzzle(k, GY, 0, 478, 590, 62, 25, 4);
  // Rails under it that it slides on, and shoes.
  for (const s of [1, -1]) { bar(k, [-40, GY - 62, s * 40], [452, GY - 56, s * 34], 10, 16, "metal"); for (let i = 0; i < 7; i++) k.block("dark", 66 + i * 56, GY - 58, s * 38, 14, 20, 20, 1); }
  for (const x of [200, 330]) for (const s of [1, -1]) bar(k, [x - 40, -36, s * 54], [x, GY - 60, s * 40], 13, 13);
  // ---- five rounds in a drum, each as long as a corvette's bow, and the arm that swings one in ----
  k.at(-226, GY + 126, 74, () => {
    const R = 44; k.tube("frame", [-92, 0, 0], [96, 0, 0], 13, 13, 20, true); for (const x of [-78, -6, 66]) k.lathe("frame", [x, 0, 0], [1, 0, 0], [[0, 14], [0, R + 9], [9, R + 9], [9, 14]], 36);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3, y = Math.cos(a) * R, z = Math.sin(a) * R; if (i === 3) continue; k.lathe(i % 2 ? "primer" : "band", [-86, y, z], [1, 0, 0], [[0, 0], [0, 17], [6, 19], [120, 19], [150, 15], [172, 7], [178, 0]], 24); k.lathe("metal", [-86, y, z], [1, 0, 0], [[112, 19], [112, 21], [120, 21], [120, 19]], 24); }
    for (const x of [-60, 48]) { bar(k, [x, -R - 4, -20], [x, -84, -44], 14, 14); bar(k, [x, -20, -R - 4], [x, -66, -64], 12, 12); }
  });
  hose(k, [-160, GY + 96, 60], [-110, GY + 60, 60], 6, 10);
  // ---- the crew: a tug's cab, hung off the port side where it has a view ----
  const z = -70; block(k, [ring(196, z, 34, -152, -92), ring(262, z, 38, -156, -90), ring(312, z, 30, -148, -100, 26, 8)], { coat: "olive", over: 3000, size: [30, 20] }); slit(k, 270, -92, z, 62, 20, 58); for (const x of [214, 270]) { bar(k, [x, -92, z + 20], [x, -46, z + 14], 10, 10); bar(k, [x, -120, z + 32], [x, -112, -44], 10, 10); }
  k.ports(away([[204, -138, z - 38], [254, -138, z - 39], [254, -112, z - 39], [204, -112, z - 38]], [230, -125, z]), 1, 5);
  // The sight's stand, on the jacket's last hoop but one, clear above the coils.
  k.block("frame", 196, 104, 0, 66, 12, 60, 1); for (const s of [1, -1]) { bar(k, [172, 100, s * 24], [172, GY + 50, s * 40], 9, 9); bar(k, [220, 100, s * 24], [220, GY + 50, s * 40], 9, 9); }
  const work: readonly P[] = [[-60, -14, -96], [120, -40, 56], [330, -44, -56]]; for (const p of work) { const [x, y, w] = V(p, [0, 6, 0]); lamp(k, x, y, w, 3); }
}
