// The sound card every Qollab Studio page plays through (#7357): which device in and which of its input channels (or a
// stereo pair), which device out and which of its output pairs. One choice, kept in this browser, that every page's
// input and speakers follow while they play. It is all browser Web Audio (CoreAudio, WASAPI, PulseAudio/PipeWire), no
// native drivers: an input asks for every channel the device has and a ChannelSplitterNode takes the one picked, so a
// guitar in input 2 of an 8-in interface is heard; the speakers go to the output picked with AudioContext.setSinkId
// (Chrome, Edge; Safari and Firefox play to the system's output) and to the pair picked with a ChannelMergerNode.
// The picker is sound-card-panel.ts.
import { bool, check, int, obj, str, type Of } from "@rustybuns/util/guard";

export const SoundCard = obj({
  /** The input device's id; "" is the system's default input. */
  in: str(200, { min: 0, dflt: "" }),
  /** The input channel, from 0 (a stereo pick is this one and the next). */
  ch: int(0, 63, 0),
  stereo: bool(false),
  /** The output device's id; "" is the system's default output. */
  out: str(200, { min: 0, dflt: "" }),
  /** The output pair, from 0 (outputs 1-2). */
  pair: int(0, 31, 0),
});
export type SoundCard = Of<typeof SoundCard>;

const KEY = "qollab-studio:sound-card";
const CHANGED = "qs-sound-card";
const NONE: SoundCard = { in: "", ch: 0, stereo: false, out: "", pair: 0 };

/** The sound card picked in this browser (the defaults when nothing is). */
export function card(): SoundCard {
  let raw: unknown = null;
  try { raw = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* not kept: the defaults */ }
  return check(SoundCard, raw) ?? { ...NONE };
}

/** Change part of the choice: kept, and every open input and speakers on the page (and other tabs) follow it. */
export function setCard(patch: Partial<SoundCard>): SoundCard {
  const next = SoundCard({ ...card(), ...patch });
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* not kept, still heard */ }
  window.dispatchEvent(new Event(CHANGED));
  return next;
}

/** `f` on each change to the choice, here or in another tab; the answer stops it. */
export function onCard(f: (c: SoundCard) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const here = () => f(card());
  const there = (e: StorageEvent) => { if (e.key === KEY) here(); };
  window.addEventListener(CHANGED, here);
  window.addEventListener("storage", there);
  return () => { window.removeEventListener(CHANGED, here); window.removeEventListener("storage", there); };
}

export interface Device { id: string; label: string }

/** The inputs and outputs there are. `names`: ask for the microphone once first, so the browser gives their names. */
export async function devices(names = false): Promise<{ inputs: Device[]; outputs: Device[] }> {
  if (names) {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
    s?.getTracks().forEach((t) => t.stop());
  }
  const all = await navigator.mediaDevices.enumerateDevices();
  const of = (kind: MediaDeviceKind) => all.filter((d) => d.kind === kind && d.deviceId).map((d, i) => ({ id: d.deviceId, label: d.label || `${kind === "audioinput" ? "Input" : "Output"} ${i + 1}` }));
  return { inputs: of("audioinput"), outputs: of("audiooutput") };
}

/** The most channels a device is asked for: more than any interface a browser opens. */
const MOST = 32;

export interface CardInput {
  /** The channel picked: mono, or two channels for a stereo pick. Stays the same node when the choice changes. */
  node: AudioNode;
  /** The same as a MediaStream, for a call (made on first ask). */
  stream(): MediaStream;
  /** The device's own track, for its settings (latency, sample rate). */
  track(): MediaStreamTrack | undefined;
  /** How many channels the device gave. */
  channels(): number;
  /** Each channel's peak since the last ask, 0 to 1: which jack is live. */
  levels(): number[];
  close(): void;
}

/**
 * The picked input on `ctx`, raw (no noise gate or auto gain; `echo` cancels the speakers for a mic in the room). It
 * follows the choice: a new channel is re-routed at once, a new device reopened. `device` and `stereo` override the
 * choice (the decks' line in). Rejects as getUserMedia does when the input can't be opened.
 */
