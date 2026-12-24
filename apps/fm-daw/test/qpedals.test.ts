// QPedals: a board's cables decide what plays and in what order, whatever a page or a save sends is read into a board
// that can't jam, and a board plays right on a track: alone it leaves the level be, next to an amp it is one rig with it.
import { expect, test } from "bun:test";
import { bounceRig } from "../src/amp/insert.ts";
import { addPedal, Board, boardSlots, BOX_IDS, BOXES, newBoard, plugIn, route, shift, takePedal } from "../src/amp/pedals.ts";
import { PEDAL_IDS } from "../src/amp/board-rig.ts";
import { frontRig, pageStack, segments } from "../src/amp/stack-rig.ts";
import { TrackAmp } from "../src/amp/track-amp.ts";
import { PEDALS } from "../src/circuit/amps.ts";
import { demoProject } from "../src/presets.ts";
import { apply, decodeOp, sanitize, type Project } from "../src/project.ts";
import type { PedalsDevice, StackDevice } from "../src/stack.ts";

const SR = 48000, T = 1;
let n = 0;
const id = () => `p${++n}`;
const fresh = (...boxes: (typeof BOX_IDS)[number][]) => { n = 0; return newBoard("Test", boxes, id); };
const pedals = (i: string, board: Board, on = true): PedalsDevice => ({ id: i, on, kind: "pedals", board });
const amp = (i: string, inside?: PedalsDevice[]): StackDevice => ({ id: i, on: true, kind: "amp", amp: TrackAmp({ amp: "clean" }), ...(inside ? { inside } : {}) });
const web = (i: string): StackDevice => ({ id: i, on: true, kind: "web", plugin: { path: `/${i}.js`, index: 0, name: i, web: true, values: [] } });
const track = (...stack: StackDevice[]) => ({ stack });
const played = (b: Board) => boardSlots(b).map((s) => ("pedal" in s ? s.pedal : "machine" in s ? s.machine.kind : "?"));
const must = (b: Board | string): Board => { if (typeof b === "string") throw new Error(b); return b; };

test("the pedals are the circuits' own: the same ones, with the same knobs in the same order", () => {
  expect(PEDALS.map((p) => p.id).sort()).toEqual([...PEDAL_IDS].sort());
  for (const p of PEDALS) {
    const box = BOXES[BOX_IDS.find((x) => x === p.id) ?? "bbd"];
    expect([p.id, ...box.knobs.map((k) => k.name)]).toEqual([p.id, p.knob ?? "Drive", ...(p.more ?? []).map((k) => k.name)]);
    expect(box.knobs.slice(1).map((k) => [k.key, k.dflt])).toEqual((p.more ?? []).map((k) => [k.key, k.dflt]));
  }
});

test("the cables say what plays: reorder, splice, take off, pull one, and never round in a circle", () => {
  let b = fresh("comp", "drive", "tape");                                    // p1, p2, p3
  expect(played(b)).toEqual(["comp", "drive", "tape"]);
  b = shift(b, "p2", -1);
  expect(played(b)).toEqual(["drive", "comp", "tape"]);
  b = addPedal(b, "p4", { box: "fuzz" }, "p2");
  expect(played(b)).toEqual(["drive", "fuzz", "comp", "tape"]);
  b = { ...b, pedals: b.pedals.map((p) => (p.id === "p4" ? { ...p, on: false } : p)) };
  expect(played(b)).toEqual(["drive", "comp", "tape"]);                       // off, the sound goes through it untouched
  b = takePedal(b, "p1");
  expect(route(b)).toEqual({ ids: ["p2", "p4", "p3"], through: true });
  expect(plugIn(b, "p3", "p2")).toContain("round in a circle");
  // skip the middle of the board: its pedals stay, uncabled
  b = must(plugIn(b, "in", "p3"));
  expect(route(b)).toEqual({ ids: ["p3"], through: true });
  expect(b.pedals).toHaveLength(3);
  b = { ...b, cables: b.cables.filter((c) => c.to !== "out") };
  expect([route(b).through, played(b)]).toEqual([false, []]);
});

