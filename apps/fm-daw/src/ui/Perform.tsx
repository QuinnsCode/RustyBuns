// Playing live, on many tracks at once: a column per track, each with a pad (filter and wobble depth), four macro
// knobs and a stutter to hold, and under them the selected track's wobble rate, pitch bend, its kept moves and
// MIDI learn. Stutter and bend are the performance (not saved); the pad, the knobs and the wobble rate move the
// patch, so they record into undo like a slider. While recording, the moves on every armed column (none armed:
// the selected track's) also go into that track's automation, so the take plays back the way it was played.
import { useRef, useState } from "react";
import { P, BEND_RANGE, LANE_BEND, LANE_STUTTER, LFO_DIV_LABELS, RANGES } from "../engine/params.ts";
import type { Lane, TrackDoc } from "../project.ts";
import { arm, forget, paramName, setLearning, useLearn } from "./learn.ts";

/** Stutter slices, in beats, with the key that holds each. */
export const STUTTERS: { beats: number; label: string; key: string }[] = [
  { beats: 1, label: "1/4", key: "V" }, { beats: 0.5, label: "1/8", key: "B" },
  { beats: 0.25, label: "1/16", key: "N" }, { beats: 0.125, label: "1/32", key: "M" },
];
/** The LFO_SYNC divisions worth a button on stage. */
const RATES = [3, 4, 5, 6, 7, 8];

/** A column's four macro knobs: track params that sound on every FM and analog voice. */
export const MACROS: { i: number; label: string; tip: string }[] = [
  { i: P.HICUT, label: "Cut", tip: "Hi-cut, the track's low-pass: turn up to close it" },
  { i: P.LOCUT, label: "Thin", tip: "Lo-cut, the track's high-pass: turn up to thin it" },
  { i: P.SEND, label: "Space", tip: "How much goes to Space, the shared reverb and delay" },
  { i: P.GAIN, label: "Level", tip: "The track's level" },
];

export function Perform(props: {
  tracks: TrackDoc[];
  colors: string[];
  selected: number;
  /** The tracks whose moves Rec keeps; none: the selected one's. */
  armed: number[];
  repeat: number;
  bend: number;
  onArm(track: number, on: boolean): void;
  onSelect(track: number): void;
  onRepeat(track: number, beats: number): void;
  onBend(semis: number): void;
  onParam(i: number, v: number): void;
  /** A pad or knob move on a track: heard now, kept as automation while recording if the track takes moves. */
  onPad(track: number, i: number, v: number): void;
  /** The selected track's automation, with a lane taken out. */
  onLanes(lanes: Lane[]): void;
}) {
  const { onParam } = props;
  const t = props.tracks[props.selected];
  const p = t.params;
  return (
    <div className="perform-view">
      <div className="perf-cols" role="group" aria-label="Perform on every track">
        {props.tracks.map((tr, k) => (
          <Column key={k} track={tr} index={k} color={props.colors[k]} selected={props.selected === k} armed={props.armed.includes(k)}
            records={props.armed.length ? props.armed.includes(k) : props.selected === k} repeat={props.repeat}
            onArm={(on) => props.onArm(k, on)} onSelect={() => props.onSelect(k)}
            onPad={(i, v) => props.onPad(k, i, v)} onRepeat={(b) => props.onRepeat(k, b)} />
        ))}
      </div>
      <section className="perform" style={{ "--track": props.colors[props.selected] } as React.CSSProperties} aria-label={`Perform on ${t.name}`}>
        <div className="col">
          <span className="silk">Wobble rate · {t.name}</span>
          <div className="seg">
            {RATES.map((r) => (
              <button key={r} className={(p[P.LFO_SYNC] | 0) === r ? "on" : ""}
                onClick={() => { onParam(P.LFO_SYNC, r); if (p[P.LFO_CUT] < 0.05) onParam(P.LFO_CUT, 0.4); }}>{LFO_DIV_LABELS[r]}</button>
            ))}
          </div>
          <span className="silk">Bend {props.bend > 0 ? "+" : ""}{props.bend.toFixed(1)} st · springs back</span>
          <input className="bend" type="range" min={-BEND_RANGE} max={BEND_RANGE} step={0.1} value={props.bend}
            onChange={(e) => props.onBend(Number(e.currentTarget.value))}
            onPointerUp={() => props.onBend(0)} onKeyUp={() => props.onBend(0)} aria-label="Pitch bend" />
        </div>
        <div className="col">
          <p className="dim keys-help">MIDI: the pitch wheel bends ±2; knobs move the selected track's params as mapped below. V B N M hold its stutter.</p>
          <Moves lanes={t.auto ?? []} onLanes={props.onLanes} />
        </div>
        <div className="col">
          <Learn />
        </div>
      </section>
    </div>
  );
}

