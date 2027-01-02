import { expect, test } from "bun:test";
import { Dread, type DreadOptions, type Mood } from "../src/dread.ts";

// A sound card with a clock you turn by hand. It keeps when each heartbeat, cricket and stinger began.
class Param { value = 0; to = 0; constructor(private readonly swept: (from: number) => void = () => {}) {}
  setValueAtTime(v: number) { this.value = v; this.swept(v); }
  exponentialRampToValueAtTime() {}
  setTargetAtTime(v: number) { this.to = v; } }
class Part { gain = new Param(); pan = new Param(); Q = new Param(); detune = new Param(); frequency: Param; type = "";
  constructor(private readonly started: (hz: number) => void = () => {}, swept?: (from: number) => void) { this.frequency = new Param(swept); }
  connect<T>(to: T) { return to; } start() { this.started(this.frequency.value); } stop() {} }
function night(o: Partial<DreadOptions> = {}) {
  const at = { beat: [] as number[], cricket: [] as number[], stinger: [] as number[] }, gains: Part[] = [];
  const card = { currentTime: 0, sampleRate: 100, state: "running", destination: new Part(),
    createGain: () => { const g = new Part(); gains.push(g); return g; }, createStereoPanner: () => new Part(), createBiquadFilter: () => new Part(), createBufferSource: () => new Part(),
    createOscillator: () => new Part((hz) => { if (hz > 3999) at.cricket.push(card.currentTime); if (hz === 146.8) at.stinger.push(card.currentTime); }, (hz) => { if (hz === 70) at.beat.push(card.currentTime); }),
    createBuffer: (_: number, n: number) => { const d = new Float32Array(n); return { getChannelData: () => d }; } };
  const dread = new Dread({ card: () => card as unknown as AudioContext, ...o });
  const live = (seconds: number, mood: Partial<Mood>) => { for (let i = 0; i < seconds * 60; i++) { card.currentTime += 1 / 60; dread.update({ on: true, threat: 0, night: true, heart: true, ...mood }); } };
  return { dread, at, live, card, bus: () => gains[0]!.gain.to };
}
const between = (xs: number[], from: number, to: number) => xs.filter((x) => x >= from && x < to).length;

test("danger close by: the heart races and the crickets hush; far off, the heart rests and they sing", () => {
  const n = night();
  n.live(30, { threat: 0.1 });
  n.live(30, { threat: 1 });
  expect(between(n.at.beat, 0, 30)).toBe(0);
  expect(between(n.at.beat, 30, 60) / 2).toBeGreaterThan(55); // two thumps a beat, over 110 a minute
  expect(between(n.at.cricket, 30, 60)).toBeLessThan(between(n.at.cricket, 0, 30) / 2);
});

test("a close call lingers: the heart is still going a moment after danger leaves", () => {
  const n = night();
  n.live(1, { threat: 1 });
  n.live(3, { threat: 0 });
  expect(between(n.at.beat, 1.5, 4)).toBeGreaterThan(0);
});

test("two scares in a row jolt you once, and again after eight seconds", () => {
  const n = night();
  n.live(10, {});
  n.dread.stinger(); n.live(2, {}); n.dread.stinger();
  expect(n.at.stinger.length).toBe(1);
  n.live(7, {}); n.dread.stinger();
  expect(n.at.stinger.length).toBe(2);
});

test("the player's switches hold: music off is silent, and a part switched off never plays", () => {
  const n = night({ plays: (part) => part !== "heartbeat", volume: () => 0.5 });
  n.live(5, { threat: 1 });
  expect(n.at.beat).toEqual([]);
  expect(n.bus()).toBeCloseTo(0.4);
  n.dread.setMuted(true); n.dread.stinger();
  expect(n.bus()).toBe(0);
  expect(n.at.stinger).toEqual([]);
});
