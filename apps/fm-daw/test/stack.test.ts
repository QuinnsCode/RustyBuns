// A track's stack (src/stack.ts): amps and web plugins in any order and any number, an old project's amp and effect
// read into one, what the audio thread plays and what the page plays, and the same order in a bounce.
import { expect, setDefaultTimeout, test } from "bun:test";
import { SR, processor, useWorklet, BLOCK } from "./worklet-kit.ts";
import { TrackAmp } from "../src/amp/track-amp.ts";
import { TsEngine } from "../src/engine/engine.ts";
import { bounceFrames, renderProject } from "../src/engine/offline.ts";
import { P, TRACKS } from "../src/engine/params.ts";
import { opNeeds } from "../src/grants.ts";
import { withValue, type TrackPlugin } from "../src/plugin-track.ts";
import { demoProject } from "../src/presets.ts";
import { apply, decodeOp, sanitize, type Op, type Project } from "../src/project.ts";
import type { StackDevice } from "../src/stack.ts";
import { frontRig, pageStack } from "../src/amp/stack-rig.ts";
import { loadMsg } from "../src/ui/load.ts";
import { bounceInserts } from "../src/ui/plugins.ts";
import { StackPump, type StackDeps } from "../src/ui/stack-pump.ts";
import type { WebStart } from "../src/ui/wam.ts";

setDefaultTimeout(30_000);
useWorklet();

const T = 3;
const fx = (name: string): TrackPlugin => ({ path: `https://plugins.example/${name}.js`, index: 0, name, web: true, values: [] });
const web = (id: string, on = true): StackDevice => ({ id, on, kind: "web", plugin: fx(id) });
const amp = (id: string, on = true, gain = 5): StackDevice => ({ id, on, kind: "amp", amp: TrackAmp({ amp: "clean", gain }) });
const stacked = (...ds: StackDevice[]): Project => ds.reduce<Project>((p, device) => apply(p, { t: "device", track: T, device }), demoProject());
const ids = (p: Project) => (p.tracks[T]!.stack ?? []).map((d) => d.id);

test("devices go on in order, with no limit, move, turn and come off, over the wire and through a save", () => {
  let p = stacked(...Array.from({ length: 200 }, (_, i) => (i % 2 ? amp(`d${i}`) : web(`d${i}`))));
  expect(ids(p)).toHaveLength(200);
  expect(sanitize(JSON.parse(JSON.stringify(p)))?.tracks[T]!.stack).toEqual(p.tracks[T]!.stack);

  p = stacked(web("a"), amp("b"), web("c"));
  const say = (op: unknown) => { const o = decodeOp(op); if (!o) throw new Error("refused"); expect(opNeeds(o)).toBe("mix"); p = apply(p, o); };
  say({ t: "device", track: T, device: web("c"), at: 0 });
  expect(ids(p)).toEqual(["c", "a", "b"]);
  say({ t: "device", track: T, device: amp("b", true, 9) });              // turned: it keeps its place
  expect(ids(p)).toEqual(["c", "a", "b"]);
  expect(p.tracks[T]!.stack?.[2]).toMatchObject({ amp: { gain: 9 } });
  for (const id of ["a", "b", "c"]) say({ t: "undevice", track: T, id });
  expect("stack" in p.tracks[T]!).toBe(false);
  expect(decodeOp({ t: "device", track: T, device: { id: "x", kind: "toaster" } })).toBeNull();
});

test("a project saved before stacks: its amp and its effect are the stack, and it sounds as it did", () => {
  const was = (extra: object) => sanitize({ ...demoProject(), tracks: demoProject().tracks.map((t, i) => (i === T ? { ...t, ...extra } : t)) })!.tracks[T]!;
  const both = was({ amp: { amp: "lead", gain: 3 }, insert: fx("echo") });
  expect(both.stack).toMatchObject([{ kind: "amp", on: true, amp: { amp: "lead", gain: 3 } }, { kind: "web", on: false, plugin: { name: "echo" } }]);   // the effect wasn't heard under an amp
  expect(was({ insert: fx("echo") }).stack).toMatchObject([{ kind: "web", on: true }]);
  expect("stack" in was({})).toBe(false);
});

test("an amp at the front is the audio thread's, the rest the page's; a page plugin's whole stack is the page's", () => {
  const split = (p: Project) => ({ front: !!frontRig(p.tracks[T]!), page: pageStack(p.tracks[T]!).map((d) => d.id) });
  expect(split(stacked(amp("a"), web("b"), amp("c")))).toEqual({ front: true, page: ["b", "c"] });
  expect(split(stacked(web("b"), amp("a")))).toEqual({ front: false, page: ["b", "a"] });
  expect(split(stacked(web("b", false), amp("a")))).toEqual({ front: true, page: ["b"] });
  expect(split(apply(stacked(amp("a"), web("b")), { t: "plugin", track: T, plugin: fx("synth") }))).toEqual({ front: false, page: ["a", "b"] });
  expect(split(apply(stacked(amp("a"), web("b")), { t: "plugin", track: T, plugin: { ...fx("synth"), web: undefined } }))).toEqual({ front: true, page: [] });
});

