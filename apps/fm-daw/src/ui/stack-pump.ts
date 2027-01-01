// The page's side of the tracks' stacks (src/stack.ts): every device after an amp at the front is an audio node here,
// a rig of pedals and an amp (src/amp/stack-rig.ts) on Q Amp's own worklet or a web plugin (src/ui/wam.ts), joined in the stack's order between the engine's
// second output and its returns. A device still loading, off or stopped is passed by, so the rest plays on. There is
// no limit on how many: each amp says its share of the audio thread, and the desk shows the sum.
import { check, num, obj, oneOf, type Of } from "@rustybuns/util/guard";
import type { AmpSettings, ToAmp } from "../amp/messages.ts";
import { pageStack, type Segment } from "../amp/stack-rig.ts";
import type { ParamChange, PluginParam } from "../plugin-track.ts";
import type { Stacked } from "../stack.ts";
import type { AudioOut } from "./audio.ts";
import type { WamRack } from "./wam.ts";

/** What the desk shows for a device the page plays: a web plugin's sliders once it runs, or why it isn't playing. */
export interface DeviceShown { params: PluginParam[]; error: string | null; starting: boolean; editor: boolean; /** It waits for this player to say its site may run code here. */ site?: string }

/** The part of an amp's meter (src/amp/messages.ts FromAmp) the machine meter reads. */
export const AmpMeter = obj({ t: oneOf(["meter"]), load: num(0, Infinity), misses: num(0, Infinity) });
export type AmpMeter = Of<typeof AmpMeter>;

/** An amp as a node of its own. */
export interface AmpNode { node: unknown; turn(s: AmpSettings): void; stop(): void }
export interface StackDeps {
  web: Pick<WamRack, "start" | "stop" | "param" | "open" | "trust" | "node">;
  amp(onMeter: (m: AmpMeter) => void): Promise<AmpNode>;
  /** Track `t`'s sound through `nodes` in this order; none: straight into the mix again. */
  chain(t: number, nodes: unknown[]): void;
  /** Knobs turned in a plugin's own panel: the desk moves its sliders to match. */
  onChanges(t: number, id: string, changes: ParamChange[]): void;
}

interface Run { t: number; id: string; ids: readonly string[]; key: string; slot: number; node: unknown; amp: AmpNode | null; settings: string; values: Map<number, number>; meter: AmpMeter | null }

const nameOf = (t: number, id: string) => `${t}:${id}`;
const keyOf = (d: Segment) => (d.kind === "rig" ? "rig" : `web:${d.device.plugin.path}#${d.device.plugin.index}`);
const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** What a pump reads of a project: its tracks' stacks. The 3D studio's guitars (src/studio/guitar-line.ts) hand it theirs. */
export interface Stacks { tracks: readonly Stacked[] }

export class StackPump {
  private runs = new Map<string, Run>();
  private wired = new Map<number, string>();
  private project: Stacks | null = null;
  private nextSlot = 0;
  private shown: ReadonlyMap<string, DeviceShown> = new Map();
  private subs = new Set<() => void>();
  constructor(private d: StackDeps) {}

  /** Every device as the project says: started, stopped, its knobs sent on, and joined in order. */
  sync(p: Stacks) {
    this.project = p;
    const want = new Set<string>();
    p.tracks.forEach((track, t) => {
      for (const d of pageStack(track)) {
        const name = nameOf(t, d.id), run = this.runs.get(name);
        want.add(name);
        if (!run || run.key !== keyOf(d)) this.start(t, d);
        else this.turn(run, d);
      }
    });
    const gone = [...this.runs.values()].filter((r) => !want.has(nameOf(r.t, r.id)));
    for (const r of gone) this.runs.delete(nameOf(r.t, r.id));
    p.tracks.forEach((_, t) => this.join(t));
    // out of the chain first, then gone, so nothing plays through a node that's shut
    for (const r of gone) { this.shut(r); this.show(nameOf(r.t, r.id), null); }
  }

