// A track's stack (src/stack.ts), left to right as the sound goes: QAmps and web plugins, as many as you like, before
// or after each other. A + sits in every gap. Each device can be passed by, moved, opened and taken off; the one that's
// open shows its knobs underneath. The machine meter says how hard this computer is working and never refuses one more.
// With the input on this track, Monitor plays the guitar through the stack live; it starts off, so a hot input never
// reaches the speakers until you ask, and the round trip says how late you'll hear yourself.
import { Fragment, useEffect, useState, type CSSProperties } from "react";
import { check } from "@rustybuns/util/guard";
import { AMPS } from "../circuit/amps.ts";
import { AMP_KNOBS, TREM_KNOBS, TrackAmp } from "../amp/track-amp.ts";
import { withValue, type PluginChoice } from "../plugin-track.ts";
import type { TrackDoc } from "../project.ts";
import type { StackDevice } from "../stack.ts";
import { Glyph, type Glyphs } from "./Panel.tsx";
import { PluginSlider, WebLink } from "./PluginPanel.tsx";
import type { DeviceShown } from "./stack-pump.ts";

const LABEL: Record<(typeof AMP_KNOBS)[number] | (typeof TREM_KNOBS)[number], string> = {
  gain: "Gain", bass: "Bass", mid: "Mid", treble: "Treble", master: "Master", rate: "Rate", depth: "Depth",
};
// Lucide (ISC): plus, power, chevrons, x
const ICON = {
  plus: { d: ["M5 12h14", "M12 5v14"] }, power: { d: ["M12 2v10", "M18.4 6.6a9 9 0 1 1-12.77.04"] },
  left: { d: ["m15 18-6-6 6-6"] }, right: { d: ["m9 18 6-6-6-6"] }, x: { d: ["M18 6 6 18", "m6 6 12 12"] },
} satisfies Record<string, Glyphs>;

/** How often the machine meter is read, ms. */
const METER_MS = 500;

/** A head at its own knobs: what a new QAmps starts at. */
export function freshAmp(id: string): TrackAmp | null {
  const head = AMPS.find((a) => a.id === id);
  return head ? check(TrackAmp, { amp: head.id, ...head.knobs }) : null;
}
const newId = () => crypto.randomUUID().slice(0, 8);
const headOf = (id: string) => AMPS.find((a) => a.id === id);
const titleOf = (d: StackDevice) => (d.kind === "amp" ? "QAmps" : d.plugin.name);

/** Where a device sits against the stack's first amp, as a guitarist says it. */
function placeOf(stack: readonly StackDevice[], i: number): string {
  const amp = stack.findIndex((d) => d.kind === "amp");
  return amp < 0 || i === amp ? "" : i < amp ? "Pre" : "Post";
}

export interface StackActs {
  /** A device as it now is, new or changed; `at` puts it there. `group` joins one drag into one undo step. */
  device(d: StackDevice, o?: { at?: number; group?: string }): void;
  remove(id: string): void;
  trust(id: string): void;
  editor(id: string, title: string): Promise<string | null>;
}

/** The + in a gap: what can go there. */
function Add(props: { at: number; effects: PluginChoice[]; onAdd(d: StackDevice, at: number): void; onLink(at: number): void }) {
  return (
    <label className="stack-add" title="Add a device here">
      <Glyph {...ICON.plus} />
      <select value="" aria-label={`Add a device at place ${props.at + 1}`} onChange={(e) => {
        const [kind, id = ""] = e.currentTarget.value.split("|");
        if (kind === "link") return props.onLink(props.at);
        const amp = kind === "amp" ? freshAmp(id) : null, fx = kind === "web" ? props.effects.find((c) => c.path === id) : undefined;
        if (amp) props.onAdd({ id: newId(), on: true, kind: "amp", amp }, props.at);
        else if (fx) props.onAdd({ id: newId(), on: true, kind: "web", plugin: { path: fx.path, index: fx.index, name: fx.name, web: true, values: [] } }, props.at);
      }}>
        <option value="" disabled>Add a device…</option>
        <optgroup label="QAmps">{AMPS.map((a) => <option key={a.id} value={`amp|${a.id}`}>{a.name}</option>)}</optgroup>
        <optgroup label="Web plugins">
          {props.effects.map((c) => <option key={c.path} value={`web|${c.path}`}>{c.name}</option>)}
          <option value="link">From a link…</option>
        </optgroup>
      </select>
    </label>
  );
}

