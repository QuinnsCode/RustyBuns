// The sidechain on what the engine doesn't play (#6158): a recorded bass clip, or a plugin track's sound, ducked
// under the FM kick dips on every kick, in the bounce and through the audio thread alike. And driven by them (#6215).
import { expect, test } from "bun:test";
import { SR, processor, run, useWorklet } from "./worklet-kit.ts";
import { TsEngine } from "../src/engine/engine.ts";
import { bounceFrames, renderProject } from "../src/engine/offline.ts";
import { P } from "../src/engine/params.ts";
import { apply, loopBeats, type Project } from "../src/project.ts";
import { demoProject } from "../src/presets.ts";
import { TAKE_RATE, clipsOf, deckClips } from "../src/take.ts";
import { loadMsg } from "../src/ui/load.ts";
import { SOUND_FRAMES } from "../src/clock.ts";

useWorklet();

const BASS = 5, ID = "bassline";
/** The demo groove (the kick on every beat) with the bass track's own notes gone: what's left of it is what's added. */
function groove(depth: number, clip: boolean, plugin = false): Project {
  const p0 = { ...demoProject(), space: 0, swing: 0 };
  const p = plugin ? apply(p0, { t: "plugin", track: BASS, plugin: { path: "/plugins/Steady.clap", index: 0, name: "Steady", values: [] } }) : p0;
  const frames = Math.round((loopBeats(p) * 60 / p.bpm) * TAKE_RATE);
  return { ...p, tracks: p.tracks.map((t, i) => i !== BASS ? t : {
    ...t, notes: plugin ? t.notes : [], ...(clip ? { take: { id: ID, beat: 0, frames } } : {}),
    params: t.params.map((v, j) => (j === P.DUCK_FROM ? 1 : j === P.DUCK ? depth : j === P.GAIN ? 0.8 : v)),
  }) };
}
/** A held bass note, recorded: 0.3 at 55 Hz the whole loop long. */
const held = (rate: number, n: number) => Float32Array.from({ length: n }, (_, i) => 0.3 * Math.sin((2 * Math.PI * 55 * i) / rate));
const sound = (p: Project) => held(TAKE_RATE, Math.round((loopBeats(p) * 60 / p.bpm) * TAKE_RATE));
const left = (x: Float32Array) => x.filter((_, i) => i % 2 === 0);
const seconds = (p: Project) => (loopBeats(p) * 60) / p.bpm;

/** The bass alone, left side: the groove with it, less the groove without (everything after the engine adds). */
const ways: [string, (depth: number) => Promise<Float32Array>][] = [
  ["a recorded clip, bounced", async (depth) => {
    const bounce = (clip: boolean) => { const p = groove(depth, clip); return left(renderProject(new TsEngine(SR), p, SR, seconds(p), 1, () => sound(p))); };
    const a = bounce(true), b = bounce(false);
    return a.map((v, i) => v - b[i]);
  }],
  ["a recorded clip, played", async (depth) => {
    const play = async (clip: boolean) => {
      const p = groove(depth, clip), { p: proc, say } = processor();
      say(loadMsg(p));
      say({ t: "master", gain: 1 });
      say({ t: "take", track: BASS, clips: deckClips(clipsOf(p.tracks[BASS]), () => sound(p)) });
      say({ t: "play", countIn: 0 });
      return run(proc, seconds(p));
    };
    const a = await play(true), b = await play(false);
    return a.map((v, i) => v - b[i]);
  }],
  ["a plugin track, bounced", async (depth) => {
    const p = groove(depth, false, true), secs = seconds(p), n = bounceFrames(p, SR, secs);
    const mono = held(SR, n), pcm = new Float32Array(n * 2);
    for (let f = 0; f < n; f++) { pcm[2 * f] = mono[f]; pcm[2 * f + 1] = mono[f]; }
    const bounce = (heard: boolean) => left(renderProject(new TsEngine(SR), p, SR, secs, 1, undefined, (t) => (heard && t === BASS ? pcm : undefined)));
    const a = bounce(true), b = bounce(false);
    return a.map((v, i) => v - b[i]);
  }],
];

const beat = (60 / demoProject().bpm) * SR;
const rms = (a: Float32Array, from: number, len: number) => Math.sqrt(a.subarray(from, from + len).reduce((s, x) => s + x * x, 0) / len);
/** On each kick (the 30 ms after it) against 30 ms three quarters of a beat on. */
const pump = (a: Float32Array) => [1, 2, 3, 4, 5, 6, 7].map((b) => rms(a, Math.round(b * beat), SR * 0.03) / rms(a, Math.round((b + 0.75) * beat), SR * 0.03));

test.each(ways)("%s, ducked under the kick, dips on every kick and comes back between them", async (_, bass) => {
  const none = pump(await bass(0)), full = pump(await bass(1)), half = pump(await bass(0.5));
  console.log(`  on a kick against between: none ${none.map((x) => x.toFixed(2))}, full ${full.map((x) => x.toFixed(2))}, half ${half.map((x) => x.toFixed(2))}`);
  for (const r of none) expect(r).toBeGreaterThan(0.9);
  for (const r of full) expect(r).toBeLessThan(0.3);
  for (const r of half) { expect(r).toBeGreaterThan(0.4); expect(r).toBeLessThan(0.85); }
}, 60_000);

