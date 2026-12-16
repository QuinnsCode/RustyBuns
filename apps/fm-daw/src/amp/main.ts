// Q Amp: one of the circuit amps on a stage, live. The riff on a loop or a guitar
// through the audio thread (worklet.ts), out to the speakers and to the stage
// screens (screens.ts). The amp head and cabinet are clear, so you see the tubes
// glow with what each stage is doing. The board view (board.ts) shows the circuit
// you are playing, and swaps its socketed parts live. The stage button puts the amp on a
// three.js stage (stage3d.ts, loaded only when it's on), the knobs on the panel under it;
// without WebGL the page stays 2D.
import { hear } from "../scope-tap.ts";
import "../brand.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./amp.css";
import workletUrl from "./worklet.ts?worker&url";
import { AmpThreads, type Threads } from "./threads.ts";
import { arr, check, num, nul, obj, oneOf, opt, or, rec, str } from "@rustybuns/util/guard";
import { AMPS, PEDALS, boardLinks, storedTurns, turnKey, type AmpDef, type Knobs } from "../circuit/amps.ts";
import { SCOPE_SAMPLES, nodeNumbers, type LoopSpec } from "@rustybuns/gear/circuit";
import { GEAR, STAGE, audibleChains, compile, heard, type Cable, type End, type Patch } from "../circuit/patch.ts";
import { FEEDBACK, cabledChain, cabledOrder, relay, spliceIn } from "./cabled.ts";
import { BoardKit, SPECS, autoRoute, freshKit, limits, wontFit, type Kit } from "./board-plan.ts";
import { boardPanel } from "./board-panel.ts";
import { patchView } from "./patch-view.ts";
import { riff } from "../circuit/riff.ts";
import { BoardView } from "./board.ts";
import { scopeNets } from "../circuit/builder.ts";
import { BuildSheet } from "../kit/sheet.ts";
import { icon } from "./icons.ts";
import { h, iconButton } from "./dom.ts";
import { benchSlot } from "./bench-slot.ts";
import { analysePanel } from "./analyse-panel.ts";
import { swapWontPlay } from "../circuit/bench.ts";
import { changedJson } from "../circuit/edits.ts";
import { isStockChip } from "../circuit/circuits.ts";
import { DEFAULT_DRIVE, keepParts, onParts, partsLooks, readParts } from "./parts-store.ts";
import { knob, type KnobEl } from "./knob.ts";
import { startMidi } from "../ui/input.ts";
import { MODES, Screen, lightLevels, topHz, hzLabel, type ScreenMode } from "./screens.ts";
import type { AmpSettings, ChainSlot, FromAmp } from "./messages.ts";
import type { MountedStage, StageAmp } from "./stage3d.ts";
import { AMP_LESSON } from "./lesson.ts";
import { mountLessonCard } from "../studio/lesson-card.ts";
import { oneAtATime, PageLesson } from "../studio/page-lesson.ts";
import { BUILD_LESSON, clipperNow } from "./build-lesson.ts";
import { AMP_SLOT, freshOrder, grip, isMachine, loadChip, MACHINES, moveTo, tidyOrder, type MachineId } from "./pedalboard.ts";
import { freshLoop, KnobsGuard, LoopGuard } from "./loop-state.ts";
import { addCommands } from "@rustybuns/util/commands";
import { mountShell } from "../shell.ts";
import { card, openInput, setCard, speakers, type CardInput } from "../sound-card.ts";
import { mountWay } from "../way.ts";
import { mountScope } from "../scope-button.ts";
import { rackHost } from "../rack/host.ts";
import { mountRack } from "../rack/view.ts";
import { rackCommands } from "../rack/commands.ts";
import { RackClose } from "../rack/open.ts";
import { myPedals } from "../kept-page.ts";
import { idOf } from "../kept.ts";
import { pacer, setText } from "../power-watch.ts";

const KEY = "q-amp";
const KNOB_NAMES: { key: keyof Knobs; label: string }[] = [
  { key: "gain", label: "Gain" }, { key: "bass", label: "Bass" }, { key: "mid", label: "Middle" }, { key: "treble", label: "Treble" }, { key: "master", label: "Master" }, { key: "noise", label: "Noise" },
  { key: "rate", label: "Rate" }, { key: "depth", label: "Depth" },
];
/** The bias tremolo's knobs, shown only on an amp that has one. */
const TREM_KNOBS: (keyof Knobs)[] = ["rate", "depth"];
const MODE_ICON: Record<ScreenMode, string> = { spectrum: "chart-column", analog: "activity", scope: "audio-waveform", focus: "scan-search" };
const MODE_IDS = MODES.map((m) => m.id);

const EndGuard = (v: unknown): End => { const [item, jack] = arr(str(20), 2, { min: 2 })(v); return [item, jack]; };
const CableGuard = obj({ from: EndGuard, to: EndGuard, kind: opt(oneOf(["instrument", "speaker", "xlr", "power"])) });
const Saved = obj({
  amp: str(20, { dflt: "lead" }),
  knobs: rec(KnobsGuard, 10),
  pedal: nul(str(20)),
  drive: rec(num(0, 10, 5), 32),
  bypass: oneOf([0, 1], 0),
  source: oneOf(["riff", "guitar"], "riff"),
  layout: oneOf(["wide", "split"], "split"),
  modes: arr(oneOf(MODE_IDS, "spectrum"), 2, { min: 2 }),
  level: num(-60, 0, -12),
  quality: oneOf(["hq", "eco"], "hq"),
  /** The board view open (1) or not. */
  board: oneOf([0, 1], 0),
  /** The amp on the three.js stage (1) or the flat page (0). */
  stage: oneOf([0, 1], 1),
  /** Each pedal's parts the player swapped: pedal id → socket → choice (circuits.ts `Swaps`). */
  swaps: or(rec(rec(str(12), 40), 32), {}),
  /** The mic on the cab: 0 the centre cap to 10 the cone's edge, and 0 on axis to 10 side on. */
  micAt: num(0, 10, 3),
  micAngle: num(0, 10, 0),
  /** The MIDI controller that rocks the wah's treadle: 11 is expression. */
  cc: num(0, 119, 11),
  loop: opt(LoopGuard),
  /** The cables on the stage; left out (a page saved before the patch) is the stage as it comes. */
  cables: opt(arr(CableGuard, 64, { drop: true })),
  /** The board's tiles in chain order, the amp one of them (pedalboard.ts); left out is a fresh board. */
  order: opt(arr(str(20), 32, { drop: true })),
  /** The pedals switched on, any number of them; left out is the one `pedal` of a page saved before the board. */
  lit: opt(arr(str(20), 32, { drop: true })),
  /** The tiles on the pedal rack (../rack/), bypassed ones too; one that is on is there whatever this says. */
  racked: opt(arr(str(20), 32, { drop: true })),
  /** The board preset last loaded or saved, by name. */
  preset: opt(str(40)),
  /** The board's size, power supply and Feedback loop knob (board-plan.ts). */
  kit: opt(BoardKit),
});
type State = Omit<ReturnType<typeof Saved>, "cables" | "order" | "lit" | "racked" | "preset" | "kit"> & { cables: Cable[]; order: string[]; lit: string[]; racked: string[]; preset: string; kit: Kit };

function loadState(): State {
  const fresh: State = {
    amp: "lead", knobs: Object.fromEntries(AMPS.map((a) => [a.id, { ...a.knobs }])), pedal: null,
    drive: { ...DEFAULT_DRIVE }, bypass: 0, source: "riff", layout: "split", modes: ["analog", "focus"], level: -12, quality: "hq", board: 0, stage: 1, swaps: {}, micAt: 3, micAngle: 0, cc: 11,
    loop: freshLoop(),
    cables: [...STAGE.cables],
    order: freshOrder(), lit: [], racked: [], preset: "", kit: freshKit(),
  };
  // The knobs and swaps are parts-store's: its copy wins over the one in an older save here.
  const parts = readParts();
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? check(Saved, JSON.parse(raw)) : null;
    if (saved) {
      const order = tidyOrder(saved.order ?? fresh.order);
      // A page saved when the pedalboard was one box: its pedals cabled in a row in the order its tiles were.
      const cables = saved.cables?.every((c) => [c.from, c.to].every(([item]) => GEAR[item])) ? saved.cables : relay(order, fresh.cables);
      return { ...saved, drive: parts.drive, swaps: parts.swaps, knobs: { ...fresh.knobs, ...saved.knobs }, loop: saved.loop ?? fresh.loop, cables, order, lit: saved.lit ?? (saved.pedal ? [saved.pedal] : []), racked: saved.racked ?? [], preset: saved.preset ?? "", kit: saved.kit ?? freshKit() };
    }
  } catch { /* private window or bad JSON: start fresh */ }
  return { ...fresh, drive: parts.drive, swaps: parts.swaps };
}
const S = loadState();
/** Circuit Lab's added, removed and rewired parts, by pedal: read here, never written (parts-store.ts). */
let edits = readParts().edits;
/** The page's store, and the knobs and swaps into parts-store only if they changed (so a save never undoes Circuit Lab's). */
const save = () => {
  if (following) return;
  // whatever is switched on is on the rack, and stays there when it is bypassed
  for (const id of [...S.lit, ...MACHINES.filter((m) => loopOf()[m].on)]) if (!S.racked.includes(id)) S.racked.push(id);
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* not kept, fine */ }
  keepParts({ drive: S.drive, swaps: S.swaps });
};
/** Taking up another window's save: nothing is written back, or the two would answer each other for ever. */
let following = false;
/** The mute in the shared bar's sound slot: the speakers silent, the level kept. */
let muted = false;
const loopOf = () => (S.loop ??= freshLoop());
const ampOf = (id: string): AmpDef => AMPS.find((a) => a.id === id) ?? AMPS[0];