/** One track's column: its name (select it), the arm dot, its pad, its macro knobs and its stutter. */
function Column(props: {
  track: TrackDoc; index: number; color: string; selected: boolean; armed: boolean; records: boolean; repeat: number;
  onArm(on: boolean): void; onSelect(): void; onPad(i: number, v: number): void; onRepeat(beats: number): void;
}) {
  const { track: t } = props;
  const p = t.params;
  const analog = p[P.MODE] >= 0.5;
  const [held, setHeld] = useState(0);
  const pad = useRef<HTMLDivElement>(null);
  const drag = (e: React.PointerEvent) => {
    if (e.type === "pointerdown") (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    else if (!(e.buttons & 1)) return;
    const r = pad.current!.getBoundingClientRect();
    const x = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
    const y = Math.min(Math.max(1 - (e.clientY - r.top) / r.height, 0), 1);
    if (analog) props.onPad(P.CUTOFF, 0.15 + x * 0.7);
    props.onPad(P.LFO_CUT, y);
  };
  const cutX = analog ? (p[P.CUTOFF] - 0.15) / 0.7 : 0.5;
  const hold = (beats: number) => ({
    onPointerDown: (e: React.PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); setHeld(beats); props.onRepeat(beats); },
    onPointerUp: () => { setHeld(0); props.onRepeat(0); },
    onPointerCancel: () => { setHeld(0); props.onRepeat(0); },
  });
  return (
    <section className={props.selected ? "perf-col on" : "perf-col"} style={{ "--track": props.color } as React.CSSProperties} aria-label={`${t.name} column`}
      data-track={props.index}>
      <div className="perf-head">
        <button className="perf-name" onClick={props.onSelect} title={`Select ${t.name}: bend, wobble rate and MIDI knobs follow it`}>{t.name}</button>
        <button className={props.armed ? "arm on" : props.records ? "arm takes" : "arm"} aria-pressed={props.armed} aria-label={`Arm ${t.name}`}
          title={props.armed ? `Armed: Rec keeps ${t.name}'s moves` : props.records ? `Rec keeps ${t.name}'s moves (selected, nothing armed)` : `Arm ${t.name}: Rec keeps its moves`}
          onClick={() => props.onArm(!props.armed)} />
      </div>
      <div className="xy" ref={pad} onPointerDown={drag} onPointerMove={drag} role="slider" aria-label={`${t.name} pad: ${analog ? "cutoff and " : ""}wobble depth`}
        aria-valuenow={Math.round(p[P.LFO_CUT] * 100)}>
        <div className="puck" style={{ left: `${cutX * 100}%`, top: `${(1 - p[P.LFO_CUT]) * 100}%` }} />
      </div>
      <div className="knobs">
        {MACROS.map((m) => <Knob key={m.i} index={m.i} label={m.label} tip={`${m.tip} · ${t.name}`} value={p[m.i]} onChange={(v) => props.onPad(m.i, v)} />)}
      </div>
      <div className="seg stut">
        {STUTTERS.map((s) => (
          <button key={s.beats} className={held === s.beats && props.repeat === s.beats ? "on" : ""} {...hold(s.beats)}
            title={`Hold to repeat the last ${s.label}`}>{s.label}</button>
        ))}
      </div>
    </section>
  );
}

