// Playing live, on many tracks at once, in three layers. On top, one stutter for the whole song (its V B N M keys
// printed). Then a card per track: its pad (up: wobble depth; across: brightness, the analog filter's cutoff or, on an
// FM voice, the track's low-pass), three studio knobs with their values and a stutter that repeats that track alone.
// Under them a strip named for the selected track: its bend wheel, wobble rate, kept moves and MIDI learn. Stutter
// and bend are the performance (not saved); the pad, the knobs and the wobble rate move the patch, so they record
// into undo like a slider. While recording, the moves on every armed card (none armed: the selected track's) also go
// into that track's automation, so the take plays back the way it was played.
import { useRef, useState } from "react";
import { P, BEND_RANGE, LANE_BEND, LANE_STUTTER, LFO_DIV_LABELS, RANGES } from "../engine/params.ts";
import type { Lane, TrackDoc } from "../project.ts";
import { arc, on as dialAt, SWEEP, THROW } from "../room/desk.ts";
import { toneAt, toneSays } from "../tone.ts";
import { arm, armTone, forget, paramName, setLearning, useLearn } from "./learn.ts";

/** Stutter slices, in beats, with the key that holds each. */
export const STUTTERS: { beats: number; label: string; key: string }[] = [
  { beats: 1, label: "1/4", key: "V" }, { beats: 0.5, label: "1/8", key: "B" },
  { beats: 0.25, label: "1/16", key: "N" }, { beats: 0.125, label: "1/32", key: "M" },
];
/** The LFO_SYNC divisions worth a button on stage. */
const RATES = [3, 4, 5, 6, 7, 8];

/** A card's knobs after Tone: track params that sound on every FM and analog voice, with how each reads out. */
const MACROS: { i: number; label: string; tip: string; rest: number; show(v: number): string }[] = [
  { i: P.SEND, label: "Space", tip: "How much goes to Space, the shared reverb and delay", rest: 0, show: (v) => `${Math.round(v * 100)}%` },
  { i: P.GAIN, label: "Level", tip: "The track's level", rest: 0.7, show: (v) => (v < 0.001 ? "-inf" : `${(20 * Math.log10(v)).toFixed(1)} dB`) },
];
/** How far an FM track's pad closes its low-pass at the far left: hi-cut 0.7, about 160 Hz. */
const FM_DARK = 0.7;