/** Another page's window onto the rack (../rack/open.ts), and the source it asked to start on. */
const asked = new URLSearchParams(location.search).get("rack");
const framed = asked !== null && window.parent !== window;

// ---- audio ----
let ctx: AudioContext | null = null;
let node: AudioWorkletNode | null = null;
/** The rig on the audio thread, and split onto workers when that thread is over budget (threads.ts). */
let threads: AmpThreads | null = null;
let out: GainNode | null = null;
let analyser: AnalyserNode | null = null;
let riffNode: AudioBufferSourceNode | null = null;
let mic: CardInput | null = null;
/** What comes in, for the rack's input meter. */
let inMeter: AnalyserNode | null = null;
const inWave = new Float32Array(2048);
let meter: FromAmp = { t: "meter", levels: [], out: 0, load: 0, misses: 0 };
const dbToGain = (db: number) => (db <= -60 ? 0 : 10 ** (db / 20));

/** A machine at its knobs, or null when it is switched off. */
function machineSpec(kind: MachineId): LoopSpec | null {
  const l = loopOf();
  if (kind === "bbd") return l.bbd.on ? { kind: "bbd", mode: l.bbd.mode, rate: l.bbd.rate, depth: l.bbd.depth } : null;
  if (kind === "tape") return l.tape.on ? { kind: "tape", time: l.tape.time, repeats: l.tape.repeats, mix: l.tape.mix, heads: [1, 3] } : null;
  return l.spring.on ? { kind: "spring", dwell: l.spring.dwell, mix: l.spring.mix } : null;
}
/** The machines that are on, in board order. */
const loopSpecs = (): LoopSpec[] => S.order.flatMap((id) => (isMachine(id) ? machineSpec(id) ?? [] : []));

/** A pedal or machine as it plays now, or null when it is switched off (or isn't one). */
function slotOf(id: string): ChainSlot | null {
  // Q Bucket is the stereo one: a second chip on the right, its LFO half a turn behind.
  if (isMachine(id)) { const sp = machineSpec(id); return sp ? { machine: sp, ...(id === "bbd" ? { stereo: true } : {}) } : null; }
  if (!S.lit.includes(id)) return null;
  if (id === "bench") { const net = ui.bench.net(); return net ? { pedal: "bench", drive: 0, bench: net } : null; }
  return PEDALS.some((p) => p.id === id) ? { pedal: id, drive: S.drive[id] ?? 5, turns: storedTurns(id, S.drive), swaps: S.swaps[id] ?? {}, edits: edits[id] } : null;
}
/**
 * The board as the audio thread plays it, and each slot's tile id: what the cables run from the guitar through
 * the amp into the cabinet (patch.ts, cabled.ts), the pedals and machines that are on. A pedal cabled out of
 * that is out of the sound, whatever its switch says.
 */
const board = (): { chain: ChainSlot[]; ids: string[]; why?: string } => cabledChain(audibleChains(patch(), compiled), slotOf, (S.kit.feedback / 10) ** 2);

// ---- the board as a real one (board-plan.ts): what is on it, its limits, Auto route ----
/** The tiles on the board, in board order: put on (the rack's Add, or here), or switched on. The amp isn't one. */
const onBoard = (): string[] => {
  const on = new Set([...S.racked, ...S.lit, ...MACHINES.filter((m) => loopOf()[m].on)]);
  return S.order.filter((id) => id !== AMP_SLOT && on.has(id));
};
/** Auto route's lines since it last ran, and why the last pedal put on was turned away. */
let routedWhy: string[] = [];
let boardRefused = "";
/** The board's limits as they stand, along the first chain the speakers hear. */
const boardLimits = () => limits(S.kit, onBoard(), S.cables, audibleChains(patch(), compiled)[0] ?? [], (id) => slotOf(id) !== null);
/** The guitar cable's roll-off when the Tone limit is hit (the page hears the long cable), else none. */
function cableHz(): number | undefined {
  const tone = boardLimits().find((l) => l.kind === "tone");
  if (!tone || tone.ok) return undefined;
  const m = /([\d.]+) kHz/.exec(tone.reading);
  return m ? Number(m[1]) * 1000 : undefined;
}
/** Puts a tile on the board if it fits; false (and the reason on the panel) when it doesn't. */
function putOn(id: string): boolean {
  if (onBoard().includes(id)) return true;
  const why = wontFit(S.kit, onBoard(), id);
  boardRefused = why ?? "";
  if (why) { showPlan(); return false; }
  S.racked = [...S.racked, id];
  return true;
}
/**
 * The board cabled in a row in its order: only what is on it (and the amp), every other board cable pulled. The order
 * stands as it is, so a tile left off the board (bypassed, in the case) keeps its place for when it comes back.
 */
function relayBoard() {
  const on = new Set([...onBoard(), AMP_SLOT]);
  setCables(relay(S.order.filter((id) => on.has(id)), S.cables.filter((c) => ![c.from, c.to].some(([item]) => S.order.includes(item)))), true);
}
function showPlan() {
  const lit = (id: string) => slotOf(id) !== null, on = onBoard();
  const fb = board(), looping = fb.chain.some((c) => "loop" in c), fed = S.cables.some((c) => c.from[0] === FEEDBACK || c.to[0] === FEEDBACK);
  const loop = fb.why ?? (looping
    ? `Feeding back at ${S.kit.feedback}: the loop is soft-clipped, and a limiter holds the speakers under -9 dB however it howls`
    : fed ? "Cable the Feedback loop's Send through at least one pedal that is on and back into its Return" : "Feedback loop box: in the patch below, cable its Send through pedals and back into its Return");
  ui.plan.show({
    kit: S.kit, on: on.map((id) => ({ id, name: GEAR[id]?.name ?? id, lit: lit(id) })),
    inCase: S.order.filter((id) => id !== AMP_SLOT && !on.includes(id) && SPECS[id]).map((id) => ({ id, name: GEAR[id]?.name ?? id })),
    limits: boardLimits(), routed: routedWhy, loop, refused: boardRefused,
  });
  for (const p of [...ui.pedalEls, ...ui.loopEls]) p.el.closest(".slot")?.classList.toggle("off-board", !on.includes(p.id));
}
const boardActs = {
  size: (id: string) => { S.kit = { ...S.kit, size: id }; boardRefused = ""; showPlan(); save(); },
  supply: (id: string) => { S.kit = { ...S.kit, supply: id }; showPlan(); send(); },
  put: (id: string) => { if (putOn(id)) { boardRefused = ""; routedWhy = []; relayBoard(); } },
  take: (id: string) => {
    S.racked = S.racked.filter((x) => x !== id);
    if (isMachine(id)) loopOf()[id].on = 0;
    else if (S.lit.includes(id)) { S.lit = S.lit.filter((x) => x !== id); if (S.pedal === id) S.pedal = S.lit[S.lit.length - 1] ?? null; }
    routedWhy = [];
    relayBoard();
    showPedals();
  },
  auto: () => {
    const r = autoRoute(onBoard(), S.cables);
    routedWhy = r.why;
    setCables(r.cables);
  },
  feedback: (v: number) => { S.kit = { ...S.kit, feedback: v }; send(); showPlan(); },
};
/** Which tile each of the last report's slot loads is for, and the slots. */
let chainIds: string[] = [];
let chainSlots: ChainSlot[] = [];
/** Where tile `id`'s links start in the meter's levels, null when it isn't playing: a pedal is one link, a split one per pedal, the amp its tubes and tone stack, a machine none. */
function linksAt(id: string): number | null {
  let n = 0;
  for (const [i, c] of chainIds.entries()) {
    if (c === id) return n;
    const slot = chainSlots[i];
    // A pedal on one side of an A/B split: the split's links are its sides' pedals in turn.
    // A pedal in a split or a feedback loop: the slot's links are its pedals in turn.
    const inside = !slot ? [] : "split" in slot ? slot.split.flat() : "loop" in slot ? slot.loop : [];
    const side = inside.findIndex((p) => p.pedal === id);
    if (side >= 0) return n + side;
    n += c === AMP_SLOT ? ampOf(S.amp).stages.length + 1 : !slot || "machine" in slot ? 0 : inside.length || 1;
  }
  return null;
}

// The patch: what is cabled to what, and what that means for the speakers.
const patch = (): Patch => ({ placed: STAGE.placed, cables: S.cables });
let compiled = compile(patch());
let sound = heard(patch(), compiled);
/** The tiles in the order the cables run them; tiles cabled out of the sound go back near where a fresh board has them. */
function readOrder() {
  const cabled = cabledOrder(audibleChains(patch(), compiled), new Set(S.order));
  if (cabled.length) S.order = tidyOrder(cabled);
}
readOrder();