export function StackPanel(props: {
  track: TrackDoc; color: string;
  effects: () => Promise<PluginChoice[]>;
  /** What a device the page plays shows; undefined for one that isn't running here (the sound isn't on yet). */
  shown(id: string): DeviceShown | undefined;
  /** This computer's audio thread, 0 to 1 and past it; null before the sound is on. */
  load: () => { load: number; misses: number } | null;
  acts: StackActs;
  /** The input is on this track. */
  armed: boolean; monitor: boolean; onMonitor(on: boolean): void;
  /** Input plus output latency, ms, or null before the input is on. */
  roundTripMs: number | null;
}) {
  const { track, acts } = props, stack = track.stack ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const [linkAt, setLinkAt] = useState<number | null>(null);
  const [effects, setEffects] = useState<PluginChoice[]>([]);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => { let on = true; void props.effects().then((l) => { if (on) setEffects(l); }); return () => { on = false; }; }, [props.effects]);
  const [meter, setMeter] = useState<{ load: number; misses: number } | null>(null);
  useEffect(() => { const read = () => { const now = props.load(); setMeter((was) => (was && now ? { ...now, load: was.load + (now.load - was.load) * 0.4 } : now)); }; read(); const id = setInterval(read, METER_MS); return () => clearInterval(id); }, [props.load]);

  const desktop = !!track.plugin && !track.plugin.web;
  const shut = stack.find((d) => d.id === open) ?? null;
  const add = (d: StackDevice, at: number) => { acts.device(d, { at }); setOpen(d.id); setLinkAt(null); setNote(null); };
  const gap = (at: number) => <Add at={at} effects={effects} onAdd={add} onLink={setLinkAt} />;
  const pct = meter ? Math.round(meter.load * 100) : null;
  return (
    <section className="stack" style={{ "--track": props.color } as CSSProperties} aria-label={`Stack on ${track.name}`}>
      <div className="toolbar">
        <h2>{track.name} <span className="dim">· stack</span></h2>
        {stack.length > 0 && (
          <button className={props.monitor ? "ghost on" : "ghost"} aria-pressed={props.monitor} disabled={!props.armed}
            onClick={() => props.onMonitor(!props.monitor)}
            title={props.armed ? "Hear the input through this stack as you play (Rec still records it dry, so you can change the stack after)" : "Turn the input on, on this track, to play through the stack"}>
            Monitor
          </button>
        )}
        {stack.length > 0 && props.roundTripMs !== null && <span className="silk" title="How late you hear what you play: the input's latency plus the output's">Round trip {Math.round(props.roundTripMs)} ms</span>}
        <span className="spacer" />
        {pct !== null && (
          <span className={pct >= 100 ? "stack-load over" : "stack-load"} role="meter" aria-label="Machine load" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, pct)}
            title="How much of its time this computer's audio thread spends on the engine and every QAmps, on all tracks. Plugins from other makers don't say what they use, so they aren't in it.">
            <span className="silk">Machine</span><i><b style={{ width: `${Math.min(100, pct)}%` }} /></i><output>{pct}%</output>
          </span>
        )}
      </div>
      {pct !== null && pct >= 100 && <p className="note-bar" role="status">This computer can't keep up, so you may hear gaps. Switch a device off, or bounce the track. You can still add more.</p>}
      {desktop && stack.length > 0 && <p className="note-bar" role="status">{track.plugin?.name} runs outside the page, so its sound skips this stack. An amp at the front still plays the track's audio and your input.</p>}

      <div className="stack-row" role="list">
        <span className="stack-end silk">{track.plugin?.name ?? (track.voiceless ? "Input" : "Sound")}</span>
        {gap(0)}
        {stack.map((d, i) => {
          const s = props.shown(d.id), name = titleOf(d), place = placeOf(stack, i);
          const state = !d.on ? "Off" : s?.site ? "Needs your yes" : s?.error ? "Stopped" : s?.starting ? "Starting…" : d.kind === "amp" ? headOf(d.amp.amp)?.name ?? "" : "On";
          return (
            <Fragment key={d.id}>
              <article role="listitem" className={`stack-card${d.on ? "" : " off"}${d.id === open ? " open" : ""}${s?.error ? " bad" : ""}`} data-device={d.id}>
                <button className="stack-name" aria-expanded={d.id === open} title={d.id === open ? "Hide its knobs" : "Show its knobs"} onClick={() => { setOpen(d.id === open ? null : d.id); setNote(null); }}>
                  <strong>{name}</strong>{place && <em>{place}</em>}
                  <span>{state}</span>
                </button>
                <div className="stack-tools">
                  <button aria-pressed={d.on} className={d.on ? "on" : ""} aria-label={`${name} on`} title={d.on ? "On. Press to pass the sound by it" : "Off: the sound passes it by"} onClick={() => acts.device({ ...d, on: !d.on })}><Glyph {...ICON.power} /></button>
                  <button disabled={i === 0} aria-label={`Move ${name} earlier`} title="Earlier" onClick={() => acts.device(d, { at: i - 1 })}><Glyph {...ICON.left} /></button>
                  <button disabled={i === stack.length - 1} aria-label={`Move ${name} later`} title="Later" onClick={() => acts.device(d, { at: i + 1 })}><Glyph {...ICON.right} /></button>
                  <button aria-label={`Take ${name} off`} title="Take it off" onClick={() => acts.remove(d.id)}><Glyph {...ICON.x} /></button>
                </div>
              </article>
              {gap(i + 1)}
            </Fragment>
          );
        })}
        <span className="stack-end silk">Mix</span>
      </div>

      {linkAt !== null && <WebLink onCancel={() => setLinkAt(null)} onLink={(plugin) => add({ id: newId(), on: true, kind: "web", plugin }, linkAt)} />}
      {stack.length === 0 && linkAt === null && <p className="dim">Nothing on this track yet. Press + to add an amp or an effect, as many as you want, in any order.</p>}
      {shut && <Knobs key={shut.id} d={shut} shown={props.shown(shut.id)} acts={acts} title={`${track.name} · ${titleOf(shut)}`} note={note} onNote={setNote} />}
    </section>
  );
}

