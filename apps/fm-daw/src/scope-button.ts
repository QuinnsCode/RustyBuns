// The scope anywhere (#6551): one symbol on every page that makes sound, which floats an oscilloscope of what this page
// plays (scope-tap.ts's list). Closed there is no analyser and no drawing loop. Also in Cmd+K and WebMCP. Beside it sits
// the busy chip (#6939): a small icon once the audio's load stays high, or the load as a number if you choose. Its box is
// always there at one width, so showing, hiding or changing it moves nothing.
import { addCommands } from "@rustybuns/util/commands";
import { loadWords, onLoad, warnStep, type Warn } from "./audio-load.ts";
import { iconSvg } from "./paths.ts";
import { watchHeard } from "./scope-tap.ts";
import { token } from "./tokens.ts";
import "./scope-button.css";

// lucide (ISC): audio-waveform
const ICON = '<path d="M2 13a2 2 0 0 0 2-2V7a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0V4a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0v-4a2 2 0 0 1 2-2"/>';
// lucide (ISC): activity
const BUSY = '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>';
const SIZE = 2048, SPAN = SIZE / 2;
const PERCENT_KEY = "qollab-studio:load-percent";
const BUSY_WORDS = "This machine is busy: the sound may crackle. Other programs (agents, builds) are taking the computer's time.";

/** The busy chip: hidden until the load stays high, or always the load as a percent with `qollab_load_percent` on. */
function loadChip() {
  const chip = document.createElement("button");
  chip.id = "q-load"; chip.type = "button";
  chip.innerHTML = `${iconSvg(BUSY, 14)}<span></span>`;
  const words = chip.querySelector("span")!;
  let warn: Warn = { on: false, since: null }, load = 0;
  const percent = () => localStorage.getItem(PERCENT_KEY) === "1";
  const draw = () => {
    const num = percent();
    words.textContent = loadWords(load);
    chip.toggleAttribute("data-percent", num);
    chip.toggleAttribute("data-warn", warn.on);
    chip.toggleAttribute("data-show", num || warn.on);
    const tip = `${warn.on ? BUSY_WORDS : "Audio load: how close the sound is to crackling."} ${loadWords(load)} now. Press to ${num ? "hide the number" : "show it as a number"}.`;
    chip.title = tip; chip.setAttribute("aria-label", tip);
  };
  const setPercent = (on: boolean) => { if (on) localStorage.setItem(PERCENT_KEY, "1"); else localStorage.removeItem(PERCENT_KEY); draw(); };
  chip.addEventListener("mousedown", (e) => e.preventDefault());
  chip.addEventListener("click", (e) => { e.stopPropagation(); setPercent(!percent()); });
  addEventListener("storage", (e) => { if (e instanceof StorageEvent && e.key === PERCENT_KEY) draw(); });
  onLoad((v) => { load = v; warn = warnStep(warn, v, performance.now()); draw(); });
  draw();
  const state = () => ({ load, warn: warn.on, percent: percent(), shown: chip.hasAttribute("data-show"), text: chip.hasAttribute("data-percent") ? words.textContent : "" });
  return { chip, setPercent, percent, state };
}

/** The button sits in the decks' header while the decks are up (their own page, or over the jam room), else beside the
 * room pill (way.ts) on a page that has one, else in the top-right corner; given `into`, in that element of the page's own. */