function settings(): AmpSettings {
  return { amp: S.amp, pedal: S.pedal, bench: S.pedal === "bench" ? ui.bench.net() ?? undefined : undefined, drive: S.pedal ? S.drive[S.pedal] ?? 5 : 0, turns: S.pedal ? storedTurns(S.pedal, S.drive) : undefined, swaps: S.pedal ? S.swaps[S.pedal] ?? {} : {}, edits: S.pedal ? edits[S.pedal] : undefined, knobs: S.knobs[S.amp] ?? ampOf(S.amp).knobs, bypass: S.bypass === 1, oversample: S.quality === "eco" ? 2 : 4, mic: { at: S.micAt / 10, angle: S.micAngle * 9 }, loop: loopSpecs(), chain: board().chain, cable: cableHz() };
}
/** A pedalboard cabled out of the chain is out of the sound, whatever its switch says. */
const patched = (s: AmpSettings): AmpSettings => (sound.pedals ? s : { ...s, pedal: null, drive: 0 });
/** The speakers' level: silent when nothing cabled reaches them through the amp. */
function setLevel() {
  if (out && ctx) out.gain.setTargetAtTime(sound.audible && !muted ? dbToGain(S.level) : 0, ctx.currentTime, 0.02);
}
function send() {
  save();
  ({ ids: chainIds, chain: chainSlots } = board());
  threads?.send(patched(settings()));
  // The probed pedal switched off or cabled out (or its net rewired away): the screen goes back to the output.
  if (probe && !hasNet(probe.pedal, probe.net)) setScope(null);
  else sendScope();
}

// ---- the scope on a pedal's net: its volts back from the audio thread, the way it sends meters ----
/** Where the scope sits (a pedal tile and a net on its board, or a control its LFO or envelope moves), or nowhere. */
let probe: { pedal: string; net: string } | null = null;
/** What the scope screen calls that net: the parts on it, where its node's name says nothing. */
let probeLabel = "";
/** The newest of its volts, newest last, and how far they swung since it was put there. */
const probed = new Float32Array(SCOPE_SAMPLES);
let probeSwing = { hi: 0, lo: 0, samples: 0 };
/** The scope's link in the rig: the pedal's while it plays, nowhere once it is off. */
function sendScope() {
  const at = probe ? linksAt(probe.pedal) : null;
  threads?.scope(probe && at !== null ? { link: at, net: probe.net } : null);
}
/** Whether pedal `id` playing now has `net` on its board, or a control by that name. */
function hasNet(id: string, net: string): boolean {
  const slot = linksAt(id) === null ? null : slotOf(id);
  const link = slot && "pedal" in slot ? boardLinks([slot]).links[0] : undefined;
  return !!link && (nodeNumbers(link.net).has(net) || !!link.mods?.some((m) => m.ctl.toUpperCase() === net.toUpperCase()));
}
/** The nets on pedal `id`'s board that a trace in the board view can put the scope on (none without a board). */
function netsOf(id: string | null) {
  const board = PEDALS.find((p) => p.id === id)?.board;
  return board && id ? scopeNets(board, edits[id]) : [];
}
/** The net the scope is on, when it is on pedal `id`'s board (a control no trace carries is on none of them). */
const probedNet = (id: string | null) => (probe && probe.pedal === id ? netsOf(id).find((n) => n.node.toUpperCase() === probe?.net.toUpperCase()) : undefined);
/** Puts the scope on a net of a playing pedal, or back on the output (null). False when that pedal has no such net. */
function setScope(pedal: string | null, net = ""): boolean {
  if (pedal !== null && !hasNet(pedal, net)) return false;
  probe = pedal === null ? null : { pedal, net };
  probeLabel = probedNet(pedal)?.label ?? net;
  probeSwing = { hi: 0, lo: 0, samples: 0 };
  probed.fill(0);
  sendScope();
  showBoard();
  return true;
}
/** A click on a trace in the board view: the scope goes on its net, and off again on a second click. */
function clickTrace(key: string) {
  const id = S.pedal, n = netsOf(id).find((x) => x.key === key);
  if (!id || !n) return; // ground and the supply rails have nothing to watch
  if (probedNet(id)?.key === key) setScope(null);
  // No screen showing the wave: the first one turns into the scope, so the click is seen.
  else if (setScope(id, n.node) && !S.modes.slice(0, S.layout === "wide" ? 1 : 2).includes("scope")) ui.screensEl.querySelector<HTMLButtonElement>('[aria-label="Scope"]')?.click();
}
function takeScope(v: readonly number[] | undefined) {
  if (!v?.length || !probe) return;
  const n = Math.min(v.length, SCOPE_SAMPLES);
  probed.copyWithin(0, n);
  probed.set(v.slice(v.length - n), SCOPE_SAMPLES - n);
  const s = probeSwing;
  for (const x of v) { if (!s.samples || x > s.hi) s.hi = x; if (!s.samples || x < s.lo) s.lo = x; s.samples++; }
}
/** New cables: what the speakers hear, and the board's tiles in the order they now run (unless they were laid from it). */
function setCables(cables: Cable[], fromOrder = false) {
  S.cables = cables;
  compiled = compile(patch());
  sound = heard(patch(), compiled);
  ui.patch.show(patch(), compiled.problems);
  if (!fromOrder) readOrder();
  layBoard();
  showPlan();
  stage3d?.setAmp(stageAmp());
  setLevel();
  send();
}

/**
 * The wah's treadle, 0 (heel) to 10 (toe), from an expression pedal, a MIDI CC or a drag: a pot turn on the
 * audio thread (live.ts), never a new circuit, so a sweep is as cheap as it is quick.
 */
function rockWah(v: number) {
  S.drive.wah = Math.round(Math.min(10, Math.max(0, v)) * 100) / 100;
  ui.pedalEls.find((p) => p.id === "wah")?.knob.set(S.drive.wah);
  if (S.lit.includes("wah")) send(); else save();
}

/**
 * A pedal's footswitch (or the bench's, or a loop machine's): any number can be on. The one pedal switched on last is
 * the one the board view, its sheet and its part swaps act on (`S.pedal`); switched off, that goes to the last one still on.
 */
function footswitch(id: string, isOn = isMachine(id) ? !loopOf()[id].on : !S.lit.includes(id)) {
  if (id === "bench" && isOn && !ui.bench.state()?.ok) return;
  // a pedal switched on is on the board, if it fits there
  if (isOn && !putOn(id)) return;
  if (isMachine(id)) loopOf()[id].on = isOn ? 1 : 0;
  else {
    S.lit = isOn ? [...S.lit.filter((x) => x !== id), id] : S.lit.filter((x) => x !== id);
    if (isOn) S.pedal = id; else if (S.pedal === id) S.pedal = S.lit[S.lit.length - 1] ?? null;
  }
  showPedals();
  // #7613: a preset cables only the tiles it has on, so one switched on that no cable reaches is spliced in at its
  // place on the board, every other cable (a hand-made split or feedback loop too) left as it is.
  const chains = audibleChains(patch(), compiled);
  if (!isOn || chains.some((c) => c.includes(id))) { send(); return; }
  const spliced = spliceIn(id, S.order, chains, S.cables);
  // No one cable to cut (the amp unheard, the tile's jacks cabled elsewhere, a split right before its slot): the
  // board is laid out in a row, as the board plan's Put does, which pulls any hand-made board cables.
  if (spliced) setCables(spliced); else relayBoard();
}

/** A tile moves to place `to` on the board: after the amp is in its loop, before it in front. The board is cabled again in that row. */
function moveSlot(id: string, to: number) {
  S.order = moveTo(S.order, id, to);
  putOn(id);
  routedWhy = [];
  relayBoard();
}

/** Each tile in its place on the board, and which ones sit in the amp's loop. */
function layBoard() {
  const amp = S.order.indexOf(AMP_SLOT);
  for (const el of ui.floor.querySelectorAll<HTMLElement>("[data-slot]")) {
    const i = S.order.indexOf(el.dataset.slot ?? "");
    el.style.order = String(i);
    el.classList.toggle("in-loop", i > amp);
  }
}
let midiInputs: string[] = [];
const noop = () => {};

async function start() {
  if (ctx) return;
  ctx = new AudioContext({ latencyHint: "interactive" });
  await ctx.audioWorklet.addModule(workletUrl);
  node = new AudioWorkletNode(ctx, "q-amp", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 1, channelCountMode: "explicit" });
  threads = new AmpThreads(node, ctx.sampleRate, () => new Worker(new URL("./part-worker.ts", import.meta.url), { type: "module" }), (m) => {
    meter = m;
    takeScope(m.scope);
    watchLoad(meter);
  });
  out = new GainNode(ctx, { gain: sound.audible && !muted ? dbToGain(S.level) : 0 });
  analyser = new AnalyserNode(ctx, { fftSize: 16384, smoothingTimeConstant: 0.6, minDecibels: -110, maxDecibels: -10 });
  node.connect(analyser);
  inMeter = new AnalyserNode(ctx, { fftSize: inWave.length });
  node.connect(out).connect(speakers(ctx));
  hear(out);
  send();
  // Any MIDI input's chosen controller (11, expression, unless `qamp.cc(n)` picked another) rocks the wah; no MIDI, drag it.
  void startMidi({ on: noop, off: noop, panic: noop, bend: noop, devices: (names) => { midiInputs = names; }, cc: (n, v) => { if (n === S.cc) rockWah(v * 10); } });
  await setSource(S.source);
  await ctx.resume();
  ui.root.classList.add("on");
  ui.startCard.hidden = true;
  showLatency();
}