// The other way round (#6215): the kick is a sound the engine doesn't play, and it pumps what ducks under it.
const KICK = 0, HIT = "kick";
type From = "clip" | "plugin" | "player";
type Under = "engine" | "clip";
/** A recorded kick: a thump on every beat. */
function thumps(rate: number, n: number): Float32Array {
  const spb = (60 / demoProject().bpm) * rate;
  return Float32Array.from({ length: n }, (_, i) => { const t = (i % spb) / rate; return 0.5 * Math.exp(-t / 0.06) * Math.cos(2 * Math.PI * 80 * t); });
}
const kick = (p: Project) => thumps(TAKE_RATE, Math.round(seconds(p) * TAKE_RATE));
const takes = (p: Project) => (id: string) => (id === HIT ? kick(p) : sound(p));
/** The kick's track with no notes, the bass ducked under it and held the loop long (its FM voice, or a clip), nothing else playing. */
function driven(depth: number, under: Under, bass: boolean, from: From): Project {
  const p0 = { ...demoProject(), space: 0, swing: 0 };
  const p = from === "plugin" ? apply(p0, { t: "plugin", track: KICK, plugin: { path: "/plugins/Kick.clap", index: 0, name: "Kick", values: [] } }) : p0;
  const frames = Math.round(seconds(p) * TAKE_RATE), held = [{ s: 0, l: loopBeats(p), m: 33, v: 1 }];
  const sustains = [0, 1, 2, 3].map((n) => P.sustain(n));
  return { ...p, tracks: p.tracks.map((t, i) => {
    const bare = { ...t, notes: [], auto: [] };
    if (i === KICK) return { ...bare, ...(from === "clip" ? { take: { id: HIT, beat: 0, frames } } : {}), params: t.params.map((v, j) => (j === P.GAIN ? 0.8 : v)) };
    if (i !== BASS) return bare;
    return {
      ...bare, notes: bass && under === "engine" ? held : [], ...(bass && under === "clip" ? { take: { id: ID, beat: 0, frames } } : {}),
      params: t.params.map((v, j) => (j === P.DUCK_FROM ? 1 : j === P.DUCK ? depth : j === P.GAIN ? 0.8 : sustains.includes(j) ? 1 : v)),
    };
  }) };
}

const bounced = (from: "clip" | "plugin", under: Under) => async (depth: number) => {
  const bounce = (bass: boolean) => {
    const p = driven(depth, under, bass, from), secs = seconds(p), n = bounceFrames(p, SR, secs);
    const mono = thumps(SR, n), pcm = new Float32Array(n * 2);
    for (let f = 0; f < n; f++) { pcm[2 * f] = mono[f]; pcm[2 * f + 1] = mono[f]; }
    return left(renderProject(new TsEngine(SR), p, SR, secs, 1, takes(p), (t) => (from === "plugin" && t === KICK ? pcm : undefined)));
  };
  const a = bounce(true), b = bounce(false);
  return a.map((v, i) => v - b[i]);
};
/** Through the audio thread, the first `PLAYED` beats: the kick a clip on its track, or a player's line into it. */
const PLAYED = 3;
const live = (from: "clip" | "player") => async (depth: number) => {
  const play = async (bass: boolean) => {
    const p = driven(depth, "engine", bass, from), { p: proc, say } = processor();
    say(loadMsg(p));
    say({ t: "master", gain: 1 });
    if (from === "clip") say({ t: "take", track: KICK, clips: deckClips(clipsOf(p.tracks[KICK]), takes(p)) });
    else {
      const pcm = kick(p);
      // 2.4 s of slices, all in before the transport reaches them
      for (let at = 0; at < 24 * SOUND_FRAMES; at += SOUND_FRAMES) say({ t: "sound", peer: 2, track: KICK, at: (at / TAKE_RATE) * (p.bpm / 60), pcm: pcm.slice(at, at + SOUND_FRAMES) });
    }
    say({ t: "play", countIn: 0 });
    return run(proc, ((PLAYED + 1) * 60) / p.bpm);
  };
  const a = await play(true), b = await play(false);
  return a.map((v, i) => v - b[i]);
};

const drivers: [string, number, (depth: number) => Promise<Float32Array>][] = [
  ["a recorded kick clip over the FM bass, bounced", 7, bounced("clip", "engine")],
  ["a recorded kick clip over the FM bass, played", PLAYED, live("clip")],
  ["a plugin kick over the FM bass, bounced", 7, bounced("plugin", "engine")],
  ["a player's kick over the FM bass, played", PLAYED, live("player")],
  ["a recorded kick clip over a bass clip, bounced", 7, bounced("clip", "clip")],
];

test.each(drivers)("%s: the bass dips on every kick", async (_, beats, bass) => {
  // against the same bass with no sidechain
  const dry = pump(await bass(0)).slice(0, beats);
  const dip = async (depth: number) => pump(await bass(depth)).slice(0, beats).map((r, i) => r / dry[i]);
  const full = await dip(1), half = await dip(0.5);
  console.log(`  on a kick against between, to the dry bass: full ${full.map((x) => x.toFixed(2))}, half ${half.map((x) => x.toFixed(2))}`);
  for (const r of full) expect(r).toBeLessThan(0.3);
  for (const r of half) { expect(r).toBeGreaterThan(0.35); expect(r).toBeLessThan(0.85); }
}, 60_000);