export function mountScope(o: { into?: string } = {}) {
  if (document.getElementById("q-scope")) return;
  const button = document.createElement("button");
  button.id = "q-scope"; button.type = "button"; button.title = "Scope: what you hear"; button.innerHTML = iconSvg(ICON, 18);
  button.setAttribute("aria-label", "Scope: what you hear"); button.setAttribute("aria-pressed", "false");
  const canvas = document.createElement("canvas");
  canvas.id = "q-scope-view"; canvas.width = 480; canvas.height = 220; canvas.hidden = true;
  canvas.setAttribute("aria-label", "Oscilloscope");
  const busy = loadChip();
  // the chip and the button dock as one
  const bar = document.createElement("span");
  bar.id = "q-scope-bar"; bar.append(busy.chip, button);

  const taps = new Map<AudioNode, AnalyserNode>();
  const buf = new Float32Array(SIZE), mix = new Float32Array(SIZE);
  let unwatch: (() => void) | null = null, frame = 0, peak = 0;

  const tap = (node: AudioNode, on: boolean) => {
    const had = taps.get(node);
    if (on && !had) {
      const a = new AnalyserNode(node.context, { fftSize: SIZE });
      node.connect(a);
      taps.set(node, a);
    } else if (!on && had) {
      try { node.disconnect(had); } catch { /* the page already took it apart */ }
      taps.delete(node);
    }
  };

  /** What the taps hear now, summed into `mix`; its peak. Read by each frame and by the harness, so a slow frame never
   * leaves the harness an old peak. */
  const measure = () => {
    mix.fill(0);
    for (const a of taps.values()) {
      if (a.context.state !== "running") continue; // a stopped context keeps its last block
      a.getFloatTimeDomainData(buf);
      for (let i = 0; i < SIZE; i++) mix[i]! += buf[i]!;
    }
    peak = 0;
    for (const v of mix) peak = Math.max(peak, Math.abs(v));
    return peak;
  };

  const draw = () => {
    frame = requestAnimationFrame(draw);
    measure();
    // start on a rising zero crossing, so a held note stands still
    let from = 1;
    while (from < SPAN && !(mix[from - 1]! < 0 && mix[from]! >= 0)) from++;
    if (from === SPAN) from = 0;
    const g = canvas.getContext("2d");
    if (!g) return;
    const { width: w, height: h } = canvas, gain = 1 / Math.max(0.1, peak); // quiet sounds are drawn up to 10x
    g.clearRect(0, 0, w, h);
    g.lineWidth = 1; g.strokeStyle = token("--qs-text") + "29";
    g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
    g.lineWidth = 3; g.strokeStyle = token("--qs-main");
    g.beginPath();
    for (let i = 0; i < SPAN; i++) g.lineTo((i / (SPAN - 1)) * w, h / 2 - mix[from + i]! * gain * (h / 2 - 8));
    g.stroke();
  };

  /** Open it under or over the button, whichever side has the room, and inside the window. */
  const place = () => {
    const b = button.getBoundingClientRect(), w = canvas.offsetWidth, h = canvas.offsetHeight;
    canvas.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, b.left + b.width / 2 - w / 2))}px`;
    canvas.style.top = `${b.top > innerHeight / 2 ? b.top - h - 8 : b.bottom + 8}px`;
  };

  const show = (on: boolean) => {
    if (on === !canvas.hidden) return;
    canvas.hidden = !on;
    button.setAttribute("aria-pressed", String(on));
    if (on) { place(); unwatch = watchHeard(tap); draw(); return; }
    unwatch?.(); unwatch = null;
    cancelAnimationFrame(frame);
    for (const node of [...taps.keys()]) tap(node, false);
    peak = 0;
  };
  const flip = () => show(canvas.hidden === true);

  // the page's own keys and pointer lock carry on: the button takes no focus (Space stays play) and its click stays here
  button.addEventListener("mousedown", (e) => e.preventDefault());
  button.addEventListener("click", (e) => { e.stopPropagation(); flip(); });
  addEventListener("resize", () => { if (!canvas.hidden) place(); });

  document.body.append(bar, canvas);
  const hosts = o.into ? ["#dj header", o.into] : ["#dj header"];
  const dock = () => {
    const host = hosts.map((h) => document.querySelector(h)).find((e) => e?.getClientRects().length);
    if (host) {
      bar.className = "q-scope-in"; bar.removeAttribute("style");
      if (bar.parentElement !== host) host.append(bar);
      return;
    }
    const way = document.getElementById("qs-way");
    if (way?.style.position === "relative") { bar.className = "q-scope-in"; way.style.marginLeft = "0"; if (bar.nextElementSibling !== way) way.before(bar); return; }
    bar.className = "";
    if (bar.parentElement !== document.body) document.body.append(bar);
    const r = way?.getBoundingClientRect();
    if (!r?.width) return;
    bar.style.top = `${r.top + (r.height - 36) / 2}px`;
    bar.style.right = `${document.documentElement.clientWidth - r.left + 6}px`;
  };
  // pages draw their headers and pills after this runs, and the decks come and go: look again until each is found, and
  // each time one of them changes size (shown or hidden)
  const resized = new ResizeObserver(dock), found = new Set<Element>();
  const wanted = [...hosts, "#qs-way"];
  const look = () => {
    let fresh = false;
    for (const sel of wanted) {
      const e = document.querySelector(sel);
      if (e && !found.has(e)) { found.add(e); resized.observe(e); fresh = true; }
    }
    if (fresh) dock();
  };
  new MutationObserver(look).observe(document.body, { childList: true, subtree: true });
  look();
  addEventListener("resize", dock);

  addCommands([{ name: "qollab_scope", title: "Scope on or off", group: "Sound", description: "Show or hide the oscilloscope of what this page plays.",
    execute: () => { flip(); return { open: !canvas.hidden }; } },
  { name: "qollab_load_percent", title: "Audio load as a number", group: "Sound", icon: "activity",
    description: "Always show the audio's load (how close the sound is to crackling) as a percent beside the scope, or go back to the small warning that shows only when the machine is busy.",
    execute: () => { busy.setPercent(!busy.percent()); return { percent: busy.percent() }; } }]);
  // for `bun run probe` and the journey test
  Object.assign(window, { qscope: { state: () => ({ open: !canvas.hidden, taps: taps.size, peak: canvas.hidden ? peak : measure() }), load: busy.state } });
}
