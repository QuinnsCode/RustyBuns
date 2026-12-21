// The page's side of a plugin track (#5265): it starts each track's plugin on the desktop host, carries the worklet's
// asks to the host (src/actions/plugins.ts) and the blocks back, and keeps what the desk shows (the sliders, and why
// a plugin stopped). Each track's calls go one after another, so its notes reach the plugin in the order played.
import { useSyncExternalStore } from "react";
import { check } from "@rustybuns/util/guard";
import { findPlugins, openPluginEditor, renderPlugin, startPlugin, stopPlugin } from "../actions/plugins.ts";
import { BOUNCE_SLOT, BlockReply, EditorReply, MAX_PLUGIN_FRAMES, PluginChoices, StartReply, type ParamChange, type PluginChoice, type PluginEvent, type PluginParam, type TrackPlugin } from "../plugin-track.ts";
import { bounceRig } from "../amp/insert.ts";
import { pageStack } from "../amp/stack-rig.ts";
import { insertedTracks, pluginScore } from "../engine/offline.ts";
import type { Project } from "../project.ts";
import type { FromWorklet, ToWorklet } from "../engine/messages.ts";
import { P } from "../engine/params.ts";
import { audible } from "../project.ts";
import { WEB_CHOICES, WEB_EFFECTS, type WamRack, type WebStart } from "./wam.ts";

/** What the desk shows for a plugin track: its sliders once it's running, or why it isn't. */
export interface PluginShown { name: string; params: PluginParam[]; error: string | null; starting: boolean; editor: boolean; /** A web plugin waits for this player to say its site may run code here. */ site?: string }

/** A block off the wire as samples (little-endian f32, what every desktop is). */
export function fromBase64(s: string): Float32Array {
  const bin = atob(s), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Float32Array(bytes.buffer, 0, bytes.length >> 2);
}

/** The plugins for the track menu: the CLAP ones on this computer (none off the desktop), then the web ones FM DAW carries. */
export async function pluginChoices(): Promise<PluginChoice[]> {
  let found: PluginChoice[] = [];
  try { found = check(PluginChoices, await findPlugins()) ?? []; } catch { /* a browser: no host to ask */ }
  return [...found, ...WEB_CHOICES];
}

/** The effects for a track's stack: the web ones FM DAW carries (a CLAP effect isn't hosted yet). */
export async function effectChoices(): Promise<PluginChoice[]> { return WEB_EFFECTS; }

const keyOf = (p: TrackPlugin) => `${p.web ? "web:" : ""}${p.path}#${p.index}`;
const why = (e: unknown) => (e instanceof Error ? e.message : String(e)).replace(/^action [^:]+: \d+ /, "");

/**
 * The plugin tracks' sound for a bounce (#5301): the page has no plugin to play, so the host renders each heard
 * plugin track from its notes, `frames` long at `sampleRate`, with a copy of the plugin of its own (the one playing
 * is left alone). `sound` is each track's, interleaved stereo, for `renderProject`; `missed` names the ones the
 * host couldn't play and why (no desktop host, a plugin that isn't on this computer): the bounce goes on without them.
 * A web plugin track (#5360) is rendered in the page instead, on an offline context of its own (`web`, src/ui/wam.ts),
 * and then through its stack (`fx` plays the web effects), before its strip: an effect that won't play is named in
 * `missed`, and the sound passes it by.
 */
export async function bouncePlugins(p: Project, sampleRate: number, frames: number, host = { renderPlugin, startPlugin, stopPlugin }, web: Pick<WamRack, "bounce"> | null = null, fx: Pick<WamRack, "bounceEffect"> | null = null): Promise<{ sound: Map<number, Float32Array>; missed: string[] }> {
  const sound = new Map<number, Float32Array>(), missed: string[] = [];
  for (const [t, events] of pluginScore(p, sampleRate, frames)) {
    const plug = p.tracks[t]?.plugin;
    if (!plug) continue;
    if (plug.web) {
      try {
        if (!web) throw new Error("a web plugin plays in FM DAW's own page");
        sound.set(t, await web.bounce(plug, events, sampleRate, frames));
      } catch (e) { missed.push(`${plug.name} (${why(e)})`); continue; }
      const dry = sound.get(t);
      if (dry) sound.set(t, (await throughStack(p, t, dry, sampleRate, frames, fx, missed)) ?? dry);
      continue;
    }
    const slot = BOUNCE_SLOT + t;
    try {
      const started = check(StartReply, await host.startPlugin(slot, plug, sampleRate));
      if (!started || started.error) throw new Error(started?.error ?? "the host sent back something else");
      const pcm = new Float32Array(2 * frames);
      let next = 0;
      for (let pos = 0; pos < frames; pos += MAX_PLUGIN_FRAMES) {
        const n = Math.min(MAX_PLUGIN_FRAMES, frames - pos), now: PluginEvent[] = [];
        for (; next < events.length && (events[next]!.at ?? 0) < pos + n; next++) now.push({ ...events[next]!, at: Math.max(0, (events[next]!.at ?? 0) - pos) });
        const r = check(BlockReply, await host.renderPlugin({ track: slot, frames: n, events: now }));
        if (!r?.ok) throw new Error(r?.error ?? "the host sent back something else");
        pcm.set(fromBase64(r.pcm).subarray(0, 2 * n), 2 * pos);
      }
      sound.set(t, pcm);
    } catch (e) {
      missed.push(`${plug.name} (${why(e)})`);
    } finally {
      await host.stopPlugin(slot).catch(() => {});
    }
  }
  return { sound, missed };
}

