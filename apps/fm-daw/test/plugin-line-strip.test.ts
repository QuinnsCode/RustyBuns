// A plugin's track as a friend without the plugin hears it (#8619): the player's audio thread sends its sound in slices,
// and the friend's plays them down the track's own Shape, pan and Space send, so both sides match. An amp first on a
// desktop plugin's track is heard by neither: that sound skips the stack. Two real audio threads, levels in dB.
import { expect, test } from "bun:test";
import { SR, posted, processor, useWorklet, type Proc } from "./worklet-kit.ts";
import { P, TRACKS } from "../src/engine/params.ts";
import { flatEq } from "../src/engine/eq.ts";
import { guitarSettings } from "../src/guitar.ts";
import { TrackAmp } from "../src/amp/track-amp.ts";
import { emptySeshDesk, newChannel } from "../src/desk.ts";
import { encodeTake } from "../src/take.ts";
import type { ToWorklet } from "../src/engine/messages.ts";
import type { Project } from "../src/project.ts";
import { demoProject } from "../src/presets.ts";
import { DeskFeed } from "../src/ui/load.ts";
import { deskPlays, playerId } from "../src/mixer.ts";

useWorklet();

const BLOCK = 128, LOOP = 8, START = 1000, T = 2, PEER = 3, FADER = 0.7, FRAMES = 450 * BLOCK;
const tone = (f: number) => 0.3 * Math.sin((2 * Math.PI * 440 * f) / SR);
type Say = (m: ToWorklet) => void;
type Slice = { beat: number; pcm: Float32Array };
type Sides = { l: number; r: number };

const quiet = (channels: number) => Array.from({ length: channels }, () => new Float32Array(BLOCK));
/** The second half's level, each side in dB. */
const level = (x: Float32Array) => { let e = 0; for (const v of x.subarray(FRAMES / 2)) e += v * v; return 10 * Math.log10(e / (FRAMES / 2) + 1e-12); };

/** An audio thread on the shared clock at `beat` with a plugin on track 3, set up by `set`; `plays`: the plugin runs here. */
function page(beat: number, plays: "web" | "desktop" | null, set: (say: Say) => void, slices: Slice[], plugin = true): Sides {
  const { p, say }: { p: Proc; say: Say } = processor();
  say({ t: "tempo", bpm: 120, swing: 0, loopBeats: LOOP });
  say({ t: "master", gain: 1 });
  say({ t: "param", track: T, i: P.GAIN, v: FADER });
  say({ t: "plugin", track: T, on: true });
  set(say);
  say({ t: "grid", ctx: 0, beat });
  if (plays) say({ t: "pluginSend", track: T, on: true, web: plays === "web" });
  else for (const s of slices) say({ t: "sound", peer: PEER, track: T, at: s.beat + LOOP, pcm: s.pcm.slice(), ...(plugin ? { plugin } : {}) });
  const l = new Float32Array(FRAMES), r = new Float32Array(FRAMES);
  let made = 0;
  for (let at = 0; at < FRAMES; at += BLOCK) {
    // a page plugin's sound: its tap before the fader, and its way back in after it (src/ui/audio.ts)
    const taps = quiet(TRACKS), back = quiet(2 * TRACKS), [L, R] = quiet(2);
    if (plays === "web") for (let f = 0; f < BLOCK; f++) { taps[T][f] = tone(at + f); back[2 * T][f] = back[2 * T + 1][f] = tone(at + f) * FADER; }
    p.process([quiet(1), [], [], taps, back], [[L, R], quiet(2 * TRACKS), quiet(1)]);
    l.set(L, at); r.set(R, at);
    for (const m of posted.splice(0)) {
      if (m.t === "sound" && m.track === T) slices.push({ beat: m.beat, pcm: Float32Array.from(encodeTake(m.pcm, m.rate), (v) => v / 32767) });
      if (m.t !== "pluginAsk") continue;
      const pcm = new Float32Array(m.frames * 2);
      if (plays === "desktop") for (let f = 0; f < m.frames; f++, made++) pcm[2 * f] = pcm[2 * f + 1] = tone(made);
      say({ t: "pluginBlock", track: m.track, pcm, ok: !!plays });
    }
  }
  return { l: level(l), r: level(r) };
}

