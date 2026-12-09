// Figure `chain-map` (the Tour's "The whole chain on one page", #7509 brief 14): one zoomable map from an electron to a
// crowd. Eleven stops along the signal's way, each a district holding every Tour page and every Learn lesson about that
// size of thing. Nothing here is a hand-copied list: the pages are the Tour's own (TOUR, its import.meta.glob) and the
// lessons are every Learn path's (LEARN_PATHS: the set-up course, How it works, Explore), so a page or lesson that lands
// later shows up by itself, at the stop its own words name (`stopOf`). Drag to move, pinch or Ctrl+wheel or the buttons
// to zoom, tap a stop to fly into it. Zoomed out, a stop shows its name and count; zoomed in, every page and lesson is a
// link. An electron runs the path; Play the chain makes it ring each stop as it passes, a plain sine at the electron
// growing overtones to a full tone at the crowd, where a hush of cheering joins in. Nothing sounds before that tap.
// Presets: data-stop="<stop id>" (start flown into that stop). The host's data-zoom, data-stop and data-far say the state.
import { LEARN_PATHS, pathLessons } from "../../paths.ts";
import { TOUR, tourHref } from "../../tour/tour.ts";
import type { MountFigure } from "./index.ts";
import { ELECTRON, figureFrame, frameLoop, legendItem, note, palette, setReadout } from "./figure-ui.ts";
import { toneWave, toySound } from "./toy-kit.ts";

/** One stop on the way from the electron to the crowd: its size, and the words that put a page or lesson there. */
export interface Stop { id: string; name: string; size: string; words: readonly string[] }

export const STOPS: readonly Stop[] = [
  { id: "electron", name: "An electron", size: "10⁻¹⁵ m", words: ["electron", "electricity", "charge"] },
  { id: "atom", name: "An atom", size: "0.1 nm", words: ["atom", "shell", "band", "quantum", "photon", "tunnel", "tunnelling", "energy level"] },
  { id: "silicon", name: "Silicon", size: "1 nm", words: ["silicon", "crystal", "doping", "conductor", "insulator", "semiconductor", "plastic"] },
  { id: "junction", name: "A junction", size: "1 µm", words: ["junction", "diode", "breakdown", "led", "zener", "one-way"] },
  { id: "transistor", name: "A transistor", size: "10 µm", words: ["transistor", "fet", "mosfet", "gate", "channel", "tube", "triode", "amplify", "amplifies", "amplifier"] },
  { id: "circuit", name: "A circuit", size: "1 cm", words: ["voltage", "current", "resistor", "ohm", "capacitor", "series", "parallel", "push", "inductor", "hum", "decibel", "loud", "op-amp", "filter", "gain", "buffer", "swing", "lamp"] },
  { id: "board", name: "A board", size: "10 cm", words: ["board", "schematic", "route", "routing", "layout", "fab", "solder", "firmware", "midi", "microcontroller", "adc", "sample", "numbers", "layer", "plane"] },
  { id: "pedal", name: "A pedal", size: "15 cm", words: ["pedal", "clip", "clipping", "distort", "distortion", "squash", "tone", "drive", "guitar", "sounds like"] },
  { id: "amp", name: "An amp and a stack", size: "1 m", words: ["amp", "rail", "heat", "speaker", "stack", "cab", "load", "transformer"] },
  { id: "room", name: "A room", size: "5 m", words: ["room", "pa", "xlr", "rack", "mic", "jam", "practice", "studio", "deck", "mix", "beat", "robot", "synth", "friend", "account", "air", "agent"] },
  { id: "crowd", name: "The crowd", size: "100 m", words: ["big stage", "crowd", "festival", "field", "event", "outdoor"] },
];

/** Titles whose words point two ways, placed by hand: a lesson id or a Tour page id → its stop. Anything not here is
 *  placed by its own words, so this stays short. */
const PLACED: Readonly<Record<string, string>> = { fet: "transistor", "quantum-to-stage": "electron" };

