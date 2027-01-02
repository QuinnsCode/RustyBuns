// A track's stack (src/stack.ts), left to right as the sound goes: QPedals, QAmps and web plugins, as many as you like,
// before or after each other. A + sits in every gap. Each device can be passed by, moved, opened and taken off: a
// pedalboard and an amp open a window of their own, a web plugin shows its knobs underneath. The machine meter says how hard this computer is working and never refuses one more.
// With the input on this track, Monitor plays the guitar through the stack live; it starts off, so a hot input never
// reaches the speakers until you ask, and the round trip says how late you'll hear yourself.
import { Fragment, useEffect, useState, type CSSProperties } from "react";
import { check } from "@rustybuns/util/guard";
import { AMPS } from "../circuit/amps.ts";
import { BOARD_W, boardH, BOXES, newBoard, route, type Board } from "../amp/pedals.ts";
import { TrackAmp } from "../amp/track-amp.ts";
import { withValue, type PluginChoice } from "../plugin-track.ts";
import type { TrackDoc } from "../project.ts";
import type { AmpDevice, InnerDevice, PedalsDevice, StackDevice, WebDevice } from "../stack.ts";
import { AmpArt, AmpEditor, headOf } from "./AmpWindow.tsx";
import { DeviceWindow } from "./DeviceWindow.tsx";
import { Glyph, type Glyphs } from "./Panel.tsx";
import { BoardArt, PedalsEditor } from "./PedalsWindow.tsx";
import { PluginSlider, WebLink } from "./PluginPanel.tsx";
import { accountSetup, forgetSetup, saveSetup, useSetups, type Setup } from "./setups.ts";
import type { DeviceShown } from "./stack-pump.ts";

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
const titleOf = (d: StackDevice) => (d.kind === "amp" ? "QAmps" : d.kind === "pedals" ? "QPedals" : d.plugin.name);
const freshPedals = (board: Board = newBoard("Pedalboard", ["drive"], newId)): PedalsDevice => ({ id: newId(), on: true, kind: "pedals", board });
/** A saved setup as a new device: ids of its own, so it can go on twice. */
const fromSetup = ({ device: d }: Setup): StackDevice => ({ ...d, id: newId(), ...(d.kind === "amp" && d.inside ? { inside: d.inside.map((b) => ({ ...b, id: newId() })) } : {}) });
/** A setup to start from: a pedalboard into an amp with an echo in its loop. */
function starter(): StackDevice[] {
  const amp = freshAmp("lead");
  return [freshPedals(newBoard("Dirt", ["comp", "drive", "phase"], newId)), ...(amp ? [{ id: newId(), on: true, kind: "amp" as const, amp, inside: [freshPedals(newBoard("Echoes", ["tape", "spring"], newId))] }] : [])];
}
const freshWeb = (fx: PluginChoice): WebDevice => ({ id: newId(), on: true, kind: "web", plugin: { path: fx.path, index: fx.index, name: fx.name, web: true, values: [] } });
const innerName = (x: InnerDevice) => (x.kind === "web" ? x.plugin.name : x.board.name);
/** The setup the page was opened with (`?setup=<id>`, from the Green Room), once: a reload doesn't offer it again. */
function useAskedSetup() {
  const [asked, setAsked] = useState<Setup | "gone" | null>(null);
  useEffect(() => {
    const url = new URL(location.href), id = url.searchParams.get("setup");
    if (!id) return;
    url.searchParams.delete("setup");
    history.replaceState(history.state, "", url);
    void accountSetup(id).then((s) => setAsked(s ?? "gone"));
  }, []);
  return [asked, () => setAsked(null)] as const;
}
const pedalCount = (b: Board) => `${b.pedals.length} ${b.pedals.length === 1 ? "pedal" : "pedals"}`;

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
  undo(): void;
}

/** Pedals a mix wants on their own: each goes on in one press, a board with just it. */
const STUDIO = ["reel", "hall", "exciter", "opto"] as const;