/** Who holds a stutter button: a card's track, or `-1` the shared bar. */
type Held = { track: number; beats: number } | null;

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
  /** A card's stutter: repeats that track alone. */
  onRepeat(track: number, beats: number): void;
  /** The shared stutter, the V B N M keys': repeats every track. */
  onRepeatAll(beats: number): void;
  onBend(semis: number): void;
  onParam(i: number, v: number): void;
  /** A pad or knob move on a track: heard now, kept as automation while recording if the track takes moves. */
  onPad(track: number, i: number, v: number): void;
  /** A track's Tone knob turned: -1 dark, 0 the middle, 1 thin, null both filters open. Heard and kept as a pad's move is. */
  onTone(track: number, x: number | null): void;
  /** The selected track's automation, with a lane taken out. */
  onLanes(lanes: Lane[]): void;
}) {
  const { onParam } = props;
  const t = props.tracks[props.selected];
  const p = t.params;
  const [held, setHeld] = useState<Held>(null);
  const hold = (track: number, beats: number) => {
    const go = (b: number) => { setHeld(b ? { track, beats: b } : null); if (track < 0) props.onRepeatAll(b); else props.onRepeat(track, b); };
    return {
      onPointerDown: (e: React.PointerEvent) => { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); go(beats); },
      onPointerUp: () => go(0),
      onPointerCancel: () => go(0),
    };
  };
  // the shared bar lights for its own hold and for the keys (which hold nothing here)
  const allOn = (beats: number) => props.repeat === beats && (held === null || held.track < 0);
  const armedCount = props.armed.length;
  return (
    <div className="perform-view">
      <div className="perf-stutter" role="group" aria-label="Stutter on every track">
        <span className="perf-stutter-name">Stutter <span className="dim">· all tracks</span></span>
        <div className="seg">
          {STUTTERS.map((s) => (
            <button key={s.beats} className={allOn(s.beats) ? "on" : ""} {...hold(-1, s.beats)}
              title={`Hold (or ${s.key}) to repeat the last ${s.label} on every track`}>{s.label}<kbd>{s.key}</kbd></button>
          ))}
        </div>
        <span className="dim perf-armed">{armedCount ? `${armedCount} armed` : `Rec keeps ${t.name}'s moves`}</span>
      </div>
      <div className="perf-cols" role="group" aria-label="Perform on every track">
        {props.tracks.map((tr, k) => (
          <Column key={k} track={tr} index={k} color={props.colors[k]} selected={props.selected === k} armed={props.armed.includes(k)}
            records={props.armed.length ? props.armed.includes(k) : props.selected === k}
            stutter={(s) => ({ on: held?.track === k && held.beats === s && props.repeat === s, ...hold(k, s) })}
            onArm={(on) => props.onArm(k, on)} onSelect={() => props.onSelect(k)} onPad={(i, v) => props.onPad(k, i, v)} onTone={(x) => props.onTone(k, x)} />
        ))}
      </div>
      <section className="perform" style={{ "--track": props.colors[props.selected] } as React.CSSProperties} aria-label={`Perform on ${t.name}`}>
        <div className="perf-strip-head">
          <span className="perf-dot" aria-hidden="true" />
          <span className="perf-strip-name">{t.name}</span>
          <span className="dim">selected track</span>
          <button className="ghost perf-tip" aria-label="How Perform works"
            title={"Arm cards (the dot), Record (R) and play the pads, knobs, stutters or bend: the moves are kept on those tracks (none armed: the selected one).\nV B N M hold the shared stutter. MIDI: the pitch wheel bends ±2; mapped knobs move the selected track."}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="12" r="10" /><path d="M12 16v-4" /><path d="M12 8h.01" />
            </svg>
          </button>
        </div>
        <BendWheel semis={props.bend} onBend={props.onBend} />
        <div className="col">
          <span className="silk">Wobble rate</span>
          <div className="seg">
            {RATES.map((r) => (
              <button key={r} className={(p[P.LFO_SYNC] | 0) === r ? "on" : ""}
                onClick={() => { onParam(P.LFO_SYNC, r); if (p[P.LFO_CUT] < 0.05) onParam(P.LFO_CUT, 0.4); }}>{LFO_DIV_LABELS[r]}</button>
            ))}
          </div>
        </div>
        <div className="col">
          <span className="silk">Kept moves</span>
          <Moves lanes={t.auto ?? []} onLanes={props.onLanes} />
        </div>
        <div className="col">
          <Learn />
        </div>
      </section>
    </div>
  );
}

