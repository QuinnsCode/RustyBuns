// Tuning the system on the page (#7578): the measurement mic on its tripod where you set it down (O), and at the desk
// the measurement screen (V) on the show's card: B runs pink noise through the PA, 1 to 3 pick the RTA, the transfer
// function or the subs against the tops, [ ] step the sub channel's delay. The plots are drawn from `measure` when
// something changes, never per frame and never in the audio thread. show-view.ts owns the card and calls these.
import * as THREE from "three";
import { type Answer, type World } from "../sim.ts";
import { ALIGNED_DB, MIC_Y, SUB_STEP_MS, VIEWS, type Tune, measure, newTune, placeMic, setNoise, stepSubDelay, tuneState } from "./tune.ts";

const W = 260, H = 120;
const x = (hz: number) => (Math.log10(hz / 20) / 3) * W;
const path = (hz: readonly number[], v: readonly number[], y: (v: number) => number, keep: (i: number) => boolean = () => true) => {
  let d = "", pen = false;
  hz.forEach((f, i) => { if (!keep(i)) return void (pen = false); d += `${pen ? "L" : "M"}${x(f).toFixed(1)} ${y(v[i]!).toFixed(1)}`; pen = true; });
  return d;
};
const grid = [100, 1000, 10000].map((f) => `<line x1=${x(f)} x2=${x(f)} y1=0 y2=${H} style="stroke:var(--ink-soft);stroke-width:.4;stroke-dasharray:2 2"/>`).join("");
const svg = (body: string, label: string) =>
  `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${label}" style="display:block;margin:3px 0;background:rgba(0,0,0,.04)">${grid}${body}</svg>`;
const line = (d: string, color: string, width = 1.4) => `<path d="${d}" style="fill:none;stroke:${color};stroke-width:${width}"/>`;

/** A loop of pink noise (Paul Kellet's filter on white noise), quiet, from the desk. */
function pinkNoise() {
  let ctx: AudioContext | null = null, src: AudioBufferSourceNode | null = null;
  return {
    set(on: boolean) {
      if (!on) { src?.stop(); src = null; return; }
      if (src || typeof AudioContext === "undefined") return;
      ctx ??= new AudioContext();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate), d = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < d.length; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926;
      }
      const gain = ctx.createGain();
      gain.gain.value = 0.12;
      src = ctx.createBufferSource();
      src.buffer = buf; src.loop = true;
      src.connect(gain).connect(ctx.destination);
      src.start();
      void ctx.resume();
    },
    close() { src?.stop(); void ctx?.close(); },
  };
}

/** A tripod with the mic on top, where it stands. */
function tripod(): THREE.Group {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x1d1b18, roughness: 0.6 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, MIC_Y), m);
  pole.position.y = MIC_Y / 2;
  g.add(pole);
  for (let k = 0; k < 3; k++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.75), m), a = (k * 2 * Math.PI) / 3;
    leg.position.set(Math.cos(a) * 0.18, 0.33, Math.sin(a) * 0.18);
    leg.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    g.add(leg);
  }
  const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.2).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0.6, roughness: 0.3 }));
  mic.position.set(0, MIC_Y, 0.08);
  g.add(mic);
  g.visible = false;
  return g;
}

