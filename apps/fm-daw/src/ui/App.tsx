import { hear } from "../scope-tap.ts";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { AudioOut, START_DB, dbToGain, fetchWasm } from "./audio.ts";
import { connect, roomName, shareBounce, type Net, type NetStatus } from "./net.ts";
import { Cursors, dropAllCursors, dropCursor, moveCursor } from "./Cursors.tsx";
import { FullCard } from "./Full.tsx";
import { useChat } from "./Chat.tsx";
import { RoomChat, type ChatBox } from "./RoomChat.tsx";
import { LockButton } from "./Lock.tsx";
import { People } from "./People.tsx";
import { InviteButton, NOT_NAMED, SeshStrip, TrackDots } from "./Sesh.tsx";
import { opNeeds, type Can, type GrantServer } from "../grants.ts";
import { mayHere } from "../guest-list.ts";
import type { GuestList } from "@rustybuns/util/guests";
import { WindBack, type Rewound } from "./WindBack.tsx";
import type { Rung } from "../rewind.ts";
import { QWERTY, startMidi } from "./input.ts";
import { startMidiOut, type MidiOut } from "./midi-out.ts";
import { onCc } from "./learn.ts";
import { PluginPump, bounceInserts, bouncePlugins, effectChoices, pluginChoices, usePlugins, type PluginShown } from "./plugins.ts";

/** A plugin track this page's own plugin is playing (started, not failed). */
const playing = (s: PluginShown | undefined) => !!s && !s.starting && s.error === null;
import { PluginPanel, TrackSound } from "./PluginPanel.tsx";
import { AddMenu, MidiLand, Icon, ICONS } from "./AddMenu.tsx";
import type { Shared } from "../shared-instruments.ts";
import { AddTrack, AddTrackButton, type Adding } from "./AddTrack.tsx";
import { nextTrack, PIANO, withPick, type Pick } from "../instrument-pick.ts";
import { deskTools, type Desk, type DeskView } from "./desk-tools.ts";
import { addCommands } from "@rustybuns/util/commands";
import { mountPalette } from "@rustybuns/util/palette";
import { SongStrip } from "./SongStrip.tsx";
import { Bpm, MuteSolo, PlayButton, RecButton } from "./Transport.tsx";
import { useImports } from "./import.ts";
import { withValue, type TrackPlugin } from "../plugin-track.ts";
import { pageAudio, pageRack } from "./wam.ts";
import { pageStacks, type StackPump } from "./stack-pump.ts";
import { useStacks } from "./use-stacks.ts";
import { StackPanel, type StackActs } from "./StackPanel.tsx";
import { turnWeb, type StackDevice } from "../stack.ts";
import { frontRig, segments, skipsMixer } from "../amp/stack-rig.ts";
import ampWorkletUrl from "../amp/worklet.ts?worker&url";
import { loadMine, loadSoloTakes, saveMine, saveSoloTakes } from "./mine.ts";
import { lastTick, pushEqPlayed, pushTick, useTick } from "./store.ts";
import { onTrackColors, trackColor, trackColors } from "./colors.ts";
import type { SchemeKeeper } from "../scheme-client.ts";
import { schemePicker } from "../scheme-picker.ts";
import { DEVICES, Glyph, Panel, type Device, type Glyphs } from "./Panel.tsx";
import type { PanelLayout } from "../profile.ts";
import { mountShell } from "../shell.ts";
import { mountKeyMode, type KeyModeSwitch } from "../key-mode.ts";
import { PianoRoll } from "./PianoRoll.tsx";
import { PatchEditor } from "./PatchEditor.tsx";
import { Keys } from "./Keys.tsx";
import { Meter } from "./Meter.tsx";
import { Bench } from "./Bench.tsx";
import { Shape } from "./Shape.tsx";
import { DeskPanel } from "./DeskPanel.tsx";
import { seshDesk, seshShape, shapeName, shapeOps, type ShapeAt } from "../mixer.ts";
import { Perform, STUTTERS } from "./Perform.tsx";
import { loadSound } from "../sounds.ts";
import { TAKE_RATE, TakeShelf, clipsOf, encodeTake, newTakeId, toChunks } from "../take.ts";
import { ClipLane } from "./ClipLane.tsx";
import { apply, audible, mixed, voiceless, roomGain, lettingGo, loopBeats, punchLane, Take, BAR_CHOICES, BEATS_PER_BAR, byStart, type Live, type Note, type Op, type Project, type TrackDoc } from "../project.ts";
import { KIT, newProject, randomPatch } from "../presets.ts";
import { GROOVES, KITS, applyGroove, applyKit } from "../drums.ts";
import { turnTone } from "../tone.ts";
import { SONGS, fromAddress } from "../songs.ts";
import { GRIDS, quantize, quantizeNote } from "../quantize.ts";
import { clampView, fit, gridFor, snapView, windowNotes, zoomAbout, type View } from "./view.ts";
import { Timeline, type ViewChange } from "./Timeline.tsx";
import { TsEngine, type FmEngine } from "../engine/engine.ts";
import { WasmEngine, instantiateFm } from "../engine/wasm.ts";
import { renderProject, loopSeconds, bounceFrames, type BounceInserts } from "../engine/offline.ts";
import { encodeWav } from "../engine/wav.ts";
import { saveBounce, reveal } from "../actions/files.ts";
import type { FromWorklet, ToWorklet } from "../engine/messages.ts";
import { MASTER, type RecordedMove } from "../engine/sequencer.ts";
import { flatEq, type EqDoc } from "../engine/eq.ts";
import { DeskFeed, loadMsg, type HeardPlayer } from "./load.ts";
import { applyStudio, emptyStudio, type Patch } from "../studio.ts";
import { auxGear, boardIn } from "../room/room.ts";
import { LANE_BEND, LANE_STUTTER, P } from "../engine/params.ts";
import { Band } from "../studio/band.ts";
import { FarSound, PluginOut } from "../studio/plugin-line.ts";
import { webOpus, type MakeEncoder } from "../studio/opus.ts";
import { DESK_MS, LISTENS, type Listen } from "../clock.ts";
import { BEAT_LESSON, beatAt, beatRows } from "../beat-lesson.ts";
import { FINE, toggle } from "../steps.ts";
import { mountLessonCard } from "../studio/lesson-card.ts";
import { askedFor, PageLesson } from "../studio/page-lesson.ts";
import "../brand.css";
import "@fontsource/ibm-plex-mono/500.css";
import "./app.css";
import COPY from "../../content/first-screen.json";
import { backToRoom, trackAsked } from "../studio/jam-take.ts";
import { doors } from "../way.ts";
import { openInput as openCardInput, type CardInput } from "../sound-card.ts";
import { GUITAR_NAME, QUICK_STARTS, quickAsked, quickTrack, type QuickKind } from "../quick-start.ts";

const UNDO_LIMIT = 100;
/** A song (past 32 bars) bounces once; a loop four times. */
const bounceLoops = (p: Project) => (p.bars > 32 ? 1 : 4);
/** The jam room this page was opened from (its Open in QDAW), for Back to the room. */
const roomBack = backToRoom(location.search);
/** lucide (ISC) door-open: the way to the 3D room, where a phone's bar has no place for the words. */
const DOOR = ["M11 20H2", "M11 4.562v16.157a1 1 0 0 0 1.242.97L19 20V5.562a2 2 0 0 0-1.515-1.94l-4-1A2 2 0 0 0 11 4.561z", "M11 4H8a2 2 0 0 0-2 2v14", "M14 12h.01", "M22 20h-3"];
/** The 3D room of this sesh, for Walk in when the page wasn't opened from it. */
const roomDoor = doors("desk", location.search).find((d) => d.to === "jam")?.href;

const GROUP_MS = 800;
const COUNT_IN = 4;

/** The small pop-ups: the rail's and Rec's caret. Icons are lucide's (ISC) or drawn like them. */
type PopId = "song" | "feel" | "keys" | "engine" | "session" | "rec";
const POPS: Record<PopId, { word: string; g: Glyphs }> = {
  song: { word: "Song and band", g: { d: ["M9 18V5l12-2v13"], circles: [[6, 18, 3], [18, 16, 3]] } },
  feel: { word: "Feel: swing, space, squash, warmth", g: { d: ["M2 6c.6.5 1.2 1 2.5 1C7 7 7 5 9.5 5c2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1", "M2 12c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1", "M2 18c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 2.6 0 2.4 2 5 2 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"] } },
  keys: { word: "Keys and MIDI", g: { d: ["M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z", "M2 12h20", "M6 12v8", "M10 12v8", "M14 12v8", "M18 12v8"] } },
  engine: { word: "Engine: TS or Rust", g: { d: ["M6 6h12v12H6z", "M9 9h6v6H9z", "M9 2v4", "M15 2v4", "M9 18v4", "M15 18v4", "M2 9h4", "M2 15h4", "M18 9h4", "M18 15h4"] } },
  session: { word: "Session: save, solo, people, bounce", g: { d: ["M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M22 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"], circles: [[9, 7, 4]] } },
  rec: { word: "Count-in and click", g: { d: ["m6 9 6 6 6-6"] } },
};
const RAIL_POPS: PopId[] = ["song", "feel", "keys", "engine", "session"];
/** The rail's device buttons: each opens the panel under the grid at that device. */
const RAIL_DEVS: [Device, Glyphs][] = [
  ["perform", { d: ["M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"] }],
  ["groove", { d: ["M2 8c0-2 4.5-4 10-4s10 2 10 4-4.5 4-10 4S2 10 2 8z", "M2 8v8c0 2 4.5 4 10 4s10-2 10-4V8"] }],
  ["sound", { d: ["M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"] }],
  ["shape", { d: ["M3 17c3 0 4-10 7-10s3 6 6 6 3-3 5-3"] }],
  ["amp", { d: ["M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z", "M12 6h.01"], circles: [[12, 14, 4]] }],
  ["desk", { d: ["M4 21v-7", "M4 10V3", "M12 21v-9", "M12 8V3", "M20 21v-5", "M20 12V3", "M2 14h4", "M10 8h4", "M18 16h4"] }],
];
/** The panel's devices that are also desk views (desk-tools.ts): the palette's and WebMCP's desk_view opens them. */
const isView = (d: Device): d is Exclude<DeskView, "pattern"> => d === "shape" || d === "amp" || d === "desk" || d === "engines";

/** The smallest worklet update for an op that's already been applied. */
function opMsg(op: Op, next: Project): ToWorklet {
  switch (op.t) {
    case "param": return { t: "param", track: op.track, i: op.i, v: next.tracks[op.track].params[op.i] };
    case "notes": return { t: "notes", track: op.track, notes: next.tracks[op.track].notes };
    case "auto": return { t: "auto", track: op.track, lanes: next.tracks[op.track].auto ?? [] };
    case "track": return { t: "audible", mask: audible(next) };
    // the take's sound itself goes by syncTakes once it's here
    case "take": case "clips": return { t: "audible", mask: audible(next) };
    case "eq": if (op.track !== undefined) return { t: "trackEq", track: op.track, bands: next.tracks[op.track].eq ?? flatEq() };
    // falls through: the master
    case "eqAuto": return { t: "eq", bands: next.eq, lanes: next.eqAuto ?? [] };
    case "eqPhase": return { t: "eqPhase", linear: !!next.eqLinear };
    // the devices after an amp at the front are the page's (src/ui/stack-pump.ts), which tells the worklet once they run
    case "device": case "undevice": return { t: "amp", track: op.track, amp: frontRig(next.tracks[op.track]) };
    // what plays a track decides where its front amp runs too (src/stack.ts), so all of it goes when it has a stack
    case "plugin": return next.tracks[op.track].stack ? loadMsg(next) : { t: "plugin", track: op.track, on: !!next.tracks[op.track].plugin };
    case "voiceless": return { t: "voiceless", mask: voiceless(next) };
    case "mixed": return { t: "mixed", mask: mixed(next) };
    case "global":
      if (op.bpm === undefined && op.swing === undefined && op.bars === undefined) {
        const one = [op.space, op.squash, op.warmth].filter((v) => v !== undefined).length;
        if (op.space !== undefined && one === 1) return { t: "space", amount: next.space };
        if (op.squash !== undefined && one === 1) return { t: "squash", amount: next.squash };
        if (op.warmth !== undefined && one === 1) return { t: "warmth", amount: next.warmth ?? 0 };
        // the room's level alone: the master effect in App sends it, beside your own
        if (one === 0) return { t: "audible", mask: audible(next) };
      }
      return loadMsg(next);
    default: return loadMsg(next);
  }
}

/** The Shape tab's pick (`master`, a channel's id, `aux-<n>`) as the desk names it. */
const shapeAtKey = (key: string): ShapeAt => (key === "master" ? { master: true } : key.startsWith("aux-") ? { aux: Number(key.slice(4)) } : { channel: key });

/** Whether the transport (`t`) fits in the bar's middle, beside what else is there: its parts' own widths, so the
 * answer is the same wherever it sits now. */
function fitsInBar(t: HTMLElement, mid: HTMLElement): boolean {
  const kids = [...t.children], gap = 10;
  const need = kids.reduce((w, e) => w + e.getBoundingClientRect().width, 0) + gap * Math.max(0, kids.length - 1);
  const box = mid.getBoundingClientRect();
  const from = [...mid.children].filter((e) => e !== t).reduce((x, e) => Math.max(x, e.getBoundingClientRect().right), box.left);
  return need <= box.right - from - gap;
}
const PALETTE_WORDS = "Quantize, undo, play, a view…";

