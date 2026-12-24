// QAmps: a head on its cab, the mic you drag across a speaker, and the pedalboards and plugins inside the amp: in its effects loop,
// after its gain and before its power tubes.
import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { check } from "@rustybuns/util/guard";
import { AMPS } from "../circuit/amps.ts";
import { BOARD_CABS } from "../amp/cabs.ts";
import { AMP_KNOBS, TREM_KNOBS, TrackAmp } from "../amp/track-amp.ts";
import type { AmpDevice } from "../stack.ts";
import { Dial } from "./PedalsWindow.tsx";

type Knob = (typeof AMP_KNOBS)[number] | (typeof TREM_KNOBS)[number];
export const LABEL: Record<Knob, string> = { gain: "Gain", bass: "Bass", mid: "Mid", treble: "Treble", master: "Master", rate: "Rate", depth: "Depth" };
export const headOf = (id: string) => AMPS.find((a) => a.id === id);
/** The knobs a head has: the tremolo's only where there is one. */
export const knobsOf = (id: string): Knob[] => [...AMP_KNOBS, ...(headOf(id)?.trem ? TREM_KNOBS : [])];

/** Columns and rows of speakers in a box. */
const SPEAKERS: Record<TrackAmp["cab"], [number, number]> = { "1x12": [1, 1], "2x12": [2, 1], "4x12": [2, 2] };
const CAB = { x: 380, y: 232, w: 440, h: 300 };
/** The speaker the mic is on: the first. */
function cone(cab: TrackAmp["cab"]) {
  const [cols, rows] = SPEAKERS[cab];
  return { x: CAB.x + CAB.w / cols / 2, y: CAB.y + CAB.h / rows / 2, r: Math.min(CAB.w / cols, CAB.h / rows) * 0.4 };
}

/** The head and its cab, drawn; `mic` draws the mic too. */
export function AmpArt({ amp, mic }: { amp: TrackAmp; mic?: boolean }) {
  const [cols, rows] = SPEAKERS[amp.cab], c = cone(amp.cab), knobs = knobsOf(amp.amp), at = c.x + (amp.mic / 10) * c.r;
  return (
    <>
      <rect {...{ x: CAB.x, y: CAB.y, width: CAB.w, height: CAB.h }} rx={8} className="q-amp-box" />
      {Array.from({ length: cols * rows }, (_, i) => {
        const x = c.x + (i % cols) * (CAB.w / cols), y = c.y + Math.floor(i / cols) * (CAB.h / rows);
        return <g key={i}><circle cx={x} cy={y} r={c.r} className="q-cone" /><circle cx={x} cy={y} r={c.r * 0.35} className="q-cap" /></g>;
      })}
      <rect x={380} y={60} width={440} height={164} rx={12} className="q-amp-box" />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={470 + i * 48} y={78} width={20} height={46} rx={9} className="q-tube" opacity={0.35 + amp.gain * 0.06} />)}
      <rect x={394} y={136} width={412} height={76} rx={8} className="q-plate" />
      <text x={406} y={180} fontSize={19} className="q-plate-text name">{headOf(amp.amp)?.name}</text>
      {knobs.map((k, i) => {
        const step = 264 / knobs.length, x = 536 + step * (i + 0.5);
        return <g key={k}><Dial x={x} y={166} r={knobs.length > 5 ? 15 : 19} v={amp[k]} /><text x={x} y={204} fontSize={12} className="q-plate-text">{LABEL[k]}</text></g>;
      })}
      {mic && (
        <g className="q-mic" data-mic="">
          <rect x={at - 40} y={c.y - 40} width={110} height={190} fill="transparent" />
          <path d={`M${at} ${c.y + 10}L${at + 34} ${c.y + 150}`} className="q-mic-stand" />
          <rect x={at - 13} y={c.y - 22} width={26} height={46} rx={12} className="q-mic-head" />
        </g>
      )}
    </>
  );
}

export function AmpEditor(props: { d: AmpDevice; onAmp(amp: TrackAmp, group?: string): void; /** The boards inside it, as cards. */ children: ReactNode }) {
  const { amp } = props.d, svg = useRef<SVGSVGElement>(null), [held, setHeld] = useState(false);
  const turn = (to: Partial<Record<keyof TrackAmp, string | number>>, group?: string) => { const next = check(TrackAmp, { ...amp, ...to }); if (next) props.onAmp(next, group); };
  const slide = (e: PointerEvent) => {
    const m = svg.current?.getScreenCTM();
    if (!held || !m) return;
    const c = cone(amp.cab), x = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()).x;
    turn({ mic: Math.max(0, Math.min(10, Math.round(((x - c.x) / c.r) * 100) / 10)) }, "mic");
  };
  const fader = (k: Knob | "mic", name: string) => (
    <label key={k} className="fader"><span className="silk">{name}</span>
      <input type="range" min={0} max={100} value={Math.round(amp[k] * 10)} aria-label={name} onChange={(e) => turn({ [k]: Number(e.currentTarget.value) / 10 }, k)} />
      <output>{amp[k].toFixed(1)}</output></label>
  );
  return (
    <div className="q-amps">
      <div className="q-scroll">
        <svg ref={svg} className="q-stage" viewBox="0 0 1200 560" preserveAspectRatio="xMidYMid slice" role="group" aria-label="Amp head, cab and mic"
          onPointerDown={(e) => { if (e.target instanceof Element && e.target.closest("[data-mic]")) { setHeld(true); e.currentTarget.setPointerCapture(e.pointerId); } }} onPointerMove={slide} onPointerUp={() => setHeld(false)} onPointerCancel={() => setHeld(false)}>
          <rect width={1200} height={400} className="q-wall" /><path d="M0 400H1200V560H0z" className="q-floor" /><path d="M180 560L300 430H900L1020 560z" className="q-rug" />
          <AmpArt amp={amp} mic />
        </svg>
      </div>
      <p className="dim">Drag the mic across the speaker: the middle is bright, the edge is dark.</p>
      <div className="q-under">
        <section><h3>Knobs</h3>{knobsOf(amp.amp).map((k) => fader(k, LABEL[k]))}{fader("mic", "Mic")}</section>
        <section>
          <h3>Amp head</h3>
          <div className="q-case">{AMPS.map((a) => <button key={a.id} className={a.id === amp.amp ? "ghost on" : "ghost"} aria-pressed={a.id === amp.amp} title={a.blurb} onClick={() => turn({ amp: a.id })}>{a.name}</button>)}</div>
          <h3>Cab</h3>
          <div className="q-case">{BOARD_CABS.map((c) => <button key={c} className={c === amp.cab ? "ghost on" : "ghost"} aria-pressed={c === amp.cab} onClick={() => turn({ cab: c })}>{c}</button>)}</div>
          <h3>Inside the amp</h3>
          <p className="dim">In its effects loop: after its gain, before its power tubes. Echo and reverb stay clear here.</p>
          {props.children}
        </section>
      </div>
    </div>
  );
}