async function setSource(src: "riff" | "guitar", deviceId?: string) {
  S.source = src;
  save();
  riffNode?.stop(); riffNode?.disconnect(); riffNode = null;
  if (mic) { mic.close(); mic = null; }
  ui.sourceButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.src === src)));
  ui.devices.hidden = src !== "guitar";
  if (!ctx || !node) return;
  if (src === "riff") {
    const data = riff(ctx.sampleRate), buf = ctx.createBuffer(1, data.length, ctx.sampleRate);
    buf.copyToChannel(data, 0);
    riffNode = new AudioBufferSourceNode(ctx, { buffer: buf, loop: true });
    riffNode.connect(node);
    if (inMeter) riffNode.connect(inMeter);
    riffNode.start();
    ui.note.textContent = "";
    return;
  }
  try {
    // the sound card's picked input and channel (sound-card.ts); this page's own list just changes its device
    if (deviceId !== undefined && deviceId !== card().in) setCard({ in: deviceId, ch: 0 });
    mic = await openInput(ctx);
    mic.node.connect(node);
    if (inMeter) mic.node.connect(inMeter);
    ui.note.textContent = "";
    await listDevices(mic.track()?.getSettings().deviceId);
  } catch (e) {
    ui.note.textContent = `No guitar input: ${e instanceof Error ? e.message : String(e)}. Playing the riff.`;
    await setSource("riff");
  }
}

async function listDevices(current?: string) {
  const inputs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput");
  ui.devices.replaceChildren(...inputs.map((d, i) => {
    const o = document.createElement("option");
    o.value = d.deviceId; o.textContent = d.label || `Input ${i + 1}`; o.selected = d.deviceId === current;
    return o;
  }));
}

/** The hop on the bar: how many threads, the latency they add, and (its tooltip) before which link the chain is cut. */
function showHop(t: Threads | null) {
  ui.hop.hidden = !t?.cuts.length;
  if (!t?.cuts.length) return;
  const text = ui.hop.lastElementChild;
  if (text) text.textContent = `${t.cuts.length + 1} · +${t.hopMs.toFixed(1)} ms`;
  ui.hop.title = `Split across ${t.cuts.length + 1} threads, cut before link${t.cuts.length > 1 ? "s" : ""} ${t.cuts.join(" and ")}: each hop adds a block (${(t.hopMs / t.cuts.length).toFixed(1)} ms). Loads ${t.loads.map((l) => `${Math.round(l * 100)}%`).join(" / ")}`;
}

function showLatency() {
  if (!ctx) return;
  ui.latency.textContent = `${Math.round(((ctx.outputLatency || 0) + ctx.baseLatency) * 1000)} ms out`;
}

