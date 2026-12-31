// One track's sound: FM (algorithm, four operators), analog (saws and sub,
// filter, LFO), a plucked string, a struck bar or blown brass, then the drum-ish extras
// (pitch envelope, noise) and the mix.
import { useRef } from "react";
import { ALGOS, OPS, P, LFO_DIV_LABELS } from "../engine/params.ts";
import type { TrackDoc } from "../project.ts";
import { SOUNDS, type Sound } from "../sounds.ts";
import { machineVoice, type MachineVoice } from "../machine-knobs.ts";
import { Slider } from "./Slider.tsx";

export function PatchEditor(props: {
  track: TrackDoc;
  color: string;
  /** `group`: changes with the same one are one undo step (a "drag:" group: one gesture, however long it pauses); left out, a param's own. */
  onParam(i: number, v: number, group?: string): void;
  onRandom(): void;
  onReset(): void;
  onAudition(): void;
  onSound(s: Sound): void;
  /** What plays the track (the track menu), beside the title. */
  head?: React.ReactNode;
  /** Every track's name and which one this is, for the sidechain's "Duck under" (no picker without it). */
  duck?: { names: string[]; self: number };
}) {
  const { track: t, onParam } = props;
  const p = t.params;
  const algo = ALGOS[p[P.ALGO] | 0];
  const mode = Math.round(p[P.MODE]);
  const fm = mode === 0;
  const machine = machineVoice(t);
  return (
    <section className="patch" style={{ "--track": props.color } as React.CSSProperties} aria-label={`${t.name} sound`}>
      <header className="patch-head">
        <h2>{t.name} <span className="dim">· {VOICES[mode].role}</span></h2>
        {props.head}
        <div className="seg" role="radiogroup" aria-label="Voice">
          {VOICES.map((x, i) => (
            <button key={x.name} role="radio" aria-checked={mode === i} className={mode === i ? "on" : ""} title={x.role} onClick={() => onParam(P.MODE, i)}>{x.name}</button>
          ))}
        </div>
        <label className="field inline"><span className="silk">Sound</span>
          <select value="" onChange={(e) => { const x = SOUNDS[Number(e.currentTarget.value)]; if (x) props.onSound(x); }}>
            <option value="" disabled>Load a sound…</option>
            {[...new Set(SOUNDS.map((x) => x.group))].map((g) => (
              <optgroup key={g} label={g}>
                {SOUNDS.map((x, i) => x.group === g && <option key={x.name} value={i}>{x.name}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        <div className="patch-actions">
          <button className="ghost" onClick={props.onAudition} title="Play the track's note">Audition</button>
          <button className="ghost" onClick={props.onRandom} title="A random patch, with levels kept safe">Randomize</button>
          <button className="ghost" onClick={props.onReset}>Reset</button>
        </div>
      </header>

      {machine && <MachineKnobs voice={machine} p={p} onParam={onParam} />}

      {mode === 1 ? <AnalogVoice p={p} onParam={onParam} /> : mode === 4 ? <BrassVoice p={p} onParam={onParam} /> : mode >= 2 ? <ModelVoice p={p} bar={mode === 3} onParam={onParam} /> : <>
      <div className="algos" role="radiogroup" aria-label="Algorithm">
        {ALGOS.map((a, i) => (
          <button key={a.name} role="radio" aria-checked={(p[P.ALGO] | 0) === i}
            className={(p[P.ALGO] | 0) === i ? "algo on" : "algo"} onClick={() => onParam(P.ALGO, i)}>
            <strong>{a.name}</strong><span>{a.diagram}</span>
          </button>
        ))}
      </div>

      <div className="ops">
        {Array.from({ length: OPS }, (_, op) => {
          const carrier = (algo.carriers as readonly number[]).includes(op);
          return (
            <fieldset key={op} className={carrier ? "op carrier" : "op"}>
              <legend><span className="silk">Op {op + 1}</span> <span className="role">{carrier ? "carrier" : "modulator"}</span></legend>
              <Slider label="Ratio" index={P.ratio(op)} value={p[P.ratio(op)]} log unit="x" onChange={(v) => onParam(P.ratio(op), snapRatio(v))} />
              <Slider label={carrier ? "Level" : "Depth"} index={P.level(op)} value={p[P.level(op)]} onChange={(v) => onParam(P.level(op), v)} />
              <Slider label="Attack" index={P.attack(op)} value={p[P.attack(op)]} log unit="s" onChange={(v) => onParam(P.attack(op), v)} />
              <Slider label="Decay" index={P.decay(op)} value={p[P.decay(op)]} log unit="s" onChange={(v) => onParam(P.decay(op), v)} />
              <Slider label="Sustain" index={P.sustain(op)} value={p[P.sustain(op)]} onChange={(v) => onParam(P.sustain(op), v)} />
              <Slider label="Release" index={P.release(op)} value={p[P.release(op)]} log unit="s" onChange={(v) => onParam(P.release(op), v)} />
            </fieldset>
          );
        })}
      </div>
      </>}

      <div className="voice">
        <fieldset className="op">
          <legend><span className="silk">{fm ? "Op 4 feedback · pitch" : "Pitch"}</span></legend>
          {fm && <Slider label="Feedback" index={P.FEEDBACK} value={p[P.FEEDBACK]} onChange={(v) => onParam(P.FEEDBACK, v)} />}
          <Slider label="Pitch drop" index={P.PITCH_AMT} value={p[P.PITCH_AMT]} unit="st" onChange={(v) => onParam(P.PITCH_AMT, v)} />
          <Slider label="Pitch time" index={P.PITCH_DECAY} value={p[P.PITCH_DECAY]} log unit="s" onChange={(v) => onParam(P.PITCH_DECAY, v)} />
          {fm && <Slider label="Glide" index={P.GLIDE} value={p[P.GLIDE]} format={glide} onChange={(v) => onParam(P.GLIDE, v)} />}
        </fieldset>
        {fm && <fieldset className="op">
          <legend><span className="silk">LFO</span> <span className="role">on mod depth</span></legend>
          <Lfo p={p} onParam={onParam} />
          <Slider label="To depth" index={P.LFO_CUT} value={p[P.LFO_CUT]} onChange={(v) => onParam(P.LFO_CUT, v)} />
        </fieldset>}
        <fieldset className="op">
          <legend><span className="silk">Noise</span></legend>
          <Slider label="Level" index={P.NOISE} value={p[P.NOISE]} onChange={(v) => onParam(P.NOISE, v)} />
          <Slider label="Decay" index={P.NOISE_DECAY} value={p[P.NOISE_DECAY]} log unit="s" onChange={(v) => onParam(P.NOISE_DECAY, v)} />
          <Slider label="Tone" index={P.NOISE_TONE} value={p[P.NOISE_TONE]} onChange={(v) => onParam(P.NOISE_TONE, v)} />
        </fieldset>
        <fieldset className="op">
          <legend><span className="silk">Mix</span></legend>
          <Slider label="Gain" index={P.GAIN} value={p[P.GAIN]} onChange={(v) => onParam(P.GAIN, v)} />
          <Slider label="Pan" index={P.PAN} value={p[P.PAN]} unit="pan" onChange={(v) => onParam(P.PAN, v)} />
          <Slider label="Velocity" index={P.VEL} value={p[P.VEL]} onChange={(v) => onParam(P.VEL, v)} />
          <Slider label="Vel tone" index={P.VEL_TONE} value={p[P.VEL_TONE]} onChange={(v) => onParam(P.VEL_TONE, v)} />
          <Slider label="Drift" index={P.DRIFT} value={p[P.DRIFT]} onChange={(v) => onParam(P.DRIFT, v)} />
          <Slider label="Stack" index={P.STACK} value={p[P.STACK]} onChange={(v) => onParam(P.STACK, v)} />
          <Slider label="Send" index={P.SEND} value={p[P.SEND]} onChange={(v) => onParam(P.SEND, v)} />
          {props.duck && <Duck p={p} {...props.duck} onParam={onParam} />}
          <Choice label="Mod" value={p[P.CHORUS] | 0} names={["Off", "I", "II", "I+II", "Flange", "Phase", "Rotary", "Tremolo"]} onPick={(v) => onParam(P.CHORUS, v)}
            title="I, II and I+II: the 80s polysynth bucket-brigade chorus (slow, faster, a fast shallow shimmer). Flange: a short swept delay fed back. Phase: four swept allpasses. Rotary: an organ's spinning speaker horn at its slow speed. Tremolo: the sound swung side to side, as an electric piano's" />
        </fieldset>
      </div>
    </section>
  );
}

/** The old machine's own knobs over the patch below (src/machine-knobs.ts): one move sets every value behind it. */
function MachineKnobs({ voice, p, onParam }: { voice: MachineVoice; p: number[]; onParam(i: number, v: number, group: string): void }) {
  const STEPS = 1000;
  /** The move being made: a knob changes several params, and one move of it is one undo step. */
  const move = useRef("");
  return (
    <div className="voice machine-knobs">
      <fieldset className="op carrier">
        <legend><span className="silk">{voice.name}</span> <span className="role">machine knobs · accent is the step's velocity</span></legend>
        {voice.knobs.map((k) => {
          const toPos = (v: number) => k.log ? Math.log(v / k.min) / Math.log(k.max / k.min) : (v - k.min) / (k.max - k.min);
          const fromPos = (x: number) => k.log ? k.min * Math.pow(k.max / k.min, x) : k.min + x * (k.max - k.min);
          const v = k.get(p);
          return (
            <label key={k.label} className="fader" title={k.title}>
              <span className="silk">{k.label}</span>
              <input type="range" min={0} max={STEPS} step={1} aria-label={`${voice.name} ${k.label}`}
                value={Math.round(Math.min(Math.max(toPos(v), 0), 1) * STEPS)}
                onPointerDown={() => { move.current = `drag:knob:${performance.now()}`; }} onKeyDown={() => { move.current = ""; }}
                onChange={(e) => { for (const [i, x] of k.set(p, fromPos(Number(e.currentTarget.value) / STEPS))) onParam(i, x, move.current || `knob:${k.label}`); }} />
              <output>{k.format(v)}</output>
            </label>
          );
        })}
      </fieldset>
    </div>
  );
}

const hz = (x: number) => { const f = 20 * Math.pow(2, x * 10); return f < 1000 ? `${Math.round(f)} Hz` : `${(f / 1000).toFixed(1)} kHz`; };
const signed = (v: number) => `${v > 0 ? "+" : ""}${Math.round(v * 100)}%`;
const rate = (v: number) => (v < 1 ? `${(1 / v).toFixed(1)} s` : `${v.toFixed(1)} Hz`);

function AnalogVoice({ p, onParam }: { p: number[]; onParam(i: number, v: number): void }) {
  const s = (label: string, i: number, extra: { log?: boolean; unit?: string; format?: (v: number) => string } = {}) =>
    <Slider label={label} index={i} value={p[i]} {...extra} onChange={(v) => onParam(i, v)} />;
  const supersaw = p[P.SUPER] > 0;
  return (
    <div className="ops">
      <fieldset className="op carrier">
        <legend><span className="silk">Oscillators</span> <span className="role">{supersaw ? "supersaw" : "2 saws"} + sub</span></legend>
        {s("Level", P.level(0))}
        {s("Supersaw", P.SUPER, { format: (v) => (v === 0 ? "off" : `${Math.round(v * 100)}% mix`) })}
        {s("Detune", P.DETUNE, { format: supersaw ? (v) => `${Math.round(v * 100)}%` : (v) => `±${Math.round(v * 50)} ct` })}
        {!supersaw && s("Shape", P.WAVE, { format: (v) => (v === 0 ? "saw" : v === 1 ? "pulse" : `${Math.round(v * 100)}% pulse`) })}
        {!supersaw && s("PWM", P.PWM)}
        {s("Sub", P.SUB)}
        {s("Fold", P.FOLD, { format: (v) => (v === 0 ? "off" : `${Math.round(v * 100)}%`) })}
        {s("Glide", P.GLIDE, { format: glide })}
        {s("Drive", P.DRIVE)}
      </fieldset>
      <fieldset className="op carrier">
        <legend><span className="silk">Filter</span> <span className="role">{FILTERS[p[P.FILTER] | 0].role}</span></legend>
        <Choice label="Type" value={p[P.FILTER] | 0} names={FILTERS.map((f) => f.name)} onPick={(v) => onParam(P.FILTER, v)} />
        {s((p[P.FILTER] | 0) === 2 ? "Vowel" : "Cutoff", P.CUTOFF, { format: (p[P.FILTER] | 0) === 2 ? vowel : hz })}
        {s("Resonance", P.RES)}
        {s("Env amount", P.FENV_AMT, { format: signed })}
        {s("Env attack", P.FENV_ATTACK, { log: true, unit: "s" })}
        {s("Env decay", P.FENV_DECAY, { log: true, unit: "s" })}
      </fieldset>
      <fieldset className="op carrier">
        <legend><span className="silk">Amp</span> <span className="role">envelope</span></legend>
        {s("Attack", P.attack(0), { log: true, unit: "s" })}
        {s("Decay", P.decay(0), { log: true, unit: "s" })}
        {s("Sustain", P.sustain(0))}
        {s("Release", P.release(0), { log: true, unit: "s" })}
      </fieldset>
      <fieldset className="op">
        <legend><span className="silk">LFO</span> <span className="role">{p[P.LFO_SYNC] >= 1 ? "tempo-locked" : "free-running"}</span></legend>
        <Lfo p={p} onParam={onParam} />
        {s("To cutoff", P.LFO_CUT)}
        {s("To pitch", P.LFO_PITCH)}
      </fieldset>
    </div>
  );
}

const VOICES = [
  { name: "FM", role: "4-op FM" },
  { name: "Analog", role: "analog" },
  { name: "String", role: "plucked string" },
  { name: "Bar", role: "struck bar" },
  { name: "Brass", role: "blown brass" },
];
const glide = (v: number) => (v === 0 ? "off" : `${Math.round(v * 1000)} ms`);

/** Blown brass (params.ts MODE 4): the player, the horn in their hands and the section round them. */
function BrassVoice({ p, onParam }: { p: number[]; onParam(i: number, v: number): void }) {
  const s = (label: string, i: number, extra: { log?: boolean; unit?: string; format?: (v: number) => string } = {}) =>
    <Slider label={label} index={i} value={p[i]} {...extra} onChange={(v) => onParam(i, v)} />;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <div className="ops">
      <fieldset className="op carrier">
        <legend><span className="silk">Horn</span> <span className="role">lips, tube and bell</span></legend>
        {s("Level", P.level(0))}
        {s("Blown", P.CUTOFF, { format: (v) => (v < 0.35 ? `soft ${pct(v)}` : v > 0.7 ? `hard ${pct(v)}` : pct(v)) })}
        {s("Bell", P.WAVE, { format: (v) => (v < 0.25 ? "trumpet" : v < 0.75 ? "horn" : "low brass") })}
        {s("Section", P.DETUNE, { format: (v) => (v === 0 ? "soloist" : pct(v)) })}
        {s("Octave down", P.SUB)}
        {s("Drive", P.DRIVE)}
      </fieldset>
      <fieldset className="op carrier">
        <legend><span className="silk">Tongue</span> <span className="role">how a note starts and ends</span></legend>
        {s("Attack", P.attack(0), { log: true, unit: "s" })}
        {s("Crack", P.RES)}
        {s("Scoop", P.FENV_AMT, { format: signed })}
        {s("Buzz lag", P.FENV_ATTACK, { log: true, unit: "s" })}
        {s("Glide", P.GLIDE, { format: glide })}
        {s("Release", P.release(0), { log: true, unit: "s" })}
      </fieldset>
      <fieldset className="op">
        <legend><span className="silk">Vibrato</span> <span className="role">comes in on held notes</span></legend>
        <Lfo p={p} onParam={onParam} />
        {s("To pitch", P.LFO_PITCH)}
        {s("To blown", P.LFO_CUT)}
      </fieldset>
    </div>
  );
}

/** The plucked string and the struck bar (params.ts MODE 2, 3): op 1's decay and release are how long it rings. */
function ModelVoice({ p, bar, onParam }: { p: number[]; bar: boolean; onParam(i: number, v: number): void }) {
  const s = (label: string, i: number, extra: { log?: boolean; unit?: string; format?: (v: number) => string } = {}) =>
    <Slider label={label} index={i} value={p[i]} {...extra} onChange={(v) => onParam(i, v)} />;
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  return (
    <div className="ops">
      <fieldset className="op carrier">
        <legend><span className="silk">{bar ? "Bar" : "String"}</span> <span className="role">{bar ? "four modes, rung by a mallet" : "a delay line, plucked"}</span></legend>
        {s("Level", P.level(0))}
        {s(bar ? "Mallet" : "Pick", P.CUTOFF, { format: (v) => (v < 0.35 ? `soft ${pct(v)}` : v > 0.7 ? `hard ${pct(v)}` : pct(v)) })}
        {s("Top rings", P.RES, { format: (v) => (v < 0.35 ? (bar ? "wood" : "nylon") : v > 0.7 ? (bar ? "metal" : "steel") : pct(v)) })}
        {bar
          ? <Choice label="Bar" value={p[P.WAVE] >= 0.5 ? 1 : 0} names={["Tuned", "Free"]} onPick={(v) => onParam(P.WAVE, v)}
            title="Tuned: overtones cut to two octaves and three octaves and a third up, as a marimba's or vibraphone's. Free: the plain bar's ratios, as a glockenspiel's" />
          : s("Pick point", P.DETUNE, { format: (v) => (v < 0.15 ? "at the bridge" : v > 0.85 ? "the middle" : pct(v)) })}
      </fieldset>
      <fieldset className="op carrier">
        <legend><span className="silk">Ring</span> <span className="role">to silence (60 dB down)</span></legend>
        {s("Held", P.decay(0), { log: true, unit: "s" })}
        {s("Let go", P.release(0), { log: true, unit: "s" })}
        {s("Glide", P.GLIDE, { format: glide })}
      </fieldset>
    </div>
  );
}

const FILTERS = [
  { name: "SVF", role: "12 dB low-pass" },
  { name: "Ladder", role: "24 dB, saturating" },
  { name: "Vowel", role: "formants" },
  { name: "Diode", role: "24 dB, squelchy" },
];
const VOWELS = ["oo", "oh", "ah", "eh", "ee"];
const vowel = (x: number) => VOWELS[Math.min(Math.round(x * 4), 4)];

/** A small row of mutually exclusive buttons for an integer param. */
function Choice(props: { label: string; value: number; names: string[]; onPick(v: number): void; title?: string }) {
  return (
    <div className="fader" title={props.title}>
      <span className="silk">{props.label}</span>
      <div className="seg mini" role="radiogroup" aria-label={props.label}>
        {props.names.map((n, i) => (
          <button key={n} role="radio" aria-checked={props.value === i} className={props.value === i ? "on" : ""} onClick={() => props.onPick(i)}>{n}</button>
        ))}
      </div>
    </div>
  );
}

/** The sidechain: which track this one ducks under (the kick, so the bass pumps), and how far. A plugin track's Mix has it too. */
export function Duck({ p, names, self, onParam }: { p: number[]; names: string[]; self: number; onParam(i: number, v: number): void }) {
  const from = p[P.DUCK_FROM] | 0;
  return (<>
    <label className="fader" title="Sidechain: this track dips each time the other one plays, and comes back over 150 ms">
      <span className="silk">Duck under</span>
      <select aria-label="Duck under" value={from} onChange={(e) => {
        const v = Number(e.currentTarget.value);
        onParam(P.DUCK_FROM, v);
        if (v && p[P.DUCK] === 0) onParam(P.DUCK, 0.6); // picked with no depth yet: start where a pump is plainly heard
      }}>
        <option value={0}>None</option>
        {names.map((n, k) => k !== self && <option key={k} value={k + 1}>{k + 1} · {n}</option>)}
      </select>
      <output>{from ? "sidechain" : ""}</output>
    </label>
    {from > 0 && <Slider label="Duck" index={P.DUCK} value={p[P.DUCK]} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => onParam(P.DUCK, v)} />}
  </>);
}

/** The LFO both voices share: shape, rate or tempo division, restart on each note. */
function Lfo({ p, onParam }: { p: number[]; onParam(i: number, v: number): void }) {
  const sync = p[P.LFO_SYNC] | 0;
  return (<>
    <Choice label="Shape" value={p[P.LFO_SHAPE] | 0} names={["Sine", "Tri", "Saw", "Sq"]} onPick={(v) => onParam(P.LFO_SHAPE, v)} />
    <label className="fader">
      <span className="silk">Sync</span>
      <select value={sync} onChange={(e) => onParam(P.LFO_SYNC, Number(e.currentTarget.value))}>
        {LFO_DIV_LABELS.map((l, i) => <option key={l} value={i}>{i === 0 ? "Free (Hz)" : l}</option>)}
      </select>
      <output>{sync ? "tempo" : ""}</output>
    </label>
    {sync === 0 && <Slider label="Rate" index={P.LFO_RATE} value={p[P.LFO_RATE]} log format={rate} onChange={(v) => onParam(P.LFO_RATE, v)} />}
    <label className="check" title="Every note-on restarts the LFO, so a wobble starts with the note">
      <input type="checkbox" checked={p[P.LFO_RETRIG] >= 0.5} onChange={(e) => onParam(P.LFO_RETRIG, e.currentTarget.checked ? 1 : 0)} /> Restart on note
    </label>
  </>);
}

// Integer and classic DX ratios are where FM sounds musical; snap to them when close.
const NICE = [0.25, 0.5, 0.75, 1, 1.41, 1.5, 2, 2.5, 2.73, 3, 3.5, 3.91, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
function snapRatio(v: number) {
  for (const n of NICE) if (Math.abs(v - n) / n < 0.025) return n;
  return Math.round(v * 100) / 100;
}
