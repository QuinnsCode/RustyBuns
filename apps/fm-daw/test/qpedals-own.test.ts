// QPedals (#8296): a circuit of your own on a pedalboard is the circuit that plays, travels with the project within its
// size, and can't stop the track when it's broken; and an amp cut open for a web plugin sounds as the whole amp does.
import { expect, setDefaultTimeout, test } from "bun:test";
import { MOSFETS, OPAMPS, TUBES } from "@rustybuns/gear/circuit";
import benchDrive from "../circuits/bench-drive.circuit.json";
import { benchCircuit } from "../src/amp/bench-kept.ts";
import { bounceRig } from "../src/amp/insert.ts";
import { MAX_PARTS, MOSFET_NAMES, OPAMP_NAMES, packCircuit, TUBE_NAMES, type Circuit } from "../src/amp/own-circuit.ts";
import { addPedal, Board, boxOf, newBoard, type BoxId } from "../src/amp/pedals.ts";
import { Head } from "../src/amp/ring.ts";
import { frontRig, pageStack, segments, type Segment } from "../src/amp/stack-rig.ts";
import { TrackAmp } from "../src/amp/track-amp.ts";
import { bench } from "../src/circuit/bench.ts";
import { demoProject } from "../src/presets.ts";
import { apply, decodeOp, sanitize, type Project } from "../src/project.ts";
import { turnWeb, webPlugins, type InnerDevice, type StackDevice } from "../src/stack.ts";
import { withValue } from "../src/plugin-track.ts";
import { StackPump } from "../src/ui/stack-pump.ts";

setDefaultTimeout(30_000); // slow: solves an amp's circuits a dozen times over

const SR = 48000, T = 1;
let n = 0;
const fresh = (...boxes: BoxId[]) => newBoard("Test", boxes, () => `p${++n}`);
const board = (id: string, b: Board): InnerDevice => ({ id, on: true, kind: "pedals", board: b });
const web = (id: string, on = true): InnerDevice => ({ id, on, kind: "web", plugin: { path: `/${id}.js`, index: 0, name: id, web: true, values: [] } });
const amp = (inside: InnerDevice[], mic = 3): StackDevice => ({ id: "m", on: true, kind: "amp", amp: TrackAmp({ amp: "lead", gain: 6, mic }), inside });
const mine = (): { circuit: Circuit; knobs: number[] } => {
  const c = benchCircuit({ name: "My drive", board: benchDrive, knobs: { DRIVE: 8 } });
  if (typeof c === "string") throw new Error(c);
  return c;
};
const own = (c = mine()) => addPedal(fresh(), "own", { box: "own", circuit: c.circuit }, undefined, c.knobs);
/** A quarter second of a note, both sides. */
const note = (() => { const x = new Float32Array(SR / 2); for (let i = 0; i < x.length / 2; i++) x[2 * i] = x[2 * i + 1] = 0.3 * Math.sin((2 * Math.PI * 220 * i) / SR); return x; })();
const rms = (x: Float32Array) => Math.sqrt(x.reduce((a, v) => a + v * v, 0) / x.length);
const apart = (a: Float32Array, b: Float32Array) => rms(a.map((v, i) => v - (b[i] ?? 0))) / rms(b);
/** How loud the note's harmonic `h` is, over its last half. */
const harmonic = (x: Float32Array, h: number) => { let c = 0, s = 0; for (let i = x.length / 4; i < x.length / 2; i++) { const w = (2 * Math.PI * 220 * h * i) / SR, v = x[2 * i] ?? 0; c += v * Math.cos(w); s += v * Math.sin(w); } return Math.hypot(c, s); };
/** The stack's rigs over the note one after another, as a bounce plays them; a web plugin changes nothing. */
const bounced = (list: readonly Segment[]) => list.reduce<Float32Array>((pcm, s) => (s.kind === "rig" && s.on ? bounceRig(s.settings, pcm, SR) : pcm), note);

