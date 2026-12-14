// Every bar the scatter kit and the line beats build can be got onto by the measured ollie pop (#7820, apex about 0.95 m
// over the takeoff): one end or the other sits no higher than that over the ground the rider rolls in on (#8061).
import { expect, test } from "bun:test";
import { mulberry32 } from "@rustybuns/util";
import { toLocal, type Rail } from "../src/level.ts";
import { BEATS } from "../src/levels/lines.ts";
import type { Part } from "../src/levels/pieces.ts";
import { KIT } from "../src/levels/scatter.ts";

const APEX = 0.95;

/** How high each bar's better end stands over the part's own floor 1.5 m out past it, along the bar: the ground it is rolled in from. */
function worstEntry(p: Part): number {
  const floor = (x: number, z: number) => Math.max(0, ...p.pieces.map((q) => { const [lx, lz] = toLocal(q, x, z); return Math.abs(lx) > q.w / 2 || Math.abs(lz) > q.d / 2 ? 0 : q.height(lx, lz); }));
  // a bent bar is one bar: its first segment's start and its last segment's end
  const bars: { a: Rail["a"]; ya: number; b: Rail["b"]; yb: number }[] = [];
  const chain = p.rails.filter((r) => r.chain), loose = p.rails.filter((r) => !r.chain && r.kind !== "coping");
  if (chain.length) bars.push({ a: chain[0]!.a, ya: chain[0]!.y, b: chain.at(-1)!.b, yb: chain.at(-1)!.y2 ?? chain.at(-1)!.y });
  for (const r of loose) bars.push({ a: r.a, ya: r.y, b: r.b, yb: r.y2 ?? r.y });
  let worst = 0;
  for (const { a, ya, b, yb } of bars) {
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
    const under = (x: number, z: number) => Math.max(floor(x, z), floor(x - uz * 0.1, z + ux * 0.1), floor(x + uz * 0.1, z - ux * 0.1)); // a ledge on a box's very edge
    worst = Math.max(worst, Math.min(ya - under(a.x - ux * 1.5, a.z - uz * 1.5), yb - under(b.x + ux * 1.5, b.z + uz * 1.5)));
  }
  return worst;
}

test("every bar a line beat builds is ollied onto from the flat", () => {
  for (const [name, beat] of Object.entries(BEATS)) expect({ name, high: worstEntry(beat.make({ x: 0, z: 0, yaw: 0 })) > APEX }).toEqual({ name, high: false });
});

test("every bar the scatter kit builds, at any size it draws, is ollied onto from the flat", () => {
  const r = mulberry32(8061);
  for (let i = 0; i < 400; i++) for (const [k, make] of KIT.entries()) {
    const at = { x: (r() - 0.5) * 200, z: (r() - 0.5) * 200, yaw: (Math.PI / 4) * Math.floor(r() * 8) };
    expect({ kit: k, high: worstEntry(make(at, r)) > APEX }).toEqual({ kit: k, high: false });
  }
});