// a whole word (or its plural, -ing, -ed); not the "amp" in "op-amp"
const hits = (text: string, w: string) => (text.match(new RegExp(`(?<![\\w-])${w.replace(/-/g, "\\-")}(s|es|ing|ed)?(?![\\w-])`, "gi")) ?? []).length;
/** The stop a page or lesson sits at: the one its words name most, its title's words counting three times (the
 *  bigger stop on a tie, since a thing is named for where it ends up), else the room. */
export function stopOf(id: string, title: string, rest: string): Stop {
  const placed = STOPS.find((s) => s.id === PLACED[id]);
  if (placed) return placed;
  const scores = STOPS.map((s) => s.words.reduce((n, w) => n + 3 * hits(title, w) + hits(rest, w), 0));
  let at = -1;
  scores.forEach((v, i) => { if (v > 0 && v >= (scores[at] ?? 0)) at = i; });
  return at >= 0 ? STOPS[at]! : STOPS.find((s) => s.id === "room")!;
}

/** One place on the map: a Tour page or a lesson, with where it opens. */
export interface Place { id: string; kind: "tour" | "lesson" | "explore"; name: string; href: string; stop: string }

/** The Tour page this map is the front of: it is the map, so it isn't on it. */
export const SELF = "whole-chain";

/** Every Tour page (but the one this map sits on) and every Learn lesson, each at its stop. */
export function places(): Place[] {
  const tour = TOUR.filter((p) => p.id !== SELF).map((p): Place => ({ id: `tour-${p.id}`, kind: "tour", name: p.title, href: tourHref(p.id), stop: stopOf(p.id, p.title, `${p.promise} ${p.description}`).id }));
  const seen = new Set<string>();
  const lessons = LEARN_PATHS.flatMap((path) => pathLessons(path).flatMap((l): Place[] => {
    if (seen.has(l.href)) return [];
    seen.add(l.href);
    return [{ id: `lesson-${l.id}`, kind: path.level === "explore" ? "explore" : "lesson", name: l.name, href: l.href, stop: stopOf(l.id, l.name, l.does).id }];
  }));
  return [...tour, ...lessons];
}

// A minor pentatonic up from A2, one step a stop
const STEPS = [0, 3, 5, 7, 10];
const pitch = (i: number) => 110 * 2 ** ((12 * Math.floor(i / STEPS.length) + STEPS[i % STEPS.length]!) / 12);
/** The tone at stop i of n: a bare sine at the electron, more overtones each stop, a full tone at the crowd. */
const parts = (i: number, n: number) => { const t = i / (n - 1); return [0, 1, 0.6 * t, 0.4 * t, 0.28 * t, 0.18 * t * t, 0.12 * t * t]; };
/** Seconds for the electron to run the whole path, and the zoom it can't go past either way. */
const LAP = 22, MAX_K = 2.6;
/** Under this zoom a stop is a name and a count; over it, its pages and lessons are words you can read. */
const FAR = 0.6;
/** A district's width, and the gap between, in map pixels. */
const DW = 280, GAP = 70;