test("the chips a circuit may name are the solver's own", () => {
  expect<string[]>([...OPAMP_NAMES].sort()).toEqual(Object.keys(OPAMPS).sort());
  expect<string[]>([...MOSFET_NAMES].sort()).toEqual(Object.keys(MOSFETS).sort());
  expect<string[]>([...TUBE_NAMES].sort()).toEqual(Object.keys(TUBES).sort());
});

test("your circuit on a board plays as it does on the bench, at its knobs, over the wire and through a save", () => {
  const op = decodeOp({ t: "device", track: T, device: board("b", own()) });
  if (!op) throw new Error("the op was refused");
  const p: Project | null = sanitize(JSON.parse(JSON.stringify(apply(demoProject(), op))));
  const track = p?.tracks[T], d = track?.stack?.[0], ped = d?.kind === "pedals" ? d.board.pedals[0] : undefined;
  if (!track || !ped) throw new Error("the pedal was lost");
  expect(boxOf(ped)).toMatchObject({ name: "My drive", knobs: [{ name: "DRIVE" }, { name: "LEVEL" }] });
  expect(ped.knobs).toEqual([8, 5]);

  const front = frontRig(track), b = bench(benchDrive);
  if (!front || !b.ok) throw new Error("nothing to play");
  const heard = bounceRig(front, note, SR);
  const onBench = bounceRig({ ...front, chain: [{ pedal: "bench", drive: 0, bench: b.pedal.net({ DRIVE: 0.8, LEVEL: 0.5 }) }] }, note, SR);
  expect(rms(heard)).toBeGreaterThan(0.01);
  expect(apart(heard, onBench)).toBeLessThan(1e-6);
});

test("a circuit too big, or not one, is left off and the rest of the board stays", () => {
  const { circuit } = mine(), part = circuit.parts[0];
  if (!part) throw new Error("no parts");
  const net = { ...circuit, parts: Array.from({ length: MAX_PARTS + 1 }, () => part) };
  expect(packCircuit("Huge", net, [])).toContain(`${MAX_PARTS + 1} parts`);
  const b = addPedal(own(), "p", { box: "drive" });
  const read = (c: unknown) => Board({ ...b, pedals: b.pedals.map((p) => (p.box === "own" ? { ...p, circuit: c } : p)) }).pedals.map((p) => p.id);
  expect(read(circuit)).toEqual(["own", "p"]);
  for (const bad of [net, undefined, { ...circuit, output: "nowhere" }, { ...circuit, pots: [] }, { ...circuit, parts: [{ kind: "toaster" }] }]) expect(read(bad)).toEqual(["p"]);
});

test("a circuit the solver can't start is passed by, and the pedals after it still play", () => {
  // two supplies fighting over one node: the matrix has no answer
  const c: Circuit = { name: "Fight", input: "a", output: "b", pots: [], parts: [{ kind: "V", a: "b", b: "gnd", volts: 9 }, { kind: "V", a: "b", b: "gnd", volts: 5 }, { kind: "R", a: "a", b: "b", ohms: 1000 }] };
  const b = addPedal(own({ circuit: c, knobs: [] }), "f", { box: "fuzz" });
  const alone = frontRig({ stack: [board("x", addPedal(fresh(), "f", { box: "fuzz" }))] }), front = frontRig({ stack: [board("x", b)] });
  if (!front || !alone) throw new Error("nothing to play");
  expect(apart(bounceRig(front, note, SR), bounceRig(alone, note, SR))).toBeLessThan(1e-6);
});

