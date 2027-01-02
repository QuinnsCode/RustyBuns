// Render the current project without the audio thread: bounce and bench.
import { sendTrackEq, type FmEngine, type Tap } from "./engine.ts";
import { renderPattern } from "./sequencer.ts";
import { Space } from "./space.ts";
import { Squash } from "./squash.ts";
import { Warmth } from "./warmth.ts";
import { TsEq, flatEq, withEqLane, type EqStage } from "./eq.ts";
import { LinearEq, linearLatency } from "./linear.ts";
import { P, TRACKS } from "./params.ts";
import { PluginRoute } from "./plugin-route.ts";
import type { PluginEvent } from "../plugin-track.ts";
import { audible, loopBeats, mixed, voiceless, type Project } from "../project.ts";
import { TakeDeck, clipsOf, deckClips } from "../take.ts";
import { AmpInserts, type Sides } from "../amp/insert.ts";
import type { AmpSettings } from "../amp/messages.ts";
import { faderGain, RigReturn, shapeStage, UNITY } from "../mixer.ts";
import { frontRig, pageStack } from "../amp/stack-rig.ts";
import { InsertReturns, sides } from "./insert-return.ts";
import { Ducks } from "./duck.ts";
import { TakeStrip } from "./take-strip.ts";

/**
 * The part of a bounce's stacks after an amp at the front (src/stack.ts), in two passes. `tap`: each such track is tapped out of
 * the mix (its synth and takes, through that amp) and its sound kept here, interleaved stereo, `bounceFrames` long (filled in by
 * renderProject), for the devices to play offline. `back`: what they played (interleaved stereo, as long), mixed in down the track's PAN and SEND; a
 * track with none stays in the engine's sum, dry.
 */
export interface BounceInserts { tap?: Map<number, Float32Array>; back?: (track: number) => Float32Array | undefined }

/** The tracks a bounce taps for the rest of their stack (a plugin track's stack plays its own sound, src/ui/plugins.ts). */
export const insertedTracks = (p: Project) => p.tracks.flatMap((t, i) => (!t.plugin && i < TRACKS && pageStack(t).some((d) => d.on) ? [i] : []));

/** Frames a bounce of `seconds` renders: linear phase holds the mix back, so that much more, dropped off the front. */
export const bounceFrames = (p: Project, sampleRate: number, seconds: number) => Math.round(seconds * sampleRate) + (p.eqLinear ? linearLatency(sampleRate) : 0);

/** An engine that plays nothing: the sequencer runs over it to find what it would play. */
const NOTHING: FmEngine = {
  setParam() {}, setMute() {}, setMaster() {}, setTempo() {}, setBeat() {}, setBend() {}, noteOn() {}, noteOff() {}, allOff() {}, panic() {},
  click() {}, setTrackBand() {}, setTap() {}, render() {}, meter() {},
};

/**
 * What each heard plugin track plays over `frames` of the project, each note `at` its frame: the host renders the
 * track from this (src/ui/plugins.ts, `bouncePlugins`), as there is no plugin in the page to play it.
 */
export function pluginScore(p: Project, sampleRate: number, frames: number): Map<number, PluginEvent[]> {
  const hears = audible(p), route = new PluginRoute(sampleRate);
  p.tracks.forEach((t, ti) => { if (t.plugin && hears[ti]) route.set(ti, true); });
  const score = new Map<number, PluginEvent[]>();
  if (!route.any) return score;
  renderPattern(route.wrap(NOTHING), sampleRate, frames / sampleRate, (seq) => {
    p.tracks.forEach((t, ti) => { seq.setNotes(ti, t.notes); seq.setAuto(ti, t.auto ?? []); });
    seq.bpm = p.bpm; seq.setSwing(p.swing); seq.setLoopBeats(loopBeats(p)); seq.setAudible(hears); seq.setVoiceless(voiceless(p));
  });
  p.tracks.forEach((_, ti) => { if (route.has(ti)) score.set(ti, route.score(ti)); });
  return score;
}

/**
 * The project as it plays, offline. `takes` gives a take's sound by id (the page keeps it): each track's clips
 * is mixed in after the engine and before the master EQ (through its Amp insert when it has one, with the track's
 * synth tapped out of the engine after its Shape), as the audio thread does, so the bounce sounds like playback.
 * `plugins` gives a plugin track's sound as the host rendered it (interleaved stereo, `bounceFrames` long): it goes
 * down the track's strip (PAN, Shape, fader, SEND) into the mix where the takes do. Without it the track is silent.
 * `aux2`: the gear cabled into the desk's aux 2 return (the sesh's gear room patch); the tracks' sends to it come
 * back on the return's fader, through its Shape; the Space return's Shape plays on Space's wet signal, before its limiter. The players'
 * channels are live sound, so a bounce has none of them.
 */