  /** Track `t`'s live nodes in the stack's order; nothing touched when they're the ones already joined. */
  private join(t: number) {
    const track = this.project?.tracks[t];
    const on = track ? pageStack(track).filter((d) => d.on).map((d) => ({ d, r: this.runs.get(nameOf(t, d.id)) })) : [];
    // half an amp is a raw preamp or a cab with nothing driving it: one that isn't all here yet is passed by whole
    const half = new Set(on.flatMap(({ d, r }) => (d.cut && d.kind === "rig" && !r?.node ? [d.cut] : [])));
    const runs = on.flatMap(({ d, r }) => (r?.node && !(d.cut && half.has(d.cut)) ? [r] : []));
    const is = runs.map((r) => r.slot).join(",");
    if ((this.wired.get(t) ?? "") === is) return;
    this.wired.set(t, is);
    this.d.chain(t, runs.map((r) => r.node));
  }

  private start(t: number, d: Segment) {
    const name = nameOf(t, d.id), was = this.runs.get(name);
    const run: Run = { t, id: d.id, ids: d.ids, key: keyOf(d), slot: ++this.nextSlot, node: null, amp: null, settings: "", values: new Map(), meter: null };
    this.runs.set(name, run);
    if (was) { this.join(t); this.shut(was); }
    const here = () => this.runs.get(name) === run;
    this.show(name, { params: [], error: null, starting: true, editor: false });
    const failed = (e: unknown) => { if (here()) this.show(name, { params: [], error: why(e), starting: false, editor: false }); };
    if (d.kind === "rig") {
      void this.d.amp((m) => { run.meter = m; }).then((amp) => {
        if (!here()) return amp.stop();
        run.amp = amp; run.node = amp.node;
        this.ready(run, { params: [], error: null, starting: false, editor: false });
      }).catch(failed);
      return;
    }
    run.values = new Map(d.device.plugin.values.map((x) => [x.id, x.v]));
    void this.d.web.start(run.slot, d.device.plugin).then((w) => {
      if (!here()) return this.d.web.stop(run.slot);
      if ("error" in w) return this.show(name, { params: [], error: w.error, starting: false, editor: false, ...(w.site ? { site: w.site } : {}) });
      run.node = this.d.web.node(run.slot);
      this.ready(run, { params: w.params, error: null, starting: false, editor: w.editor });
    }).catch(failed);
  }

  /** `run` plays: what moved while it loaded is sent on, and it takes its place. */
  private ready(run: Run, s: DeviceShown) {
    this.show(nameOf(run.t, run.id), s);
    const d = this.segment(run.t, run.id);
    if (d) this.turn(run, d);
    this.join(run.t);
  }

  private segment(t: number, id: string) { const track = this.project?.tracks[t]; return track && pageStack(track).find((d) => d.id === id); }

  /** What changed on a running device, sent on. */
  private turn(run: Run, d: Segment) {
    run.ids = d.ids;
    if (d.kind === "rig") {
      if (!run.amp) return;
      const as = JSON.stringify(d.settings);
      if (as !== run.settings) { run.settings = as; run.amp.turn(d.settings); }
      return;
    }
    if (!run.node) return;
    const name = nameOf(run.t, run.id);
    for (const { id, v } of d.device.plugin.values) {
      if (run.values.get(id) === v) continue;
      run.values.set(id, v);
      this.d.web.param(run.slot, id, v);
      const s = this.shown.get(name);
      if (s) this.show(name, { ...s, params: s.params.map((q) => (q.id === id ? { ...q, value: v } : q)) });
    }
  }

  private shut(r: Run) { r.meter = null; if (r.amp) r.amp.stop(); else if (r.key !== "rig") this.d.web.stop(r.slot); }

  /** This player says the site a plugin comes from may run code here: every one waiting on that site loads. */
  trust(t: number, id: string) {
    const site = this.shown.get(nameOf(t, id))?.site;
    if (!site) return;
    this.d.web.trust(site);
    for (const [name, r] of [...this.runs]) {
      const d = this.shown.get(name)?.site === site ? this.segment(r.t, r.id) : undefined;
      if (d) this.start(r.t, d);
    }
  }