const CSS = `
.cm-view { position: relative; overflow: hidden; height: clamp(360px, 68vh, 620px); border-radius: 10px; background: var(--qs-bg, #111315); touch-action: none; cursor: grab; outline: none; }
.cm-view:focus-visible { box-shadow: 0 0 0 2px var(--qs-main, #b5774a); }
.cm-view.cm-drag { cursor: grabbing; }
.cm-world { position: absolute; left: 0; top: 0; transform-origin: 0 0; display: grid; gap: ${GAP}px; padding: ${GAP / 2}px; }
.cm-world.cm-fly { transition: transform .45s cubic-bezier(.2,.7,.2,1); }
.cm-path { position: absolute; left: 0; top: 0; pointer-events: none; overflow: visible; }
.cm-stop { position: relative; width: ${DW}px; box-sizing: border-box; border: 1px solid var(--qs-line, #2a2f33); border-radius: 18px; padding: 12px; background: var(--qs-panel, #191c1f); display: grid; gap: 6px; align-content: start; transition: border-color .2s; }
.cm-stop[data-ring] { border-color: var(--qs-main, #b5774a); }
.cm-stop[data-ring]::after { content: ""; position: absolute; inset: -6px; border-radius: 24px; border: 2px solid var(--qs-main, #b5774a); opacity: 0; animation: cm-halo .7s ease-out; pointer-events: none; }
@keyframes cm-halo { 0% { opacity: .9; } 100% { opacity: 0; } }
.lf .cm-head { all: unset; cursor: pointer; display: grid; gap: 2px; border-radius: 10px; padding: 2px 4px; }
.lf .cm-head:focus-visible { outline: 2px solid var(--qs-main, #b5774a); }
.cm-head b { font: 800 22px/1.1 var(--q-thin, system-ui, sans-serif); color: var(--qs-text, #eef1f2); }
.cm-head small { font: 600 12px var(--q-thin, system-ui, sans-serif); color: var(--qs-soft, #99a2a7); letter-spacing: .04em; font-variant-numeric: tabular-nums; }
.cm-count { display: none; font: 700 15px var(--q-thin, system-ui, sans-serif); color: var(--qs-soft, #99a2a7); }
.cm-list { display: grid; grid-template-columns: 1fr 1fr; gap: 5px; }
.lf .cm-place { display: block; min-width: 0; font: 600 12px/1.25 var(--q-thin, system-ui, sans-serif); color: var(--qs-text, #eef1f2); text-decoration: none; border: 1px solid var(--qs-line, #2a2f33); border-radius: 8px; padding: 5px 7px; background: var(--qs-bg, #111315); overflow-wrap: anywhere; transition: color .2s; }
.lf .cm-place:hover, .lf .cm-place:focus-visible { border-color: var(--qs-main, #b5774a); outline: none; }
.lf .cm-place[data-kind=tour] { grid-column: 1 / -1; background: var(--qs-main, #b5774a); color: var(--qs-on-main, #111315); border-color: var(--qs-main, #b5774a); font-size: 13px; }
.lf .cm-place[data-kind=explore] { border-style: dashed; border-color: ${ELECTRON}; }
.cm-far .cm-head b { font-size: 34px; }
.cm-far .cm-count { display: block; }
.lf .cm-far .cm-place { color: transparent; pointer-events: none; }
.lf .cm-far .cm-place[data-kind=tour] { color: transparent; }
.cm-zoom { display: flex; flex-wrap: wrap; gap: 6px; }
@media (prefers-reduced-motion: reduce) { .cm-world.cm-fly { transition: none; } .cm-stop[data-ring]::after { animation: none; } }
`;

// lucide (ISC): zoom-in, zoom-out, maximize
const icon = (body: string) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const ZOOM_IN = icon('<circle cx="11" cy="11" r="8"/><line x1="21" x2="16.65" y1="21" y2="16.65"/><line x1="11" x2="11" y1="8" y2="14"/><line x1="8" x2="14" y1="11" y2="11"/>');
const ZOOM_OUT = icon('<circle cx="11" cy="11" r="8"/><line x1="21" x2="16.65" y1="21" y2="16.65"/><line x1="8" x2="14" y1="11" y2="11"/>');
const WHOLE = icon('<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>');