test("an amp with web plugins inside plays in order round them, and as the whole amp when they change nothing", () => {
  const front = board("f", fresh("drive")), tape = board("t", fresh("tape")), spring = board("s", fresh("spring"));
  const whole = segments({ stack: [front, amp([tape, spring])] });
  for (const inside of [[web("w"), tape, spring], [tape, web("w"), spring], [tape, web("w"), web("x"), spring, web("y")]]) {
    const cut = segments({ stack: [front, amp(inside)] });
    expect(cut.filter((s) => s.kind === "web").map((s) => s.id)).toEqual(inside.filter((x) => x.kind === "web").map((x) => x.id));
    expect(cut[0]?.ids).toEqual(["f", "m"]);
    expect(apart(bounced(cut), bounced(whole))).toBeLessThan(0.02);
  }
  // no pedals in the loop at all: the whole amp then skips a pair of filters, so the cut one comes 2.5 samples later. Same
  // sound, harmonic by harmonic
  const bare = bounced(segments({ stack: [amp([web("w")])] })), uncut = bounced(segments({ stack: [amp([])] }));
  for (const h of [1, 2, 3, 9, 25]) expect(harmonic(bare, h) / harmonic(uncut, h)).toBeCloseTo(1, 1);
});

test("live, the pieces of a cut amp sound as they bounce, and sliding the mic only moves the cab", () => {
  const rigs = (mic: number) => segments({ stack: [amp([web("w")], mic)] }).flatMap((s) => (s.kind === "rig" ? [s.settings] : []));
  const heads = rigs(3).map((settings) => { const h = new Head(SR); h.set({ t: "set", settings }); return h; });
  const len = 128 * 90, late = 128 * 30;                                       // late: once each head has faded in
  const mono = (pcm: Float32Array) => Float32Array.from({ length: len }, (_, i) => pcm[2 * i] ?? 0);
  const play = () => heads.reduce<Float32Array>((x, h) => {
    const out = new Float32Array(x.length);
    for (let at = 0; at < x.length; at += 128) h.play(x.subarray(at, at + 128), out.subarray(at, at + 128), undefined, 128);
    return out;
  }, mono(note));
  const bounce = (mic: number) => rms(mono(bounced(segments({ stack: [amp([web("w")], mic)] }))).subarray(late));
  expect(rms(play().subarray(late)) / bounce(3)).toBeCloseTo(1, 1);
  heads.forEach((h, i) => { const settings = rigs(9)[i]; if (settings) h.set({ t: "set", settings }); });
  play();
  expect(rms(play().subarray(late)) / bounce(9)).toBeCloseTo(1, 1);
});

test("a cut amp plays in the page, all of it or none; a desktop plugin's track keeps it whole", async () => {
  const device = amp([web("w"), web("off", false)]), t = { stack: [device] };
  expect(frontRig(t)).toBeNull();
  expect(pageStack(t).filter((s) => s.on).map((s) => s.kind)).toEqual(["rig", "web", "rig"]);
  const whole = frontRig({ ...t, plugin: { path: "/x.clap", index: 0, name: "x", values: [] } });
  expect([!!whole, whole?.piece]).toEqual([true, undefined]);
  expect(webPlugins(t).map((p) => p.name)).toEqual(["w", "off"]);
  expect(turnWeb(t, "w", (p) => withValue(p, 7, 0.5))).toMatchObject({ id: "m", inside: [{ id: "w", plugin: { values: [{ id: 7, v: 0.5 }] } }, { id: "off" }] });

  let joined: unknown[] = [], amps = 0;
  const late: (() => void)[] = [];
  const pump = new StackPump({
    web: { start: async () => ({ params: [], editor: false }), stop: () => {}, param: () => {}, node: () => "plugin", open: async () => false, trust: () => {} },
    amp: () => { const node = `amp${++amps}`; return new Promise((go) => { late.push(() => go({ node, turn: () => {}, stop: () => {} })); }); },
    chain: (track, nodes) => { if (track === T) joined = nodes; }, onChanges: () => {},
  });
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  pump.sync(apply(demoProject(), { t: "device", track: T, device }));
  late[0]?.();
  await settle();
  expect(joined).toEqual([]);                                                  // a preamp with no power tubes yet isn't heard
  late[1]?.();
  await settle();
  expect(joined).toEqual(["amp1", "plugin", "amp2"]);
});