export function tuneView(scene: THREE.Scene, getWorld: () => World) {
  const tune: Tune = newTune(), noise = pinkNoise(), stand = tripod();
  scene.add(stand);
  let open = false, cacheKey = "", cached: ReturnType<typeof measure> = null;
  const read = () => {
    const pa = getWorld().items.filter((i) => /^(sub|top)-/.test(i.key)).map((i) => [i.x, i.y, i.z]);
    const k = JSON.stringify([tune.mic, tune.noise, tune.subDelayMs, pa]);
    if (k !== cacheKey) { cacheKey = k; cached = measure(getWorld(), tune); }
    return cached;
  };
  const mic = (): Answer => {
    const a = placeMic(getWorld(), tune);
    if (a.ok && tune.mic) { stand.position.set(tune.mic.x, 0, tune.mic.z); stand.rotation.y = getWorld().you.yaw; stand.visible = true; }
    return a;
  };
  const setNoiseOn = (on: boolean, live: boolean) => { const a = setNoise(tune, on, live); noise.set(tune.noise); return a; };

  /** The measurement screen's lines for the card. */
  function lines(): string[] {
    const head = `<b>Measure</b> ${VIEWS.map((v, i) => (v === tune.view ? `<b>${i + 1} ${v}</b>` : `${i + 1} ${v}`)).join(", ")}`;
    const delay = `Sub delay <b>${tune.subDelayMs.toFixed(2)} ms</b> <small>[ ] step it</small>`;
    if (!tune.mic) return [head, `<span class=warn>No mic out: walk out front and press O where it should listen</span>`, delay];
    if (!tune.noise) return [head, `<span class=warn>Pink noise off: B</span>`, delay];
    const m = read();
    if (!m) return [head, delay];
    const a = m.align, ok = a.bestDb - a.sumDb < ALIGNED_DB;
    let plot: string;
    if (tune.view === "rta") {
      const bw = W / m.rta.hz.length;
      plot = svg(m.rta.hz.map((f, i) => { const h = Math.max(0, Math.min(H, ((m.rta.db[i]! - 40) / 60) * H)); return `<rect x=${(i * bw + 0.5).toFixed(1)} y=${(H - h).toFixed(1)} width=${(bw - 1).toFixed(1)} height=${h.toFixed(1)} style="fill:var(--spot)"/>`; }).join(""), "RTA, 1/3 octave");
    } else if (tune.view === "transfer") {
      const top = Math.max(...m.all.magDb), mag = (v: number) => Math.min(H / 2, ((top + 3 - v) / 40) * (H / 2)), ph = (v: number) => H / 2 + ((180 - v) / 360) * (H / 2);
      plot = svg(line(path(m.all.hz, m.all.coherence, (c) => (1 - c) * (H / 2)), "var(--ink-soft)", 0.8) + line(path(m.all.hz, m.all.magDb, mag), "var(--spot-ink)") + line(path(m.all.hz, m.all.phaseDeg, ph), "var(--blue)", 1), "Transfer function: magnitude, coherence, phase");
    } else {
      // The subs and the tops on their own, phase, where each is within 20 dB of the other: they should meet at the crossover.
      const both = (i: number) => Math.abs(m.subs.magDb[i]! - m.tops.magDb[i]!) < 20, ph = (v: number) => ((180 - v) / 360) * H;
      const xo = `<line x1=${x(a.crossoverHz)} x2=${x(a.crossoverHz)} y1=0 y2=${H} style="stroke:var(--ink);stroke-width:.8"/>`;
      plot = svg(xo + line(path(m.subs.hz, m.subs.phaseDeg, ph, both), "var(--spot-ink)") + line(path(m.tops.hz, m.tops.phaseDeg, ph, both), "var(--blue)"), "Phase of the subs and the tops at the crossover");
    }
    const late = a.misalignMs >= 0 ? `subs ${a.misalignMs.toFixed(1)} ms late` : `subs ${(-a.misalignMs).toFixed(1)} ms early`;
    return [
      head, plot,
      tune.view === "align" ? `<small><span style="color:var(--spot-ink)">subs</span> / <span style="color:var(--blue)">tops</span> phase at ${a.crossoverHz} Hz: ${a.phaseGapDeg}° apart</small>` : `<small>${tune.view === "rta" ? "what the mic hears, 25 Hz to 20 kHz" : "desk against mic: level, coherence, phase"}</small>`,
      delay,
      ok ? `<span class=pass>Subs and tops lined up</span> <small>${late}</small>` : `<span class=trip>${(a.sumDb - a.bestDb).toFixed(1)} dB thin at the crossover</span> <small>${late}</small>`,
    ];
  }

  return {
    get open() { return open; },
    /** A key before doors; true when tuning used it. At the desk with the screen open, 1-3 and [ ] are the screen's. */
    key(code: string, atDesk: boolean, live: boolean): boolean {
      if (live) return false;
      if (code === "KeyO") return mic(), true;
      if (!atDesk) return false;
      if (code === "KeyV") return (open = !open), true;
      if (code === "KeyB") return setNoiseOn(!tune.noise, live), true;
      if (!open) return false;
      const n = Number(code.replace("Digit", ""));
      if (code.startsWith("Digit") && n >= 1 && n <= VIEWS.length) return (tune.view = VIEWS[n - 1]!), true;
      if (code === "BracketLeft" || code === "BracketRight") return stepSubDelay(tune, code === "BracketLeft" ? -SUB_STEP_MS : SUB_STEP_MS, live), true;
      return false;
    },
    lines,
    hint: () => (open ? "1-3 view, [ ] sub delay, B pink noise, O mic here, V close" : "V measure the PA"),
    /** Doors: the noise stops. */
    doors() { setNoiseOn(false, true); open = false; },
    aligned: () => tuneState(getWorld(), tune).aligned,
    state: () => ({ ...tuneState(getWorld(), tune), open }),
    /** The harness's hands: the mic where you stand, the noise, the sub delay, the view. */
    hands: {
      mic,
      noise: (on: boolean, live: boolean) => setNoiseOn(on, live),
      delay: (ms: number, live: boolean) => stepSubDelay(tune, ms, live),
      view(v: (typeof VIEWS)[number]) { tune.view = v; open = true; },
    },
    dispose() { noise.close(); scene.remove(stand); },
  };
}