/** The page's pump with stand-in sound: what's joined on each track, and what every node was told. */
function page(start: (name: string) => WebStart | Promise<WebStart> = () => ({ params: [], editor: false })) {
  const chains = new Map<number, string[]>(), told: string[] = [], names = new Map<number, string>(), meters: ((load: number) => void)[] = [];
  let amps = 0;
  const deps: StackDeps = {
    web: {
      start: async (slot, plug) => { names.set(slot, plug.name); return start(plug.name); },
      stop: (slot) => { told.push(`stop ${names.get(slot)}`); }, param: (slot, id, v) => { told.push(`${names.get(slot)} ${id}=${v}`); },
      node: (slot) => names.get(slot), open: async () => false, trust: () => {},
    },
    amp: async (onMeter) => { const node = `amp${++amps}`; meters.push((load) => onMeter({ t: "meter", load, misses: 0 })); return { node, turn: (s) => { told.push(`${node} gain ${s.knobs.gain}${s.bypass ? " off" : ""}`); }, stop: () => { told.push(`stop ${node}`); } }; },
    chain: (t, nodes) => { chains.set(t, nodes.map(String)); },
    onChanges: () => {},
  };
  const pump = new StackPump(deps);
  let p: Project = demoProject();
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  return { pump, told, meters, chain: () => chains.get(T) ?? [], settle, async show(q: Project) { p = q; pump.sync(p); await settle(); }, async op(o: Op) { p = apply(p, o); pump.sync(p); await settle(); } };
}

test("the page joins what's on in the stack's order, and passes by what is off, loading or broken", async () => {
  const d = page((name) => (name === "bad" ? { error: "it wouldn't load" } : { params: [], editor: false }));
  await d.show(stacked(web("one"), web("bad"), amp("mid"), web("two")));
  expect(d.chain()).toEqual(["one", "amp1", "two"]);
  expect(d.pump.of(T, "bad")?.error).toBe("it wouldn't load");

  await d.op({ t: "device", track: T, device: web("two"), at: 0 });
  expect(d.chain()).toEqual(["two", "one", "amp1"]);
  await d.op({ t: "device", track: T, device: web("one", false) });
  expect(d.chain()).toEqual(["two", "amp1"]);
  await d.op({ t: "device", track: T, device: { id: "two", on: true, kind: "web", plugin: withValue(fx("two"), 7, 0.5) } });
  await d.op({ t: "device", track: T, device: amp("mid", false, 8) });
  expect(d.told).toEqual(["amp1 gain 5", "two 7=0.5", "amp1 gain 8 off"]);
  await d.op({ t: "undevice", track: T, id: "mid" });
  await d.op({ t: "undevice", track: T, id: "two" });
  expect(d.chain()).toEqual([]);
  expect(d.told.slice(3)).toEqual(["stop amp1", "stop two"]);
});

test("the machine meter adds up every amp and keeps counting past full", async () => {
  const d = page();
  await d.show(stacked(web("first"), ...Array.from({ length: 12 }, (_, i) => amp(`a${i}`))));
  expect(d.chain()).toHaveLength(13);
  for (const m of d.meters) m(0.1);
  expect(d.pump.meter().load).toBeCloseTo(1.2, 6);
  await d.op({ t: "undevice", track: T, id: "a0" });
  expect(d.pump.meter().load).toBeCloseTo(1.1, 6);
});

test("an amp that loads after it was taken off is stopped, not joined", async () => {
  const d = page();
  d.pump.sync(stacked(web("first"), amp("late")));
  d.pump.sync(stacked(web("first")));
  await d.settle();
  expect(d.chain()).toEqual(["first"]);
  expect(d.told).toEqual(["stop amp1"]);
});