// ---- page ----
function build() {
  const root = h("div", "stage");
  // Top bar: what's playing, bypass, level, how hard the audio thread works, the screens' layout.
  const sourceButtons = [iconButton("repeat", "Play the riff", () => void setSource("riff")), iconButton("guitar", "Play your guitar (audio input)", () => void setSource("guitar"))];
  sourceButtons[0].dataset.src = "riff"; sourceButtons[1].dataset.src = "guitar";
  const devices = h("select", "devices");
  devices.setAttribute("aria-label", "Guitar input");
  devices.addEventListener("change", () => void setSource("guitar", devices.value));
  const bypass = h("button", "pill", "Bypass");
  bypass.type = "button";
  bypass.title = "The dry input straight through, to compare";
  bypass.addEventListener("click", () => { S.bypass = S.bypass ? 0 : 1; bypass.setAttribute("aria-pressed", String(S.bypass === 1)); send(); });
  bypass.setAttribute("aria-pressed", String(S.bypass === 1));
  const level = h("input", "level");
  Object.assign(level, { type: "range", min: "-60", max: "0", step: "1", value: String(S.level) });
  level.setAttribute("aria-label", "Output level");
  level.addEventListener("input", () => { S.level = Number(level.value); setLevel(); save(); });
  const load = h("button", "chip load", icon("cpu", 14), h("span", "", "--"));
  load.type = "button";
  load.title = "How much of the audio thread's time the amp uses. Click: 4× oversampling (cleanest) or 2× (Eco, half the work)";
  load.addEventListener("click", () => setQuality(S.quality === "hq" ? "eco" : "hq"));
  const latency = h("span", "chip dim");
  // Where the chain is cut onto another thread, and the latency each hop adds (hidden on one thread).
  const hop = h("span", "chip hop", icon("split", 14), h("span", "", ""));
  hop.hidden = true;
  const stageBtn = iconButton("box", "Stage: the amp in 3D, the screens as LED walls behind it, or the flat page", () => { S.stage = S.stage ? 0 : 1; void showStage(); save(); });
  const boardBtn = iconButton("circuit-board", "Board view: the circuit you're playing. Click a diode or capacitor to swap it, a trace to scope it", () => { S.board = S.board ? 0 : 1; showBoard(); save(); });
  const rackBtn = iconButton("sliders-horizontal", "Pedal rack: the board as flat faces, with presets", () => rack.open());
  const layout = iconButton(S.layout === "split" ? "columns-2" : "rectangle-horizontal", "Screens: one wide or two half", () => {
    S.layout = S.layout === "split" ? "wide" : "split";
    layout.replaceChildren(icon(S.layout === "split" ? "columns-2" : "rectangle-horizontal"));
    screensEl.className = `screens ${S.layout}`;
    stageWalls();
    save();
  });
  const bar = h("header", "bar",
    h("div", "group", ...sourceButtons, devices), bypass,
    h("label", "group", icon("volume-2", 16), level), load, hop, latency, h("span", "spacer"), h("div", "group", rackBtn, stageBtn, boardBtn, layout));

  // Screens.
  const screens: Screen[] = [];
  const screensEl = h("div", `screens ${S.layout}`);
  S.modes.forEach((mode, i) => {
    const canvas = h("canvas", "screen-canvas");
    const title = h("span", "screen-title");
    const nav = h("nav", "modes");
    const screen = new Screen(canvas, mode);
    const titleOf = (m: ScreenMode) => {
      const sr = ctx?.sampleRate ?? 48000;
      return m === "focus" ? "Focus · low mids, mids, highs" : m === "scope" ? "Scope · the wave" : `${MODES.find((x) => x.id === m)?.label} · 40 Hz–${hzLabel(topHz(sr))} Hz`;
    };
    const buttons = MODES.map((m) => {
      const b = iconButton(MODE_ICON[m.id], m.label, () => {
        screen.setMode(m.id); S.modes[i] = m.id; save();
        buttons.forEach((x, j) => x.setAttribute("aria-pressed", String(MODES[j].id === m.id)));
        title.textContent = titleOf(m.id);
      });
      b.setAttribute("aria-pressed", String(m.id === mode));
      return b;
    });
    nav.append(...buttons);
    title.textContent = titleOf(mode);
    screensEl.append(h("section", "screen", h("div", "screen-top", title, nav), canvas));
    screens.push(screen);
  });

  // The amp: a clear head on a clear cabinet.
  const tubes = h("div", "tubes");
  const modelName = h("span", "model-name");
  const modelBlurb = h("p", "blurb");
  const models = h("div", "models", ...AMPS.map((a) => {
    const b = h("button", "model", h("span", "led"), a.name);
    b.type = "button"; b.dataset.amp = a.id;
    b.addEventListener("click", () => setAmp(a.id));
    return b;
  }));
  const knobs: Record<string, KnobEl> = {};
  const knobRow = h("div", "knobs", ...KNOB_NAMES.map(({ key, label }) => {
    const k = knob(label, (S.knobs[S.amp] ?? ampOf(S.amp).knobs)[key], ampOf(S.amp).knobs[key], (v) => { (S.knobs[S.amp] ??= { ...ampOf(S.amp).knobs })[key] = v; send(); reanalyse(AMP_SLOT); });
    knobs[key] = k;
    return k.el;
  }));
  const head = h("div", "head clear",
    tubes,
    h("div", "panel", h("div", "badge", h("span", "q", "Q"), modelName, h("span", "jewel")), models, knobRow));
  const cones = [h("div", "cone"), h("div", "cone")];
  // The mic on the cab: across the cone, and turned off axis.
  const micAt = knob("Mic", S.micAt, 3, (v) => { S.micAt = v; send(); }, "small");
  const micAngle = knob("Angle", S.micAngle, 0, (v) => { S.micAngle = v; send(); }, "small");
  const micKnobs = h("div", "mic-knobs", micAt.el, micAngle.el);
  micKnobs.title = "Where the mic sits: on the centre cap it is bright, out at the cone's edge and turned off axis it is darker";
  const cab = h("div", "cab clear", ...cones.map((c) => h("div", "speaker", c)), micKnobs);
  const rig = h("div", "rig", head, cab, modelBlurb);

  // The pedalboard: every tile in one row in chain order, the amp one of them; what is after it is in its loop.
  const floor = h("div", "floor");
  floor.title = "The pedalboard: the signal runs left to right. Tiles after the amp are in its effects loop, between the preamp and the power tubes";
  const loadEls = new Map<string, HTMLSpanElement>();
  const analyse = analysePanel();
  // Analyse, on each pedal and the bench: its four plots at its knob as it is now (analyse-panel.ts).
  const analyseBtn = (id: string, name: string) => { const b = iconButton("activity", `Analyse ${name}: frequency response, transfer curve, harmonics and THD`, () => void openAnalyse(id)); b.classList.add("analyse-btn"); return b; };
  const slot = (id: string, name: string, tile: HTMLElement, tool?: HTMLElement) => {
    const chip = loadChip();
    loadEls.set(id, chip);
    const el = h("div", "slot", h("div", "slot-top", grip(id, name, floor, () => S.order, (to) => moveSlot(id, to)), ...(tool ? [tool] : []), chip), tile);
    el.dataset.slot = id;
    floor.append(el);
  };
  const pedalEls = PEDALS.map((p) => {
    const led = h("span", "pedal-led");
    const turned = (key: string) => (v: number) => { S.drive[key] = v; if (S.lit.includes(p.id)) send(); else save(); reanalyse(p.id); };
    const drive = knob(p.knob ?? "Drive", S.drive[p.id] ?? 5, 5, turned(p.id), "small");
    // A pedal's other knobs (Q Boost's Tilt...) sit beside its first, kept in the same knob map under `turnKey`.
    const more = (p.more ?? []).map((k) => {
      const key = turnKey(p.id, k.key);
      return { key, dflt: k.dflt, k: knob(k.name, S.drive[key] ?? k.dflt, k.dflt, turned(key), "small") };
    });
    const knobsEl = more.length ? h("div", "pedal-knobs", drive.el, ...more.map((m) => m.k.el)) : drive.el;
    const sw = h("button", "footswitch");
    sw.type = "button"; sw.title = `${p.name} on or off`; sw.setAttribute("aria-label", `${p.name} on or off`);
    const el = h("div", `pedal ${more.length ? "wide " : ""}${p.id}`, led, knobsEl, h("span", "pedal-name", p.name), sw);
    el.title = p.blurb;
    sw.addEventListener("click", () => footswitch(p.id));
    slot(p.id, p.name, el, analyseBtn(p.id, p.name));
    const sync = () => { drive.set(S.drive[p.id] ?? 5); for (const m of more) m.k.set(S.drive[m.key] ?? m.dflt); };
    return { id: p.id, el, knob: drive, sync };
  });
  // The bench: a board you drew becomes the fourth pedal (src/circuit/bench.ts).
  const bench = benchSlot(floor, {
    toggle: () => footswitch("bench"),
    changed: (ok) => { if (!ok && S.lit.includes("bench")) footswitch("bench", false); else send(); reanalyse("bench"); },
  });
  slot("bench", "Bench", bench.el, analyseBtn("bench", "the bench pedal"));
  // The amp's own tile: it plays what is in front of it, and runs what is after it in its loop.
  const ampName = h("span", "pedal-name");
  const ampTile = h("div", "pedal wide amp-slot", icon("cpu", 22), ampName, h("span", "bench-hint", "loop after it"));
  ampTile.title = "The amp: pedals in front of it go into its input; whatever sits after it runs in its effects loop, at line level, before the power tubes";
  slot(AMP_SLOT, "the amp", ampTile, analyseBtn(AMP_SLOT, "the amp's tone stack"));

  const board = new BoardView((socket, choice) => swapPart(socket, choice), (key) => clickTrace(key));
  // The pedal's build sheet: its parts with your swaps, the board files, and the kit as a zip (../kit/sheet.ts).
  const sheet = new BuildSheet(() => {});
  const sheetBtn = iconButton("download", "Build sheet: the parts with your swaps, the board files, and the kit to download", () => void openSheet());
  board.tool(sheetBtn);
  // The machines: any of them on at once, anywhere on the board (after the amp, in its loop, is where they're made for).
  type LoopKnob = { label: string; get: () => number; put: (v: number) => void; dflt: number };
  const loopPedal = (kind: "spring" | "tape" | "bbd", name: string, blurb: string, knobsOf: LoopKnob[], extra: HTMLElement[] = []) => {
    const led = h("span", "pedal-led");
    const turns = knobsOf.map((k) => ({ get: k.get, k: knob(k.label, k.get(), k.dflt, (v) => { k.put(v); send(); }, "small") }));
    const row = h("div", "pedal-knobs", ...turns.map((t) => t.k.el));
    const sw = h("button", "footswitch");
    sw.type = "button"; sw.title = `${name} on or off`; sw.setAttribute("aria-label", `${name} on or off`);
    const el = h("div", `pedal wide ${kind}`, led, row, ...extra, h("span", "pedal-name", name), sw);
    el.title = blurb;
    sw.addEventListener("click", () => footswitch(kind));
    slot(kind, name, el);
    return { id: kind, el, sync: () => { for (const t of turns) t.k.set(t.get()); } };
  };
  const bbdMode = h("button", "pill mode", loopOf().bbd.mode);
  bbdMode.type = "button"; bbdMode.title = "Chorus, flanger or delay";
  bbdMode.addEventListener("click", () => {
    const modes = ["chorus", "flanger", "delay"] as const;
    const bbd = loopOf().bbd;
    bbd.mode = modes[(modes.indexOf(bbd.mode) + 1) % modes.length];
    bbdMode.textContent = bbd.mode;
    send();
  });
  const loopEls = [
    loopPedal("bbd", "Q Bucket", "A bucket-brigade chip: 1024 or 4096 capacitors passing the sound along, clocked by an LFO. Chorus, flanger, or a dark delay. Stereo: a second chip on the right, its LFO half a turn behind, and everything after it runs once per side.", [
      { label: "Rate", get: () => loopOf().bbd.rate, put: (v) => { loopOf().bbd.rate = v; }, dflt: 3 },
      { label: "Depth", get: () => loopOf().bbd.depth, put: (v) => { loopOf().bbd.depth = v; }, dflt: 5 },
    ], [bbdMode]),
    loopPedal("tape", "Q Tape", "A tape loop: record head, two playback heads, wow and flutter. Turn Time and the echoes slide as the motor changes speed. Repeats past 8 runs away and saturates.", [
      { label: "Time", get: () => loopOf().tape.time, put: (v) => { loopOf().tape.time = v; }, dflt: 4 },
      { label: "Repeats", get: () => loopOf().tape.repeats, put: (v) => { loopOf().tape.repeats = v; }, dflt: 4 },
      { label: "Mix", get: () => loopOf().tape.mix, put: (v) => { loopOf().tape.mix = v; }, dflt: 4 },
    ]),
    loopPedal("spring", "Q Spring", "A 12AT7 drives two springs, a 12AX7 reads them back. Dwell pushes the driver; high, a loud chord crashes the tank.", [
      { label: "Dwell", get: () => loopOf().spring.dwell, put: (v) => { loopOf().spring.dwell = v; }, dflt: 5 },
      { label: "Mix", get: () => loopOf().spring.mix, put: (v) => { loopOf().spring.mix = v; }, dflt: 4 },
    ]),
  ];

  const patchUi = patchView(STAGE.placed, (cables) => { routedWhy = []; setCables(cables); });
  const plan = boardPanel(boardActs, S.kit.feedback);

  const note = h("p", "note");
  const startCard = h("div", "start-card",
    h("h1", "", "Q Amp"),
    h("p", "", "Pedals and tube amps simulated part by part, live. Turn your speakers down first."),
    (() => { const b = h("button", "start", icon("power"), "Plug in"); b.type = "button"; b.addEventListener("click", () => void start().catch((e) => { note.textContent = String(e); })); return b; })());
  // The three.js stage (stage3d.ts) goes in here when it's on.
  const stageEl = h("div", "stage3d");
  stageEl.hidden = true;
  const syncKnobs = () => {
    for (const p of pedalEls) p.sync();
    for (const p of loopEls) p.sync();
    bbdMode.textContent = loopOf().bbd.mode;
    micAt.set(S.micAt);
    micAngle.set(S.micAngle);
    for (const { key } of KNOB_NAMES) knobs[key].set((S.knobs[S.amp] ?? ampOf(S.amp).knobs)[key]);
    level.value = String(S.level);
  };
  root.append(bar, note, screensEl, stageEl, rig, floor, plan.el, patchUi.el, board.el, sheet.el, analyse.el, startCard);
  document.body.append(root);
  return { root, bar, stageBtn, stageEl, boardBtn, board, sheet, sheetBtn, analyse, patch: patchUi, plan, screens, screensEl, tubes, modelName, modelBlurb, models, knobs, cones, pedalEls, bench, loopEls, floor, loadEls, ampName, sourceButtons, devices, load, hop, latency, note, startCard, syncKnobs };
}

const ui = build();

function setQuality(q: "hq" | "eco", why = "") {
  S.quality = q;
  ui.note.textContent = why;
  send();
}

// A full audio thread drops out; one second of more than 90% at 4× steps down to Eco by itself.
let fullReports = 0;
function watchLoad(m: FromAmp) {
  fullReports = S.quality === "hq" && m.load > 0.9 ? fullReports + 1 : 0;
  if (fullReports >= 30) { fullReports = 0; setQuality("eco", "Switched to Eco (2× oversampling): the audio thread was full. Click the load meter to go back."); }
}