export function renderProject(engine: FmEngine, p: Project, sampleRate: number, seconds: number, masterGain: number, takes?: (id: string) => Float32Array | undefined, plugins?: (track: number) => Float32Array | undefined, aux2?: AmpSettings | null, fx?: BounceInserts): Float32Array {
  const frames = Math.round(seconds * sampleRate);
  const eq: EqStage = p.eqLinear ? new LinearEq(sampleRate) : new TsEq(sampleRate);
  // linear phase holds the mix back: render that much more and drop it off the front, so beat one is at 0
  const late = eq.latency ?? 0;
  const send = new Float32Array((frames + late) * 2);
  let played = p.eq;
  eq.set(played);
  eq.reset();
  const deck = new TakeDeck(p.tracks.length, sampleRate);
  p.tracks.forEach((t, ti) => deck.set(ti, deckClips(clipsOf(t), (id) => takes?.(id))));
  const amps = new AmpInserts(p.tracks.length, sampleRate);
  // the tracks through a web effect: tapped out for it, or its return mixed in where the tap was
  const fxTap = fx?.tap, rets = new Map<number, [Float32Array, Float32Array]>();
  for (const t of insertedTracks(p)) {
    if (fxTap) fxTap.set(t, new Float32Array(2 * (frames + late)));
    else { const b = fx?.back?.(t); if (b) rets.set(t, sides(b)); }
  }
  // a track whose stack already came back needs no amp of its own again
  p.tracks.forEach((t, ti) => { if (!rets.has(ti)) amps.set(ti, frontRig(t)); });
  const blocks = new Map([...(fxTap?.keys() ?? []), ...rets.keys()].map((t): [number, Sides] => [t, [new Float32Array(128), new Float32Array(128)]]));
  const tapped = (t: number) => amps.has(t) || fxTap?.has(t) || rets.has(t);
  // the sidechain on what the engine doesn't play (clips, plugins): the track each ducks under is tapped, a copy
  const ducks = new Ducks(sampleRate);
  ducks.set((t, i) => p.tracks[t]?.params[i] ?? 0);
  const tapOf = (t: number): Tap => tapped(t) || (ducks.source(t) ? "listen" : false);
  const tapping = amps.any || !!fxTap?.size || rets.size > 0 || ducks.any, returns = new InsertReturns();
  const hears = audible(p), beats = loopBeats(p);
  /** Where a track's sound goes this block when the rest of its stack plays it (src/amp/insert.ts `to`). */
  const leaving = (t: number, n: number) => { const b = blocks.get(t); if (!b || b[0].length >= n) return b; const more: Sides = [new Float32Array(n), new Float32Array(n)]; blocks.set(t, more); return more; };
  const ret = p.desk?.aux2 ?? { fader: UNITY, mute: false };
  const rig = aux2 && !ret.mute && p.tracks.some((t) => t.params[P.SEND2] > 0) ? new RigReturn(sampleRate, aux2) : null;
  const send2 = rig ? new Float32Array((frames + late) * 2) : undefined;
  const bus = new Float32Array(128), wet = new Float32Array(256), back = faderGain(ret.fader);
  // each return's own Shape, as the desk plays it live: aux 2's on what its gear hands back, Space's on its wet signal before its limiter
  const retEq = rig && ret.eq ? shapeStage(null, ret.eq, sampleRate) : null;
  const spaceEq = p.desk?.space?.eq ? shapeStage(null, p.desk.space.eq, sampleRate) : null;
  // a plugin track's notes are the plugin's, not its FM voice's, whether or not its sound came
  const route = new PluginRoute(sampleRate);
  p.tracks.forEach((t, ti) => {
    if (!t.plugin) return;
    route.shape(ti, t.eq ?? flatEq());
    route.set(ti, true);
    const pcm = hears[ti] ? plugins?.(ti) : undefined;
    if (pcm) route.push(ti, pcm, true);
  });
  // where each param is as the groove plays: a lane on a plugin track's Level, Pan or Send moves its strip
  const now = p.tracks.map((t) => [...t.params]);
  const param = (t: number, i: number) => now[t]?.[i] ?? 0;
  const duck = (t: number) => ducks.gain(t);
  const strip = { gain: (t: number) => (hears[t] ? param(t, P.GAIN) * masterGain : 0), pan: (t: number) => param(t, P.PAN), send: (t: number) => param(t, P.SEND), duck };
  const takeStrip = new TakeStrip(sampleRate, { fader: (t) => param(t, P.GAIN), gain: () => masterGain, pan: strip.pan, send: strip.send });
  takeStrip.set(mixed(p));
  p.tracks.forEach((t, ti) => takeStrip.shape(ti, t.eq ?? flatEq()));
  let at = 0, keys: Float32Array | undefined;
  const pos = () => (at / sampleRate) * (p.bpm / 60);
  // what the engine doesn't play of a track something ducks under, before the engine renders the block
  const hear = (n: number) => (keys = ducks.hear(n, (t, mono) => {
    if (!hears[t]) return;
    deck.one(t, mono, n, pos(), p.bpm, beats, takeStrip.has(t) ? param(t, P.GAIN) : 1);
    route.peek(t, mono, n, param(t, P.GAIN));
  }));
  const all = renderPattern(route.any || ducks.any || takeStrip.any ? route.wrap(engine, (t, i, v) => { const row = now[t]; if (row) row[i] = v; }) : engine, sampleRate, (frames + late) / sampleRate, (seq) => {
    p.tracks.forEach((t, ti) => { t.params.forEach((v, i) => engine.setParam(ti, i, v)); seq.setNotes(ti, t.notes); seq.setAuto(ti, t.auto ?? []); engine.setTap(ti, tapOf(ti)); });
    // each track's Shape plays from the first sample, not fading in
    if (p.tracks.some((t) => t.eq)) { p.tracks.forEach((t, ti) => { if (t.eq) sendTrackEq(engine, ti, t.eq, []); }); engine.panic(); }
    seq.bpm = p.bpm; seq.setSwing(p.swing); seq.setLoopBeats(loopBeats(p)); seq.setAudible(audible(p)); seq.setVoiceless(voiceless(p));
    engine.setMaster(masterGain);
    seq.setEqAuto(p.eqAuto ?? []);
    seq.onEq = (i, v) => { const d = withEqLane(played, i, v); if (d !== played) { played = d; eq.set(d); } };
  }, send, (block, n, taps, wide) => {
    if (ducks.any && taps) { ducks.set(param); ducks.run(taps, n, keys); }
    if (deck.any || tapping) amps.mix(deck, block, n, pos(),p.bpm, beats, (t) => hears[t], masterGain, true, undefined, taps, undefined, duck, (t) => leaving(t, n), wide, takeStrip, send.subarray(at * 2, (at + n) * 2));
    if (rig && send2) {
      for (let f = 0; f < n; f++) bus[f] = (send2[(at + f) * 2] + send2[(at + f) * 2 + 1]) * 0.5;
      rig.process(bus, wet, n);
      retEq?.process(wet, n);
      for (let f = 0; f < n * 2; f++) block[f] += wet[f] * back;
    }
    if (route.any) route.mix(block, n, strip, send.subarray(at * 2, (at + n) * 2));
    fxTap?.forEach((pcm, t) => { const b = leaving(t, n); if (b) for (let f = 0; f < n && 2 * (at + f) < pcm.length; f++) { pcm[2 * (at + f)] = b[0][f]; pcm[2 * (at + f) + 1] = b[1][f]; } });
    rets.forEach(([l, r], t) => returns.mix(t, l, r, at, block, n, { gain: () => masterGain, pan: (tr) => param(tr, P.PAN), send: (tr) => param(tr, P.SEND) }, send.subarray(at * 2, (at + n) * 2)));
    at += n;
    eq.process(block, n);
  }, tapping, send2, hear);
  // the send skips the EQ, so it is already on time: the trimmed mix lines up with its start
  const out = all.slice(late * 2, (late + frames) * 2), sent = send.subarray(0, frames * 2);
  const warmth = new Warmth(sampleRate);
  warmth.setAmount(p.warmth ?? 0);
  warmth.process(out, sent, out.length >> 1);
  const squash = new Squash(sampleRate);
  squash.setAmount(p.squash);
  squash.process(out, out.length >> 1);
  const space = new Space(sampleRate);
  space.setTempo(p.bpm);
  space.setAmount(p.space);
  space.process(out, sent, out.length >> 1, spaceEq);
  return out;
}

/** Seconds for n loops, plus a tail for releases. */
export const loopSeconds = (p: Project, loops: number) => (loopBeats(p) * loops * 60) / p.bpm + 1.5;