export async function openInput(ctx: AudioContext, o: { echo?: boolean; device?: string; stereo?: boolean; follow?: boolean } = {}): Promise<CardInput> {
  const out = new GainNode(ctx, { channelCount: 2, channelCountMode: "explicit", channelInterpretation: "discrete" });
  const meterBuf = new Float32Array(256);
  let raw: MediaStream | null = null, src: MediaStreamAudioSourceNode | null = null, split: ChannelSplitterNode | null = null;
  let meters: AnalyserNode[] = [], taps: AudioNode[] = [], dest: MediaStreamAudioDestinationNode | null = null, opened = "", n = 0;

  const route = (c: SoundCard) => {
    for (const t of taps) t.disconnect();
    taps = [];
    if (!split) return;
    const stereo = o.stereo ?? c.stereo, ch = Math.min(c.ch, Math.max(0, n - (stereo ? 2 : 1)));
    if (stereo) {
      const m = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
      split.connect(m, ch, 0); split.connect(m, ch + 1, 1);
      m.connect(out); taps.push(m);
      out.channelCount = 2; out.channelInterpretation = "speakers";
    } else {
      const g = new GainNode(ctx, { channelCount: 1, channelCountMode: "explicit" });
      split.connect(g, ch); g.connect(out); taps.push(g);
      out.channelCount = 1;
    }
  };
  const open = async (c: SoundCard) => {
    const id = o.device ?? c.in;
    const next = await navigator.mediaDevices.getUserMedia({ audio: {
      deviceId: id ? { exact: id } : undefined, echoCancellation: !!o.echo, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: MOST },
    } });
    stop();
    raw = next; opened = id;
    n = Math.max(2, Math.min(MOST, next.getAudioTracks()[0]?.getSettings().channelCount ?? 2));
    src = new MediaStreamAudioSourceNode(ctx, { mediaStream: next });
    split = new ChannelSplitterNode(ctx, { numberOfOutputs: n });
    src.connect(split);
    meters = Array.from({ length: n }, (_, i) => { const a = new AnalyserNode(ctx, { fftSize: meterBuf.length }); split!.connect(a, i); return a; });
    route(c);
  };
  const stop = () => {
    src?.disconnect(); split?.disconnect(); meters.forEach((m) => m.disconnect());
    raw?.getTracks().forEach((t) => t.stop());
    raw = null; src = null; split = null; meters = [];
  };
  await open(card());
  const off = o.follow === false ? () => {} : onCard((c) => {
    if ((o.device ?? c.in) !== opened) void open(c).catch(() => route(c)); else route(c);
  });
  return {
    node: out,
    stream: () => {
      if (!dest) { dest = new MediaStreamAudioDestinationNode(ctx, { channelCount: 1, channelCountMode: "explicit" }); out.connect(dest); }
      return dest.stream;
    },
    track: () => raw?.getAudioTracks()[0],
    channels: () => n,
    levels: () => meters.map((m) => {
      m.getFloatTimeDomainData(meterBuf);
      let p = 0;
      for (const v of meterBuf) p = Math.max(p, Math.abs(v));
      return p;
    }),
    close: () => { off(); stop(); out.disconnect(); dest = null; },
  };
}

type Sinkable = BaseAudioContext & { setSinkId(id: string): Promise<void> };
const sinkable = (c: BaseAudioContext): c is Sinkable => "setSinkId" in c;
/** Point `ctx` at output `id` ("" the system's) where the browser can; false when it can't or the output is gone. */
export const sinkTo = (ctx: BaseAudioContext, id: string): Promise<boolean> => (sinkable(ctx) ? ctx.setSinkId(id).then(() => true, () => false) : Promise.resolve(false));

/** Whether this browser can play to an output other than the system's (AudioContext.setSinkId: Chrome, Edge). */
export const canPickOutput = (): boolean => typeof AudioContext !== "undefined" && "setSinkId" in AudioContext.prototype;

/** The output pairs `ctx`'s output device has (1 for a plain stereo output). */
export const pairsOf = (ctx: BaseAudioContext): number => Math.max(1, Math.floor(ctx.destination.maxChannelCount / 2));

const buses = new WeakMap<BaseAudioContext, AudioNode>();

/**
 * Where a page plays everything it plays, in place of `ctx.destination`: stereo in, out of the picked output device's
 * picked pair. One per context; it follows the choice while the page plays.
 */
export function speakers(ctx: BaseAudioContext): AudioNode {
  const had = buses.get(ctx);
  if (had) return had;
  const bus = new GainNode(ctx, { channelCount: 2, channelCountMode: "explicit", channelInterpretation: "speakers" });
  const split = new ChannelSplitterNode(ctx, { numberOfOutputs: 2 });
  let merger: ChannelMergerNode | null = null, sink = "";
  const pair = (c: SoundCard) => {
    bus.disconnect(); split.disconnect(); merger?.disconnect(); merger = null;
    const d = ctx.destination, at = Math.min(c.pair, pairsOf(ctx) - 1);
    if (at <= 0) { d.channelCount = 2; d.channelInterpretation = "speakers"; bus.connect(d); return; }
    // outputs 2at+1 and 2at+2 of a device opened that wide, the ones below silent
    d.channelCount = 2 * (at + 1); d.channelInterpretation = "discrete";
    merger = new ChannelMergerNode(ctx, { numberOfInputs: d.channelCount });
    bus.connect(split);
    split.connect(merger, 0, 2 * at); split.connect(merger, 1, 2 * at + 1);
    merger.connect(d);
  };
  const follow = async (c: SoundCard) => {
    if (ctx.state === "closed") return;
    if (sinkable(ctx) && c.out !== sink) {
      try { await ctx.setSinkId(c.out); sink = c.out; } catch { /* gone or refused: stays where it plays */ }
    }
    pair(c);
  };
  pair(card());
  void follow(card());
  onCard((c) => void follow(c));
  buses.set(ctx, bus);
  return bus;
}