function showPedals() {
  for (const p of ui.pedalEls) p.el.classList.toggle("lit", S.lit.includes(p.id));
  const l = loopOf();
  for (const p of ui.loopEls) p.el.classList.toggle("lit", l[p.id].on === 1);
  ui.bench.light(S.lit.includes("bench"));
  layBoard();
  showBoard();
  showPlan();
}

// ---- the three.js stage ----
let stage3d: MountedStage | null = null;
/** null until it has been tried; false when the browser has no WebGL. */
let webgl: boolean | null = null;
let stageLoading: Promise<void> | null = null;
function stageAmp(): StageAmp {
  const amp = ampOf(S.amp);
  return { preTubes: amp.stages.length, powerTubes: amp.powerTubes, pedals: S.order.filter((id) => id !== AMP_SLOT) };
}
/** The LED walls show the screens' canvases: one wide, or both. */
function stageWalls() {
  stage3d?.setWalls(ui.screens.slice(0, S.layout === "wide" ? 1 : 2).map((x) => x.canvas));
}
/** Puts the amp on the 3D stage or back on the flat page, as S.stage says (the 3D code loads the first time). */
async function showStage() {
  if (framed) return; // the rack's window over another page: nothing under it to see
  if (S.stage && !stage3d && webgl !== false) {
    stageLoading ??= import("./stage3d.ts").then(({ mountStage }) => {
      ui.stageEl.hidden = false; // the host needs its size before the renderer takes it
      stage3d = mountStage(ui.stageEl, stageAmp());
      webgl = !!stage3d;
      if (stage3d) stageWalls();
      else ui.note.textContent = "No WebGL in this browser: the amp stays on the flat page.";
    }).catch((e) => { webgl = false; ui.note.textContent = `The 3D stage didn't load: ${e}`; }).finally(() => { stageLoading = null; });
    await stageLoading;
  }
  const on = S.stage === 1 && !!stage3d;
  ui.root.classList.toggle("three", on);
  ui.stageEl.hidden = !on;
  ui.stageBtn.setAttribute("aria-pressed", String(on));
  ui.stageBtn.disabled = webgl === false;
}

/** The board view: the pedal that's on, with its sockets, a loop machine's circuit (the last one on), or the amp's first tube stage. */
function showBoard() {
  ui.boardBtn.setAttribute("aria-pressed", String(S.board === 1));
  ui.board.el.hidden = S.board !== 1;
  if (S.board !== 1) return;
  const def = PEDALS.find((p) => p.id === S.pedal);
  const l = loopOf();
  ui.sheetBtn.hidden = !def?.board;
  const why = refused;
  refused = ""; // said once, on the change it turned away
  const rewired = def && edits[def.id]?.length ? "rewired in Circuit Lab" : "";
  const scoped = probedNet(S.pedal);
  // The scope's note goes after the rewired one: probing a net doesn't make the board stock again.
  const hint = why ? `won't play, kept your last parts: ${why}` : [rewired, scoped && `scope on ${scoped.label} · click it again for the output`].filter(Boolean).join(" · ");
  if (def?.board) ui.board.show(def.board, `${def.name} · your board`, S.swaps[def.id] ?? {}, { hint, edits: edits[def.id] });
  else if (S.pedal === "bench") ui.board.blank(`${ui.bench.state()?.name ?? "Bench"} · on the bench`, "a board dropped on the bench has no drawing here yet");
  else if (l.spring.on) ui.board.show("spring", "Q Spring · the driver and recovery tubes around the tank", null);
  else if (l.tape.on) ui.board.show("tape", "Q Tape · the record amp", null);
  else ui.board.show("triode", `${ampOf(S.amp).name} · V1, the first tube stage`, null);
  ui.board.probe(scoped?.key ?? null);
}

/** Pedal `id`'s (or the bench's) Analyse panel, at its knob and with its parts as they are now. False if there's nothing to analyse. */
async function openAnalyse(id: string): Promise<boolean> {
  if (id === "bench") {
    const b = ui.bench.state(), board = ui.bench.board();
    if (!b?.ok || board === null) return false;
    const turns = Object.entries(b.knobs).map(([k, v]) => `${k} ${v}`).join(", ");
    await ui.analyse.open({ pedal: "bench", drive: 0, bench: { board, knobs: b.knobs } }, b.name, turns || "every knob at 5");
    return true;
  }
  if (id === AMP_SLOT) {
    // The head's tone stack alone (#7582): passive, so its transfer is a line and its THD next to nothing.
    const amp = ampOf(S.amp), { bass, mid, treble } = S.knobs[amp.id] ?? amp.knobs;
    await ui.analyse.open({ pedal: AMP_SLOT, drive: 0, amp: { head: amp.id, bass, mid, treble } }, `${amp.name}'s tone stack`, `Bass ${bass}, Mid ${mid}, Treble ${treble}`);
    return true;
  }
  const def = PEDALS.find((p) => p.id === id);
  if (!def) return false;
  const drive = S.drive[id] ?? 5, swaps = S.swaps[id] ?? {}, mine = Object.keys(swaps).length + (edits[id]?.length ?? 0);
  const held = def.mods ? ", its LFO or envelope swept rest to full" : "";
  await ui.analyse.open({ pedal: id, drive, swaps, edits: edits[id] }, def.name, `${def.knob ?? "Drive"} ${drive}${mine ? `, your ${mine} part change${mine > 1 ? "s" : ""}` : ", stock parts"}${held}`);
  return true;
}
/** A knob turned on the pedal the panel is open on: run it again there. */
function reanalyse(id: string): void {
  const a = ui.analyse.state();
  if (a.open && a.pedal === id) void openAnalyse(id);
}

/** The playing pedal's build sheet, with your swaps on it. */
function openSheet() {
  const def = PEDALS.find((p) => p.id === S.pedal);
  return def?.board ? ui.sheet.open(def, S.swaps[def.id] ?? {}, S.drive[def.id] ?? 5, edits[def.id]) : null;
}

/** Why the last part change was turned away (the board view says so until the next one), or "". */
let refused = "";

/**
 * Puts `choice` in the playing pedal's socket (null or the stock part: back to stock; socket null: every socket),
 * once the bench has played it with the knob down, centred and up. A change that won't solve is turned away, and the
 * pedal keeps the parts it had. Back to the reasons it won't play, or [] when it plays.
 */
function swapPart(socket: string | null, choice: string | null): string[] {
  const def = PEDALS.find((p) => p.id === S.pedal);
  if (!S.pedal || !def) return [];
  const mine = { ...S.swaps[S.pedal] };
  if (socket === null) for (const k of Object.keys(mine)) delete mine[k];
  else if (choice === null || choice === "silicon" || choice === "1" || isStockChip(def.board, socket, choice)) delete mine[socket];
  else mine[socket] = choice;
  const why = swapWontPlay(def, mine, changedJson(def.board, edits[def.id]));
  refused = why.join("; ");
  if (!why.length) {
    if (Object.keys(mine).length) S.swaps[S.pedal] = mine; else delete S.swaps[S.pedal];
    send();
  }
  showBoard();
  return why;
}

function setAmp(id: string) {
  S.amp = ampOf(id).id;
  const amp = ampOf(S.amp), k = S.knobs[amp.id] ?? amp.knobs;
  ui.modelName.textContent = amp.name;
  ui.ampName.textContent = amp.name;
  ui.modelBlurb.textContent = amp.blurb;
  for (const b of ui.models.children) if (b instanceof HTMLElement) b.setAttribute("aria-pressed", String(b.dataset.amp === amp.id));
  for (const { key } of KNOB_NAMES) {
    ui.knobs[key].set(k[key]);
    ui.knobs[key].el.hidden = TREM_KNOBS.includes(key) && !amp.trem;
  }
  const tube = (cls: string, label: string) => h("div", `tube ${cls}`, h("div", "glass", h("div", "plate"), h("div", "filament")), h("span", "tube-label", label));
  if (!S.pedal) showBoard();
  stage3d?.setAmp(stageAmp());
  ui.tubes.replaceChildren(
    ...amp.stages.map((_, i) => tube("pre", `V${i + 1}`)),
    h("span", "tube-gap"),
    ...Array.from({ length: amp.powerTubes }, (_, i) => tube("power", `P${i + 1}`)),
  );
  send();
  reanalyse(AMP_SLOT);
}
setAmp(S.amp);
void showStage();
showPedals();
ui.patch.show(patch(), compiled.problems);
ui.sourceButtons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.src === S.source)));
ui.devices.hidden = S.source !== "guitar";