test("the audio thread hands the page the track after its front amp, its take in it, and nothing of it is summed dry: new work at its fader, a song saved before the mixer fix as it was", () => {
  const { p, say } = processor();
  const pcm = Float32Array.from({ length: SR }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 220 * i) / SR));
  const play = (project: Project) => {
    say(loadMsg({ ...project, tracks: project.tracks.map((t) => ({ ...t, notes: [], auto: [] })) }));
    say({ t: "master", gain: 1 });
    say({ t: "take", track: T, clips: [{ pcm, beat: 0 }] });
    say({ t: "insert", track: T, on: true });
    say({ t: "play", countIn: 0 });
    let sent = 0, mix = 0;
    for (let b = 0; b < 100; b++) {
      const L = new Float32Array(BLOCK), out = Array.from({ length: 2 * TRACKS }, () => new Float32Array(BLOCK));
      p.process([[new Float32Array(BLOCK)], [], [], [], []], [[L, new Float32Array(BLOCK)], out]);
      if (b > 20) for (let f = 0; f < BLOCK; f++) { sent = Math.max(sent, Math.abs(out[2 * T]![f]!)); mix = Math.max(mix, Math.abs(L[f]!)); }
    }
    say({ t: "stop" });
    return { sent, mix };
  };
  // a saved song's track has no mark (#8627), and comes back through `sanitize` still without one
  const saved = (p: Project) => sanitize({ ...p, tracks: p.tracks.map(({ mixed: _, ...t }) => t) })!;
  const fader = demoProject().tracks[T]!.params[P.GAIN]!;
  expect(fader).toBeLessThan(0.9);
  for (const [as, level] of [[(p: Project) => p, 0.3 * fader], [saved, 0.3]] as const) {
    const dry = play(as(stacked(web("a")))), amped = play(as(stacked(amp("m", true, 10), web("a"))));
    expect(dry.sent).toBeCloseTo(level, 2);
    expect(dry.mix).toBeLessThan(0.001);
    expect(Math.abs(amped.sent - dry.sent)).toBeGreaterThan(0.02);        // through the amp first
    expect(amped.mix).toBeLessThan(0.001);
  }
});

test("a bounce plays the stack in order: an effect before an amp drives it, after it only turns it down", async () => {
  const secs = 1, bounce = async (...ds: StackDevice[]) => {
    const q = stacked(...ds);
    const p: Project = { ...q, space: 0, squash: 0, tracks: q.tracks.map((t, i) => ({ ...t, solo: i === T, mute: false, auto: [], ...(i === T ? { notes: [{ s: 0, l: 4, m: 45, v: 1 }], params: t.params.map((v, j) => (j === P.GAIN ? 0.8 : v)) } : {}) })) };
    const frames = bounceFrames(p, SR, secs), tap = new Map<number, Float32Array>();
    const quarter = { bounceEffect: async (_: unknown, pcm: Float32Array) => pcm.map((x) => x * 0.25) };
    const mix = (o: Parameters<typeof renderProject>[8]) => renderProject(new TsEngine(SR), p, SR, secs, 0.5, undefined, undefined, null, o);
    const ins = await bounceInserts(p, SR, frames, async () => { mix({ tap }); return tap; }, quarter);
    expect(ins.missed).toEqual([]);
    const out = mix({ back: (t) => ins.back.get(t) });
    return Math.sqrt(out.reduce((n, v) => n + v * v, 0) / out.length);
  };
  const lead: StackDevice = { id: "m", on: true, kind: "amp", amp: TrackAmp({ amp: "lead", gain: 10 }) };   // a head that distorts
  const alone = await bounce(lead), after = await bounce(lead, web("q")), before = await bounce(web("q"), lead), twice = await bounce(lead, web("q"), web("r"));
  expect(alone).toBeGreaterThan(0.01);
  expect(after / alone).toBeCloseTo(0.25, 1);
  expect(twice / alone).toBeCloseTo(0.0625, 1);
  expect(before / alone).toBeGreaterThan(0.3);                             // a hot amp squashes: a quarter in is more than a quarter out
});

test("live, a stack that changes nothing leaves a held synth note as loud as with no stack", () => {
  const BASS = 5, level = (on: boolean) => {
    const { p, say } = processor(), q = apply(demoProject(), { t: "device", track: BASS, device: web("a") });
    say(loadMsg({ ...q, space: 0, squash: 0, warmth: 0, tracks: q.tracks.map((t, i) => ({ ...t, solo: i === BASS, auto: [], notes: i === BASS ? [{ s: 0, l: 8, m: 45, v: 1 }] : [] })) }));
    say({ t: "master", gain: 0.5 });
    say({ t: "insert", track: BASS, on });
    say({ t: "play", countIn: 0 });
    let back = Array.from({ length: 2 * TRACKS }, () => new Float32Array(BLOCK)), sum = 0;
    for (let b = 0; b < 500; b++) {
      const L = new Float32Array(BLOCK), out = Array.from({ length: 2 * TRACKS }, () => new Float32Array(BLOCK));
      p.process([[new Float32Array(BLOCK)], [], [], [], back], [[L, new Float32Array(BLOCK)], out]);
      back = out;
      if (b >= 150) for (let i = 0; i < BLOCK; i++) sum += L[i]! ** 2;        // once the engine's master has faded up
    }
    return Math.sqrt(sum / (350 * BLOCK));
  };
  const dry = level(false);
  expect(dry).toBeGreaterThan(0.005);
  expect(level(true) / dry).toBeCloseTo(1, 1);
});