/** One track's card: its colour and name (select it), the arm dot, its pad, its macro knobs and its own stutter. */
function Column(props: {
  track: TrackDoc; index: number; color: string; selected: boolean; armed: boolean; records: boolean;
  stutter(beats: number): { on: boolean } & Record<"onPointerDown" | "onPointerUp" | "onPointerCancel", (e: React.PointerEvent) => void>;
  onArm(on: boolean): void; onSelect(): void; onPad(i: number, v: number): void; onTone(x: number | null): void;
}) {
  const { track: t } = props;
  const p = t.params;
  const analog = p[P.MODE] >= 0.5;
  const tone = { hicut: p[P.HICUT], locut: p[P.LOCUT] };
  const learn = useLearn();
  const pad = useRef<HTMLDivElement>(null);
  const drag = (e: React.PointerEvent) => {
    if (e.type === "pointerdown") (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    else if (!(e.buttons & 1)) return;
    const r = pad.current!.getBoundingClientRect();
    const x = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
    const y = Math.min(Math.max(1 - (e.clientY - r.top) / r.height, 0), 1);
    if (analog) props.onPad(P.CUTOFF, 0.15 + x * 0.7);
    else props.onPad(P.HICUT, (1 - x) * FM_DARK);
    props.onPad(P.LFO_CUT, y);
  };
  const brightX = analog ? (p[P.CUTOFF] - 0.15) / 0.7 : 1 - p[P.HICUT] / FM_DARK;
  const across = analog ? "cutoff" : "low-pass";
  return (
    <section className={props.selected ? "perf-col on" : "perf-col"} style={{ "--track": props.color } as React.CSSProperties} aria-label={`${t.name} card`}
      data-track={props.index}>
      <div className="perf-head">
        <span className="perf-dot" aria-hidden="true" />
        <button className="perf-name" onClick={props.onSelect} title={`Select ${t.name}: the strip below (bend, wobble rate, MIDI knobs) follows it`}>{t.name}</button>
        <button className={props.armed ? "arm on" : props.records ? "arm takes" : "arm"} aria-pressed={props.armed} aria-label={`Arm ${t.name}`}
          title={props.armed ? `Armed: Rec keeps ${t.name}'s moves` : props.records ? `Rec keeps ${t.name}'s moves (selected, nothing armed)` : `Arm ${t.name}: Rec keeps its moves`}
          onClick={() => props.onArm(!props.armed)} />
      </div>
      <div className="xy" ref={pad} onPointerDown={drag} onPointerMove={drag} role="slider" aria-label={`${t.name} pad: wobble depth up, brightness (${across}) across`}
        aria-valuenow={Math.round(p[P.LFO_CUT] * 100)} title={`Up: wobble depth · across: brightness, the ${analog ? "filter's cutoff" : "track's low-pass"}`}>
        <span className="axis up">Wobble</span>
        <span className="axis across">Bright</span>
        <div className="puck" style={{ left: `${Math.min(Math.max(brightX, 0), 1) * 100}%`, top: `${(1 - p[P.LFO_CUT]) * 100}%` }} />
      </div>
      <div className="knobs desk-knobs">
        <Knob label="Tone" tip={`Left darkens (closes the hi-cut), right thins (opens the lo-cut), a double click clears both · ${t.name}`} x={(toneAt(tone) + 1) / 2} rest={0.5}
          lit={[[0.5 - tone.hicut / 2, 0.5], [0.5, 0.5 + tone.locut / 2]]} says={toneSays(tone)} armed={!!learn.armed?.tone} arm={armTone}
          onChange={(x) => props.onTone(Math.abs(x - 0.5) < 0.01 ? 0 : x * 2 - 1)} onRest={() => props.onTone(null)} />
        {MACROS.map((m) => {
          const [lo, hi] = RANGES[m.i], x = Math.min(Math.max((p[m.i] - lo) / (hi - lo), 0), 1), turn = (to: number) => props.onPad(m.i, lo + to * (hi - lo));
          return <Knob key={m.i} label={m.label} tip={`${m.tip} · ${t.name}`} x={x} rest={0} lit={[[0, x]]} says={m.show(p[m.i])}
            armed={!learn.armed?.plug && !learn.armed?.tone && learn.armed?.i === m.i} arm={() => arm(m.i, false, m.label)} onChange={turn} onRest={() => turn(m.rest)} />;
        })}
      </div>
      <div className="seg stut" role="group" aria-label={`Stutter ${t.name} alone`}>
        {STUTTERS.map((s) => {
          const { on, ...hold } = props.stutter(s.beats);
          return <button key={s.beats} className={on ? "on" : ""} {...hold} title={`Hold to repeat the last ${s.label} of ${t.name} alone`}>{s.label}</button>;
        })}
      </div>
    </section>
  );
}

/**
 * A macro knob, the desk's studio knob (src/room/desk.ts, desk-knob.css): mocha with cream marks, its value under it.
 * Drag up (or right), the arrows or the wheel a step, a double click back to its rest. While MIDI learn is on,
 * touching it arms it for the next knob you move.
 */
function Knob(props: {
  label: string; tip: string; says: string;
  /** Where it points, and where its zero mark is, 0..1 of its travel. */
  x: number; rest: number;
  /** The lit parts of its rim, from and to. */
  lit: [number, number][];
  armed: boolean; arm(): void; onChange(x: number): void; onRest(): void;
}) {
  const { x } = props;
  const learn = useLearn();
  const set = (to: number) => props.onChange(Math.min(Math.max(to, 0), 1));
  const deg = (at: number) => -SWEEP + at * 2 * SWEEP;
  const from = useRef<{ y: number; x: number; v: number } | null>(null);
  const [px, py] = dialAt(13, deg(x));
  return (
    <div className={learn.on ? (props.armed ? "desk-knob knob learn armed" : "desk-knob knob learn") : "desk-knob knob"} title={props.tip}>
      <span className="desk-label">{props.label}</span>
      <svg className="desk-dial" viewBox="0 0 48 48" role="slider" tabIndex={0} aria-label={props.label} aria-valuemin={0} aria-valuemax={100}
        aria-valuenow={Math.round(x * 100)} aria-valuetext={props.says}
        onPointerDown={(e) => { if (e.button !== 0) return; e.preventDefault(); props.arm(); e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.focus({ preventScroll: true }); from.current = { y: e.clientY, x: e.clientX, v: x }; }}
        onPointerMove={(e) => { const f = from.current; if (f) set(f.v + ((f.y - e.clientY) + (e.clientX - f.x)) / THROW * (e.shiftKey ? 0.25 : 1)); }}
        onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}
        onDoubleClick={props.onRest}
        onWheel={(e) => set(x + (e.deltaY < 0 ? 0.02 : -0.02))}
        onFocus={props.arm}
        onKeyDown={(e) => {
          const d = e.key === "ArrowUp" || e.key === "ArrowRight" ? 0.05 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -0.05 : 0;
          if (d) { e.preventDefault(); set(x + d); }
        }}>
        <defs><radialGradient id="desk-mocha" cx="40%" cy="32%" r="70%"><stop offset="0" stopColor="var(--mocha-hi)" /><stop offset="1" stopColor="var(--mocha-lo)" /></radialGradient></defs>
        <path className="rim" d={arc(22, -SWEEP, SWEEP)} />
        {Array.from({ length: 11 }, (_, i) => {
          const a = deg(i / 10), [x0, y0] = dialAt(17.5, a), [x1, y1] = dialAt(20, a);
          return <line key={i} className={i === props.rest * 10 ? "tick zero" : "tick"} x1={x0} y1={y0} x2={x1} y2={y1} />;
        })}
        {props.lit.map(([a, b], i) => b - a > 0.002 && <path key={i} className="travel" d={arc(22, deg(a), deg(b))} />)}
        <circle className="body" cx={24} cy={24} r={15} />
        <circle className="cap" cx={24} cy={24} r={10} />
        <line className="pointer" x1={24} y1={24} x2={px} y2={py} />
      </svg>
      <span className="desk-val">{props.says}</span>
    </div>
  );
}