  /** Opens a plugin's own panel; a string says why it couldn't. */
  async openEditor(t: number, id: string, title: string): Promise<string | null> {
    const run = this.runs.get(nameOf(t, id));
    const open = run && await this.d.web.open(run.slot, title, (changes) => {
      if (this.runs.get(nameOf(t, id)) !== run || !changes.length) return;
      for (const c of changes) run.values.set(c.id, c.value);
      this.d.onChanges(t, id, changes);
    });
    return open ? null : "This plugin has no panel of its own; its sliders are here.";
  }

  /** The amps' share of the audio thread (all of them, or track `t`'s), 0 to 1 and past it when they can't keep up, and the samples their circuits missed. */
  meter(t?: number): { load: number; misses: number } {
    let load = 0, misses = 0;
    for (const r of this.runs.values()) if (t === undefined || r.t === t) { load += r.meter?.load ?? 0; misses += r.meter?.misses ?? 0; }
    return { load, misses };
  }

  /** What's joined on track `t` now, by device id in order (a probe's look at what really plays). */
  joined(t: number): string[] {
    const by = new Map([...this.runs.values()].map((r) => [String(r.slot), r.ids]));
    return (this.wired.get(t) ?? "").split(",").flatMap((s) => by.get(s) ?? []);
  }

  private show(name: string, s: DeviceShown | null) {
    const next = new Map(this.shown);
    if (s) next.set(name, s); else next.delete(name);
    this.shown = next;
    for (const f of this.subs) f();
  }
  get state(): ReadonlyMap<string, DeviceShown> { return this.shown; }
  /** A device's state; a pedalboard played with an amp has that amp's. */
  of(t: number, id: string): DeviceShown | undefined {
    const run = [...this.runs.values()].find((r) => r.t === t && r.ids.includes(id));
    return this.shown.get(nameOf(t, run?.id ?? id));
  }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
}

/** Amps as nodes on `ctx`: Q Amp's own worklet, at `ampWorklet`, fetched for the first one. */
export function ampNodes(ctx: AudioContext, ampWorklet: string): StackDeps["amp"] {
  let worklet: Promise<void> | null = null;
  return async (onMeter) => {
    await (worklet ??= ctx.audioWorklet.addModule(ampWorklet));
    const node = new AudioWorkletNode(ctx, "q-amp", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: "explicit" });
    node.onprocessorerror = (e) => console.error("an amp in a stack stopped", e);
    node.port.onmessage = (e: MessageEvent<unknown>) => { const m = check(AmpMeter, e.data); if (m) onMeter(m); };
    const say = (m: ToAmp) => node.port.postMessage(m);
    return { node, turn: (settings) => say({ t: "set", settings }), stop: () => { node.port.onmessage = null; say({ t: "stop" }); node.disconnect(); } };
  };
}

/** The pump on the page's audio: `a`'s engine, amps as nodes on its context (Q Amp's worklet, at `ampWorklet`), web plugins on `web`. */
export function pageStacks(a: AudioOut, web: WamRack, ampWorklet: string, onChanges: StackDeps["onChanges"]): StackPump {
  const { ctx } = a, wired = new Map<number, AudioNode[]>();
  return new StackPump({
    web, onChanges,
    amp: ampNodes(ctx, ampWorklet),
    chain(t, list) {
      const fxIn = a.fxIn[t], fxOut = a.fxOut[t], nodes = list.filter((n) => n instanceof AudioNode), was = wired.get(t);
      if (!fxIn || !fxOut) return;
      if (was?.[0]) { fxIn.disconnect(was[0]); for (const n of was) n.disconnect(); }
      // out of the engine and back into it is a loop, and the audio graph only plays a loop with a delay in it: one render quantum
      const path = nodes.length ? [was?.[0] ?? new DelayNode(ctx, { delayTime: 0, maxDelayTime: 0.01 }), ...nodes] : [];
      if (path.length) wired.set(t, path); else wired.delete(t);
      path.reduce<AudioNode>((from, n) => from.connect(n), fxIn);
      path.at(-1)?.connect(fxOut);
      a.routeWeb(t, nodes.length > 0);
      a.send({ t: "insert", track: t, on: nodes.length > 0 });
    },
  });
}