// ---- the pedal rack (../rack/): flat faces over this same board ----
/** The page's controls take up the state's values and the audio thread gets them. */
function redraw() {
  ui.syncKnobs();
  showPedals();
  send();
}
const peak = (wave: Float32Array) => wave.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
// The shared bar first: its account chip reads the login before myPedals' own sign-in takes an older page's one out of storage.
const qs = mountShell({ search: "Add a pedal, load a board…" });
const mine = myPedals();
const host = rackHost({
  state: S,
  footswitch,
  move: moveSlot,
  redraw,
  relay: () => { ui.syncKnobs(); relayBoard(); showPedals(); },
  setAmp,
  setSource: (src, device) => setSource(src, device),
  setLevel: (db) => { S.level = Math.round(Math.max(-60, Math.min(0, db))); ui.syncKnobs(); setLevel(); save(); },
  start,
  started: () => !!ctx,
  devices: () => [...ui.devices.options].map((o) => ({ id: o.value, label: o.text, on: o.selected })),
  bench: () => { const b = ui.bench.state(); return b?.ok ? b.name : null; },
  meters: () => {
    inMeter?.getFloatTimeDomainData(inWave);
    return { in: peak(inWave), out: ctx ? meter.out : 0 };
  },
}, {
  // signed in, a board you save is on your Profile too, and ?board=<id> (the front door's Pedals step) opens one (#6741)
  saved: (p) => void mine.keep({ id: idOf(p.name), name: p.name, at: Date.now(), body: p }),
  forgot: (name) => void mine.bin(idOf(name)),
});
const rack = mountRack(host, document.body, framed ? () => window.parent.postMessage({ type: "q-rack-close" } satisfies ReturnType<typeof RackClose>, location.origin) : null);
addCommands(rackCommands(host, rack));
// The shared bar (shell.ts), so Q Amp's corners are the Green Room's: the room pill in its name slot, the scope in
// tools, the mute in sound, the amp's settings in settings. Its search is the page's Cmd+K.
mountWay("amp", { into: ".qs-name" });
mountScope({ into: ".qs-tools" });
const mute = iconButton("volume-2", "Mute the speakers", () => {
  muted = !muted;
  mute.setAttribute("aria-pressed", String(muted));
  mute.replaceChildren(icon(muted ? "volume-x" : "volume-2"));
  setLevel();
});
mute.setAttribute("aria-label", "Mute");
mute.setAttribute("aria-pressed", "false");
qs.slot("sound").append(mute);
qs.you.add("sound",
  { name: "Clean", line: () => "4× oversampling", run: () => setQuality("hq") },
  { name: "Eco", line: () => "2×, half the work", run: () => setQuality("eco") },
  { name: "Pedal rack", line: () => "Your pedals in order", run: () => { qs.you.close(); rack.open(); } },
);
// The same board in another window (a Q Amp tab beside the rack over Qollab Studio): its changes land here as they happen.
window.addEventListener("storage", (e) => {
  if (e.key !== KEY || !e.newValue) return;
  const { amp, knobs, pedal, drive, swaps, loop, cables, order, lit, racked, preset, micAt, micAngle } = loadState();
  Object.assign(S, { amp, knobs, pedal, drive, swaps, loop, cables, order, lit, racked, preset, micAt, micAngle });
  following = true;
  try { ui.syncKnobs(); setAmp(S.amp); setCables(S.cables); showPedals(); } finally { following = false; }
});
const askedBoard = new URLSearchParams(location.search).get("board");
if (askedBoard) void mine.list().then((list) => { const kept = list?.find((k) => k.id === askedBoard); if (kept) host.apply(kept.body); });
if (asked !== null) {
  if (asked === "guitar") S.source = "guitar";
  rack.open();
}
// A Learn lesson's link straight to a pedal's (or the amp's) Analyse panel: /amp.html?analyse=dist (#7582).
const askedAnalyse = new URLSearchParams(location.search).get("analyse");
if (askedAnalyse) void openAnalyse(askedAnalyse);

// ---- every frame: screens, tube glow, cones ----
/** A stage's swing as a glow, 0 to 1 (log scale, 150 V is full). */
const glowOf = (swing: number) => Math.min(1, Math.log10(1 + swing) / Math.log10(151));
let db = new Float32Array(8192).fill(-Infinity), wave = new Float32Array(16384);
let push = 0;
let lessonTick = 0;
// battery (power.ts): idle or on battery the screens, glows and stage draw less; busy only while sound comes out (silent,
// the screens show a flat line and the tubes sit dark, so slower costs nothing you would see)
const SILENT = 1e-4;
const drawNow = pacer({ busy: () => ctx?.state === "running" && meter.out > SILENT });
/** Sets a CSS variable only when its text changed: the same write every frame still costs a style pass. */
const setVar = (el: HTMLElement, name: string, v: string) => { if (el.style.getPropertyValue(name) !== v) el.style.setProperty(name, v); };
function frame(now: number) {
  requestAnimationFrame(frame);
  if (++lessonTick % 10 === 0) lessonCard.frame(); // a few times a second: the steps read the knobs, the board and the cables
  if (!drawNow(now)) return;
  rack.frame();
  if (analyser) {
    if (db.length !== analyser.frequencyBinCount) { db = new Float32Array(analyser.frequencyBinCount); wave = new Float32Array(analyser.fftSize); }
    analyser.getFloatFrequencyData(db);
    analyser.getFloatTimeDomainData(wave);
  }
  const fr = { db, wave, sampleRate: ctx?.sampleRate ?? 48000, net: probe && probeSwing.samples ? { volts: probed, label: `${probe.pedal} · ${probeLabel}` } : undefined };
  for (const s of ui.screens) s.draw(fr);
  // A tube glows with its stage's swing (log scale, 150 V is full); power tubes with the output.
  const offset = linksAt(AMP_SLOT) ?? 0, tubes = ui.tubes.querySelectorAll<HTMLElement>(".tube");
  let pre = 0;
  for (const t of tubes) {
    const swing = t.classList.contains("pre") ? meter.levels[offset + pre++] ?? 0 : meter.out * 150;
    const glow = glowOf(swing);
    setVar(t, "--glow", (0.25 + 0.75 * glow).toFixed(3));
  }
  // The board glows with its link: the pedal's swing (4 V is full), or V1's (150 V).
  if (S.board === 1 && ctx) {
    const at = linksAt(S.pedal ?? AMP_SLOT), v = S.bypass || at === null ? 0 : meter.levels[at] ?? 0, full = S.pedal ? 4 : 150;
    ui.board.glow(Math.min(1, Math.log10(1 + (v * 150) / full) / Math.log10(151)));
  }
  push += (meter.out - push) * 0.35;
  for (const c of ui.cones) setVar(c, "--push", push.toFixed(3));
  if (stage3d && S.stage && !rack.isOpen()) {
    const pre = ampOf(S.amp).stages.map((_, i) => glowOf(meter.levels[offset + i] ?? 0));
    stage3d.update({ pre, power: glowOf(meter.out * 150), push, ...(analyser ? lightLevels(db, fr.sampleRate) : { lowMid: 0, high: 0 }) });
    stage3d.render();
  }
  const loadText = ui.load.lastElementChild;
  if (loadText instanceof HTMLElement) setText(loadText, `${ctx ? `${Math.round(meter.load * 100)}%` : "--"} · ${S.quality === "eco" ? "2×" : "4×"}`);
  ui.load.classList.toggle("warn", meter.load > 0.7);
  ui.load.classList.toggle("hot", meter.load > 1);
  showHop(threads?.state() ?? null);
  // Each slot's share of the audio thread, on its tile (split across threads, the hop says each thread's).
  for (const [id, el] of ui.loadEls) {
    const i = chainIds.indexOf(id), v = i < 0 || !ctx ? null : meter.slots?.[i] ?? null;
    setText(el, v === null ? "--" : `${Math.round(v * 100)}%`);
    el.classList.toggle("warn", (v ?? 0) > 0.3);
  }
}
requestAnimationFrame(frame);

// A part swapped, added or rewired, or a knob turned, on Circuit Lab (another tab) is on this amp's pedals too, as it plays: listened for
// once, at load, so a tab in the background (no frames) still takes the change.
onParts((p) => {
  S.swaps = p.swaps;
  edits = p.edits;
  Object.assign(S.drive, p.drive);
  for (const e of ui.pedalEls) e.sync();
  send();
  showBoard();
});

/** Amps & Pedals' lesson (lesson.ts) and Circuit Lab's (build-lesson.ts), read from the page's state as it stands, one on at a
 *  time; the cap button in the corner lists them, and ?lesson=amp or ?lesson=build starts one. */
const ampLesson = new PageLesson(AMP_LESSON, () => ({
  gain: (S.knobs[S.amp] ?? ampOf(S.amp).knobs).gain, lit: S.lit, drive: S.drive, tape: loopOf().tape.on === 1, order: S.order, driveHeard: sound.heard.includes("drive"),
}));
/** The parts Q Drive's D1 and D2 have held while Circuit Lab's lesson is on: its last step asks for both ends. */
const tried = new Set<string>();
const buildLesson = new PageLesson(BUILD_LESSON, () => {
  const swaps = S.swaps.drive ?? {};
  if (S.pedal === "drive") tried.add(clipperNow(swaps));
  return { pedal: S.pedal, lit: S.lit, board: S.board === 1, drive: S.drive.drive ?? 5, swaps, tried: [...tried] };
}, () => tried.clear());
const lessons = oneAtATime([ampLesson, buildLesson]);
const lessonCard = mountLessonCard(document.body, lessons, { float: true, offer: lessons.list.map((l) => ({ title: l.def.title, start: () => lessons.start(l.def.id) })) });
{
  const asked = lessons.asked(location.search);
  if (asked) { lessons.start(asked); lessonCard.frame(); }
}

