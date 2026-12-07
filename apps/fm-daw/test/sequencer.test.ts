import { test, expect } from "bun:test";
import { Sequencer, swingWarp } from "../src/engine/sequencer.ts";
import { LANE_BEND, LANE_STUTTER } from "../src/engine/params.ts";
import { punchLane, Take, type Lane } from "../src/project.ts";
import { quantize } from "../src/quantize.ts";
import type { FmEngine } from "../src/engine/engine.ts";

function spy() {
  const log: string[] = [];
  const e: FmEngine = {
    setParam() {}, setMute() {}, setMaster() {}, setTempo() {}, setBeat() {}, allOff() {}, panic() {}, setTrackBand() {}, setTap() {}, render() {}, meter() {},
    setBend: (t, s) => log.push(`bend ${t} ${s}`),
    noteOn: (t, id, m) => log.push(`on ${t} ${m}`),
    noteOff: (t) => log.push(`off ${t}`),
    click: (a) => log.push(a ? "CLICK" : "click"),
  };
  return { e, log };
}

const run = (s: Sequencer, seconds: number) => { const out = new Float32Array(256); for (let f = 0; f < seconds * s.sr; f += 128) s.process(out, 128); };

test("swing leaves downbeats alone and delays the off-16th", () => {
  expect(swingWarp(0, 0.3)).toBe(0);
  expect(swingWarp(0.5, 0.3)).toBe(0.5);
  expect(swingWarp(0.25, 0.3)).toBeCloseTo(0.325);
  expect(swingWarp(0.75, 0)).toBe(0.75);
});

test("loops: a note at beat 0 of a 1-beat loop fires once per beat", () => {
  const { e, log } = spy();
  const s = new Sequencer(e, 1000);
  s.bpm = 60; s.setLoopBeats(1);
  s.setNotes(0, [{ s: 0, l: 0.5, m: 60, v: 1 }]);
  s.play();
  run(s, 3.05);
  expect(log.filter((x) => x.startsWith("on")).length).toBe(4);
  expect(log.filter((x) => x.startsWith("off")).length).toBe(3);
});

test("count-in clicks four times, then the pattern starts", () => {
  const { e, log } = spy();
  const s = new Sequencer(e, 1000);
  s.bpm = 60; s.setLoopBeats(4);
  s.setNotes(0, [{ s: 0, l: 0.5, m: 60, v: 1 }]);
  s.play(4);
  run(s, 3.9);
  expect(log.filter((x) => x.startsWith("on")).length).toBe(0);
  expect(log.filter((x) => x.toLowerCase() === "click").length).toBe(4);
  run(s, 0.2);
  expect(log.filter((x) => x.startsWith("on")).length).toBe(1);
});

test("recording places a held key at the loop position, minus latency", () => {
  const { e } = spy();
  const s = new Sequencer(e, 1000);
  s.bpm = 120; s.setLoopBeats(4); s.recording = true; s.latency = 0.05;
  const got: { s: number; l: number }[] = [];
  s.onRecord = (r) => got.push(r.note);
  s.play();
  run(s, 0.5);         // beat 1
  s.liveOn(5, 60, 0.8);
  run(s, 0.25);        // half a beat
  s.liveOff(5, 60);
  expect(got.length).toBe(1);
  expect(got[0].s).toBeCloseTo(1 - 0.1, 1);
  expect(got[0].l).toBeCloseTo(0.5, 1);
});

test("No instrument: a track's notes and keys reach no voice, yet still record; the other tracks play on", () => {
  const { e, log } = spy();
  const s = new Sequencer(e, 1000);
  s.bpm = 60; s.setLoopBeats(1); s.recording = true;
  s.setNotes(0, [{ s: 0, l: 0.5, m: 60, v: 1 }]);
  s.setNotes(1, [{ s: 0, l: 0.5, m: 48, v: 1 }]);
  s.setVoiceless([true]);
  const got: number[] = [];
  s.onRecord = (r) => got.push(r.note.m);
  s.play();
  s.liveOn(0, 72, 0.8);
  run(s, 0.3);
  s.liveOff(0, 72);
  run(s, 1);
  expect(log.filter((x) => x.startsWith("on 0"))).toEqual([]);
  expect(log.filter((x) => x.startsWith("on 1")).length).toBe(2);
  expect(got).toEqual([72]);
  s.setVoiceless([false]);
  run(s, 1);
  expect(log.filter((x) => x.startsWith("on 0")).length).toBe(1);
});

test("stop releases every sequenced note", () => {
  const { e, log } = spy();
  const s = new Sequencer(e, 1000);
  s.bpm = 60; s.setLoopBeats(4);
  s.setNotes(0, [{ s: 0, l: 3, m: 60, v: 1 }]);
  s.play(); run(s, 0.5); s.stop();
  expect(log.filter((x) => x.startsWith("off")).length).toBe(1);
});