/** `pcm` (interleaved stereo) through what the page plays of track `t`'s stack, in order; null when nothing in it played. */
async function throughStack(p: Project, t: number, pcm: Float32Array, sampleRate: number, frames: number, fx: Pick<WamRack, "bounceEffect"> | null, missed: string[]): Promise<Float32Array | null> {
  let out: Float32Array | null = null;
  const track = p.tracks[t];
  for (const d of track ? pageStack(track) : []) {
    if (!d.on) continue;
    if (d.kind === "rig") { out = bounceRig(d.settings, out ?? pcm, sampleRate); continue; }
    const { plugin } = d.device;
    try {
      if (!fx) throw new Error("a web effect plays in FM DAW's own page");
      out = await fx.bounceEffect(plugin, out ?? pcm, sampleRate, frames);
    } catch (e) { missed.push(`${plugin.name} (${why(e)})`); }
  }
  return out;
}

/**
 * The tracks' stacks for a bounce, past an amp at the front (renderProject plays that one): `tap` renders each such
 * track's sound (renderProject's first pass, `BounceInserts.tap`), and it goes through a copy of each device in turn.
 * `back` is what came out, interleaved stereo, for the second pass; `missed` names an effect that wouldn't play.
 */
export async function bounceInserts(p: Project, sampleRate: number, frames: number, tap: () => Promise<Map<number, Float32Array>>, fx: Pick<WamRack, "bounceEffect"> | null): Promise<{ back: Map<number, Float32Array>; missed: string[] }> {
  const back = new Map<number, Float32Array>(), missed: string[] = [], tracks = insertedTracks(p);
  if (!tracks.length) return { back, missed };
  const taps = await tap();
  for (const t of tracks) {
    const mono = taps.get(t);
    if (!mono) continue;
    const pcm = new Float32Array(2 * frames);
    for (let f = 0; f < frames; f++) pcm[2 * f] = pcm[2 * f + 1] = mono[f] ?? 0;
    const out = await throughStack(p, t, pcm, sampleRate, frames, fx, missed);
    if (out) back.set(t, out);
  }
  return { back, missed };
}

export class PluginPump {
  private running = new Map<number, { key: string; web: boolean; values: Map<number, number>; chain: Promise<unknown> }>();
  private shown = new Map<number, PluginShown>();
  private subs = new Set<() => void>();
  private snapshot: ReadonlyMap<number, PluginShown> = new Map();

  constructor(private send: (m: ToWorklet, transfer?: Transferable[]) => void, private sampleRate: number,
    private host = { renderPlugin, startPlugin, stopPlugin, openPluginEditor },
    /** Knobs turned in a plugin's own editor (#5267): the desk moves its sliders to match. */
    private onChanges: (track: number, changes: ParamChange[]) => void = () => {},
    /** The page's own host for Web Audio Modules (src/ui/wam.ts); without one a web plugin says it can't play here. */
    private web: WamRack | null = null) {}

  /** Opens track `t`'s plugin's own window; a string says why it couldn't. */
  async openEditor(t: number, title: string): Promise<string | null> {
    const run = this.running.get(t);
    if (run?.web) {
      // a knob turned in the plugin's own panel moves the desk's slider when the panel closes
      const open = await this.web?.open(t, title, (changes) => {
        if (this.running.get(t) !== run || !changes.length) return;
        for (const c of changes) run.values.set(c.id, c.value);
        this.onChanges(t, changes);
      });
      return open ? null : "This plugin has no panel of its own; its sliders are here.";
    }
    const r = await this.host.openPluginEditor(t, title).then((v) => check(EditorReply, v), (e) => ({ error: why(e) }));
    return r ? r.error ?? null : "the host sent back something else";
  }

  /** Each track's plugin as the project says: started, stopped, or its moved sliders sent on. */
  sync(p: Project) {
    const on = audible(p);
    p.tracks.forEach((tr, t) => {
      const run = this.running.get(t), plug = tr.plugin;
      if (!plug) { if (run) this.stop(t); return; }
      const level = on[t] ? tr.params[P.GAIN] ?? 0 : 0;
      if (!run || run.key !== keyOf(plug)) { this.start(t, plug, level); return; }
      if (run.web) this.web?.level(t, level);
      for (const { id, v } of plug.values) {
        if (run.values.get(id) === v) continue;
        run.values.set(id, v);
        if (run.web) this.web?.known(t, id, v);
        this.send({ t: "pluginParam", track: t, id, v });
        const s = this.shown.get(t);
        if (s) this.show(t, { ...s, params: s.params.map((q) => (q.id === id ? { ...q, value: v } : q)) });
      }
    });
  }