// Ask the page instead of screenshotting it (scripts/probe.ts).
Object.assign(window, {
  qamp: {
    /** How many times the page has looked at the parts store for a change no event brought (parts-store.ts). */
    partsLooks,
    state: () => ({
      started: !!ctx, running: ctx?.state === "running", amp: S.amp, name: ampOf(S.amp).name, knobs: S.knobs[S.amp], pedal: S.pedal,
      drive: S.pedal ? S.drive[S.pedal] : null, swaps: S.pedal ? { ...S.swaps[S.pedal] } : {}, edits: S.pedal ? edits[S.pedal] ?? [] : [], board: S.board === 1, bypass: S.bypass === 1, quality: S.quality, source: S.source, layout: S.layout, modes: [...S.modes], mic: settings().mic,
      load: meter.load, misses: meter.misses, out: meter.out, levels: meter.levels, threads: threads?.state() ?? null, bench: ui.bench.state(), loop: loopSpecs(), order: [...S.order], lit: [...S.lit],
      slots: S.order.map((id) => { const i = chainIds.indexOf(id); return { id, on: i >= 0, load: i < 0 ? null : meter.slots?.[i] ?? null }; }), midi: { cc: S.cc, inputs: midiInputs },
      stage: { on: S.stage === 1 && !!stage3d, webgl, ...stage3d?.state() },
      patch: { cables: S.cables, chains: compiled.chains, problems: compiled.problems, audible: sound.audible, pedals: sound.pedals },
      scope: probe && { ...probe, ...probeSwing },
    }),
    /** The pedal rack as it stands (../rack/host.ts), and whether it is open; its controls are the rack_* commands. */
    rack: () => ({ open: rack.isOpen(), ...host.state() }),
    /**
     * The Scope screen on a net of a playing pedal's board (`"fuzz", "D3"`'s node name) or a control its LFO or
     * envelope moves (`"GATE"`), as you play; null for the output again. False when that pedal isn't playing or has no such net.
     */
    scope: setScope,
    /** Puts a board (tscircuit circuit JSON) on the bench, as dropping its file does: the bench's verdict back. */
    bench: (json: unknown, name = "Bench pedal") => ui.bench.load(json, name),
    start,
    /**
     * How far the output leans to its lows against what goes in: the output's lows (80 to 400 Hz) over its highs (2.5 to
     * 8 kHz), less the input's, in dB, over `ms` of sound played with the board as it now is (it waits out the analyser's memory first). The input's own balance
     * comes off, so which notes of the riff fell in the window doesn't count. What a tone or tilt knob moves; positive is
     * the lows up. Null before the sound starts.
     */
    balance: async (ms = 1500) => {
      const an = analyser, inA = inMeter;
      if (!an || !inA || !ctx) return null;
      await threads?.heardLatest();
      const sr = ctx.sampleRate;
      // sleep: the output analyser smooths over blocks of 16384 samples, so it holds the sound from before a change for about a second
      await new Promise((r) => setTimeout(r, (4 * an.fftSize * 1000) / sr));
      const reader = (a: AnalyserNode) => {
        const bins = new Float32Array(a.frequencyBinCount), binHz = sr / a.fftSize;
        const power = (f0: number, f1: number) => { let p = 0; for (let i = Math.ceil(f0 / binHz); i <= f1 / binHz; i++) p += 10 ** ((bins[i] ?? -Infinity) / 10); return p; };
        const sum = { low: 0, high: 0 };
        return { sum, read: () => { a.getFloatFrequencyData(bins); sum.low += power(80, 400); sum.high += power(2500, 8000); } };
      };
      const out = reader(an), dry = reader(inA);
      for (const end = performance.now() + ms; performance.now() < end; await new Promise((r) => setTimeout(r, 50))) { out.read(); dry.read(); }
      const lean = (s: { low: number; high: number }) => (s.low > 0 && s.high > 0 ? 10 * Math.log10(s.low / s.high) : NaN);
      const d = lean(out.sum) - lean(dry.sum);
      return Number.isFinite(d) ? +d.toFixed(2) : null;
    },
    /** The input meter's peak right now, 0 to 1: what reaches the amp from the guitar (or the riff). */
    inLevel: () => { inMeter?.getFloatTimeDomainData(inWave); return peak(inWave); },
    setAmp,
    /** The page's lessons: "amp" (Amps & Pedals', lesson.ts) or "build" (Circuit Lab's, build-lesson.ts) starts one, null leaves it; then the lesson as it stands. */
    lesson: (id?: string | null) => {
      if (id === null) lessons.leave(); else if (id) lessons.start(id);
      lessonCard.frame();
      return { lesson: lessons.state(), finished: { amp: ampLesson.finished, build: buildLesson.finished } };
    },
    /** Cut the chain onto worker threads before these links ([] for one thread); the page does this itself when over budget. */
    split: (cuts: number[]) => threads?.split(cuts),
    /** Pull out the cable in a jack, e.g. unplug("head", "speaker"). */
    unplug: (item: string, jack: string) => setCables(S.cables.filter((c) => !(c.from[0] === item && c.from[1] === jack) && !(c.to[0] === item && c.to[1] === jack))),
    /** Run a cable, out jack first: plug(["guitar", "out"], ["cab", "in"], "instrument"). */
    plug: (from: End, to: End, kind: Cable["kind"]) => setCables([...S.cables, { from, to, kind }]),
    /** Back to the stage as it comes: the guitar through every pedal into the amp, the machines in its loop, into the cabinet. */
    restage: () => setCables([...STAGE.cables]),
    /** That pedal on alone (null: every pedal off). */
    pedal: (id: string | null) => { S.pedal = PEDALS.some((p) => p.id === id) || (id === "bench" && ui.bench.state()?.ok) ? id : null; S.lit = S.pedal ? [S.pedal] : []; showPedals(); send(); },
    /** A pedal's (or the bench's) footswitch, on or off; the others stay as they are. */
    footswitch: (id: string, isOn: boolean) => { if (PEDALS.some((p) => p.id === id) || id === "bench") footswitch(id, isOn); },
    /** A tile ("drive", "amp", "tape"...) to place `to` on the board, as its grip does: after the amp is in the loop. */
    move: (id: string, to: number) => moveSlot(id, to),
    /**
     * The board as a real one (board-plan.ts): with no argument, what is on it, its limits, Auto route's lines and the
     * Feedback loop's note. `{ size, supply, put, take, auto, feedback }` change it first, as the Board panel does.
     * Resolves once the speakers' meter reports only sound played with the board as it now is.
     */
    boardPlan: async (change: { size?: string; supply?: string; put?: string; take?: string; auto?: boolean; feedback?: number } = {}) => {
      if (change.size) boardActs.size(change.size);
      if (change.supply) boardActs.supply(change.supply);
      if (change.put) boardActs.put(change.put);
      if (change.take) boardActs.take(change.take);
      if (change.auto) boardActs.auto();
      if (change.feedback !== undefined) boardActs.feedback(change.feedback);
      await threads?.heardLatest();
      const b = board();
      return {
        kit: { ...S.kit }, on: onBoard(), limits: boardLimits(), routed: [...routedWhy], refused: boardRefused, cable: cableHz() ?? null,
        loop: b.chain.find((c) => "loop" in c) ?? null, loopWhy: b.why ?? null, loopNote: document.querySelector(".plan-loop-note")?.textContent ?? "",
      };
    },
    /** The amp on the 3D stage (true) or the flat page; resolves once the stage has loaded. */
    stage: async (on: boolean) => { S.stage = on ? 1 : 0; await showStage(); save(); return { on: S.stage === 1 && !!stage3d, webgl }; },
    /** Open or close the board view. */
    board: (open: boolean) => { S.board = open ? 1 : 0; showBoard(); save(); },
    /** The playing pedal's build sheet open: what it shows once its kit has loaded (null: no pedal with a board on). */
    sheet: async () => (await openSheet(), ui.sheet.state()),
    /** Pedal `id`'s (or "bench") Analyse panel open, once its plots are solved and drawn: which pedal, the plots drawn, their readouts. */
    analyse: async (id: string) => (await openAnalyse(id), ui.analyse.state()),
    /** The Analyse panel as it is now (closed, solving, or its plots). */
    analysed: () => ui.analyse.state(),
    /** The open sheet's Download button: the zip's file name and size. */
    sheetDownload: () => ui.sheet.download(),
    /** The open sheet's tolerance band, run (a few seconds) and returned: dB per frequency for the sim and the builds. */
    sheetBand: () => ui.sheet.bandOf(),
    /** Swap a socket on the playing pedal's board (`"D1", "germanium"`, `"R2", "0.47"`); null puts the stock part back. Why it won't play, or []. */
    swap: swapPart,
    /** Switch a loop machine ("spring", "tape", "bbd") on or off. */
    loop: (kind: "spring" | "tape" | "bbd", isOn: boolean) => { loopOf()[kind].on = isOn ? 1 : 0; showPedals(); send(); },
    /** The wah's treadle, 0 (heel) to 10 (toe), as an expression pedal sets it. */
    treadle: rockWah,
    /** Which MIDI controller rocks the treadle (11, expression, until changed); remembered. */
    cc: (n: number) => { S.cc = Math.round(Math.min(119, Math.max(0, n))); save(); },
  },
});