test("quantize: full strength snaps, half strength keeps feel, wraps at the loop end", () => {
  const n = [{ s: 0.3, l: 0.25, m: 60, v: 1 }, { s: 3.95, l: 0.25, m: 62, v: 1 }];
  expect(quantize(n, 0.25, 1, 4).map((x) => x.s)).toEqual([0, 0.25]);
  const half = quantize(n, 0.25, 0.5, 4).map((x) => x.s);
  expect(half[0]).toBeCloseTo(0.275);
  expect(half[1]).toBeCloseTo(3.975);
  expect(quantize([{ s: 0.01, l: 1, m: 60, v: 0.5 }, { s: 0, l: 1, m: 60, v: 0.9 }], 0.25, 1, 4)).toEqual([{ s: 0, l: 1, m: 60, v: 0.9 }]);
});

test("beat repeat loops the slice it was pressed in until released, and the song runs on underneath", () => {
  const { e, log } = spy();
  const s = new Sequencer(e, 1000);
  s.bpm = 60; s.setLoopBeats(4);
  s.setNotes(0, [{ s: 0, l: 0.1, m: 60, v: 1 }, { s: 1, l: 0.1, m: 62, v: 1 }, { s: 3, l: 0.1, m: 64, v: 1 }]);
  s.play(); run(s, 0.2);
  s.setRepeat(0.5); // beat 0..0.5 repeats: the beat-0 note again every half second, never beat 1's
  run(s, 2);
  expect(log.filter((x) => x === "on 0 60").length).toBe(5);
  expect(log).not.toContain("on 0 62");
  s.setRepeat(0); run(s, 1); // let go near beat 2.2: beat 3 comes next, where it would have been
  expect(log).toContain("on 0 64");
  expect(log).not.toContain("on 0 62");
});

test("a take's stutter and bend, recorded as automation, play back the way they were played", () => {
  // eighths up a scale, so every note says where the transport was
  const notes = Array.from({ length: 8 }, (_, k) => ({ s: k / 2, l: 0.1, m: 60 + k, v: 1 }));
  const blocks = (s: Sequencer, n: number) => { const out = new Float32Array(256); for (let k = 0; k < n; k++) s.process(out, 128); };
  const setup = (e: ReturnType<typeof spy>["e"], lanes: Lane[]) => {
    const s = new Sequencer(e, 1000);
    s.bpm = 60; s.setLoopBeats(4); s.metronome = true; // the clicks mark the beats in both logs
    s.setNotes(0, notes); s.setAuto(0, lanes);
    return s;
  };

  // live: the worklet hears each move, the sequencer reports it while recording
  const live = spy(), take = new Take();
  const s = setup(live.e, []);
  s.onMove = (m) => expect(take.add(m)).toBe(true);
  s.recording = true; s.play();
  const stutter = (beats: number, was: number) => { s.move(0, LANE_STUTTER, beats, was); s.setRepeat(beats); };
  const bend = (semis: number, was: number) => { s.move(0, LANE_BEND, semis, was); live.e.setBend(0, semis); };
  blocks(s, 5); stutter(0.5, 0);
  blocks(s, 10); stutter(0, 0.5);
  blocks(s, 3); bend(3, 0); blocks(s, 2); bend(7, 3); blocks(s, 2); bend(0, 7);
  blocks(s, 31 - 22);
  const lanes = take.flush().reduce<Lane[]>((ls, t) => punchLane(ls, t.i, t.pts), []);
  expect(lanes.map((l) => l.i).sort()).toEqual([LANE_BEND, LANE_STUTTER]);

  // played back from the lanes alone
  const back = spy();
  const p = setup(back.e, lanes);
  p.play(); blocks(p, 31);
  expect(back.log).toEqual(["bend 0 0", ...live.log]); // the bend lane says where it starts
  expect(live.log.filter((x) => x === "on 0 61").length).toBeGreaterThan(1); // it did stutter
  expect(live.log).toContain("bend 0 7");
});

test("a stutter on one track, held or recorded on its lane, leaves the other tracks on their own beats", () => {
  const notes = [{ s: 0, l: 0.1, m: 60, v: 1 }, { s: 1, l: 0.1, m: 62, v: 1 }, { s: 2, l: 0.1, m: 64, v: 1 }];
  const setup = (lanes: Lane[]) => {
    const { e, log } = spy();
    const s = new Sequencer(e, 1000);
    s.bpm = 60; s.setLoopBeats(4);
    s.setNotes(0, notes); s.setNotes(1, notes); s.setAuto(1, lanes);
    s.play();
    return { s, log };
  };
  // held: track 1 loops beat 0..0.5 while track 0 plays on
  const held = setup([]);
  run(held.s, 0.2); held.s.setRepeat(0.5, 1); run(held.s, 2.5);
  expect(held.log).toContain("on 0 62");
  expect(held.log).toContain("on 0 64");
  expect(held.log).not.toContain("on 1 62");
  expect(held.log.filter((x) => x === "on 1 60").length).toBeGreaterThan(3);
  expect(held.log.filter((x) => x === "on 0 60").length).toBe(1);
  // recorded: the same, from track 1's stutter lane alone
  const lane = setup([{ i: LANE_STUTTER, pts: [[0, 0.5], [3, 0.5]] }]);
  run(lane.s, 2.7);
  expect(lane.log).toContain("on 0 62");
  expect(lane.log).not.toContain("on 1 62");
  expect(lane.log.filter((x) => x === "on 0 60").length).toBe(1);
});
