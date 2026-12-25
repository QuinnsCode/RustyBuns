// Add a track: MIDI or audio. MIDI is a piano you can play at once, with every instrument beside it to change to; audio is a
// mic or guitar, or a file. The same list opens on any track to change its instrument, and the notes stay.
import { useEffect, useRef, useState } from "react";
import { bank, pluginPicks, seshPicks, shelves, type Pick } from "../instrument-pick.ts";
import type { PluginChoice } from "../plugin-track.ts";
import type { Project } from "../project.ts";
import { Icon, ICONS } from "./AddMenu.tsx";
import { AUDIO_ACCEPT } from "./import.ts";
import { forgetInstrument, keepInstrument, useMyInstruments } from "./my-instruments.ts";

/** Which question is up: what to add, or which instrument `track` plays (`fresh`: it was just added as a piano). */
export type Adding = { ask: "kind" } | { ask: "instrument"; track: number; fresh: boolean };

// lucide (ISC): plus, bookmark-plus
const PLUS = <><path d="M5 12h14" /><path d="M12 5v14" /></>;
const KEEP = <><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" /><path d="M12 7v6" /><path d="M15 10H9" /></>;

export function AddTrackButton(props: { onAdd(): void; open: boolean }) {
  return <button className="ghost add-track" aria-expanded={props.open} onClick={props.onAdd}><Icon>{PLUS}</Icon>Add a track</button>;
}

const SHELVES = [["all", "All"], ["mine", "Mine"], ["sesh", "In this sesh"]] as const;
type Shelf = (typeof SHELVES)[number][0];

export function AddTrack(props: {
  adding: Adding; project: Project; full: boolean;
  /** The piano keys, to play the track from here. */
  keys: React.ReactNode;
  /** The plugin instruments found here. */
  plugins(): Promise<PluginChoice[]>;
  onMidi(): void; onAudio(): void; onFile(f: File): void; onPick(track: number, p: Pick): void; onClose(): void;
}) {
  const { adding } = props, box = useRef<HTMLElement>(null), file = useRef<HTMLInputElement>(null);
  const [shelf, setShelf] = useState<Shelf>("all");
  const [find, setFind] = useState("");
  const [said, setSaid] = useState("");
  const mine = useMyInstruments();
  const [found, setFound] = useState<Pick[]>([]);
  useEffect(() => { let on = true; void props.plugins().then((l) => { if (on) setFound(pluginPicks(l)); }, () => {}); return () => { on = false; }; }, [props.plugins]);
  const ask = adding.ask;
  // the first answer takes the focus, so it works from the keyboard. Not once the piano is up: the letters are for playing
  useEffect(() => { if (ask === "kind") box.current?.querySelector<HTMLButtonElement>(".add-kind")?.focus(); }, [ask]);
  const onKeyDown = (e: React.KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); props.onClose(); } };
  const close = <button className="icon-btn tiny" onClick={props.onClose} aria-label="Close" title="Close (Esc)"><Icon>{ICONS.x}</Icon></button>;

  if (adding.ask === "kind") return (
    <section className="add-panel" ref={box} aria-label="Add a track" onKeyDown={onKeyDown}>
      <header><h2>What are you adding?</h2>{close}</header>
      {props.full ? <p>Every track is in use. Clear one you don't need, then add again.</p> : <div className="add-kinds">
        <button className="add-kind" data-kind="midi" onClick={props.onMidi}><Icon>{ICONS.midi}</Icon><b>MIDI</b><span>Play notes. Starts as a piano, then pick any instrument.</span></button>
        <button className="add-kind" data-kind="audio" onClick={props.onAudio}><Icon>{ICONS.audio}</Icon><b>Audio</b><span>Record a mic or a guitar.</span></button>
        <button className="add-kind" data-kind="file" onClick={() => file.current?.click()}><Icon>{ICONS.importAudio}</Icon><b>Audio file</b><span>Bring in a sound you have.</span></button>
      </div>}
      <input ref={file} type="file" accept={AUDIO_ACCEPT} hidden onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ""; if (f) props.onFile(f); }} />
    </section>
  );

  const { track } = adding, t = props.project.tracks[track];
  const from = shelf === "all" ? [...found.filter((x) => x.group === "Recorded"), ...bank(), ...found.filter((x) => x.group !== "Recorded")] : shelf === "mine" ? mine : seshPicks(props.project, track);
  const rows = shelves(from, find);
  const keep = () => setSaid(keepInstrument(t.name || "My instrument", t.params) ? `${t.name} is in Mine` : "This browser wouldn't keep it");
  return (
    <section className="add-panel" ref={box} aria-label={`Instrument for ${t.name}`} onKeyDown={onKeyDown}>
      <header>
        <h2>{adding.fresh ? "Play it now, or pick another instrument" : `Change the instrument on ${t.name}`}</h2>
        {close}
      </header>
      <p className="dim">{adding.fresh ? "Use these keys, your letter keys A to K, or a MIDI keyboard. Changing the instrument keeps your notes." : "Your notes stay as they are."}</p>
      {props.keys}
      <div className="add-tools">
        <div className="seg" role="group" aria-label="Whose instruments">
          {SHELVES.map(([id, word]) => <button key={id} aria-pressed={shelf === id} className={shelf === id ? "on" : ""} onClick={() => setShelf(id)}>{word}</button>)}
        </div>
        <input type="search" value={find} placeholder="Find an instrument" aria-label="Find an instrument" onChange={(e) => setFind(e.currentTarget.value)} />
        {!t.plugin && <button className="ghost" onClick={keep} title={`Keep ${t.name} as it sounds now, to use in any song`}><Icon>{KEEP}</Icon>Keep this one</button>}
        <span role="status">{said}</span>
      </div>
      <div className="add-shelves">
        {rows.map((r) => (
          <div key={r.group} className="add-shelf" role="group" aria-label={r.group}>
            <h3>{r.group}</h3>
            <div>{r.picks.map((x) => <span key={`${x.plugin?.path ?? ""}${x.name}`} className="add-pick">
              <button className="ghost" aria-pressed={x.name === t.name} onClick={() => props.onPick(track, x)}>{x.name}</button>
              {shelf === "mine" && <button className="icon-btn tiny" onClick={() => { forgetInstrument(x.name); setSaid(`${x.name} is out of Mine`); }} aria-label={`Take ${x.name} out of Mine`} title={`Take ${x.name} out of Mine`}><Icon>{ICONS.x}</Icon></button>}
            </span>)}</div>
          </div>
        ))}
        {!rows.length && <p>{find ? `Nothing called ${find} here.` : shelf === "mine" ? "Nothing kept yet. Make a sound you like, then press Keep this one." : "No one else has an instrument on yet."}</p>}
      </div>
    </section>
  );
}