/**
 * The bend: a keyboard's spring wheel. Drag it up or down (half its height is an octave), or hold an arrow key a
 * semitone at a time; let go and it springs back to the middle.
 */
function BendWheel({ semis, onBend }: { semis: number; onBend(semis: number): void }) {
  const from = useRef<{ y: number; h: number } | null>(null);
  const t = semis / BEND_RANGE; // -1..1
  return (
    <div className="bend-wheel-wrap">
      <div className="bend-wheel" role="slider" tabIndex={0} aria-label="Pitch bend" aria-orientation="vertical"
        aria-valuemin={-BEND_RANGE} aria-valuemax={BEND_RANGE} aria-valuenow={Number(semis.toFixed(1))}
        title="Bend the selected track: drag up or down, it springs back"
        style={{ "--bend": t } as React.CSSProperties}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { y: e.clientY, h: e.currentTarget.getBoundingClientRect().height }; }}
        onPointerMove={(e) => {
          const f = from.current;
          if (f) onBend(Math.round(Math.min(Math.max(((f.y - e.clientY) / (f.h / 2)) * BEND_RANGE, -BEND_RANGE), BEND_RANGE) * 10) / 10);
        }}
        onPointerUp={() => { from.current = null; onBend(0); }} onPointerCancel={() => { from.current = null; onBend(0); }}
        onKeyDown={(e) => {
          const d = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
          if (d) { e.preventDefault(); onBend(Math.min(Math.max(Math.round(semis) + d, -BEND_RANGE), BEND_RANGE)); }
        }}
        onKeyUp={(e) => { if (e.key === "ArrowUp" || e.key === "ArrowDown") onBend(0); }}
        onBlur={() => { if (semis) onBend(0); }}>
        <span className="bend-grip" />
      </div>
      <span className="silk">Bend {semis > 0 ? "+" : ""}{semis.toFixed(1)}</span>
    </div>
  );
}

const laneName = (i: number) => (i === LANE_BEND ? "bend" : i === LANE_STUTTER ? "stutter" : paramName(i));

/** The track's automation lanes (recorded moves and a song's sweeps), each one clearable. */
function Moves({ lanes, onLanes }: { lanes: Lane[]; onLanes(lanes: Lane[]): void }) {
  if (!lanes.length) return <span className="dim keys-help">None yet: arm, Record and play.</span>;
  return (
    <ul className="learn-map perf-moves" aria-label="Automation on this track">
      {lanes.map((l) => (
        <li key={l.i}>{laneName(l.i)}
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
        <li key={m.cc}>CC {m.cc} → {m.plug ? `plugin slider ${m.plug.id}` : m.tone ? "tone" : paramName(m.i)}
          {l.on && <button className="ghost" onClick={() => forget(m.cc)} title={`Forget CC ${m.cc}`} aria-label={`Forget CC ${m.cc}`}>×</button>}
        </li>
      ))}
    </ul>
  </>);
}