export const mount: MountFigure = (el, { still }) => {
  const all = places();
  const f = figureFrame(el, "A zoomable map from one electron to the crowd, with every Tour page and every lesson at its stop");
  const style = document.createElement("style");
  style.textContent = CSS;
  f.root.prepend(style);

  const view = document.createElement("div"), world = document.createElement("div");
  view.className = "cm-view";
  view.tabIndex = 0;
  view.setAttribute("aria-label", "The map. Drag to move, plus and minus to zoom, Tab to each page and lesson.");
  world.className = "cm-world";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.classList.add("cm-path");
  svg.setAttribute("aria-hidden", "true");
  const line = document.createElementNS("http://www.w3.org/2000/svg", "path"), dot = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  line.setAttribute("fill", "none");
  line.style.stroke = "var(--qs-soft, #99a2a7)";
  line.setAttribute("stroke-width", "6");
  line.setAttribute("stroke-linecap", "round");
  line.setAttribute("stroke-dasharray", "2 14");
  dot.setAttribute("r", "9");
  dot.setAttribute("fill", ELECTRON);
  svg.append(line, dot);
  world.append(svg);
  view.append(world);
  f.pic.append(view);

  // the districts: laid out in a snake, so the path runs left to right, down, right to left
  const narrow = () => f.pic.clientWidth < 620;
  const stops = STOPS.map((s, i) => {
    const box = document.createElement("section"), head = document.createElement("button"), list = document.createElement("div"), count = document.createElement("span");
    box.className = "cm-stop";
    box.dataset.stop = s.id;
    head.type = "button";
    head.className = "cm-head";
    head.innerHTML = `<small>${String(i + 1).padStart(2, "0")} · ${s.size}</small>`;
    const name = document.createElement("b");
    name.textContent = s.name;
    head.append(name);
    head.setAttribute("aria-label", `Fly into ${s.name}`);
    head.addEventListener("click", () => { fly(i); ring(i); });
    list.className = "cm-list";
    const mine = all.filter((p) => p.stop === s.id).sort((a, b) => (a.kind === "tour" ? 0 : 1) - (b.kind === "tour" ? 0 : 1));
    for (const p of mine) {
      const a = document.createElement("a");
      a.className = "cm-place";
      a.href = p.href;
      a.dataset.kind = p.kind;
      a.dataset.place = p.id;
      a.textContent = p.name;
      a.addEventListener("focus", () => { if (k < FAR) fly(i); });
      list.append(a);
    }
    const tours = mine.filter((p) => p.kind === "tour").length;
    count.className = "cm-count";
    count.textContent = `${tours ? `${tours} Tour page${tours > 1 ? "s" : ""} · ` : ""}${mine.length - tours} lesson${mine.length - tours === 1 ? "" : "s"}`;
    box.append(head, count, list);
    world.append(box);
    return box;
  });
  const layout = () => {
    const cols = narrow() ? 2 : 4;
    world.style.gridTemplateColumns = `repeat(${cols}, ${DW}px)`;
    stops.forEach((b, i) => {
      const row = Math.floor(i / cols), at = i % cols;
      b.style.gridRow = String(row + 1);
      b.style.gridColumn = String((row % 2 ? cols - at : at + 1));
    });
    // the path through each stop's name
    const pts = stops.map((b) => [b.offsetLeft + DW / 2, b.offsetTop + 34] as const);
    line.setAttribute("d", pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" "));
    svg.setAttribute("width", String(world.offsetWidth));
    svg.setAttribute("height", String(world.offsetHeight));
    return pts;
  };

  // pan and zoom: the world's transform is translate(x, y) scale(k), in the view's pixels
  let x = 0, y = 0, k = 1, at = -1;
  const fit = () => Math.min(view.clientWidth / world.offsetWidth, view.clientHeight / world.offsetHeight);
  const wide = () => view.clientWidth / world.offsetWidth;
  const clamp = () => {
    const w = world.offsetWidth * k, h = world.offsetHeight * k, vw = view.clientWidth, vh = view.clientHeight;
    x = w <= vw ? (vw - w) / 2 : Math.min(0, Math.max(vw - w, x));
    y = h <= vh ? (vh - h) / 2 : Math.min(0, Math.max(vh - h, y));
  };
  const apply = (smooth = false) => {
    k = Math.min(MAX_K, Math.max(fit(), k));
    clamp();
    world.classList.toggle("cm-fly", smooth && !still);
    world.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
    const far = k < FAR;
    world.classList.toggle("cm-far", far);
    el.dataset.zoom = k.toFixed(2);
    el.dataset.far = far ? "1" : "0";
    el.dataset.stop = at >= 0 ? STOPS[at]!.id : "";
    setReadout(f, [["Stops", String(STOPS.length)], ["Tour pages", String(all.filter((p) => p.kind === "tour").length)], ["Lessons", String(all.filter((p) => p.kind !== "tour").length)], ["Zoom", `× ${k.toFixed(2)}`]]);
  };
  /** Zooms by `by` about a point in the view (its middle by default). */
  const zoom = (by: number, cx = view.clientWidth / 2, cy = view.clientHeight / 2, smooth = false) => {
    const k2 = Math.min(MAX_K, Math.max(fit(), k * by));
    x = cx - ((cx - x) * k2) / k;
    y = cy - ((cy - y) * k2) / k;
    k = k2;
    at = -1;
    apply(smooth);
  };
  /** Flies into stop i: its district fills the view's width, its top at the top. */
  const fly = (i: number) => {
    const b = stops[i]!;
    k = Math.min(MAX_K, Math.max(FAR + 0.05, Math.min((view.clientWidth - 24) / DW, 1.4)));
    x = view.clientWidth / 2 - (b.offsetLeft + DW / 2) * k;
    y = 12 - b.offsetTop * k;
    at = i;
    apply(true);
  };
  const whole = () => { k = wide(); x = 0; y = 0; at = -1; apply(true); };

  // pointers: one drags, two pinch
  const down = new Map<number, { x: number; y: number }>();
  let moved = 0;
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = 0;
    if (down.size === 2) view.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    const was = down.get(e.pointerId);
    if (!was) return;
    if (down.size === 1) {
      const dx = e.clientX - was.x, dy = e.clientY - was.y;
      moved += Math.abs(dx) + Math.abs(dy);
      if (moved > 6) { view.classList.add("cm-drag"); if (!view.hasPointerCapture(e.pointerId)) view.setPointerCapture(e.pointerId); }
      x += dx; y += dy; at = -1;
      apply();
    } else if (down.size === 2) {
      const [a, b] = [...down.values()], other = a === was ? b! : a!;
      const r = view.getBoundingClientRect();
      const d0 = Math.hypot(was.x - other.x, was.y - other.y), d1 = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      moved += 99;
      if (d0 > 0) zoom(d1 / d0, (e.clientX + other.x) / 2 - r.left, (e.clientY + other.y) / 2 - r.top);
    }
    down.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onUp = (e: PointerEvent) => { down.delete(e.pointerId); if (!down.size) view.classList.remove("cm-drag"); };
  // a drag ends without opening the link it started on
  const onClick = (e: MouseEvent) => { if (moved > 6) { e.preventDefault(); e.stopPropagation(); } };
  const onWheel = (e: WheelEvent) => {
    if (!e.ctrlKey && !e.metaKey) return; // a plain wheel scrolls the page; Ctrl (a trackpad pinch) zooms
    e.preventDefault();
    const r = view.getBoundingClientRect();
    zoom(Math.exp(-e.deltaY / 300), e.clientX - r.left, e.clientY - r.top);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.target !== view) return;
    const pan = 60;
    if (e.key === "+" || e.key === "=") zoom(1.25, undefined, undefined, true);
    else if (e.key === "-") zoom(0.8, undefined, undefined, true);
    else if (e.key === "ArrowLeft") { x += pan; apply(); }
    else if (e.key === "ArrowRight") { x -= pan; apply(); }
    else if (e.key === "ArrowUp") { y += pan; apply(); }
    else if (e.key === "ArrowDown") { y -= pan; apply(); }
    else if (e.key === "0") whole();
    else return;
    e.preventDefault();
  };
  view.addEventListener("pointerdown", onDown);
  view.addEventListener("pointermove", onMove);
  view.addEventListener("pointerup", onUp);
  view.addEventListener("pointercancel", onUp);
  view.addEventListener("click", onClick, true);
  view.addEventListener("wheel", onWheel, { passive: false });
  view.addEventListener("keydown", onKey);
  f.onDispose(() => {
    view.removeEventListener("pointerdown", onDown); view.removeEventListener("pointermove", onMove);
    view.removeEventListener("pointerup", onUp); view.removeEventListener("pointercancel", onUp);
    view.removeEventListener("click", onClick, true); view.removeEventListener("wheel", onWheel); view.removeEventListener("keydown", onKey);
  });

  const zoomRow = document.createElement("div");
  zoomRow.className = "cm-zoom";
  const button = (svgIcon: string, words: string, on: () => void, id: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.zoom = id;
    b.innerHTML = svgIcon;
    b.append(words);
    b.addEventListener("click", on);
    zoomRow.append(b);
  };
  button(ZOOM_IN, "Zoom in", () => zoom(1.5, undefined, undefined, true), "in");
  button(ZOOM_OUT, "Zoom out", () => zoom(1 / 1.5, undefined, undefined, true), "out");
  button(WHOLE, "Whole chain", whole, "whole");
  f.controls.append(zoomRow);

  // the electron on the path, and the sound it makes passing each stop
  let pts = layout(), run = 0, last = -1;
  const lengths = pts.map((_, i) => (i ? Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]) : 0));
  const total = () => lengths.reduce((a, b) => a + b, 0) || 1;
  const place = (s: number) => {
    let d = (s % 1) * total(), i = 1;
    while (i < pts.length - 1 && d > lengths[i]!) { d -= lengths[i]!; i++; }
    const t = Math.min(1, d / (lengths[i] || 1)), [x0, y0] = pts[i - 1]!, [x1, y1] = pts[i]!;
    dot.setAttribute("cx", String(x0 + (x1 - x0) * t));
    dot.setAttribute("cy", String(y0 + (y1 - y0) * t));
    return t >= 0.999 ? i : i - 1;
  };
  let out: AudioNode | null = null;
  const chime = (ctx: AudioContext, i: number) => {
    if (!out) return;
    const now = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.setPeriodicWave(toneWave(ctx, parts(i, STOPS.length)));
    o.frequency.value = pitch(i);
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(0.55, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    o.connect(g).connect(out);
    o.start(now);
    o.stop(now + 1.7);
    if (STOPS[i]!.id !== "crowd") return;
    // the crowd: a short swell of cheering, noise kept under 2 kHz
    const len = Math.floor(ctx.sampleRate * 2), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let n = 0; n < len; n++) d[n] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), lp = ctx.createBiquadFilter(), ng = ctx.createGain();
    src.buffer = buf;
    lp.type = "lowpass";
    lp.frequency.value = 1800;
    ng.gain.setValueAtTime(0, now);
    ng.gain.linearRampToValueAtTime(0.35, now + 0.5);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 2);
    src.connect(lp).connect(ng).connect(out);
    src.start(now);
  };
  const flash = (i: number) => {
    const b = stops[i]!;
    delete b.dataset.ring;
    void b.offsetWidth;
    b.dataset.ring = "";
    setTimeout(() => { delete b.dataset.ring; }, 700);
  };
  const sound = toySound(f, "Play the chain", (_ctx, o) => {
    out = o;
    run = 0; last = -1;
    return () => { out = null; };
  });
  const ring = (i: number) => {
    flash(i);
    const ctx = sound.live();
    if (ctx) chime(ctx, i);
  };
  place(0);
  frameLoop(f, still, (dt) => {
    run += dt / LAP;
    const i = place(run);
    if (i !== last) {
      last = i;
      if (out) ring(i);
    }
  });

  const pal = palette();
  legendItem(f, pal.main, "band", "Tour page");
  legendItem(f, pal.soft, "box", "Lesson");
  legendItem(f, ELECTRON, "dash", "Explore lesson, with a toy");
  note(f, "Drag to move. Pinch, Ctrl and the wheel, or the buttons zoom. Tap a stop's name to fly in, then tap any page or lesson to open it.");

  const watch = new ResizeObserver(() => {
    pts = layout();
    pts.forEach((p, i) => { lengths[i] = i ? Math.hypot(p[0] - pts[i - 1]![0], p[1] - pts[i - 1]![1]) : 0; });
    if (at >= 0) fly(at); else apply();
  });
  watch.observe(f.pic);
  f.onDispose(() => watch.disconnect());

  const start = STOPS.findIndex((s) => s.id === el.dataset.stop);
  k = wide();
  if (start >= 0) fly(start); else apply();
  return f.dispose;
};
