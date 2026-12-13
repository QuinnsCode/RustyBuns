// Grand piano (sampled) as a Web Audio Module (#7998): recorded notes played by the sampler's voices (src/sampler/core.ts)
// on the audio thread. FM DAW carries it like Test Tone (src/wam/tone.ts), so it goes under a track's Plays and gets the
// track's strip, its Shape, the bounce and the sesh the way any web plugin does (src/ui/wam.ts).
//
// The recordings stream in once the node is made: the page fetches each file from /samples/ (src/worker.ts), keeps it
// for the next node, and hands a copy to the audio thread, which plays whatever has come so far (the nearest root and
// layer). A bounce's node waits for all of them, so a bounce never misses a note.
import { WamNode, WebAudioModule } from "@webaudiomodules/sdk";
import type { WamMidiData, WamParameterInfoMap } from "@webaudiomodules/api";
import type { WamSDKBaseModuleScope } from "@webaudiomodules/sdk/src/types";
import { GRAND, SAMPLES_AT, parseWav, zones, zoneUrl, type Library, type Pcm, type ZoneRef } from "../sampler/library.ts";
import { samplerCore, type Zone } from "../sampler/core.ts";

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare const webAudioModules: { getModuleScope(moduleId: string): WamSDKBaseModuleScope };

/** A zone on its way to the audio thread. */
interface ZoneMsg { zone: Zone }

/** The audio thread's half, sent over as text with the voices' function beside it, so it uses nothing from outside itself. */
const samplerProcessor = (moduleId: string, tops: number[], gain: number, core: typeof samplerCore) => {
  const need = <T,>(v: T | undefined): T => { if (!v) throw new Error("the WAM SDK isn't loaded"); return v; };
  const scope = webAudioModules.getModuleScope(moduleId);
  const WamProcessor = need(scope.WamProcessor), Info = need(scope.WamParameterInfo);
  // a zone from the page (ZoneMsg), read field by field: anything else on the port is the SDK's own
  const zoneOf = (d: unknown): Zone | null => {
    const z = typeof d === "object" && d !== null && "zone" in d ? d.zone : null;
    if (typeof z !== "object" || z === null || !("root" in z && "layer" in z && "take" in z && "rate" in z && "left" in z && "right" in z)) return null;
    const { root, layer, take, rate, left, right } = z;
    if (typeof root !== "number" || typeof layer !== "number" || typeof take !== "number" || typeof rate !== "number" || !(rate > 0)) return null;
    if (!(left instanceof Int16Array) || !(right instanceof Int16Array) || left.length !== right.length) return null;
    return { root, layer, take, rate, left, right };
  };
  class Sampler extends WamProcessor {
    voices = core(sampleRate, tops, gain);
    _generateWamParameterInfo(): WamParameterInfoMap {
      return { level: new Info("level", { type: "float", label: "Level", defaultValue: 0.7, minValue: 0, maxValue: 1 }) };
    }
    async _onMessage(m: MessageEvent) {
      const z = zoneOf(m.data);
      if (z) { this.voices.add(z); return; }
      return super._onMessage(m);
    }
    _onMidi(midi: WamMidiData) {
      const [status, key, vel] = midi.bytes;
      const kind = status & 0xf0;
      if (kind === 0x90 && vel > 0) this.voices.noteOn(key, vel / 127);
      else if (kind === 0x80 || kind === 0x90) this.voices.noteOff(key);
      else if (kind === 0xb0 && (key === 120 || key === 123)) this.voices.allOff();
    }
    _process(start: number, end: number, _inputs: Float32Array[][], outputs: Float32Array[][]) {
      const out = outputs[0], l = out?.[0];
      if (!l) return;
      const r = out[1] ?? l;
      for (let i = start; i < end; i++) { l[i] = 0; r[i] = 0; }
      this.voices.render(l, r, start, end);
      const level = this._parameterInterpolators.level.values;
      for (let i = start; i < end; i++) { l[i] *= level[i]; if (r !== l) r[i] *= level[i]; }
    }
  }
  try { registerProcessor(moduleId, Sampler); } catch { /* a second one: the first registered it */ }
};

/** Each file once per page, kept for every node after (a bounce's too). Null: it wouldn't load. */
const fetched = new Map<string, Promise<Pcm | null>>();
function fetchZone(url: string): Promise<Pcm | null> {
  let p = fetched.get(url);
  if (!p) {
    p = fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`)))).then(parseWav).catch((e) => {
      console.warn(`sampler: ${url} didn't load (${e instanceof Error ? e.message : String(e)})`);
      fetched.delete(url);   // the next node tries again
      return null;
    });
    fetched.set(url, p);
  }
  return p;
}

/** Fetches `lib`'s zones a few at a time, in its order, handing each to `give` as it comes. */
async function stream(lib: Library, give: (z: ZoneRef, pcm: Pcm) => void, base: string) {
  const list = zones(lib);
  let next = 0;
  const lane = async () => {
    for (let i = next++; i < list.length; i = next++) {
      const z = list[i]!, pcm = await fetchZone(new URL(zoneUrl(lib, z), base).href);
      if (pcm) give(z, pcm);
    }
  };
  await Promise.all(Array.from({ length: 4 }, lane));
}

/** Where the files come from: this site's /samples/, or (a check, or dev without the bucket) the address stored under SAMPLES_AT. */
function sampleBase(): string {
  try { return localStorage.getItem(SAMPLES_AT) || location.href; } catch { return location.href; }
}

class SamplerNode extends WamNode {
  static override async addModules(ctx: BaseAudioContext, moduleId: string) {
    await super.addModules(ctx, moduleId);
    // the voices' function goes in as code beside the processor (addFunctionModule would send it as a string)
    const text = `(${samplerProcessor.toString()})(${JSON.stringify(moduleId)}, ${JSON.stringify(GRAND.layers.map((l) => l.top))}, ${GRAND.gain}, ${samplerCore.toString()});`;
    const url = URL.createObjectURL(new Blob([text], { type: "text/javascript" }));
    try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
  }
}

export default class GrandPiano extends WebAudioModule<SamplerNode> {
  constructor(groupId: string, ctx: BaseAudioContext) {
    super(groupId, ctx);
    this._descriptor = { ...this._descriptor, identifier: "com.rustybuns.fm-daw.grand", name: "Grand piano (sampled)", vendor: "FM DAW", isInstrument: true, hasAudioInput: false };
  }
  override async createAudioNode() {
    await SamplerNode.addModules(this.audioContext, this.moduleId);
    const node = new SamplerNode(this, { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
    await node._initialize();
    const give = (z: ZoneRef, pcm: Pcm) => {
      // a copy each: the page keeps its own for the next node
      const left = pcm.left.slice(), right = pcm.right === pcm.left ? left : pcm.right.slice();
      const msg: ZoneMsg = { zone: { root: z.root, layer: z.layer, take: z.take, rate: pcm.rate, left, right } };
      node.port.postMessage(msg, right === left ? [left.buffer] : [left.buffer, right.buffer]);
    };
    const loading = stream(GRAND, give, sampleBase());
    // a bounce renders all at once: every recording is in first
    if (typeof OfflineAudioContext !== "undefined" && this.audioContext instanceof OfflineAudioContext) await loading;
    return node;
  }
}