const desk = (mute: boolean): ToWorklet => ({ t: "desk", players: [{ peer: PEER, channel: { ...newChannel({ id: "player-x", name: "X", source: "player" }), mute } }], aux2: { gear: null, fader: 0.75, mute: false } });
const amp: ToWorklet = { t: "amp", track: T, amp: guitarSettings(TrackAmp({})) };
const strip: [string, ToWorklet[]][] = [
  ["as it comes", []],
  ["a Shape cut", [{ t: "trackEq", track: T, bands: [{ kind: "bell", f: 440, g: -18, q: 1, slope: 12, on: true }, ...flatEq().slice(1)] }]],
  ["panned right", [{ t: "param", track: T, i: P.PAN, v: 0.8 }]],
  ["sent to Space", [{ t: "space", amount: 1 }, { t: "param", track: T, i: P.SEND, v: 1 }]],
];

for (const kind of ["web", "desktop"] as const) {
  test(`a friend hears a ${kind} plugin's track at its player's Shape, pan and Space, on that player's desk channel too`, () => {
    for (const [name, msgs] of [...strip, ...(kind === "desktop" ? [["an amp first", [amp]] as [string, ToWorklet[]]] : [])]) {
      const slices: Slice[] = [], set = (say: Say) => msgs.forEach(say);
      const player = page(START, kind, set, slices);
      expect(player.r, name).toBeGreaterThan(-40);
      for (const channel of [false, true]) {
        const friend = page(START + LOOP, null, (say) => { set(say); if (channel) say(desk(false)); }, slices);
        expect(Math.abs(friend.l - player.l), `${name}, left`).toBeLessThan(0.5);
        expect(Math.abs(friend.r - player.r), `${name}, right`).toBeLessThan(0.5);
      }
      // that player's channel muted: nothing of them, their reverb neither
      const muted = page(START + LOOP, null, (say) => { set(say); say(desk(true)); }, slices);
      expect(Math.max(muted.l, muted.r), `${name}, muted`).toBeLessThan(-90);
    }
  });
}

test("a soloed plugin's track is heard by a friend as its player hears it; its player's mute or another track's solo silences it (#8625)", () => {
  const slices: Slice[] = [], solo = (t: number): Project => { const p = demoProject(); return { ...p, tracks: p.tracks.map((x, i) => ({ ...x, solo: i === t, mute: false, stack: undefined })) }; };
  const player = page(START, "web", () => {}, slices), who = { who: "x", name: "X" };
  const friend = (p: Project, plugin = true) => page(START + LOOP, null, (say) => {
    say({ t: "audible", mask: deskPlays(p, [who]).mask });
    new DeskFeed(say).sync(p, [{ peer: PEER, ...who }], null);
  }, slices, plugin);
  const soloed = friend(solo(T));
  expect(Math.abs(soloed.l - player.l)).toBeLessThan(0.5);
  expect(Math.abs(soloed.r - player.r)).toBeLessThan(0.5);
  const muted: Project = { ...solo(T), desk: { ...emptySeshDesk(), players: [{ ...newChannel({ id: playerId("x"), name: "X", source: "player" }), mute: true }] } };
  expect(friend(muted).l).toBeLessThan(-90);
  expect(friend(solo(T + 1)).l).toBeLessThan(-90);
  // a guitar on its player's own channel still goes quiet when a track is soloed
  expect(friend(solo(T), false).l).toBeLessThan(-90);
});

test("a guitar plugged into the same track still plays through its amp", () => {
  const slices: Slice[] = [];
  page(START, "desktop", () => {}, slices);
  const through = (plugin: boolean) => page(START + LOOP, null, (say) => say(amp), slices, plugin).l;
  expect(Math.abs(through(false) - through(true))).toBeGreaterThan(3);
});