  /** The worklet wants more of a track's sound: the host renders it after the notes, and the block goes back in. */
  ask(m: Extract<FromWorklet, { t: "pluginAsk" }>) {
    const run = this.running.get(m.track);
    const back = (pcm: Float32Array, ok: boolean) => this.send({ t: "pluginBlock", track: m.track, pcm, ok }, [pcm.buffer]);
    if (!run) return back(new Float32Array(0), false);
    run.chain = run.chain.then(async () => {
      if (this.running.get(m.track) !== run) return;
      // a web plugin sounds in the page's own graph: the ask only carries its notes, and gets silence back
      if (run.web) { this.web?.play(m.track, m.events); return back(new Float32Array(m.frames * 2), true); }
      const r = await this.host.renderPlugin({ track: m.track, frames: m.frames, events: m.events }).then((v) => check(BlockReply, v), (e): BlockReply => ({ pcm: "", ok: false, error: why(e) }));
      if (r?.ok) {
        back(fromBase64(r.pcm), true);
        // the plugin already has these values: noted as sent, so the desk's echo of them isn't sent back
        if (r.changes?.length) { for (const c of r.changes) run.values.set(c.id, c.value); this.onChanges(m.track, r.changes); }
        return;
      }
      back(new Float32Array(0), false);
      this.fail(m.track, r?.error ?? "the host sent back something else");
    });
  }

  /** This player says the site track `t`'s plugin comes from may run code here: it loads. */
  trust(t: number, p: Project) {
    const site = this.shown.get(t)?.site;
    if (!site || !p.tracks[t]?.plugin) return;
    this.web?.trust(site);
    this.running.delete(t);
    this.sync(p);
  }

  private start(t: number, plug: TrackPlugin, level: number) {
    const was = this.running.get(t);
    if (was?.web) this.web?.stop(t);
    const run = { key: keyOf(plug), web: !!plug.web, values: new Map(plug.values.map((x) => [x.id, x.v])), chain: Promise.resolve() as Promise<unknown> };
    this.running.set(t, run);
    this.show(t, { name: plug.name, params: [], error: null, starting: true, editor: false });
    run.chain = (was?.chain ?? Promise.resolve()).then(async () => {
      if (plug.web) {
        const w: WebStart = await (this.web?.start(t, plug) ?? { error: "a web plugin plays in FM DAW's own page" });
        if (this.running.get(t) !== run) return;
        if ("error" in w) return this.show(t, { name: plug.name, params: [], error: w.error, starting: false, editor: false, ...(w.site ? { site: w.site } : {}) });
        this.web?.level(t, level);
        this.show(t, { name: plug.name, params: w.params, error: null, starting: false, editor: w.editor });
        return this.send({ t: "plugin", track: t, on: true });
      }
      const r = await this.host.startPlugin(t, plug, this.sampleRate).then((v) => check(StartReply, v), (e): StartReply => ({ params: [], editor: false, error: why(e) }));
      if (this.running.get(t) !== run) return;
      if (!r || r.error) return this.fail(t, r?.error ?? "the host sent back something else");
      this.show(t, { name: plug.name, params: r.params, error: null, starting: false, editor: r.editor });
      this.send({ t: "plugin", track: t, on: true });   // a plugin chosen again after one failed gets another go
    });
  }

  private stop(t: number) {
    const run = this.running.get(t);
    this.running.delete(t);
    this.shown.delete(t);
    this.changed();
    // the track's FM voice comes back with its op
    void run?.chain.then(() => (run.web ? this.web?.stop(t) : this.host.stopPlugin(t))).catch(() => {});
  }

  private fail(t: number, error: string) {
    const s = this.shown.get(t);
    this.show(t, { name: s?.name ?? "Plugin", params: s?.params ?? [], error, starting: false, editor: false });
  }

  private show(t: number, s: PluginShown) { this.shown.set(t, s); this.changed(); }
  private changed() { this.snapshot = new Map(this.shown); for (const f of this.subs) f(); }

  /** What the desk shows per plugin track. */
  get state(): ReadonlyMap<number, PluginShown> { return this.snapshot; }
  subscribe = (f: () => void) => { this.subs.add(f); return () => { this.subs.delete(f); }; };
}

const NONE: ReadonlyMap<number, PluginShown> = new Map();
export function usePlugins(pump: PluginPump | null): ReadonlyMap<number, PluginShown> {
  return useSyncExternalStore((f) => pump?.subscribe(f) ?? (() => {}), () => pump?.state ?? NONE);
}