test("a board from outside is read into one that works: no doubled pedals, one cable a jack, none to nowhere", () => {
  const wild = { name: "x", pedals: [{ id: "a", box: "drive", x: 1, y: 1, on: true, knobs: [99] }, { id: "a", box: "fuzz", x: 1, y: 1, on: true, knobs: [] }, { id: "b", box: "no such pedal", x: 0, y: 0, knobs: [] }],
    cables: [{ from: "in", to: "a" }, { from: "in", to: "out" }, { from: "a", to: "b" }, { from: "a", to: "a" }, { from: "a", to: "out" }] };
  const b = Board(wild);
  expect(b.pedals.map((p) => [p.box, ...p.knobs])).toEqual([["drive", 10]]);
  expect(b.cables).toEqual([{ from: "in", to: "a" }, { from: "a", to: "out" }]);

  // over the wire and through a save, a board inside an amp too; an amp saved before cabs has the cab and mic it had
  const op = decodeOp({ t: "device", track: T, device: amp("m", [pedals("in1", fresh("tape"))]) });
  if (!op) throw new Error("the op was refused");
  const p: Project | null = sanitize(JSON.parse(JSON.stringify(apply(demoProject(), op))));
  expect(p?.tracks[T]?.stack).toMatchObject([{ kind: "amp", amp: { cab: "2x12", mic: 3 }, inside: [{ board: { name: "Test", pedals: [{ box: "tape" }] } }] }]);
});

test("boards next to an amp are one rig with it, a web plugin parts them, and what does nothing is passed by", () => {
  const front = frontRig(track(pedals("a", fresh("boost")), pedals("b", fresh("drive")), amp("m", [pedals("e", fresh("spring"))])));
  expect(front?.chain?.map((s) => ("pedal" in s ? s.pedal : "machine" in s ? s.machine.kind : "amp"))).toEqual(["boost", "drive", "amp", "spring"]);
  expect(front?.direct).toBeUndefined();
  const t = track(pedals("a", fresh("boost")), web("w"), pedals("off", fresh("fuzz"), false), pedals("bare", { name: "", pedals: [], cables: [] }), pedals("c", fresh("trem")), amp("m"));
  expect(segments(t).map((s) => s.ids)).toEqual([["a"], ["w"], ["c", "m"]]);
  expect(pageStack(t).map((s) => s.id)).toEqual(["w", "m"]);                  // the front board is the audio thread's
});

test("a pedalboard alone leaves the level where it was, and a drive on it is heard", () => {
  const pcm = new Float32Array(SR);                                           // half a second, both sides
  for (let i = 0; i < SR / 2; i++) pcm[2 * i] = pcm[2 * i + 1] = 0.2 * Math.sin((2 * Math.PI * 220 * i) / SR);
  const through = (b: Board) => {
    const s = frontRig(track(pedals("a", b)));
    if (!s) throw new Error("nothing to play");
    return bounceRig(s, pcm, SR).subarray(SR / 2);
  };
  const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
  const clean = fresh("boost"), flat = { ...clean, pedals: clean.pedals.map((p) => ({ ...p, knobs: [0, 5] })) };
  expect(rms(through(flat)) / rms(pcm.subarray(SR / 2))).toBeCloseTo(1, 1);
  // a third harmonic is what clipping adds
  const third = (x: Float32Array) => { let a = 0, b = 0; for (let i = 0; i < x.length / 2; i++) { const w = (2 * Math.PI * 660 * i) / SR, v = x[2 * i] ?? 0; a += v * Math.sin(w); b += v * Math.cos(w); } return Math.hypot(a, b) / rms(x) / x.length; };
  expect(third(through(fresh("fuzz")))).toBeGreaterThan(20 * third(through(flat)));
});