/** The open device's knobs, and how it's doing. */
function Knobs(props: { d: StackDevice; shown: DeviceShown | undefined; acts: StackActs; title: string; note: string | null; onNote(s: string | null): void }) {
  const { d, shown: s, acts } = props;
  if (d.kind === "amp") {
    const head = headOf(d.amp.amp), knobs = [...AMP_KNOBS, ...(head?.trem ? TREM_KNOBS : [])];
    return (
      <div className="stack-knobs">
        <label className="field inline"><span className="silk">Head</span>
          <select value={d.amp.amp} aria-label="Amp head" onChange={(e) => { const amp = check(TrackAmp, { ...d.amp, amp: e.currentTarget.value }); if (amp) acts.device({ ...d, amp }); }}>
            {AMPS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        {s?.error && <p className="note-bar" role="alert">{s.error}. The sound passes it by.</p>}
        <p className="dim">{head?.blurb}</p>
        <div className="faders">
          {knobs.map((k) => (
            <label key={k} className="fader">
              <span className="silk">{LABEL[k]}</span>
              <input type="range" min={0} max={100} value={Math.round(d.amp[k] * 10)} aria-label={LABEL[k]}
                onChange={(e) => acts.device({ ...d, amp: { ...d.amp, [k]: Number(e.currentTarget.value) / 10 } }, { group: `${d.id}:${k}` })} />
              <output>{d.amp[k].toFixed(1)}</output>
            </label>
          ))}
        </div>
      </div>
    );
  }
  const { name } = d.plugin;
  return (
    <div className="stack-knobs">
      {props.note && <p className="note-bar" role="status">{props.note}</p>}
      {s?.site ? <p className="note-bar" role="alert">{s.error}. A plugin is code: it can do anything this page can, as you. Say yes only for a site you know. The sound passes it by until then.{" "}
          <button className="ghost" onClick={() => acts.trust(d.id)}>Let {new URL(s.site).host} run plugins here</button></p>
        : s?.error ? <p className="note-bar" role="alert">{s.error}. The sound passes it by.</p>
        : !s ? <p className="dim">Start the sound to load {name}.</p>
        : s.starting ? <p className="dim">Starting {name}…</p>
        : s.params.length === 0 ? <p className="dim">{name} has no sliders.</p> : null}
      {s?.editor && !s.error && <div><button className="ghost" title="Open the plugin's own window" onClick={() => { void acts.editor(d.id, props.title).then(props.onNote); }}>Open its window</button></div>}
      {!!s?.params.length && <div className="faders">
        {s.params.map((q) => <PluginSlider key={q.id} param={q} learns={false} onChange={(v) => acts.device({ ...d, plugin: withValue(d.plugin, q.id, v) }, { group: `${d.id}:${q.id}` })} />)}
      </div>}
    </div>
  );
}