/** The editor's three views, the tabs over it (lucide piano, grid-3x3 and audio-waveform icons, ISC). */
const EDIT_VIEWS = [
  { id: "notes", word: "Notes", tip: "Notes: the piano roll. Draw, move and trim notes exactly where you put them",
    icon: <><path d="M18.5 8c-1.4 0-2.6-.8-3.2-2A6.87 6.87 0 0 0 2 9v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-8.5C22 9.6 20.4 8 18.5 8" /><path d="M2 14h20" /><path d="M6 14v4" /><path d="M10 14v4" /><path d="M14 14v4" /><path d="M18 14v4" /></> },
  { id: "quantize", word: "Quantize", tip: "Quantize: the same roll with the Grid showing. Every note you draw or move locks to it, and Quantize pulls the rest on",
    icon: <><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M3 9h18" /><path d="M3 15h18" /><path d="M9 3v18" /><path d="M15 3v18" /></> },
  { id: "audio", word: "Audio", tip: "Audio: the track's recorded and imported sound, as clips to trim, cut and slide",
    icon: <path d="M2 13a2 2 0 0 0 2-2V7a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0V4a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0v-4a2 2 0 0 1 2-2" /> },
] as const;
type EditView = (typeof EDIT_VIEWS)[number]["id"];
/** A kept view, or Notes (an old "steps" choice opens on Quantize, the grid it was for). */
const editView = (v: string | null): EditView => (v === "steps" ? "quantize" : EDIT_VIEWS.find((x) => x.id === v)?.id ?? "notes");

export function App({ scheme }: { scheme?: SchemeKeeper } = {}) {
  // the desk's palette first (a second mountPalette, the shell's, answers with it), then the shared bar (shell.ts),
  // once, its logo menu the top bar (a full-screen app keeps one slim row); index.html docks the busy chip in its faces
  const [shell] = useState(() => {
    mountPalette({ placeholder: PALETTE_WORDS, foot: "Every command here is a WebMCP tool an agent in the browser can call too." });
    return mountShell({ page: "daw", slim: true, search: PALETTE_WORDS, menu: { room: roomName() ?? "My desk" } });
  });
  // the transport sits in the bar while it fits there, else in a row under it (a phone, a long account name)
  const transportEl = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  const fitTransport = useRef(() => {});
  fitTransport.current = () => { const t = transportEl.current; if (t) setNarrow(!fitsInBar(t, shell.menu.mid)); };
  useEffect(() => {
    const look = new ResizeObserver(() => fitTransport.current());
    look.observe(shell.bar);
    look.observe(shell.menu.mid);
    return () => look.disconnect();
  }, [shell]);
  // the track colours from your colour scheme (src/scheme.ts): a change repaints every track
  const paint = useSyncExternalStore(onTrackColors, trackColors);
  // `?song=wobble-lab` opens that song solo, so a jump link never overwrites the sesh's groove
  const [asked] = useState(() => fromAddress(location.search));
  const [project, setProject] = useState<Project>(() => asked?.project ?? newProject());
  const proj = useRef(project);
  const [selected, setSelected] = useState(() => asked?.track ?? trackAsked(location.search, project.tracks.length) ?? 0);
  const [audio, setAudio] = useState<AudioOut | null>(null);
  const audioRef = useRef<AudioOut | null>(null);
  const [startError, setStartError] = useState<string | null>(null);
  // Someone new, once sound is on: one thing to try first, until they have played the groove once in this browser.
  const [tried, setTried] = useState(() => { try { return localStorage.getItem("fm-daw.tried") === "1"; } catch { return false; } });
  const markTried = () => { setTried(true); try { localStorage.setItem("fm-daw.tried", "1"); } catch {} };
  // the quick start (../quick-start.ts): what you play, picked on the Start card; `?play=` puts one first
  const [quickFirst] = useState(() => quickAsked(location.search));
  const [quick, setQuick] = useState<QuickKind | null>(null);
  const quickRef = useRef(quick);
  quickRef.current = quick;
  const [copied, setCopied] = useState(false);
  const [masterDb, setMasterDb] = useState(START_DB);
  const [engine, setEngine] = useState<"ts" | "rust">("ts");
  const [engineNote, setEngineNote] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [countIn, setCountIn] = useState(true);
  const [metro, setMetro] = useState(false);
  const [gridIdx, setGridIdx] = useState(2);
  const [strength, setStrength] = useState(1);
  // off: what you play lands where you played it (the roll takes free notes); the magnet by Record MIDI snaps it to the Grid
  const [inputQ, setInputQ] = useState(false);
  const [octave, setOctave] = useState(0);
  const [held, setHeld] = useState<Set<number>>(() => new Set());
  const [midiDevices, setMidiDevices] = useState<string[]>([]);
  /** MIDI out to the plugins in your own DAW: the port list and the pick, redrawn when either changes. */
  const midiOut = useRef<MidiOut | null>(null);
  const [outPorts, setOutPorts] = useState<{ ports: string[]; picked: string | null }>({ ports: [], picked: null });
  const [netStatus, setNetStatus] = useState<NetStatus>({ state: "connecting", peers: 0 });
  // ?stack=1 (the front door's QPedals & QAmps) opens on the Stack
  const [dev, setDev] = useState<Device>(() => (new URLSearchParams(location.search).has("stack") ? "amp" : "perform"));
  const [pop, setPop] = useState<PopId | null>(null);
  /** Which Shape the tab shows: "master", or a channel on the desk by id (`track-1`, `player-<who>`, `aux-1`). */
  const [shapeOn, setShapeOn] = useState("master");
  /** What the drum grid and the roll show (view.ts): any stretch of the loop, as the user zoomed and scrolled it. */
  const [timeView, setTimeView] = useState<View>({ from: 0, span: 8 * BEATS_PER_BAR });
  const [editorPx, setEditorPx] = useState(800);
  const [follow, setFollow] = useState(false);
  /** The editor's view, one for every track: Notes (free), Quantize (the Grid shows, edits lock to it) or Audio (the takes). Switching never moves a note. */
  const [editAs, setEditAsState] = useState<EditView>(() => { try { return editView(localStorage.getItem("fm-daw.edit-view")); } catch { return "notes"; } });
  const setEditAs = (as: EditView) => {
    setEditAsState(as);
    try { localStorage.setItem("fm-daw.edit-view", as); } catch { /* private mode: lasts the visit */ }
  };
  const editAsRef = useRef(editAs);
  editAsRef.current = editAs;
  /** The roll stood up: keys along the top, time running down. */
  const [rollUp, setRollUpState] = useState(() => { try { return localStorage.getItem("fm-daw.roll-up") === "1"; } catch { return false; } });
  const setRollUp = (on: boolean) => { setRollUpState(on); try { localStorage.setItem("fm-daw.roll-up", on ? "1" : "0"); } catch { /* private mode */ } };
  /** One undo step for an edit the drum note view splits over several tracks. */
  const laneEdits = useRef(0);
  /** The window the editors showed last render, for the probe handle. */
  const viewRef = useRef<View>({ from: 0, span: 0 });
  /** Every view change goes through here, so the view stays inside the loop. */
  const changeView = (change: ViewChange) => setTimeView((prev) => {
    const L = loopBeats(proj.current);
    return clampView(change(clampView(prev, L), L), L);
  });
  const [repeat, setRepeatState] = useState(0);
  const [bend, setBendState] = useState(0);
  const [bounce, setBounce] = useState<{ busy: boolean; path?: string; saved?: boolean; error?: string; decks?: boolean; missed?: string[] }>({ busy: false });
  /** The track the input records onto while recording, or null with the input off. */
  const [armed, setArmed] = useState<number | null>(null);
  /** The Perform columns armed: Rec keeps their moves (none: the selected track's). This page's, not saved or shared. */
  const [perfArmed, setPerfArmed] = useState<number[]>([]);
  const armedRef = useRef<number | null>(null);
  armedRef.current = armed;
  const [inputNote, setInputNote] = useState<string | null>(null);
  /** The input heard through the armed track's amp; off whenever the input comes on. */
  const [monitor, setMonitor] = useState(false);
  /** Plugin tracks: their plugins on the desktop host, their sound into the worklet (src/ui/plugins.ts). */
  const pump = useRef<PluginPump | null>(null);
  /** The page's own plugins (src/ui/wam.ts): played on the audio once it's on, and bounced with or without it. */
  const [webRack] = useState(() => pageRack(() => pageAudio(audioRef.current)));
  /** The tracks' stacks past an amp at the front (src/ui/stack-pump.ts), their web effects on a rack beside the instruments'. */
  const [fxRack] = useState(() => pageRack(() => pageAudio(audioRef.current), "effect"));
  const stacks = useRef<StackPump | null>(null);
  /** The loudest of the last slice each plugin track sent the sesh (the probe's `line`). */
  const linePeaks = useRef(new Map<number, number>());
  const plugins = usePlugins(audio ? pump.current : null);
  useStacks(audio ? stacks.current : null);
  const machineLoad = useCallback(() => {
    if (!audioRef.current) return null;
    const m = stacks.current?.meter() ?? { load: 0, misses: 0 }, t = lastTick();
    return { load: m.load + t.load, misses: m.misses + t.ampMisses };
  }, []);
  const transportOn = useTick((t) => t.playing || t.countIn > 0);
  const counting = useTick((t) => (t.countIn > 0 ? Math.ceil(t.countIn) : 0));

  const undo = useRef<Project[]>([]);
  const redo = useRef<Project[]>([]);
  const lastGroup = useRef({ key: "", at: 0 });
  const net = useRef<Net | null>(null);
  // wind back: while a past groove plays here, the sesh's own groove waits aside, kept in step with everyone's edits
  const aside = useRef<Project | null>(null);
  const [rewound, setRewound] = useState<Rewound | null>(null);
  // the keyboard and MIDI handlers are registered once; they read these
  // the sesh's floor and the leader's grants (src/grants.ts): what this page may send; the rest stays in it
  const chat = useChat(), chatBox = useRef<ChatBox | null>(null);
  // the panel under the grid: how it shows and whether it is open are the person's (their profile, src/profile.ts)
  const panel = chat.me.panel;
  const setPanel = (p: PanelLayout) => chat.update({ ...chat.me, panel: p });
  useEffect(() => { if (dev === "amp" && !panel.open) setPanel({ ...panel, open: true }); }, []);   // opened by ?stack=1: a panel shut last time opens on it
  const view: DeskView = panel.open && isView(dev) ? dev : "pattern";
  // a pop-up closes on a press anywhere else on the page (its own icon toggles it)
  useEffect(() => {
    if (!pop) return;
    const off = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (!el || !document.getElementById("root")?.contains(el) || el.closest(".pop, [data-pop]")) return;
      setPop(null);
    };
    document.addEventListener("pointerdown", off);
    return () => document.removeEventListener("pointerdown", off);
  }, [pop]);
  const floor = netStatus.state === "online" ? netStatus.floor : undefined;
  const [grants, setGrants] = useState<GrantServer | null>(null);
  // the guest list (src/guest-list.ts): someone on it gets their role's grants
  const [guests, setGuests] = useState<GuestList | null>(null);
  // who's in and the track each is on (src/presence.ts), for the strip under the track list and the dots on the tracks
  const [tracksOn, setTracksOn] = useState<Record<string, number | null>>({});
  // ---- the desk beyond the tracks (src/mixer.ts): a channel for each player the live line plays sound for, and the
  // aux 2 return over what the sesh's gear room has cabled into it ----
  const [heard, setHeard] = useState<number[]>([]);
  const studio = useRef(emptyStudio());
  const [patch, setPatch] = useState<Patch | null>(null);
  const aux2 = useMemo(() => (patch ? auxGear(patch) : { settings: null, label: "" }), [patch]);
  const heardPlayers = useMemo(() => heard.flatMap((peer): HeardPlayer[] => { const who = grants?.peers[peer]; return who ? [{ peer, who, name: chat.view.names[who] || "Player" }] : []; }), [heard, grants, chat.view.names]);
  const deskPlayers = useMemo(() => [...new Map(heardPlayers.map((h) => [h.who, { who: h.who, name: h.name }])).values()], [heardPlayers]);
  const [deskFeed] = useState(() => new DeskFeed((m) => audioRef.current?.send(m)));
  const may1 = (c: Can, track?: number) => !floor || (grants ? mayHere(guests, grants.grants, floor.state, chat.view.you ?? undefined, floor.host, c, track) : floor.state === "free" || floor.host);
  const allowed = { play: may1("play"), edit: may1("edit"), mix: may1("mix"), lights: may1("lights"), speak: may1("speak"), lead: may1("lead") };
  // a grant of some tracks plays the selected track when it is one of them
  const locked = !may1("play", selected);
  const live = useRef({ selected, octave, recording, gridIdx, strength, inputQ, view, transportOn, countIn, repeat, bend, locked, floor, allowed, perfArmed });
  live.current = { selected, octave, recording, gridIdx, strength, inputQ, view, transportOn, countIn, repeat, bend, locked, floor, allowed, perfArmed };

  const send = (m: ToWorklet, transfer?: Transferable[]) => audioRef.current?.send(m, transfer);

  // ---- the sesh's shared clock (src/clock.ts), as the jam room keeps it: the leader's beat, and how you hear the others ----
  const [band] = useState(() => new Band(() => ({ bpm: proj.current.bpm, loopBeats: loopBeats(proj.current) }), () => performance.timeOrigin + performance.now()));
  const [listen, setListenState] = useState<Listen>(band.listen);
  /** Everyone else's guitars and plugin tracks, coming in as slices (src/studio/plugin-line.ts). */
  const [far] = useState(() => new FarSound(band, (m) => send(m, m.t === "sound" ? [m.pcm.buffer] : []), (t) => playing(pump.current?.state.get(t))));
  /** Your plugin tracks going to the sesh, by track, and the Opus encoder they use (null: none in this browser, PCM). */
  const pluginOuts = useRef(new Map<number, PluginOut>());
  const opusEncoder = useRef<MakeEncoder | null>(null);
  function chooseListen(l: Listen) { band.listen = l; setListenState(l); }

  function commit(op: Op, opts: { remote?: boolean; group?: string } = {}) {
    if (aside.current) {
      // a look back is for listening: your edits wait until you're back, the others' land on the groove aside
      if (opts.remote) aside.current = apply(aside.current, op);
      return;
    }
    if (!opts.remote && !live.current.allowed[opNeeds(op)]) return;
    // your own edit is stamped as it's made (src/stamps.ts), so your screen keeps what the room ends on
    if (!opts.remote) op = net.current?.stamp(op) ?? op;
    const prev = proj.current;
    const next = apply(prev, op);
    if (next === prev) return;
    if (!opts.remote) {
      const now = performance.now();
      // a "drag:" group is one pointer's drag (ClipLane): one undo step however long it pauses
      const grouped = opts.group && lastGroup.current.key === opts.group && (now - lastGroup.current.at < GROUP_MS || opts.group.startsWith("drag:"));
      if (!grouped) { undo.current.push(prev); if (undo.current.length > UNDO_LIMIT) undo.current.shift(); }
      lastGroup.current = { key: opts.group ?? "", at: now };
      redo.current = [];
      net.current?.send(op);
    }
    proj.current = next;
    setProject(next);
    send(opMsg(op, next));
    // a track's first clip or device puts it on its own mixer
    if (op.t !== "mixed" && next.tracks.some((t, i) => t.mixed !== prev.tracks[i]?.mixed)) send({ t: "mixed", mask: mixed(next) });
    syncTakes(next);
  }

  function history(dir: "undo" | "redo") {
    const from = dir === "undo" ? undo.current : redo.current;
    const to = dir === "undo" ? redo.current : undo.current;
    if (!live.current.allowed.edit || aside.current) return;
    const p = from.pop();
    if (!p) return;
    to.push(proj.current);
    const op: Op = { t: "replace", project: p };
    proj.current = p;
    setProject(p);
    send(loadMsg(p));
    syncTakes(p);
    net.current?.send(op);
    lastGroup.current = { key: "", at: 0 };
  }

  /** Play this groove in place of the one on screen, without sending it. */
  function show(p: Project) {
    proj.current = p;
    setProject(p);
    send(loadMsg(p));
    syncTakes(p);
  }
  function onRewound(ago: Rung, at: number, p: Project | null) {
    if (!p) { endLook(); setRewound({ ago, at, project: null }); return; }
    if (!aside.current) aside.current = proj.current;
    show(p);
    setRewound({ ago, at, project: p });
  }
  /** Back to the sesh's groove as it is now; hands back the one that was playing here. */
  function endLook(): Project | null {
    const now = aside.current;
    aside.current = null;
    setRewound(null);
    if (!now) return null;
    const was = proj.current;
    show(now);
    return was;
  }
  /** The leader's call: the groove they're hearing goes to everyone, as one edit (so undo takes it back). */
  function bringBack() {
    const p = endLook();
    if (p) commit({ t: "replace", project: p });
  }

  // ---- audio ----
  function onWorklet(m: FromWorklet) {
    if (m.t === "tick") {
      // the loop came round: what was played on the last pass goes in, so it plays on this one
      if (m.pos < lastPos.current) flushTake();
      lastPos.current = m.pos;
      pushTick(m);
    }
    else if (m.t === "move") takeMove(m);
    else if (m.t === "eqPlayed") pushEqPlayed(m.doc);
    else if (m.t === "engine") { setEngine(m.kind); setEngineNote(m.error ?? null); }
    else if (m.t === "pluginAsk") pump.current?.ask(m);
    else if (m.t === "sound" && m.track !== undefined) {
      linePeaks.current.set(m.track, m.pcm.reduce((x, v) => Math.max(x, Math.abs(v)), 0));
      pluginOuts.current.get(m.track)?.slice(m.beat, m.pcm, m.rate);
    }
    else if (m.t === "taken") {
      landTake(m.track, m.beat, m.pcm, m.rate);
      // Record audio takes one pass: the transport plays on, the recording stops
      if (live.current.recording) { stopRec(); imports.say(`Recorded a pass of audio onto ${proj.current.tracks[m.track]?.name ?? "the track"}.`); }
    }
    else if (m.t === "rec") {
      const { gridIdx, strength, inputQ } = live.current;
      const L = loopBeats(proj.current);
      const note = inputQ ? quantizeNote(m.note, GRIDS[gridIdx].beats, strength, L) : m.note;
      const t = proj.current.tracks[m.track];
      commit({ t: "notes", track: m.track, notes: [...t.notes, note] }, { group: "rec" });
    }
  }

  // ---- performance recorded as automation: a take per lane, punched in when the loop comes round or recording stops ----
  const take = useRef(new Take());
  const lastPos = useRef(0);
  function takeMove(m: RecordedMove) { if (!take.current.add(m)) { flushTake(); take.current.add(m); } }
  function flushTake() {
    for (const s of take.current.flush())
      if (s.track === MASTER) commit({ t: "eqAuto", lanes: punchLane(proj.current.eqAuto ?? [], s.i, s.pts) }, { group: "rec" });
      else commit({ t: "auto", track: s.track, lanes: punchLane(proj.current.tracks[s.track].auto ?? [], s.i, s.pts) }, { group: "rec" });
  }
  // ---- takes: the input recorded onto a track. Its sound goes to the sesh in chunks, then the edit that places it ----
  const takes = useRef(new TakeShelf());
  const input = useRef<CardInput | null>(null);
  const syncTakes = (p: Project) => takes.current.sync(p, send);
  function landTake(track: number, beat: number, pcm: Float32Array, rate: number) {
    if (!live.current.allowed.edit) return;
    const s16 = encodeTake(pcm, rate);
    if (!s16.length) return;
    const id = newTakeId();
    // everyone, this page included, hears the 16-bit copy the sesh keeps
    takes.current.keep(id, Float32Array.from(s16, (v) => v / 32767));
    for (const c of toChunks(id, s16)) net.current?.take(c);
    commit({ t: "take", track, take: { id, beat, frames: s16.length } }, { group: "rec" });
  }
  const inLatency = (a: AudioOut) => {
    const got: MediaTrackSettings & { latency?: number } = input.current?.track()?.getSettings() ?? {};
    return (got.latency ?? 0) + a.ctx.baseLatency;
  };
  /** The input closed: nothing records audio onto a track or is heard through its amp. */
  function closeInput() {
    if (input.current) {
      input.current.close();
      input.current = null;
    }
    setArmed(null);
    setMonitor(false);
    audioRef.current?.send({ t: "arm", track: -1, inLatency: 0 });
  }
  /** The input open and armed on `track`; the mic is asked for once and kept open. False, and said why, when it can't be. */
  async function openInput(track: number): Promise<boolean> {
    const a = audioRef.current;
    if (!a) return false;
    setInputNote(null);
    if (!input.current) {
      try {
        // a guitar or the desk's out, as it is (no echo cancelling, gating or levelling), on the sound card's picked channel
        const got = await openCardInput(a.ctx);
        got.node.connect(a.node);
        input.current = got;
      } catch (e) {
        const why = e instanceof DOMException ? e.name : "";
        setInputNote(why === "NotAllowedError" || why === "SecurityError"
          ? "The microphone was refused, so there is nothing to record. Allow it for this page (the icon by the address), then press Record audio again."
          : why === "NotFoundError" ? "No microphone or input was found. Plug one in, then press Record audio again."
          : `No input: ${e instanceof Error ? e.message : String(e)}`);
        return false;
      }
    }
    a.send({ t: "arm", track, inLatency: inLatency(a) });
    setMonitor(false);
    setArmed(track);
    return true;
  }
  // the armed track follows the one you pick
  useEffect(() => {
    const a = audioRef.current;
    if (armed === null || armed === selected || !a) return;
    setArmed(selected);
    setMonitor(false);
    a.send({ t: "arm", track: selected, inLatency: inLatency(a) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  /** One of your Perform moves: heard now, and kept as automation if you're recording and its track takes moves (armed, or selected with none armed). */
  const move = (track: number, i: number, v: number, was: number) => {
    const { perfArmed: a, selected: s } = live.current;
    if (track === MASTER || (a.length ? a.includes(track) : track === s)) send({ t: "move", track, i, v, was });
  };

  /** Turns a track's Tone knob (../tone.ts): both its filters, as one undo step; `kept`: Rec takes it, as a pad's move. */
  const tone = (track: number, x: number | null, kept: boolean) => {
    const p = proj.current.tracks[track]?.params;
    if (!p) return;
    const to = turnTone({ hicut: p[P.HICUT], locut: p[P.LOCUT] }, x);
    for (const [i, v] of [[P.HICUT, to.hicut], [P.LOCUT, to.locut]]) {
      if (kept) move(track, i, v, p[i]);
      commit({ t: "param", track, i, v }, { group: `tone:${track}` });
    }
  };

  async function startAudio() {
    setStartError(null);
    try {
      const a = await AudioOut.start(onWorklet);
      hear(a.node);
      audioRef.current = a;
      a.send(loadMsg(proj.current));
      deskFeed.reset();
      a.send({ t: "metro", on: metro });
      pump.current = new PluginPump((m, tr) => a.send(m, tr), a.ctx.sampleRate, undefined, (track, changes) => {
        let plug = proj.current.tracks[track]?.plugin;
        if (!plug) return;
        for (const c of changes) plug = withValue(plug, c.id, c.value);
        commit({ t: "plugin", track, plugin: plug }, { group: `plugEd:${track}` });
      }, webRack);
      stacks.current = pageStacks(a, fxRack, ampWorkletUrl, (track, id, changes) => {
        const device = turnWeb(proj.current.tracks[track], id, (plugin) => changes.reduce((p, c) => withValue(p, c.id, c.value), plugin));
        if (device) commit({ t: "device", track, device }, { group: `fxEd:${track}:${id}` });
      });
      // others' guitars and plugin tracks come as Opus where this browser has WebCodecs, and yours go out that way
      const opus = await webOpus();
      if (opus) { far.decodeWith(opus.decoder); opusEncoder.current = opus.encoder; }
      takes.current.forget();
      syncTakes(proj.current);
      setAudio(a);
    } catch (e) { setStartError((e as Error).message); }
  }

  /** One press on the Start card: the sound on, a free track picked, and for a guitar its input open and heard. */
  async function quickStart(kind: QuickKind) {
    if (!audioRef.current) await startAudio();
    const a = audioRef.current;
    if (!a) return;
    markTried();
    if (kind !== "guitar") keysDo.current?.put("notes"); // you came to play the letters: not left on Shortcuts from last time
    const track = quickTrack(proj.current, kind, live.current.selected);
    setSelected(track);
    if (kind === "guitar") {
      if (live.current.allowed.edit && proj.current.tracks[track]?.name !== GUITAR_NAME) commit({ t: "track", track, name: GUITAR_NAME });
      if (await openInput(track)) { setMonitor(true); a.send({ t: "monitor", on: true }); }
    } else if (input.current || armed !== null) closeInput();
    setQuick(kind);
  }
  // ---- a new track: a piano to play at once or a mic, and any instrument after ----
  const [adding, setAdding] = useState<Adding | null>(null);
  /** The instruments shared with this sesh (src/shared-instruments.ts). */
  const [instruments, setInstruments] = useState<Shared[]>([]);
  const added = useRef(new Set<number>());
  const freeTrack = () => nextTrack(proj.current, added.current);
  /** An instrument on a track, heard once. The notes on it stay. */
  function putInstrument(track: number, pick: Pick) {
    commit({ t: "replace", project: withPick(proj.current, track, pick) });
    if (audioRef.current) audition(track);
  }
  /** The next free track, picked and named, with the sound on. Null when there is none, or no sound. */
  async function takeTrack(): Promise<number | null> {
    if (!audioRef.current) await startAudio();
    const track = freeTrack();
    if (track === null || !audioRef.current) return null;
    added.current.add(track);
    setSelected(track);
    return track;
  }
  async function addMidi() {
    const track = await takeTrack();
    if (track === null) return;
    if (input.current || armed !== null) closeInput();
    keysDo.current?.put("notes");
    putInstrument(track, PIANO);
    setAdding({ ask: "instrument", track, fresh: true });
  }
  async function addAudio() {
    const track = await takeTrack();
    if (track === null) return;
    commit({ t: "track", track, name: "Audio" });
    setEditAs("audio");
    if (await openInput(track)) setInputNote("Listening on the new track. Press R, or Record audio, to record one pass of the loop.");
    setAdding(null);
  }
  function addFile(f: File) {
    const track = freeTrack();
    if (track === null) return;
    added.current.add(track);
    setSelected(track);
    void imports.importFile("audio", f, track, 0);
    setAdding(null);
  }
  const quickNow = useRef(quickStart);
  quickNow.current = quickStart;

  useEffect(() => () => { void audioRef.current?.ctx.close(); }, []);
  // the open Shape's channel copied out of the mix for its spectrum (the master's is the mix itself)
  const [deskShape, setDeskShape] = useState<ShapeAt | null>(null);
  const listenAt: ShapeAt | null = view === "shape" ? shapeAtKey(shapeOn) : view === "desk" ? deskShape : null;
  const listenKey = JSON.stringify(listenAt);
  useEffect(() => {
    if (!audio) return;
    audio.listen(listenAt);
    return () => { audio.listen(null); };
  }, [audio, listenKey]);
  const sideMeters = useRef<{ a: AudioOut; l: AnalyserNode; r: AnalyserNode } | null>(null);
  // played some other way (Space, the transport's Play, the room): the first-try card has done its job
  useEffect(() => { if (transportOn && audio && !tried) markTried(); }, [transportOn]);
  // each plugin track's plugin, started, stopped and its sliders sent on as the groove changes
  useEffect(() => { pump.current?.sync(project); stacks.current?.sync(project); }, [audio, project]);
  // what you hear: your own master, under the room's (the remote's master fader, src/remote/)
  useEffect(() => { audio?.send({ t: "master", gain: dbToGain(masterDb) * roomGain(project) }); }, [audio, masterDb, project.master]);

  // Ask the desk instead of screenshotting it (scripts/probe.ts): what plays each track, and how loud it is. `peak` is
  // the engine's own meter (FM voices); `out` is what leaves for the speakers, plugins and amps too, over the last 170 ms;
  // `sides`, the same of each side (made on the first ask).
  useEffect(() => {
    const loudest = (an: AnalyserNode) => {
      const buf = new Float32Array(an.fftSize);
      an.getFloatTimeDomainData(buf);
      return buf.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    };
    const out = () => { const an = audioRef.current?.analyser; return an ? loudest(an) : 0; };
    const sides = () => {
      const a = audioRef.current;
      if (!a) return { l: 0, r: 0 };
      if (sideMeters.current?.a !== a) {
        const split = new ChannelSplitterNode(a.ctx, { numberOfOutputs: 2 }), mk = () => new AnalyserNode(a.ctx, { fftSize: 8192 });
        const l = mk(), r = mk();
        a.node.connect(split);
        split.connect(l, 0);
        split.connect(r, 1);
        sideMeters.current = { a, l, r };
      }
      return { l: loudest(sideMeters.current.l), r: loudest(sideMeters.current.r) };
    };
    Object.assign(window, { fmdaw: {
      state: () => ({
        view: viewRef.current, editAs: editAsRef.current,
        audio: audioRef.current?.ctx.state ?? null, playing: live.current.transportOn, selected: live.current.selected, peak: Math.max(lastTick().peakL, lastTick().peakR), out: out(), sides: sides(),
        line: Object.fromEntries(linePeaks.current),
        quick: quickRef.current, bars: proj.current.bars, song: proj.current.song ?? null, bpm: proj.current.bpm, recording: live.current.recording, armed: armedRef.current, perfArmed: live.current.perfArmed,
        tracks: proj.current.tracks.map((tr, i) => {
          const shown = (p: TrackPlugin, s: PluginShown | undefined) => ({ name: p.name, path: p.path, web: !!p.web, starting: s?.starting ?? true, error: s?.error ?? null, site: s?.site ?? null, sliders: (s?.params ?? []).map((q) => ({ name: q.name, value: q.value })) });
          return { name: tr.name, mute: tr.mute, level: tr.params[P.GAIN], notes: tr.notes.length, moves: (tr.auto ?? []).map((l) => ({ i: l.i, pts: l.pts.length })),take: clipsOf(tr)[0] ? { beat: clipsOf(tr)[0].beat, seconds: clipsOf(tr)[0].frames / TAKE_RATE } : null, clips: clipsOf(tr), plays: tr.voiceless ? "none" : tr.plugin ? shown(tr.plugin, pump.current?.state.get(i)) : "fm", stack: (tr.stack ?? []).map((d) => ({ id: d.id, on: d.on, name: d.kind === "amp" ? d.amp.amp : d.kind === "pedals" ? d.board.name : d.plugin.name, kind: d.kind, starting: stacks.current?.of(i, d.id)?.starting ?? false, error: stacks.current?.of(i, d.id)?.error ?? null, sliders: (stacks.current?.of(i, d.id)?.params ?? []).map((q) => ({ name: q.name, value: q.value })) })), joined: stacks.current?.joined(i) ?? [] };
        }),
      }),
      start: startAudio,
      // the Start card's quick start (../quick-start.ts): "guitar", "synth" or "midi", as its buttons press it
      quick: (kind: QuickKind) => quickNow.current(kind),
      // the editors' view window, as the zoom and scroll set it (clamped to the loop)
      view: (from: number, span: number) => changeView(() => ({ from, span })),
      plays: (track: number, plugin: TrackPlugin | null) => commit({ t: "plugin", track, plugin }),
      // a device onto a track's stack (or as it now is, by its id), at a place; null takes the one with that id off
      /** What a track's stack plays: the rigs' pedals and amps in order, " | " between what plays apart. */
      rig: (track: number) => { const t = proj.current.tracks[track]; return t ? segments(t).filter((x) => x.on).map((x) => (x.kind === "web" ? x.device.plugin.name : [...(x.settings.chain ?? [{ amp: true }]).map((c) => ("pedal" in c ? c.pedal : "machine" in c ? c.machine.kind : "amp")), ...(x.settings.piece === "power" ? ["power"] : [])].join(" "))).join(" | ") : ""; },
      device: (track: number, device: StackDevice, at?: number) => commit({ t: "device", track, device, ...(at === undefined ? {} : { at }) }),
      undevice: (track: number, id: string) => commit({ t: "undevice", track, id }),
      load: machineLoad,
      mute: (track: number, mute: boolean) => deskNow.current.mute(track, mute),
      // the editor toolbar's actions (desk-tools.ts), the same functions its buttons, the palette and WebMCP call
      desk: () => deskNow.current,
      // song mode's chain (patterns 0 to 7, A to H), as the Song strip sets it; null leaves song mode
      // QDAW's lesson (beat-lesson.ts): "beat" starts it, null leaves it; then the lesson as it stands
      chain: (chain: number[] | null) => commit({ t: "song", chain }),
      lesson: (id?: string | null) => { if (id === null) lesson.leave(); else if (id === BEAT_LESSON.id) lesson.start(); lessonCard.current?.frame(); return { lesson: lesson.state(), finished: lesson.finished }; },
      // a track's notes as they are stored; with `notes`, set them first (as a recording or an import lands them)
      notes: (track: number, notes?: Note[]) => { if (notes) commit({ t: "notes", track, notes }); return proj.current.tracks[track]?.notes ?? null; },
      // a drum step toggled (steps.ts toggle): track, 16th
      step: (track: number, s: number) => { const t = proj.current.tracks[track]; if (t) commit({ t: "notes", track, notes: toggle(t, s, FINE) }); },
      pan: (track: number, v: number) => commit({ t: "param", track, i: P.PAN, v }),
      // a track's Shape (its EQ bands), as the desk's Shape panel sets it
      shape: (track: number, bands: EqDoc) => commit({ t: "eq", track, bands }),
      // audio onto a track at a beat, as a recording lands (the clip lane then shows it)
      land: (track: number, beat: number, pcm: Float32Array, rate: number) => landTake(track, beat, pcm, rate),
      trust: (track: number) => { pump.current?.trust(track, proj.current); for (const d of proj.current.tracks[track]?.stack ?? []) stacks.current?.trust(track, d.id); },
      // the sesh's live line for one plugin track, as going online turns it on; `state().line` is what it last sent
      line: (track: number, on: boolean) => { linePeaks.current.delete(track); send({ t: "pluginSend", track, on, web: !!proj.current.tracks[track]?.plugin?.web }); },
      // a bounce of one web plugin track holding a key for half of `seconds`: the loudest it got, or why it couldn't
      bounce: async (track: number, seconds: number) => {
        const plug = proj.current.tracks[track]?.plugin, frames = Math.round(seconds * 48000);
        if (!plug?.web) return { error: "not a web plugin track" };
        try {
          const pcm = await webRack.bounce(plug, [{ t: "on", key: 69, vel: 1, at: 0 }, { t: "off", key: 69, at: frames >> 1 }], 48000, frames);
          const peak = (from: number, to: number) => pcm.subarray(from * 2, to * 2).reduce((x, v) => Math.max(x, Math.abs(v)), 0);
          return { held: peak(0, frames >> 1), after: peak(frames - 4800, frames) };
        } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
      },
      // the whole bounce of one track alone holding a note for `seconds` (no Space, no Squash): each side's level
      // over the note, and what it left out (#5551: the Insert's effect is in it)
      mix: async (track: number, seconds: number) => {
        const p0 = proj.current, beats = (seconds * p0.bpm) / 60;
        const p: Project = { ...p0, space: 0, squash: 0, warmth: 0, eqLinear: false, tracks: p0.tracks.map((tr, i) => ({ ...tr, solo: i === track, mute: false, auto: [], ...(i === track ? { notes: [{ s: 0, l: beats, m: 60, v: 1 }] } : {}) })) };
        const sr = 48000, { pcm, missed } = await mixdown(p, sr, seconds), from = Math.round(sr * seconds * 0.25), to = Math.round(sr * seconds * 0.75);
        const rms = (side: number) => { let e = 0; for (let f = from; f < to; f++) e += pcm[2 * f + side] ** 2; return Math.sqrt(e / Math.max(1, to - from)); };
        return { l: rms(0), r: rms(1), missed };
      },
    } });
  });

  // QDAW's lesson (beat-lesson.ts), read from the groove as it stands; the cap button at the bottom left, ?lesson=beat
  // or fmdaw.lesson("beat") starts it. Starting it empties the kick, snare and hat rows (one undo puts them back).
  const commitNow = useRef(commit);
  commitNow.current = commit;
  const [lesson] = useState(() => new PageLesson(BEAT_LESSON, () => beatAt(proj.current, live.current.transportOn), () => {
    for (const track of beatRows(proj.current)) commitNow.current({ t: "notes", track, notes: [] }, { group: "lesson" });
  }));
  const lessonCard = useRef<ReturnType<typeof mountLessonCard> | null>(null);
  useEffect(() => {
    const card = lessonCard.current ??= mountLessonCard(document.body, lesson, { float: true, done: "Done. That's your beat: keep it, or put a bass line over it", offer: { title: BEAT_LESSON.title, start: () => lesson.start() } });
    if (askedFor(location.search, BEAT_LESSON.id) && !lesson.on && !lesson.finished) { lesson.start(); card.frame(); }
    const tick = setInterval(() => card.frame(), 250);
    return () => clearInterval(tick);
  }, []);

  // ---- world ----
  const [attempt, setAttempt] = useState(0);
  // solo: off the sesh, playing your own project; it's saved in this browser and never sent
  const [solo, setSolo] = useState(asked !== null);
  // the room hears which track you're on (said again on each reconnect by net.ts)
  useEffect(() => { net.current?.onTrack(solo ? null : selected); }, [selected, solo, netStatus.state]);
  // you're on your track here at once, and listed before the room has heard you (offline too)
  const you = chat.view.you ?? NOT_NAMED;
  const onNow = useMemo(() => ({ ...(netStatus.state === "online" ? tracksOn : {}), [you]: selected }), [tracksOn, netStatus.state, you, selected]);
  // a plugin track playing here goes to the sesh too, as sound: nobody else has the plugin (src/studio/plugin-line.ts)
  const online = !solo && netStatus.state === "online";
  useEffect(() => {
    const outs = pluginOuts.current, want = new Map<number, string>();
    if (online && audio) for (const [t, s] of plugins) if (playing(s)) want.set(t, s.name);
    for (const [t, o] of outs) if (want.get(t) !== o.name) { o.stop(); outs.delete(t); send({ t: "pluginSend", track: t, on: false }); }
    for (const [t, name] of want) {
      if (outs.has(t)) continue;
      outs.set(t, new PluginOut(t, name, live1, () => proj.current.bpm, opusEncoder.current));
      send({ t: "pluginSend", track: t, on: true, web: !!proj.current.tracks[t]?.plugin?.web });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plugins, online, audio]);
  useEffect(() => { deskFeed.sync(project, heardPlayers, aux2.settings); }, [deskFeed, project, heardPlayers, aux2, audio]);
  // someone came in: they hear which tracks your plugins voice
  useEffect(() => { for (const o of pluginOuts.current.values()) o.hello(); }, [netStatus.peers]);
  useEffect(() => {
    if (solo) return;
    const n = connect({
      onSnapshot(p) {
        if (!p) { n.init(proj.current); return; }
        undo.current = []; redo.current = [];
        commit({ t: "replace", project: p }, { remote: true });
      },
      onOp(op) { commit(op, { remote: true }); },
      onLive,
      onGone,
      onStatus: setNetStatus,
      onChat: chat.onChat,
      onGrants: setGrants,
      onGuests: setGuests,
      onTracksOn: setTracksOn,
      onInstruments: setInstruments,
      onStudio(m) {
        // a bench pedal's board: read here, so the aux 2 return plays its circuit (a new patch object: aux 2 is worked out again)
        if (m.t === "studio-board") { if (boardIn(m.board)) setPatch({ ...studio.current.patch }); return; }
        studio.current = m.t === "studio-all" ? m.studio : applyStudio(studio.current, m.from, m.op);
        setPatch(studio.current.patch);
      },
      onTakeBytes(m) {
        if (takes.current.add(m)) syncTakes(proj.current);
      },
      onRewound,
      onClock(m) { const r = band.onClock(m); if (r) n.clock(r); },
      hello: chat.hello,
      now: () => band.time(),
    });
    net.current = n;
    return () => { n.close(); net.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt, solo]);

  // the clock: ping the leader (or, leading, answer), and tell the audio thread which beat its speakers play now
  useEffect(() => {
    // solo, there's no sesh to keep time with: what comes in (nothing) and what goes out (nothing) aren't stamped
    if (solo) { band.clock.source = null; return; }
    let ping: ReturnType<typeof setTimeout>;
    const pingLeader = () => {
      const floor = live.current.floor;
      band.leading(!!floor?.host);
      if (!band.leads && band.listen === "desk") chooseListen("loop");
      const m = floor ? band.ping() : null;
      if (m) net.current?.clock(m);
      ping = setTimeout(pingLeader, band.clock.every);
    };
    ping = setTimeout(pingLeader, 200);
    const grid = setInterval(() => {
      band.step(live.current.transportOn);
      const a = audioRef.current;
      if (!a) return;
      const ts = a.ctx.getOutputTimestamp();
      if (ts.contextTime !== undefined && ts.performanceTime !== undefined) a.send(band.grid(ts.contextTime, performance.timeOrigin + ts.performanceTime));
      for (const m of band.due()) a.send(m, m.t === "sound" ? [m.pcm.buffer] : []);
    }, 50);
    return () => { clearTimeout(ping); clearInterval(grid); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [solo]);

  // ---- yours alone: my setup, and the solo project ----
  const [mySetup, setMySetup] = useState(() => loadMine("setup") !== null);
  function goSolo() {
    endLook();
    for (const from of [...peerState.current.keys()]) onGone(from);
    dropAllCursors();
    setSolo(true);
    undo.current = []; redo.current = [];
    const p = loadMine("solo");
    if (!p) return;
    commit({ t: "replace", project: p }, { remote: true });
    void loadSoloTakes(p).then((got) => {
      for (const [id, pcm] of got) takes.current.keep(id, pcm);
      syncTakes(proj.current);
    });
  }
  // back in, the sesh's groove comes with the snapshot
  function backToSesh() { undo.current = []; redo.current = []; setSolo(false); }
  useEffect(() => {
    if (!solo) return;
    const timer = setTimeout(() => { saveMine("solo", project); void saveSoloTakes(project, (id) => takes.current.get(id)); }, 400);
    return () => clearTimeout(timer);
  }, [solo, project]);

  // ---- the live line: other players' hands, heard here, recorded only into their own take ----
  /** What each player has going here: bends, a stutter, and the notes held on the shared beat ("track:midi"). */
  const peerState = useRef(new Map<number, { bends: Set<number>; repeat: boolean; held: Set<string> }>());
  const peer = (from: number) => {
    let s = peerState.current.get(from);
    if (!s) peerState.current.set(from, (s = { bends: new Set(), repeat: false, held: new Set() }));
    return s;
  };
  /** Who the live line plays sound for changed, maybe: each has a channel on the desk. */
  const heardNow = () => { const now = far.players(); setHeard((was) => (was.join() === now.join() ? was : now)); };
  function onLive(from: number, e: Live) {
    const key = (track: number, midi: number) => `net:${from}:${track}:${midi}`;
    if (far.heard(from, e)) { heardNow(); return; }
    if (band.onBeat(e) !== null) {
      // stamped: the audio thread plays it on the beat this listener hears it on, a loop late or at the desk
      // (MIDI out and the keyboard's lit keys follow only what comes as it comes)
      const s = peer(from);
      if (e.t === "on") s.held.add(`${e.track}:${e.midi}`);
      else if (e.t === "off") s.held.delete(`${e.track}:${e.midi}`);
      else if (e.t === "bend") s.bends.add(e.track);
      else if (e.t === "repeat") s.repeat = e.beats > 0;
      for (const m of band.heard(from, e)) send(m, m.t === "sound" ? [m.pcm.buffer] : []);
      return;
    }
    if (e.t === "on") noteOn(key(e.track, e.midi), e.track, e.midi, e.vel, false);
    else if (e.t === "off") noteOff(key(e.track, e.midi));
    else if (e.t === "bend") { peer(from).bends.add(e.track); send({ t: "bend", track: e.track, semis: e.semis }); }
    else if (e.t === "repeat") { peer(from).repeat = e.beats > 0; setRepeatState(e.beats); send({ t: "repeat", beats: e.beats }); }
    else if (e.t === "play") send({ t: "play", countIn: 0 });
    else if (e.t === "stop") stopHere();
    else if (e.t === "cursor") moveCursor(from, e.x, e.y);
  }
  function onGone(from: number) {
    for (const k of [...liveNotes.current.keys()]) if (k.startsWith(`net:${from}:`)) noteOff(k);
    const s = peerState.current.get(from);
    peerState.current.delete(from);
    far.gone(from);
    heardNow();
    // what they held, bent or stuttered lets go now, and again on the beat it would have, for a listener behind
    const b = band.beat(), letGo = (e: Live) => { for (const m of band.heard(from, e)) send(m); };
    for (const k of s?.held ?? []) { const [track, midi] = k.split(":").map(Number); send({ t: "off", track, midi }); letGo({ t: "off", track, midi, b }); }
    for (const track of s?.bends ?? []) { send({ t: "bend", track, semis: 0 }); letGo({ t: "bend", track, semis: 0, b }); }
    if (s?.repeat) { setRepeatState(0); send({ t: "repeat", beats: 0 }); letGo({ t: "repeat", beats: 0, b }); }
    dropCursor(from);
  }
  // your pointer, for everyone else, about 20 times a second
  useEffect(() => {
    let last = 0;
    const move = (e: PointerEvent) => {
      const now = performance.now();
      if (now - last < 50) return;
      last = now;
      live1({ t: "cursor", x: e.clientX / window.innerWidth, y: e.clientY / window.innerHeight });
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const live1 = (e: Live) => { if (!live.current.locked || lettingGo(e)) net.current?.live(e); };
  // the maker took the floor: let go of what this page was playing into the room
  useEffect(() => {
    if (!locked || !audioRef.current) return;
    releaseAll();
    if (live.current.repeat) setRepeat(0);
    if (bend) setBend(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);
  // a pitch wheel sends hundreds a second: share at most 25, always the last one
  const bendOut = useRef<{ at: number; timer?: ReturnType<typeof setTimeout>; e?: Live }>({ at: 0 });
  function shareBend(e: Live) {
    const b = bendOut.current, wait = b.at + 40 - performance.now();
    b.e = e;
    if (b.timer) return;
    b.timer = setTimeout(() => { b.timer = undefined; b.at = performance.now(); if (b.e) live1(b.e); }, Math.max(wait, 0));
  }

  // ---- notes in ----
  const liveNotes = useRef(new Map<string, { track: number; midi: number; share: boolean }>());
  /** `share` false: a note from the live line, so it isn't sent back or recorded here. */
  function noteOn(key: string, track: number, midi: number, vel: number, share = true) {
    if (midi < 0 || midi > 127 || liveNotes.current.has(key)) return;
    liveNotes.current.set(key, { track, midi, share });
    send({ t: "on", track, midi, vel, rec: share });
    midiOut.current?.on(track, midi, vel);
    if (share) live1({ t: "on", track, midi, vel, ...band.stamp() });
    setHeld((h) => new Set(h).add(midi));
  }
  function noteOff(key: string) {
    const n = liveNotes.current.get(key);
    if (!n) return;
    liveNotes.current.delete(key);
    send({ t: "off", track: n.track, midi: n.midi });
    midiOut.current?.off(n.track, n.midi);
    if (n.share) live1({ t: "off", track: n.track, midi: n.midi, ...band.stamp() });
    setHeld((h) => { const s = new Set(h); s.delete(n.midi); return s; });
  }
  function releaseAll() { for (const k of [...liveNotes.current.keys()]) noteOff(k); }
  const keyBase = (track: number, oct: number) => proj.current.tracks[track].root + 12 * oct;

  function audition(track: number) {
    const m = proj.current.tracks[track].root;
    noteOn(`aud:${track}`, track, m, 0.85);
    setTimeout(() => noteOff(`aud:${track}`), 300);
  }

  // ---- performance: not saved, not undone ----
  // `own`: a Perform column's, which repeats its track alone; the keys repeat every track
  function setRepeat(beats: number, track = live.current.selected, own = false) {
    move(track, LANE_STUTTER, beats, live.current.repeat);
    setRepeatState(beats); send(own ? { t: "repeat", beats, track } : { t: "repeat", beats }); live1({ t: "repeat", beats, ...band.stamp() });
  }
  function setBend(semis: number) {
    const track = live.current.selected;
    move(track, LANE_BEND, semis, live.current.bend);
    setBendState(semis);
    send({ t: "bend", track, semis });
    shareBend({ t: "bend", track, semis, ...band.stamp() });
  }

  // ---- transport: everyone in the room plays and stops together ----
  function play() { send({ t: "play", countIn: 0 }); live1({ t: "play" }); }
  function stopHere() { send({ t: "stop" }); setRecording(false); send({ t: "rec", on: false }); flushTake(); }
  function stop() { stopHere(); live1({ t: "stop" }); }
  function startRec() {
    const { transportOn, countIn } = live.current;
    setRecording(true);
    send({ t: "rec", on: true });
    if (!transportOn) send({ t: "play", countIn: countIn ? COUNT_IN : 0 });
  }
  function stopRec() { setRecording(false); send({ t: "rec", on: false }); flushTake(); }
  /** R and the Rec button: audio onto the track the input is open on, else the notes you play. */
  function toggleRecord() { if (live.current.recording) stopRec(); else startRec(); }
  /** Record audio: the input on the selected track, then the count-in and one pass, in one press. */
  async function recordAudio() {
    if (live.current.recording) return stopRec();
    imports.say(null);
    if (await openInput(live.current.selected)) startRec();
  }
  /** Record MIDI: the notes played onto the selected track, and no audio (the input closes). */
  function recordMidi() {
    if (live.current.recording) return stopRec();
    imports.say(null);
    if (input.current || armed !== null) closeInput();
    startRec();
  }

  // ---- imports (src/ui/import.ts): a sound file as a take, a MIDI file's notes; from the add menu or dropped on a track ----
  const imports = useImports({ project: () => proj.current, mayEdit: () => live.current.allowed.edit, commit, landTake, select: setSelected });
  function panic() { releaseAll(); stop(); setRepeatState(0); send({ t: "panic" }); midiOut.current?.panic(); }

  async function chooseEngine(kind: "ts" | "rust") {
    setEngineNote(null);
    try { await audioRef.current?.useEngine(kind); } catch (e) { setEngineNote((e as Error).message); }
  }

  // ---- keyboard ----
  // whether the letters play notes or pick tools (key-mode.ts): the switch by the You chip says which
  const keysDo = useRef<KeyModeSwitch | null>(null);
  useEffect(() => {
    keysDo.current ??= mountKeyMode({
      into: shell.slot("faces"), keep: true, changed: () => releaseAll(),
      strip: { dock: true, base: () => keyBase(live.current.selected, live.current.octave), note: (m, on) => (on ? noteOn(`ui:${m}`, live.current.selected, m, 0.8) : noteOff(`ui:${m}`)) },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shell]);
  useEffect(() => { keysDo.current?.render(held); }, [held, selected, octave]);
  useEffect(() => {
    const typing = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      return el.tagName === "SELECT" || el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "range" && (el as HTMLInputElement).type !== "checkbox");
    };
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.code === "KeyZ") { e.preventDefault(); history(e.shiftKey ? "redo" : "undo"); return; }
      if (mod || e.altKey) return;
      // the view: - zooms out, = zooms in, \ fits the loop
      if (e.code === "Minus" || e.code === "Equal") { e.preventDefault(); const k = e.code === "Minus" ? 2 : 0.5; changeView((v, L) => zoomAbout(v, L, k, v.from + v.span / 2)); return; }
      if (e.code === "Backslash") { e.preventDefault(); changeView((_, L) => fit(L)); return; }
      // Esc stops all sound; the sesh's maker also takes the floor
      if (e.code === "Escape") { if (live.current.floor?.host && live.current.floor.state === "free") net.current?.floor("held"); panic(); return; }
      if (!audioRef.current) return;
      if (e.code === "Space") {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
        if (!e.repeat) (live.current.transportOn ? stop : play)();
        return;
      }
      if (e.repeat) { if (e.code in QWERTY) e.preventDefault(); return; }
      if (e.code === "KeyR") { toggleRecord(); return; }
      const stutter = STUTTERS.find((s) => `Key${s.key}` === e.code);
      if (stutter) { setRepeat(stutter.beats); return; }
      const plays = keysDo.current?.mode() !== "shortcuts";
      if (plays && e.code === "KeyZ") { setOctave((o) => Math.max(o - 1, -3)); return; }
      if (plays && e.code === "KeyX") { setOctave((o) => Math.min(o + 1, 3)); return; }
      const digit = /^Digit([0-9])$/.exec(e.code);
      if (digit) { setSelected(digit[1] === "0" ? 9 : Number(digit[1]) - 1); return; }
      const semi = QWERTY[e.code];
      if (plays && semi !== undefined) {
        e.preventDefault();
        const { selected, octave } = live.current;
        noteOn(`kb:${e.code}`, selected, keyBase(selected, octave) + semi, e.shiftKey ? 1 : 0.75);
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code in QWERTY) noteOff(`kb:${e.code}`);
      const stutter = STUTTERS.find((s) => `Key${s.key}` === e.code);
      if (stutter && live.current.repeat === stutter.beats) setRepeat(0);
    };
    const blur = () => { releaseAll(); if (audioRef.current) setRepeat(0); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", down); window.removeEventListener("keyup", up); window.removeEventListener("blur", blur); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- MIDI ----
  useEffect(() => {
    if (!audio) return;
    let stopMidi: (() => void) | null = null;
    void startMidi({
      on(note, vel) {
        const { selected } = live.current;
        const t = proj.current.tracks[selected];
        // drums: middle C plays the drum's own note; synths play what you press
        noteOn(`midi:${note}`, selected, t.kind === "drum" ? t.root + note - 60 : note, vel);
      },
      off(note) { noteOff(`midi:${note}`); },
      panic,
      bend(x) { setBend(x * 2); },
      cc(n, x) {
        const { selected } = live.current;
        const hit = onCc(n, x);
        const plug = proj.current.tracks[selected]?.plugin;
        if (hit && "plug" in hit) { if (plug) commit({ t: "plugin", track: selected, plugin: withValue(plug, hit.plug, hit.v) }, { group: `plug:${selected}:${hit.plug}` }); }
        else if (hit && "tone" in hit) tone(selected, hit.tone, false);
        else if (hit) commit({ t: "param", track: selected, i: hit.i, v: hit.v }, { group: `p:${selected}:${hit.i}` });
      },
      devices: setMidiDevices,
    }).then((s) => { stopMidi = s; });
    let out: MidiOut | null = null;
    const sync = () => { if (out) setOutPorts({ ports: out.ports(), picked: out.picked() }); };
    void startMidiOut(sync).then((o) => { out = midiOut.current = o; sync(); });
    return () => { stopMidi?.(); out?.panic(); out?.stop(); midiOut.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audio]);

  // ---- bounce ----
  /** `p` rendered `secs` long at `sr`, as a bounce plays it: interleaved stereo, and what it had to leave out. */
  async function mixdown(p: Project, sr: number, secs: number): Promise<{ pcm: Float32Array; missed: string[] }> {
    const bytes = engine === "rust" ? await fetchWasm() : null;
    const make = async (): Promise<FmEngine> => (bytes ? new WasmEngine(await instantiateFm(bytes.slice(0)), sr) : new TsEngine(sr));
    const render = async (fx?: BounceInserts) => {
      const e = await make();
      try { return renderProject(e, p, sr, secs, dbToGain(-6), (id) => takes.current.get(id), (t) => sound.get(t), aux2.settings, fx); } finally { e.free?.(); }
    };
    // a plugin track's sound comes from the desktop host, which has the plugin; one it can't play is named below
    const frames = bounceFrames(p, sr, secs);
    const { sound, missed } = await bouncePlugins(p, sr, frames, undefined, webRack, fxRack);
    // a track's stack: its sound rendered first, then through a copy of each device, then the mix with it
    const tap = new Map<number, Float32Array>();
    const ins = await bounceInserts(p, sr, frames, async () => { await render({ tap }); return tap; }, fxRack);
    return { pcm: await render({ back: (t) => ins.back.get(t) }), missed: [...missed, ...ins.missed] };
  }

  async function doBounce() {
    setBounce({ busy: true });
    await new Promise((r) => setTimeout(r, 30));
    try {
      const p = proj.current, sr = 48000;
      const { pcm, missed } = await mixdown(p, sr, loopSeconds(p, bounceLoops(p)));
      const wav = encodeWav(pcm, sr);
      // Online, the sesh keeps its last bounce, so a DJ's decks can play it by the sesh's name.
      if (!solo && netStatus.state === "online") void shareBounce(wav, p.bpm).then((ok) => ok && setBounce((b) => ({ ...b, decks: true })));
      try {
        const path = await saveBounce("FM DAW", toBase64(wav));
        setBounce({ busy: false, path, saved: true, missed });
      } catch {
        // no desktop host (browser or edge): hand the file to the browser instead
        const a = document.createElement("a");
        a.href = URL.createObjectURL(new Blob([wav as Uint8Array<ArrayBuffer>], { type: "audio/wav" }));
        a.download = "fm-daw-bounce.wav";
        a.click();
        setBounce({ busy: false, path: "Downloaded fm-daw-bounce.wav", missed });
      }
    } catch (err) { setBounce({ busy: false, error: (err as Error).message }); }
  }

  const t = project.tracks[selected];
  const L = loopBeats(project);
  const grid = GRIDS[gridIdx];
  // The grid and roll see a window of the loop (view.ts): the view as zoomed,
  // widened to whole cells of a grid that thins as you zoom out. Edits map
  // back into the whole track; notes outside the window are never touched.
  const shownView = clampView(timeView, L);
  const step = gridFor(shownView.span, editorPx, t.kind === "drum" ? 0.25 : grid.beats, L);
  const win: View = snapView(shownView, step, L);
  viewRef.current = win;

  // The editor toolbar's actions, one function each (desk-tools.ts): its buttons, the Cmd/Ctrl+K palette, WebMCP and
  // window.fmdaw all call these. They read the refs, so a call between renders sees what is there now.
  const desk: Desk = {
    state: () => {
      const p = proj.current, l = live.current, tr = p.tracks[l.selected];
      return {
        view: l.view, grid: GRIDS[l.gridIdx].label, strength: l.strength, inputQuantize: l.inputQ, selected: l.selected,
        playing: l.transportOn, recording: l.recording, mayEdit: l.allowed.edit,
        tracks: p.tracks.map((x) => ({ name: x.name, notes: x.notes.length, mute: x.mute, solo: !!x.solo })),
        notes: (tr?.notes ?? []).map((n) => ({ s: n.s, l: n.l, m: n.m, v: n.v })),
      };
    },
    view: (v) => {
      if (v === "pattern") { setPanel({ ...panel, open: false }); return; }
      setDev(v);
      setPanel({ ...panel, open: true });
    },
    grid: setGridIdx,
    strength: setStrength,
    inputQuantize: setInputQ,
    quantize: () => {
      const l = live.current, tr = proj.current.tracks[l.selected];
      if (tr) commit({ t: "notes", track: l.selected, notes: quantize(tr.notes, GRIDS[l.gridIdx].beats, l.strength, loopBeats(proj.current)) });
    },
    clear: () => commit({ t: "notes", track: live.current.selected, notes: [] }),
    undo: () => history("undo"),
    redo: () => history("redo"),
    select: setSelected,
    play: () => { if (audioRef.current && !live.current.transportOn) play(); },
    stop: () => { if (live.current.transportOn) stop(); },
    record: () => { if (audioRef.current) toggleRecord(); },
    mute: (track, mute) => commit({ t: "track", track, mute }),
    solo: (track, solo) => commit({ t: "track", track, solo }),
  };
  const deskNow = useRef(desk);
  deskNow.current = desk;
  useEffect(() => addCommands(deskTools(() => deskNow.current)), []);
  const pct = Math.round(strength * 100);

  const windowed = (tr: TrackDoc) => windowNotes(tr.notes, win);
  const color = trackColor(selected);
  const stackActs: StackActs = {
    device: (device, o) => commit({ t: "device", track: selected, device, ...(o?.at === undefined ? {} : { at: o.at }) }, o?.group ? { group: `stack:${selected}:${o.group}` } : {}),
    remove: (id) => commit({ t: "undevice", track: selected, id }),
    trust: (id) => stacks.current?.trust(selected, id),
    editor: (id, title) => stacks.current?.openEditor(selected, id, title) ?? Promise.resolve("start the sound first"),
    undo: () => history("undo"),
  };
  // a voice or a plugin, or no instrument: one undo step either way
  const trackSound = <TrackSound track={t} choices={pluginChoices}
    onPlugin={(plugin) => { const group = `sound:${performance.now()}`; if (t.voiceless) commit({ t: "voiceless", track: selected, on: false }, { group }); commit({ t: "plugin", track: selected, plugin }, { group }); }}
    onNone={() => { const group = `sound:${performance.now()}`; if (t.plugin) commit({ t: "plugin", track: selected, plugin: null }, { group }); commit({ t: "voiceless", track: selected, on: true }, { group }); }} />;

  const statusText = solo ? "Solo · saved in this browser, never shared" : netStatus.state === "online"
    ? netStatus.peers > 1 ? `Saved · jamming with ${netStatus.peers - 1} other${netStatus.peers > 2 ? "s" : ""}` : roomName() ? "Saved" : "Saved to this machine"
    : netStatus.state === "connecting" ? "Connecting…" : netStatus.state === "full" ? `${netStatus.full === "closed" ? "Closed by its maker" : netStatus.full === "blocked" ? "Not let in" : netStatus.full === "code" || netStatus.full === "tries" ? "Private sesh" : "No room"}: playing alone, not saving` : "Not saving (no world)";

  // what each device of the panel under the grid is (Panel.tsx lays them out)
  const device = (d: Device): React.ReactNode => {
    switch (d) {
      case "perform": return (
        <Perform tracks={project.tracks} colors={project.tracks.map((_, i) => trackColor(i))} selected={selected} armed={perfArmed}
          repeat={repeat} bend={bend} onRepeat={(track, beats) => setRepeat(beats, track, true)} onRepeatAll={(beats) => setRepeat(beats)} onBend={setBend} onSelect={setSelected}
          onArm={(track, on) => setPerfArmed((a) => (on ? [...a.filter((x) => x !== track), track] : a.filter((x) => x !== track)))}
          onParam={(i, v) => commit({ t: "param", track: selected, i, v }, { group: `p:${selected}:${i}` })}
          onPad={(track, i, v) => { move(track, i, v, proj.current.tracks[track].params[i]); commit({ t: "param", track, i, v }, { group: `p:${track}:${i}` }); }}
          onTone={(track, x) => tone(track, x, true)}
          onLanes={(lanes) => commit({ t: "auto", track: selected, lanes })} />
      );
      case "groove": return (
        <div className="machine" aria-label="Drum machine">
          <label className="field"><span className="silk">Groove</span>
            <select value="" onChange={(e) => { const g = GROOVES[Number(e.currentTarget.value)]; if (g) commit({ t: "replace", project: applyGroove(proj.current, g) }); }}>
              <option value="" disabled>Write a groove…</option>
              {GROOVES.map((g, i) => <option key={g.name} value={i}>{g.name} · {g.bpm}</option>)}
            </select>
          </label>
          <label className="field"><span className="silk">Kit</span>
            <select value="" onChange={(e) => { const k = KITS[Number(e.currentTarget.value)]; if (k) commit({ t: "replace", project: applyKit(proj.current, k) }); }}>
              <option value="" disabled>Swap the kit…</option>
              {KITS.map((k, i) => <option key={k.name} value={i}>{k.name}</option>)}
            </select>
          </label>
        </div>
      );
      case "sound": return t.plugin ? (
        <PluginPanel track={t} color={color} shown={plugins.get(selected)} duck={{ names: project.tracks.map((x) => x.name), self: selected }} head={trackSound}
          onValue={(id, v) => { if (t.plugin) commit({ t: "plugin", track: selected, plugin: withValue(t.plugin, id, v) }, { group: `plug:${selected}:${id}` }); }}
          onParam={(i, v) => commit({ t: "param", track: selected, i, v }, { group: `p:${selected}:${i}` })}
          onEditor={() => pump.current?.openEditor(selected, `${t.name} · ${t.plugin?.name ?? ""}`) ?? Promise.resolve("start the sound first")}
          onTrust={() => pump.current?.trust(selected, proj.current)} />
      ) : (
        <PatchEditor track={t} color={color} duck={{ names: project.tracks.map((x) => x.name), self: selected }} head={trackSound}
          onSound={(s) => commit({ t: "replace", project: { ...project, tracks: project.tracks.map((x, i) => (i === selected ? { ...x, params: loadSound(x.params, s) } : x)) } })}
          onParam={(i, v, group) => commit({ t: "param", track: selected, i, v }, { group: group ? `${group}:${selected}` : `p:${selected}:${i}` })}
          onRandom={() => commit({ t: "replace", project: { ...project, tracks: project.tracks.map((x, i) => (i === selected ? { ...x, params: randomPatch(x.kind, x.params) } : x)) } })}
          onReset={() => commit({ t: "replace", project: { ...project, tracks: project.tracks.map((x, i) => (i === selected ? { ...x, params: KIT[i].params.slice() } : x)) } })}
          onAudition={() => audition(selected)} />);
      case "engines": return <Bench project={project} wasm={fetchWasm} />;
      case "desk": return (
        <DeskPanel project={project} players={deskPlayers} cabled={aux2.label} onOps={(ops, group) => { for (const o of ops) commit(o, { group: group ?? "desk" }); }}
          sampleRate={audio?.ctx.sampleRate ?? 48000} analyser={audio?.analyser ?? null} heard={audio?.heard ?? null} onShape={setDeskShape} />
      );
      case "amp": return (
        <StackPanel key={selected} track={t} color={color} effects={effectChoices} shown={(id) => stacks.current?.of(selected, id)} load={machineLoad} acts={stackActs}
          armed={armed === selected} monitor={monitor && armed === selected}
          onMonitor={(on) => { setMonitor(on); audio?.send({ t: "monitor", on }); }}
          roundTripMs={audio && armed !== null ? (inLatency(audio) + (audio.ctx.outputLatency || 0)) * 1000 : null} />
      );
      case "shape": {
        // every Shape on the desk: the master's (it listens and automates), each track's, each player's, each return's
        const desk = seshDesk(project, deskPlayers);
        const ats: { key: string; at: ShapeAt }[] = [
          { key: "master", at: { master: true } },
          ...desk.channels.map((c) => ({ key: c.id, at: { channel: c.id } })),
          ...desk.returns.map((r) => ({ key: `aux-${r.aux}`, at: { aux: r.aux } })),
        ];
        const on = ats.find((x) => x.key === shapeOn) ?? ats[0];
        const doc = seshShape(project, deskPlayers, on.at);
        const head = (
          <label className="field inline"><span className="silk">Shape on</span>
            <select value={on.key} onChange={(e) => setShapeOn(e.currentTarget.value)} aria-label="Which Shape to edit">
              {ats.map((x) => <option key={x.key} value={x.key}>{shapeName(desk, x.at)}{x.key !== "master" && seshShape(project, deskPlayers, x.at).some(Boolean) ? " ·" : ""}</option>)}
            </select>
          </label>
        );
        const sr = audio?.ctx.sampleRate ?? 48000, an = audio?.analyser ?? null;
        return on.key === "master" ? (
          <Shape key="master" head={head} doc={project.eq} sampleRate={sr} analyser={an}
            onChange={(bands, group) => commit({ t: "eq", bands }, group ? { group } : {})}
            onListen={(band) => audio?.send({ t: "eqListen", band })}
            lanes={project.eqAuto ?? []} onLanes={(lanes) => commit({ t: "eqAuto", lanes })}
            onMove={(i, v, was) => move(MASTER, i, v, was)} followsPlay
            linear={!!project.eqLinear} onLinear={(linear) => commit({ t: "eqPhase", linear })} />
        ) : (
          <Shape key={on.key} head={head} doc={doc} sampleRate={sr} analyser={audio?.heard ?? null}
            onChange={(bands, group) => { for (const o of shapeOps(proj.current, deskPlayers, on.at, bands)) commit(o, group ? { group } : {}); }} />
        );
      }
    }
  };

  // the small pop-ups behind the rail's icons: one open at a time, a click outside or its icon again closes it
  const popBody = (p: PopId): React.ReactNode => {
    switch (p) {
      case "song": return (<>
        <label className="field"><span className="silk">Song</span>
          <select value="" onChange={(e) => { const s = SONGS[Number(e.currentTarget.value)]; if (s) commit({ t: "replace", project: s.make() }); }}>
            <option value="" disabled>Load a song…</option>
            {SONGS.map((s, i) => <option key={s.name} value={i}>{s.name}</option>)}
          </select>
        </label>
        <SongStrip song={project.song} bars={project.bars} onChain={(chain) => commit({ t: "song", chain })} />
        {!solo && (
          <label className="field" title="How you hear the others: a loop late (everyone in time, a loop behind), at the desk (the leader: the whole band a fixed delay behind, lined up), or as it comes"><span className="silk">Hear the band</span>
            <select value={listen} onChange={(e) => { const v = e.currentTarget.value, l = LISTENS.find((x) => x === v); if (l) chooseListen(l); }}>
              {LISTENS.filter((l) => l !== "desk" || floor?.host).map((l) => (
                <option key={l} value={l}>{l === "loop" ? "A loop late" : l === "desk" ? `At the desk (${DESK_MS} ms)` : "As it comes"}</option>
              ))}
            </select>
          </label>
        )}
      </>);
      case "feel": return (<>
        <label className="field"><span className="silk">Swing {Math.round(project.swing * 100)}%</span>
          <input type="range" min={0} max={60} value={Math.round(project.swing * 100)}
            onChange={(e) => commit({ t: "global", swing: Number(e.currentTarget.value) / 100 }, { group: "swing" })} />
        </label>
        <label className="field" title="Reverb and dotted-eighth delay on everything above the bass"><span className="silk">Space {Math.round(project.space * 100)}%</span>
          <input type="range" min={0} max={100} value={Math.round(project.space * 100)}
            onChange={(e) => commit({ t: "global", space: Number(e.currentTarget.value) / 100 }, { group: "space" })} />
        </label>
        <label className="field" title="Multiband squash on the master: loud parts down, quiet ones up, in three bands. Dense and in your face"><span className="silk">Squash {Math.round(project.squash * 100)}%</span>
          <input type="range" min={0} max={100} value={Math.round(project.squash * 100)}
            onChange={(e) => commit({ t: "global", squash: Number(e.currentTarget.value) / 100 }, { group: "squash" })} />
        </label>
        <label className="field" title="The mix chain on the master: a small room on every track's send, tape warmth, width and gentle glue. 0 is dry and plain"><span className="silk">Warmth {Math.round((project.warmth ?? 0) * 100)}%</span>
          <input type="range" min={0} max={100} value={Math.round((project.warmth ?? 0) * 100)}
            onChange={(e) => commit({ t: "global", warmth: Number(e.currentTarget.value) / 100 }, { group: "warmth" })} />
        </label>
      </>);
      case "keys": return (
        <Keys base={keyBase(selected, octave)} octave={octave} held={held} midiDevices={midiDevices} color={color}
          outPorts={outPorts} onOutPort={(name) => { releaseAll(); midiOut.current?.pick(name); }}
          onKey={(m, on) => (on ? noteOn(`ui:${m}`, selected, m, 0.8) : noteOff(`ui:${m}`))}
          onOctave={(d) => setOctave((o) => Math.min(Math.max(o + d, -3), 3))} />
      );
      case "engine": return (<>
        <div className="field"><span className="silk">Engine</span>
          <div className="seg">
            <button className={engine === "ts" ? "on" : ""} onClick={() => chooseEngine("ts")} disabled={!audio}>TS</button>
            <button className={engine === "rust" ? "on" : ""} onClick={() => chooseEngine("rust")} disabled={!audio}>Rust</button>
          </div>
        </div>
        <button className="ghost" onClick={() => { setPop(null); desk.view("engines"); }}>Race them side by side</button>
      </>);
      case "session": return (<>
        <p className="pop-status"><span className={`dot ${solo ? "online" : netStatus.state}`} /> {statusText}</p>
        {roomName() && !solo && <span className="dim" title={netStatus.locked ? "Private: share the link and the code" : "Keep this link: the name is the key to this groove"}>sesh {roomName()}</span>}
        <div className="pop-row">
          <button className="ghost" onClick={() => setMySetup(saveMine("setup", proj.current))} title="Keep a copy of this groove in this browser to come back to">Save my setup</button>
          <button className="ghost" disabled={!mySetup} onClick={() => { const p = loadMine("setup"); if (p) commit({ t: "replace", project: p }); }}
            title={solo ? "Load your saved setup (undo brings this one back)" : "Put your saved setup into the sesh, for everyone (undo brings theirs back)"}>Back to my setup</button>
          {roomName() && (solo
            ? <button className="ghost" onClick={backToSesh} title="Back to the shared groove; your solo project stays saved here">Back to the sesh</button>
            : <button className="ghost" onClick={goSolo} title="Play your own project, apart from the sesh: saved in this browser, never sent">Go solo</button>)}
        </div>
        <div className="pop-row">
          {floor && grants && !solo && netStatus.state === "online" && <People grants={grants} guests={guests} floor={floor.state} chat={chat.view} maker={floor.host} onGrant={(m) => net.current?.grant(m)}
            onGuest={(a) => net.current?.guest(a) ?? Promise.resolve({ ok: false, why: "Offline" })} />}
          {allowed.lead && floor && !solo && <>
            {floor.state !== "closed" && <button className={floor.state === "held" ? "ghost on" : "ghost"} aria-pressed={floor.state === "held"}
              title={floor.state === "held" ? "Let everyone edit and play again" : "Only you edit and play into the room (Esc)"}
              onClick={() => net.current?.floor(floor.state === "held" ? "free" : "held")}>{floor.state === "held" ? "Freezone" : "Hold"}</button>}
            <button className="ghost" title={floor.state === "closed" ? "Let everyone back in" : "End the jam: everyone else is sent away, the groove is kept"}
              onClick={() => net.current?.floor(floor.state === "closed" ? "free" : "closed")}>{floor.state === "closed" ? "Reopen" : "Close out"}</button>
            {netStatus.state === "online" && <LockButton locked={!!netStatus.locked} onLock={(c) => net.current?.lock(c)} />}
          </>}
        </div>
        {!solo && netStatus.state === "online" && <WindBack rewound={rewound} leads={allowed.lead} onAsk={(ago) => net.current?.rewind(ago)} onBack={() => endLook()} onBring={bringBack} />}
        <button className="ghost" onClick={doBounce} disabled={bounce.busy}>{bounce.busy ? "Bouncing…" : bounceLoops(project) === 1 ? "Bounce the song to WAV" : "Bounce 4 loops to WAV"}</button>
        {bounce.path && <span className="dim">{bounce.path}</span>}
        {bounce.saved && <button className="ghost" onClick={() => reveal(bounce.path!)}>Show</button>}
        {!!bounce.missed?.length && <span className="err">Bounced without {bounce.missed.join(", ")}</span>}
        {bounce.error && <span className="err">{bounce.error}</span>}
        {bounce.decks && <span className="dim" title="A DJ booth's deck plays this bounce: load the sesh's name on a deck in Sound Guy Simulator">On the decks as {roomName()}</span>}
        {scheme && <SchemeBox scheme={scheme} names={project.tracks.map((t) => t.name)} />}
      </>);
      case "rec": return (<>
        <label className="check"><input type="checkbox" checked={countIn} onChange={(e) => setCountIn(e.currentTarget.checked)} /> Count-in</label>
        <label className="check"><input type="checkbox" checked={metro} onChange={(e) => { setMetro(e.currentTarget.checked); send({ t: "metro", on: e.currentTarget.checked }); }} /> Click</label>
      </>);
    }
  };
  const popOpen = (p: PopId) => setPop((was) => (was === p ? null : p));
  // the rail's set-up pop-ups by name, in the You menu (#7936); once, as the menu keeps its rows
  const [youRows] = useState({ added: false });
  useEffect(() => {
    if (youRows.added) return;
    youRows.added = true;
    const pick = (p: PopId) => () => { shell.you.close(); setPop(p); };
    shell.you.add("controls", { name: POPS.keys.word, line: () => "Your keyboard and MIDI gear", run: pick("keys") });
    shell.you.add("sound", { name: POPS.engine.word, line: () => "Which engine plays the desk", run: pick("engine") });
    shell.you.add("look", { name: "Colour scheme", line: () => "The tracks' colours", run: pick("session") });
  }, [shell]);
  const railPop = (p: PopId) => (
    <button key={p} className={pop === p ? "rail-btn on" : "rail-btn"} data-pop={p} aria-label={POPS[p].word} title={POPS[p].word} aria-expanded={pop === p} onClick={() => popOpen(p)}><Glyph {...POPS[p].g} /></button>
  );
  const railDev = (d: Device, g: Glyphs) => {
    const word = DEVICES.find((x) => x.id === d)?.word ?? d, on = panel.open && dev === d;
    return (
      <button key={d} className={on ? "rail-btn on" : "rail-btn"} aria-label={word} title={`${word}, in the panel`} aria-pressed={on}
        onClick={() => { if (on) setPanel({ ...panel, open: false }); else { setDev(d); setPanel({ ...panel, open: true }); } }}><Glyph {...g} /></button>
    );
  };

  // what changes the transport's width: measured again before it paints
  useLayoutEffect(() => fitTransport.current(), [narrow, transportOn, recording, counting, project.song, project.bars]);
  // Play, Rec, BPM and Bars: in the shared bar's middle while they fit there, else a row under the bar
  const transport = (
    <div className="transport" aria-label="Transport" ref={transportEl}>
      <PlayButton on={transportOn} press={transportOn ? stop : play} disabled={!audio} />
      <div className="rec-wrap">
        <RecButton on={recording} left={counting} press={toggleRecord} disabled={!audio} />
        <button className={pop === "rec" ? "rec-more on" : "rec-more"} data-pop="rec" aria-label={POPS.rec.word} title={POPS.rec.word} aria-expanded={pop === "rec"} onClick={() => popOpen("rec")}><Glyph d={["m6 9 6 6 6-6"]} /></button>
        {pop === "rec" && <div className="pop pop-rec" role="dialog" aria-label={POPS.rec.word}>{popBody("rec")}</div>}
      </div>
      <Bpm bpm={project.bpm} onBpm={(bpm) => commit({ t: "global", bpm }, { group: "bpm" })} />
      {!project.song && <div className="field inline"><span className="silk">Bars</span>
        <div className="seg">
          {!(BAR_CHOICES as readonly number[]).includes(project.bars) && <button className="on">{project.bars}</button>}
          {BAR_CHOICES.map((b) => (
            <button key={b} className={project.bars === b ? "on" : ""} onClick={() => commit({ t: "global", bars: b })}
              title={b < project.bars ? "Notes past the new end are removed (undo brings them back)" : undefined}>{b}</button>
          ))}
        </div>
      </div>}
    </div>
  );

  return (
    <div className="app">
      {/* the shared bar (shell.ts), one slim row: the logo menu, the sesh's dot and the transport in its middle (under it on a
          phone), the level and All off by the You chip. Master and the full meter are in the logo menu's QDAW tab */}
      {createPortal(
        <div className="page-name">
          <h1>QDAW</h1>
          <span className={`dot ${solo ? "online" : netStatus.state}`} role="img" aria-label={statusText} title={statusText} />
          {roomBack
            ? <a className="room-back" href={roomBack} title="Back to the studio, at the instrument you left"><Glyph d={DOOR} /><span>Back to the room</span></a>
            : roomName() && !solo && roomDoor && <a className="room-back" href={roomDoor} title="This sesh as a 3D room: walk about, and sit at an instrument to play its track"><Glyph d={DOOR} /><span>Walk in</span></a>}
        </div>, shell.menu.mid)}
      {narrow ? <div className="phone-bar">{transport}</div> : createPortal(transport, shell.menu.mid)}
      {createPortal(
        <div className="desk-sound">
          <label className="field inline master"><span className="silk">Master {masterDb <= -60 ? "−∞" : `${masterDb} dB`}</span>
            <input type="range" min={-60} max={0} value={masterDb} aria-label="Master" title={`Master ${masterDb <= -60 ? "−∞" : `${masterDb} dB`}`}
              onChange={(e) => { const v = Number(e.currentTarget.value); setMasterDb(v); }} />
          </label>
          <Meter />
        </div>, shell.slot("sound"))}
      {createPortal(
        <div className="desk-live">
          <Meter />
          {roomName() && !solo && <InviteButton locked={!!netStatus.locked} />}
          <button className="panic" onClick={panic} title="All off: stop all sound, the panic button (Esc)" aria-label="All off: stop all sound (panic)">All off</button>
        </div>, shell.slot("faces"))}

      <div className="notes">
        {engineNote && <p className="note-bar" role="status">{engineNote}</p>}
        {inputNote && <p className="note-bar" role="status">{inputNote}</p>}
        {imports.note && <p className="note-bar" role="status">{imports.note} <button className="ghost tiny" onClick={() => imports.say(null)} aria-label="Dismiss" title="Dismiss">✕</button></p>}
        {locked && !solo && <p className="note-bar" role="status">You're listening: heard only here. Raise a hand to play</p>}
      </div>

      <div className="body">
        <nav className="tracks" aria-label="Tracks">
          {project.tracks.map((tr, i) => (
            <div key={i} className={`track${i === selected ? " sel" : ""}${imports.dropOn === i ? " drop" : ""}`} style={{ "--track": trackColor(i) } as React.CSSProperties} {...imports.dropProps(i, win.from)}>
              <button className="track-name" data-track={i} onClick={() => { setSelected(i); }} onDoubleClick={() => audition(i)}>
                {i < 10 && <kbd>{(i + 1) % 10}</kbd>} {tr.name}{clipsOf(tr).length > 0 && <TakeMark />}{!solo && <TrackDots who={Object.keys(onNow).filter((w) => onNow[w] === i)} chat={chat.view} you={you} />}<span className="kind" title={tr.voiceless ? "No instrument: its notes go out, silent here" : undefined}>{tr.voiceless ? "midi" : tr.plugin ? "plugin" : tr.kind}</span>
              </button>
              <MuteSolo mute={tr.mute} solo={tr.solo} onChange={(to) => commit({ t: "track", track: i, ...to })} />
            </div>
          ))}
          {allowed.edit && <AddTrackButton open={adding?.ask === "kind"} onAdd={() => { markTried(); setAdding((a) => (a?.ask === "kind" ? null : { ask: "kind" })); }} />}
          {roomName() && !solo && (
            <SeshStrip on={onNow} chat={chat.view} you={you} trackNames={project.tracks.map((x) => x.name)} online={netStatus.state === "online" && !!chat.view.you} quiet={!allowed.speak} locked={!!netStatus.locked}
              onSay={(text) => net.current?.chat({ t: "say", text })} onOpenChat={() => chatBox.current?.open(true)} />
          )}
        </nav>

        <main className="center">
          <div className="toolbar">
            <span className="track-now" style={{ "--track": color } as React.CSSProperties}>{t.name}</span>
            {allowed.edit && t.kind === "synth" && <button className="ghost" aria-expanded={adding?.ask === "instrument"} title={`Change what plays ${t.name}. Its notes stay`}
              onClick={() => setAdding((a) => (a?.ask === "instrument" ? null : { ask: "instrument", track: selected, fresh: false }))}>Instrument</button>}
            <div className="view-switch" role="tablist" aria-label="Editor view">
              {EDIT_VIEWS.map((v) => (
                <button key={v.id} role="tab" aria-selected={editAs === v.id} aria-pressed={editAs === v.id} data-view={v.id} onClick={() => setEditAs(v.id)} title={v.tip}>
                  <Icon>{v.icon}</Icon>{v.word}
                </button>
              ))}
            </div>
            {editAs === "quantize" && <div className="tool-group" role="group" aria-label="Quantize">
              <button className="ghost" onClick={desk.quantize} title={`Quantize ${t.name}: pull its notes to ${grid.label} at ${pct}%`}>Quantize</button>
              <select value={gridIdx} onChange={(e) => desk.grid(Number(e.currentTarget.value))} aria-label="Quantize grid" title="Grid: what Quantize and input quantize snap to">
                {GRIDS.map((g, i) => <option key={g.label} value={i}>{g.label}</option>)}
              </select>
              <label className="strength" title={`Strength ${pct}%: how far Quantize pulls each note (100 snaps, 50 keeps half the feel)`}>
                <input type="range" min={0} max={100} value={pct} onChange={(e) => desk.strength(Number(e.currentTarget.value) / 100)} aria-label="Quantize strength" />
                <span className="silk">{pct}%</span>
              </label>
              <button className={inputQ ? "icon-btn on" : "icon-btn"} aria-pressed={inputQ} onClick={() => desk.inputQuantize(!inputQ)} aria-label="Quantize input"
                title={inputQ ? `Quantize input is on: recorded MIDI snaps to the Grid (${grid.label})` : "Quantize input is off: recorded MIDI lands where you played it"}><Icon>{ICONS.snap}</Icon></button>
            </div>}
            <AddMenu track={t.name} ready={!!audio} counting={counting} input={armed !== null ? project.tracks[armed].name : null}
              rec={recording ? (armed !== null ? { kind: "audio", track: project.tracks[armed].name } : { kind: "midi", track: t.name }) : null}
              onRecordAudio={() => { void recordAudio(); }} onRecordMidi={recordMidi} onStop={stopRec} onInputOff={closeInput}
              onFile={(kind, f) => { void imports.importFile(kind, f, selected, win.from); }} />
            <div className="tool-group" role="group" aria-label="Clear">
              <button className="ghost" onClick={desk.clear} title={`Clear ${t.name}: every note off it (undo puts them back)`}>Clear</button>
              {clipsOf(t).length > 0 && <button className="ghost" onClick={() => commit({ t: "take", track: selected, take: null })} title={`Take the recorded audio off ${t.name}`}>Clear take</button>}
            </div>
            {skipsMixer(t) && <div className="tool-group" role="group" aria-label="Mixer">
              <button className="ghost" data-use-mixer="" onClick={() => commit({ t: "mixed", track: selected })} title={`${t.name} is from before its recordings, pedals and amp used the mixer, so they skip its fader, Shape, Pan or Space. Press to use them: it will sound different (undo brings the old sound back)`}>Use the mixer</button>
            </div>}
            <span className="spacer" />
            <div className="tool-group" role="group" aria-label="History">
              <button className="icon-btn" onClick={desk.undo} title="Undo (⌘Z)" aria-label="Undo"><Icon>{ICONS.undo}</Icon></button>
              <button className="icon-btn" onClick={desk.redo} title="Redo (⇧⌘Z)" aria-label="Redo"><Icon>{ICONS.redo}</Icon></button>
            </div>
          </div>

          {adding && allowed.edit && (adding.ask === "kind" || t.kind === "synth") && <AddTrack adding={adding.ask === "instrument" ? { ...adding, track: selected, fresh: adding.fresh && adding.track === selected } : adding} project={project} full={adding.ask === "kind" && freeTrack() === null}
            onMidi={() => { void addMidi(); }} onAudio={() => { void addAudio(); }} onFile={addFile} onPick={putInstrument} plugins={pluginChoices} onClose={() => setAdding(null)}
            sesh={{ list: instruments, you: netStatus.state === "online" ? chat.view.you : null, names: chat.view.names, leads: allowed.lead, send: (m) => net.current?.instrument(m) }}
            keys={<Keys base={keyBase(selected, octave)} octave={octave} held={held} midiDevices={midiDevices} color={color} outPorts={outPorts} onOutPort={(name) => { releaseAll(); midiOut.current?.pick(name); }}
              onKey={(m, on) => (on ? noteOn(`ui:${m}`, selected, m, 0.8) : noteOff(`ui:${m}`))} onOctave={(d) => setOctave((o) => Math.min(Math.max(o + d, -3), 3))} />} />}
          {imports.ask && <MidiLand song={imports.ask.song} file={imports.ask.file} project={project} track={imports.ask.track} at={imports.ask.at}
            onLand={(plan) => { if (imports.ask) imports.land(plan, imports.ask.song.bpm, imports.ask.file); }} onCancel={imports.cancel} />}
          <div className="editor">
            {(() => {
              const lock = editAs === "quantize";
              const frame = (child: React.ReactNode, vertical = false) => (
                <Timeline vertical={vertical} view={shownView} win={win} loop={L} beatsPerBar={BEATS_PER_BAR} tracks={project.tracks} colors={paint}
                  follow={follow} onFollow={setFollow} onView={changeView} onPx={setEditorPx}>{child}</Timeline>
              );
              if (editAs === "audio") {
                return frame(clipsOf(t).length > 0
                  ? <ClipLane key={selected} tall clips={clipsOf(t)} sound={(id) => takes.current.get(id)} bpm={project.bpm} loopBeats={L} from={win.from} span={win.span}
                    grid={grid.beats} color={color} onClips={(clips, group) => commit({ t: "clips", track: selected, clips }, group ? { group } : {})} />
                  : <p className="audio-empty dim">No audio on {t.name} yet. Record or bring in a sound with the add button above, and it lands here as clips you can trim, cut and slide.</p>);
              }
              let roll: React.ReactNode;
              if (t.kind === "drum") {
                // every drum track as one row of a roll: a hit's m is its row from the bottom while it is shown here
                const drums = project.tracks.flatMap((tr, i) => (tr.kind === "drum" ? [i] : []));
                const top = drums.length - 1;
                const shown = drums.map((i) => windowed(project.tracks[i]));
                const lane = (m: number) => drums[top - Math.min(Math.max(m, 0), top)];
                roll = <PianoRoll key="drum-lanes" track={{ ...t, notes: drums.flatMap((_, r) => shown[r].notes.map((n) => ({ ...n, m: top - r }))) }}
                  color={color} loopBeats={win.span} from={win.from} grid={step} lock={lock} vertical={rollUp} onVertical={setRollUp}
                  lanes={drums.map((i) => ({ name: project.tracks[i].name, color: trackColor(i) }))}
                  onNotes={(notes: Note[], group?: string) => {
                    const g = group ?? `lanes:${++laneEdits.current}`;
                    drums.forEach((i, r) => {
                      const mine = notes.flatMap((n) => (lane(n.m) === i ? [{ ...n, m: project.tracks[i].root }] : []));
                      const was = shown[r].notes.map((n) => ({ ...n, m: project.tracks[i].root }));
                      if (JSON.stringify([...mine].sort(byStart)) !== JSON.stringify([...was].sort(byStart))) commit({ t: "notes", track: i, notes: shown[r].back(mine) }, { group: g });
                    });
                  }}
                  onPreview={(m, on) => (on ? noteOn(`roll:${m}`, lane(m), project.tracks[lane(m)].root, 0.8) : noteOff(`roll:${m}`))} />;
              } else {
                const shown = windowed(t);
                roll = <PianoRoll key={selected} track={{ ...t, notes: shown.notes }} color={color} loopBeats={win.span} from={win.from} grid={step}
                  lock={lock} vertical={rollUp} onVertical={setRollUp}
                  onNotes={(notes: Note[], group?: string) => commit({ t: "notes", track: selected, notes: shown.back(notes) }, { group })}
                  onPreview={(m, on) => (on ? noteOn(`roll:${m}`, selected, m, 0.8) : noteOff(`roll:${m}`))} />;
              }
              // stood up, time runs down the roll, and the Timeline's ruler, wheel and pinch with it
              return frame(roll, rollUp);
            })()}
          </div>
          <Panel layout={panel} onLayout={setPanel} dev={dev} onDev={setDev} render={device} />
        </main>

        <aside className="rail" aria-label="Tools">
          {RAIL_POPS.map(railPop)}
          <span className="rail-gap" />
          {RAIL_DEVS.map(([d, g]) => railDev(d, g))}
        </aside>
        {pop && pop !== "rec" && (
          <div className={`pop pop-${pop}`} role="dialog" aria-label={POPS[pop].word}>
            <h2 className="silk">{POPS[pop].word}</h2>
            {popBody(pop)}
          </div>
        )}
      </div>

      <Cursors />
      {roomName() && !solo && <RoomChat box={chatBox} chat={chat} net={net.current} online={netStatus.state === "online"} quiet={!allowed.speak} />}
      {netStatus.state === "full" && !solo && (
        <FullCard why={netStatus.full ?? "rooms"} room={roomName()} onSolo={goSolo}
          onRetry={() => { setSolo(false); setAttempt((a) => a + 1); }} />
      )}
      {audio && quick && (() => {
        const q = QUICK_STARTS.find((x) => x.kind === quick)!, room = roomName();
        return (
          <div className="first-try quick-ready" role="status">
            <p><strong>{q.say} on {project.tracks[selected]?.name}.</strong> {q.ready}</p>
            {quick === "midi" && <p className="dim">{midiDevices.length ? `Heard: ${midiDevices.join(", ")}` : "No keyboard found yet. Plug it in: it is picked up as soon as it is."}</p>}
            {quick === "guitar" && <p className="dim">On a mic, wear headphones so the speakers don't feed back.</p>}
            {room && !solo && <button className="ghost" onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); }); }}>{copied ? "Copied" : "Copy the link: friends play along live"}</button>}
            <button className="ghost close" onClick={() => setQuick(null)} aria-label="Close" title="Close">×</button>
          </div>
        );
      })()}
      {audio && !tried && !quick && (
        <div className="first-try" role="status">
          <p><strong>{COPY.tryBold}</strong> {COPY.try}</p>
          <button className="play big" onClick={() => { play(); markTried(); }}>{COPY.playGroove}</button>
          <p className="dim">{COPY.then}<span className="keys-hint"> {COPY.keys}</span></p>
          <button className="ghost close" onClick={markTried} aria-label="Close" title="Close">×</button>
        </div>
      )}
      {!audio && (netStatus.state !== "full" || solo) && (
        <div className="gate" role="dialog" aria-modal="true" aria-labelledby="gate-title">
          <div className="gate-card">
            <h2 id="gate-title">{COPY.heading}</h2>
            <p>{COPY.pitch}</p>
            <p><strong>{COPY.speakersBold}</strong> {COPY.speakers}<span className="keys-hint"> {COPY.speakersKeys}</span></p>
            <button className="play big" onClick={startAudio} autoFocus={!quickFirst}>{COPY.start}</button>
            <p className="dim">{COPY.orPlay}</p>
            <div className="quick-picks" role="group" aria-label={COPY.orPlay}>
              {QUICK_STARTS.map((q) => (
                <button key={q.kind} className={`quick-pick${q.kind === quickFirst ? " first" : ""}`} onClick={() => void quickStart(q.kind)} autoFocus={q.kind === quickFirst} title={q.line}>
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: q.icon }} />
                  <b>{q.say}</b><span>{q.line}</span>
                </button>
              ))}
            </div>
            {startError && <p className="err">{startError}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

/** A track holding a recorded take: lucide's audio-waveform (ISC). */
/** The colour scheme picker (src/scheme-picker.ts) in the Session pop-up: presets, your main colour and any one track's. */
function SchemeBox({ scheme, names }: { scheme: SchemeKeeper; names: string[] }) {
  const box = useRef<HTMLDivElement>(null), named = useRef(names);
  named.current = names;
  useEffect(() => {
    const p = schemePicker(scheme, () => named.current);
    box.current?.append(p.el);
    return () => { p.stop(); p.el.remove(); };
  }, [scheme]);
  return <div className="pop-scheme" ref={box} aria-label="Colour scheme" role="group" />;
}

function TakeMark() {
  return (
    <svg className="take-mark" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="Recorded take">
      <title>Recorded take</title>
      <path d="M2 13a2 2 0 0 0 2-2V7a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0V4a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0v-4a2 2 0 0 1 2-2" />
    </svg>
  );
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