/** The + in a gap: what can go there. */
function Add(props: { at: number; effects: PluginChoice[]; onAdd(d: StackDevice, at: number): void; onLink(at: number): void }) {
  const setups = useSetups();
  return (
    <label className="stack-add" title="Add a device here">
      <Glyph {...ICON.plus} />
      <select value="" aria-label={`Add a device at place ${props.at + 1}`} onChange={(e) => {
        const [kind, id = ""] = e.currentTarget.value.split("|");
        if (kind === "link") return props.onLink(props.at);
        const setup = kind === "saved" ? setups[Number(id)] : undefined;
        if (kind === "pedals") return props.onAdd(freshPedals(), props.at);
        const unit = kind === "studio" ? STUDIO.find((b) => b === id) : undefined;
        if (unit) return props.onAdd(freshPedals(newBoard(BOXES[unit].name, [unit], newId)), props.at);
        if (setup) return props.onAdd(fromSetup(setup), props.at);
        const amp = kind === "amp" ? freshAmp(id) : null, fx = kind === "web" ? props.effects.find((c) => c.path === id) : undefined;
        if (amp) props.onAdd({ id: newId(), on: true, kind: "amp", amp }, props.at);
        else if (fx) props.onAdd(freshWeb(fx), props.at);
      }}>
        <option value="" disabled>Add a device…</option>
        <optgroup label="QPedals"><option value="pedals">New pedalboard</option></optgroup>
        <optgroup label="Studio effects">{STUDIO.map((b) => <option key={b} value={`studio|${b}`} title={BOXES[b].is}>{BOXES[b].name}</option>)}</optgroup>
        <optgroup label="QAmps">{AMPS.map((a) => <option key={a.id} value={`amp|${a.id}`}>{a.name}</option>)}</optgroup>
        {setups.length > 0 && <optgroup label="Saved">{setups.map((x, i) => <option key={`${x.device.kind}:${x.name}`} value={`saved|${i}`}>{x.name}</option>)}</optgroup>}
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
  /** The board or amp whose window is open; `inside`: a board in that amp's loop. */
  const [win, setWin] = useState<{ id: string; inside?: string } | null>(null);
  const [linkAt, setLinkAt] = useState<number | null>(null);
  const [effects, setEffects] = useState<PluginChoice[]>([]);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => { let on = true; void props.effects().then((l) => { if (on) setEffects(l); }); return () => { on = false; }; }, [props.effects]);
  const [meter, setMeter] = useState<{ load: number; misses: number } | null>(null);
  useEffect(() => { const read = () => { const now = props.load(); setMeter((was) => (was && now ? { ...now, load: was.load + (now.load - was.load) * 0.4 } : now)); }; read(); const id = setInterval(read, METER_MS); return () => clearInterval(id); }, [props.load]);

  const [asked, askedDone] = useAskedSetup();
  const desktop = !!track.plugin && !track.plugin.web;
  const shut = stack.find((d) => d.id === open) ?? null;
  const add = (d: StackDevice, at: number) => { acts.device(d, { at }); if (d.kind === "web") setOpen(d.id); else setWin({ id: d.id }); setLinkAt(null); setNote(null); };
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

      {asked === "gone" && <p className="note-bar" role="status">That setup isn't on your account, or you're signed out here. <button className="ghost" onClick={askedDone}>OK</button></p>}
      {asked && asked !== "gone" && <p className="note-bar" role="status">{asked.name} is ready, from your account.{" "}
        <button className="ghost" data-asked="" onClick={() => { add(fromSetup(asked), stack.length); askedDone(); }}>Put it on {track.name}</button>{" "}<button className="ghost" onClick={askedDone}>Not now</button></p>}

      <div className="stack-row" role="list">
        <span className="stack-end silk">{track.plugin?.name ?? (track.voiceless ? "Input" : "Sound")}</span>
        {gap(0)}
        {stack.map((d, i) => {
          const s = props.shown(d.id), name = titleOf(d), place = placeOf(stack, i);
          const state = !d.on ? "Off" : d.kind === "pedals" && !route(d.board).through ? "Not cabled through" : s?.site ? "Needs your yes" : s?.error ? "Stopped" : s?.starting ? "Starting…" : d.kind === "amp" ? `${headOf(d.amp.amp)?.name ?? ""}, ${d.amp.cab}` : d.kind === "pedals" ? `${d.board.name}, ${pedalCount(d.board)}` : "On";
          const own = d.kind !== "web";
          return (
            <Fragment key={d.id}>
              <article role="listitem" className={`stack-card${d.on ? "" : " off"}${d.id === open ? " open" : ""}${s?.error ? " bad" : ""}`} data-device={d.id}>
                <button className="stack-name" {...(own ? { "aria-haspopup": "dialog", title: `Open ${name}` } : { "aria-expanded": d.id === open, title: d.id === open ? "Hide its knobs" : "Show its knobs" })}
                  onClick={() => { if (own) setWin({ id: d.id }); else setOpen(d.id === open ? null : d.id); setNote(null); }}>
                  <strong>{name}</strong>{place && <em>{place}</em>}
                  <span>{state}</span>
                  {d.kind === "pedals" && <svg className="stack-art" viewBox={`0 0 ${BOARD_W} ${boardH(d.board)}`} aria-hidden="true"><BoardArt board={d.board} /></svg>}
                  {d.kind === "amp" && <svg className="stack-art" viewBox="370 50 460 492" aria-hidden="true"><AmpArt amp={d.amp} /></svg>}
                  {d.kind === "amp" && !!d.inside?.length && <span>{d.inside.map(innerName).join(", ")} inside</span>}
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
      {stack.length === 0 && linkAt === null && <p className="dim">Nothing on this track yet. Press + to add pedals, an amp or an effect, as many as you want, in any order.{" "}
        <button className="ghost" onClick={() => { for (const d of starter()) acts.device(d, { group: "starter" }); }}>Add a pedalboard and an amp</button></p>}
      {shut?.kind === "web" && <Knobs key={shut.id} d={shut} shown={props.shown(shut.id)} acts={acts} title={`${track.name} · ${titleOf(shut)}`} note={note} onNote={setNote} />}
      <OpenDevice stack={stack} win={win} onWin={setWin} acts={acts} on={track.name} effects={effects} shown={props.shown} />
    </section>
  );
}

/** The window of the pedalboard or amp that's open, if it's still there. A board inside an amp opens over it, and shuts back to it. */
function OpenDevice(props: { stack: readonly StackDevice[]; win: { id: string; inside?: string } | null; onWin(w: { id: string; inside?: string } | null): void; acts: StackActs; on: string; effects: PluginChoice[]; shown(id: string): DeviceShown | undefined }) {
  const { win, onWin, acts } = props, setups = useSetups(), d = props.stack.find((x) => x.id === win?.id);
  if (!win || !d || d.kind === "web") return null;
  const board = (b: PedalsDevice, where: string, put: (b: PedalsDevice, group?: string) => void, close: () => void) => {
    const saved = setups.find((x) => x.name === b.board.name && x.device.kind === "pedals");
    return <DeviceWindow key={b.id} title="QPedals" name={b.board.name} where={where} onName={(name) => put({ ...b, board: { ...b.board, name } })}
      onSave={(name) => saveSetup(name, { ...b, board: { ...b.board, name } })} onForget={saved && (() => forgetSetup(saved))} onUndo={acts.undo} onClose={close}>
      <PedalsEditor board={b.board} onBoard={(next, group) => put({ ...b, board: next }, group)} />
    </DeviceWindow>;
  };
  const send = (x: StackDevice, group?: string) => acts.device(x, group ? { group: `${x.id}:${group}` } : {});
  if (d.kind === "pedals") return board(d, `on ${props.on}`, send, () => onWin(null));
  const inner = d.inside ?? [], within = (list: InnerDevice[], group?: string) => send({ ...d, inside: list }, group);
  const deep = inner.find((b) => b.id === win.inside);
  if (deep?.kind === "pedals") return board(deep, `inside QAmps on ${props.on}`, (b, group) => within(inner.map((x) => (x.id === b.id ? b : x)), group && `${b.id}:${group}`), () => onWin({ id: d.id }));
  return <AmpOpen d={d} on={props.on} send={send} undo={acts.undo} within={within} onWin={onWin} acts={acts} effects={props.effects} shown={props.shown} />;
}

function AmpOpen(props: { d: AmpDevice; on: string; send(d: StackDevice, group?: string): void; undo(): void; within(list: InnerDevice[], group?: string): void; onWin(w: { id: string; inside?: string } | null): void; acts: StackActs; effects: PluginChoice[]; shown(id: string): DeviceShown | undefined }) {
  const { d } = props, inner = d.inside ?? [], setups = useSetups(), name = headOf(d.amp.amp)?.name ?? "QAmps";
  const saved = setups.find((x) => x.name === name && x.device.kind === "amp");
  const [open, setOpen] = useState<string | null>(null), [link, setLink] = useState(false), [note, setNote] = useState<string | null>(null);
  const add = (x: InnerDevice) => { props.within([...inner, x]); setLink(false); setNote(null); if (x.kind === "web") setOpen(x.id); else props.onWin({ id: d.id, inside: x.id }); };
  const swap = (x: InnerDevice, group?: string) => props.within(inner.map((y) => (y.id === x.id ? x : y)), group);
  // a plugin in here says how it's doing as one in the stack does, and its sliders turn it inside the amp
  const acts: StackActs = { ...props.acts, device: (x, o) => { if (x.kind === "web") swap(x, o?.group); } };
  const stateOf = (x: InnerDevice) => {
    if (!x.on) return "Off";
    if (x.kind === "pedals") return route(x.board).through ? pedalCount(x.board) : "Not cabled through";
    const s = props.shown(x.id);
    return s?.site ? "Needs your yes" : s?.error ? "Stopped" : s?.starting ? "Starting…" : "Web plugin";
  };
  return (
    <DeviceWindow key={d.id} title="QAmps" name={name} where={`on ${props.on}`} onSave={(as) => saveSetup(as, d)} onForget={saved && (() => forgetSetup(saved))} onUndo={props.undo} onClose={() => props.onWin(null)}>
      <AmpEditor d={d} onAmp={(amp, group) => props.send({ ...d, amp }, group)}>
        {inner.map((b, i) => (
          <div key={b.id} className={b.on ? "q-inner" : "q-inner off"} data-inner={b.id}>
            <button className="stack-name" {...(b.kind === "web" ? { "aria-expanded": b.id === open, title: b.id === open ? "Hide its knobs" : "Show its knobs" } : { title: "Open this pedalboard" })}
              onClick={() => { if (b.kind === "web") { setOpen(b.id === open ? null : b.id); setNote(null); } else props.onWin({ id: d.id, inside: b.id }); }}>
              <strong>{innerName(b)}</strong><span>{stateOf(b)}</span>
              {b.kind === "pedals" && <svg className="stack-art" viewBox={`0 0 ${BOARD_W} ${boardH(b.board)}`} aria-hidden="true"><BoardArt board={b.board} /></svg>}
            </button>
            <div className="stack-tools">
              <button aria-pressed={b.on} className={b.on ? "on" : ""} aria-label={`${innerName(b)} on`} onClick={() => swap({ ...b, on: !b.on })}><Glyph {...ICON.power} /></button>
              <button disabled={i === 0} aria-label={`Move ${innerName(b)} earlier`} onClick={() => props.within(inner.flatMap((x, k) => (k === i - 1 ? [b, x] : x.id === b.id ? [] : [x])))}><Glyph {...ICON.left} /></button>
              <button disabled={i === inner.length - 1} aria-label={`Move ${innerName(b)} later`} onClick={() => props.within(inner.flatMap((x, k) => (k === i + 1 ? [x, b] : x.id === b.id ? [] : [x])))}><Glyph {...ICON.right} /></button>
              <button aria-label={`Take ${innerName(b)} out`} onClick={() => props.within(inner.filter((x) => x.id !== b.id))}><Glyph {...ICON.x} /></button>
            </div>
            {b.kind === "web" && b.id === open && <Knobs d={b} shown={props.shown(b.id)} acts={acts} title={`${b.plugin.name} inside ${name}`} note={note} onNote={setNote} />}
          </div>
        ))}
        <div className="q-case">
          <button className="ghost" data-add-inside="" onClick={() => add(freshPedals(newBoard("Echoes", ["tape"], newId)))}>Add a pedalboard inside</button>
          {setups.flatMap((x) => (x.device.kind === "pedals" ? [<button key={x.name} className="ghost" onClick={() => { const b = fromSetup(x); if (b.kind === "pedals") add(b); }}>{x.name}</button>] : []))}
          {props.effects.map((fx) => <button key={fx.path} className="ghost" data-add-web={fx.path} title="A web plugin, inside the amp" onClick={() => add(freshWeb(fx))}>{fx.name}</button>)}
          <button className="ghost" onClick={() => setLink(true)}>Web plugin from a link…</button>
        </div>
        {link && <WebLink onCancel={() => setLink(false)} onLink={(plugin) => add({ id: newId(), on: true, kind: "web", plugin })} />}
      </AmpEditor>
    </DeviceWindow>
  );
}

/** A web plugin's knobs, and how it's doing. */
function Knobs(props: { d: Extract<StackDevice, { kind: "web" }>; shown: DeviceShown | undefined; acts: StackActs; title: string; note: string | null; onNote(s: string | null): void }) {
  const { d, shown: s, acts } = props;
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