/** A macro knob: drag up or down, or the arrow keys. While MIDI learn is on, touching it arms it for the next knob you move. */
function Knob(props: { index: number; label: string; tip: string; value: number; onChange(v: number): void }) {
  const [lo, hi] = RANGES[props.index];
  const x = (props.value - lo) / (hi - lo);
  const learn = useLearn();
  const armed = !learn.armed?.plug && learn.armed?.i === props.index;
  const set = (t: number) => props.onChange(lo + Math.min(Math.max(t, 0), 1) * (hi - lo));
  const from = useRef<{ y: number; x: number } | null>(null);
  return (
    <div className={learn.on ? (armed ? "knob learn armed" : "knob learn") : "knob"} title={props.tip}>
      <div className="dial" role="slider" tabIndex={0} aria-label={props.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(x * 100)}
        style={{ "--turn": `${-135 + x * 270}deg` } as React.CSSProperties}
        onPointerDown={(e) => { arm(props.index, false, props.label); e.currentTarget.setPointerCapture(e.pointerId); from.current = { y: e.clientY, x }; }}
        onPointerMove={(e) => { if (from.current && e.buttons & 1) set(from.current.x + (from.current.y - e.clientY) / 120); }}
        onPointerUp={() => { from.current = null; }}
        onFocus={() => arm(props.index, false, props.label)}
        onKeyDown={(e) => {
          const d = e.key === "ArrowUp" || e.key === "ArrowRight" ? 0.05 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -0.05 : 0;
          if (d) { e.preventDefault(); set(x + d); }
        }} />
      <span className="silk">{props.label}</span>
    </div>
  );
}

const laneName = (i: number) => (i === LANE_BEND ? "bend" : i === LANE_STUTTER ? "stutter" : paramName(i));

/** The track's automation lanes (recorded moves and a song's sweeps), each one clearable. */
function Moves({ lanes, onLanes }: { lanes: Lane[]; onLanes(lanes: Lane[]): void }) {
  if (!lanes.length) return <span className="dim keys-help">Arm columns, Record (R) and play the pads, knobs, stutters or bend: the moves are kept.</span>;
  return (
    <ul className="learn-map" aria-label="Automation on this track">
      {lanes.map((l) => (
        <li key={l.i}>Moves: {laneName(l.i)}
          <button className="ghost" onClick={() => onLanes(lanes.filter((x) => x.i !== l.i))} title={`Clear the ${laneName(l.i)} automation (undo brings it back)`}
            aria-label={`Clear ${laneName(l.i)} automation`}>×</button>
        </li>
      ))}
    </ul>
  );
}

/** MIDI learn: turn it on, touch a slider or knob, move a knob. */
function Learn() {
  const l = useLearn();
  return (<>
    <div className="seg" style={{ justifySelf: "start" }}>
      <button className={l.on ? "on" : ""} aria-pressed={l.on} onClick={() => setLearning(!l.on)}
        title="Touch any slider or knob, then move a knob or fader on your MIDI controller">MIDI learn</button>
    </div>
    {l.on && <span className="dim keys-help">{l.armed ? `Move a knob for ${l.armed.label}…` : "Touch a slider or knob…"}</span>}
    <ul className="learn-map" aria-label="MIDI mappings">
      {l.map.map((m) => (
        <li key={m.cc}>CC {m.cc} → {m.plug ? `plugin slider ${m.plug.id}` : paramName(m.i)}
          {l.on && <button className="ghost" onClick={() => forget(m.cc)} title={`Forget CC ${m.cc}`} aria-label={`Forget CC ${m.cc}`}>×</button>}
        </li>
      ))}
    </ul>
  </>);
}
