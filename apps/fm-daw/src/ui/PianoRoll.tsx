// Notes for one track over the loop (or the window of it on show), with four tools. The pencil draws: drag on empty
// space and the note runs from the press to where you let go (it sounds as you press). The eraser
// takes off every note you click or drag across. The scissors open a note's edit popover: two thumbs for its start
// and its end (drag, touch-drag or scroll over one). The hand carries a note in time and pitch.
// In Notes every edit lands exactly where you put it; in Quantize (`lock`) the Grid's lines show and every edit locks
// to them: a pencil note starts and ends on a line, the hand carries a note line to line. Quantize never moves a note
// you didn't touch. `vertical` turns the roll: keys along the top, low on the left, time running down. The
// arithmetic is src/roll.ts; every edit goes through `act` below, and the desk_* commands call the same functions.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { addCommands } from "@rustybuns/util/commands";
import { int, num, obj, oneOf, opt } from "@rustybuns/util/guard";
import { BEATS_PER_BAR, byStart, type Note, type TrackDoc } from "../project.ts";
import { keysDoNow, onKeysDo } from "../key-mode.ts";
import { drawNote, editNotes, findNote, moveNote, snapBeat, trimNote } from "../roll.ts";
import { Playhead } from "./Playhead.tsx";

const ROWS = 25;
const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
export const noteName = (m: number) => `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`;
const black = (m: number) => [1, 3, 6, 8, 10].includes(m % 12);
/** Pixels a press may wander and still be a click. */
const SLOP = 3;
/** The edit popover's room around the note, beats either side (at least one beat, or the note's own length). */
const ROOM = 1;

const TOOLS = ["pencil", "eraser", "scissors", "hand"] as const;
export type Tool = (typeof TOOLS)[number];
/** Each tool's icon (lucide, ISC), key and tooltip. */
const TOOL: Record<Tool, { key: string; code: string; tip: string; d: string[]; circles?: [number, number][] }> = {
  pencil: {
    key: "B", code: "KeyB", tip: "Pencil (B): drag to draw a note. In Quantize it starts and ends on the Grid",
    d: ["M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z", "m15 5 4 4"],
  },
  eraser: {
    key: "E", code: "KeyE", tip: "Eraser (E): click a note, or drag across notes, to take them off",
    d: ["M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.828 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21", "m5.082 11.09 8.828 8.828"],
  },
  scissors: {
    key: "C", code: "KeyC", tip: "Scissors (C): click a note to trim its start and end",
    d: ["M8.12 8.12 12 12", "M20 4 8.12 15.88", "M14.8 14.8 20 20"], circles: [[6, 6], [6, 18]],
  },
  hand: {
    key: "H", code: "KeyH", tip: "Hand (H): drag a note to move it (in Quantize, line to line)",
    d: ["M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2", "M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2", "M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8", "M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"],
  },
};

type Drag =
  /** Drawing a new note from beat `a`. */
  | { t: "draw"; m: number; a: number; b: number; free: boolean }
  /** Carrying the note that was `was`: `now` is how it looks under the pointer. */
  | { t: "move"; was: Note; now: Note; b0: number; m0: number; x0: number; y0: number; moved: boolean; sounding: number }
  /** Rubbing out notes; `group` makes the whole rub one undo step. */
  | { t: "erase"; group: string };
/** The edit popover: note `k`, its thumbs over beats `lo` to `hi` (fixed while it is open), one undo step `group`. */
type Edit = { k: number; lo: number; hi: number; group: string };

let sessions = 0;
const session = (what: string) => `drag:${what}:${++sessions}`;

const DrawArgs = obj({ start: num(-1e6, 1e6), end: num(-1e6, 1e6), midi: int(0, 127) });
const IndexArgs = obj({ index: int(0, 1e6) });
const EndsArgs = obj({ index: int(0, 1e6), start: opt(num(-1e6, 1e6)), end: opt(num(-1e6, 1e6)) });
const MoveArgs = obj({ index: int(0, 1e6), beats: num(-1e6, 1e6), semis: opt(int(-127, 127)) });
const ToolArgs = obj({ tool: oneOf(TOOLS) });

export function PianoRoll(props: {
  track: TrackDoc;
  color: string;
  /** Beats across the roll: the loop, or the window of it on show. */
  loopBeats: number;
  /** Where this window starts in the song, beats (for the playhead). */
  from?: number;
  /** The Grid choice, beats: where lines are drawn and, locked, where edits land. */
  grid: number;
  /** Quantize: the Grid shows and every edit locks to it. Off (Notes), edits go exactly where you put them. */
  lock?: boolean;
  /** Keys along the top, time running down. */
  vertical?: boolean;
  onVertical?(on: boolean): void;
  /** The roll's notes as they now are; `group` ties edits into one undo step (a "drag:" group: one gesture). */
  onNotes(notes: Note[], group?: string): void;
  onPreview(midi: number, on: boolean): void;
  /** Named rows in place of keys (the drums, one row each, top first): a note's m is its row counted from the bottom. */
  lanes?: { name: string; color: string }[];
}) {
  const { track: t, loopBeats, grid } = props;
  const [low, setLow] = useState(() => defaultLow(t));
  const [drag, setDragState] = useState<Drag | null>(null);
  // the drag as it is this instant: a pointer's last move and its release can come in one frame, before a redraw
  const live = useRef<Drag | null>(null);
  const setDrag = (d: Drag | null) => { live.current = d; setDragState(d); };
  const [tool, setToolState] = useState<Tool>("pencil");
  const letters = useSyncExternalStore(onKeysDo, keysDoNow);
  const [edit, setEdit] = useState<Edit | null>(null);
  const area = useRef<HTMLDivElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  // the notes as the last edit left them: two edits in one frame (a rub across notes) each see the other's
  const notes = useRef(t.notes);
  notes.current = t.notes;
  const rows = props.lanes?.length ?? ROWS;
  const bottom = props.lanes ? 0 : low;
  const high = bottom + rows - 1;
  const nameOf = (m: number) => props.lanes?.[high - m]?.name ?? noteName(m);
  const vertical = !!props.vertical;
  // a key's place across the rows (from the top) or the columns (from the left): keys run low to high left to
  // right like a keyboard; drum lanes keep their order either way
  const flip = vertical && !props.lanes;
  const idxOf = (m: number) => (flip ? m - bottom : high - m);
  const mOf = (i: number) => (flip ? bottom + i : high - i);
  // the lines never get closer than a few pixels: a long window draws every 2nd, 4th... line
  const cols = Math.max(1, Math.round(loopBeats / grid));
  const beatCols = Math.max(1, Math.round(1 / grid));
  /** Where edits land: on the grid in Quantize, anywhere in Notes. */
  const snap = props.lock ? grid : null;
  const snapFor = () => snap;

  /** Every edit the roll makes, whichever door it came in by: the pointer, the keys, or a desk_* command. */
  const act = {
    pick(next: Tool) { setToolState(next); setEdit(null); return next; },
    /** The notes as an edit left them, in the track's own order (so an index is the one the next render has). */
    set(next: Note[], group?: string) { notes.current = next.sort(byStart); props.onNotes(notes.current, group); },
    /** A pencil's note from beat `a` to `b` on key `m`: the start on the grid with `sn`, the end free. Its index. */
    draw(a: number, b: number, m: number, sn: number | null) {
      const n = drawNote(a, b, m, sn, loopBeats, grid, 0.8, !!sn);
      act.set([...notes.current, n]);
      return notes.current.indexOf(n);
    },
    erase(k: number, group?: string) {
      if (!notes.current[k]) return false;
      act.set(editNotes(notes.current, k, []), group);
      return true;
    },
    /** Note `k` sounding from `start` to `end`; `moved` is the end that gives way when they meet. The note and its index now. */
    trim(k: number, start: number, end: number, moved: "start" | "end", group?: string) {
      const n = notes.current[k];
      if (!n) return null;
      const now = trimNote(n, start, end, loopBeats, moved);
      if (now.s === n.s && now.l === n.l) return { index: k, ...n };
      act.set(editNotes(notes.current, k, [now]), group);
      return { index: notes.current.indexOf(now), ...now };
    },
    /** Note `k` played at velocity `v` (the velocity lane). */
    vel(k: number, v: number, group?: string) {
      const n = notes.current[k];
      if (!n) return;
      act.set(editNotes(notes.current, k, [{ ...n, v: Math.round(Math.min(Math.max(v, 0.05), 1) * 100) / 100 }]), group);
    },
    /** Note `k` `beats` later and `semis` higher (onto the grid in Quantize). The note and its index now. */
    move(k: number, beats: number, semis: number, sn: number | null) {
      const n = notes.current[k];
      if (!n) return null;
      const now = moveNote(n, beats, semis, sn, loopBeats);
      act.set(editNotes(notes.current, k, [now]));
      return { index: notes.current.indexOf(now), ...now };
    },
  };
  const doors = useRef(act);
  doors.current = act;
  const view = useRef({ loopBeats, from: props.from ?? 0, snap, tool });
  view.current = { loopBeats, from: props.from ?? 0, snap, tool };

  // the same edits for an agent (WebMCP, window.__commands) and the palette
  useEffect(() => addCommands([
    {
      name: "desk_roll_tool", title: "Piano roll: pick a tool", group: "Piano roll", ask: "Tool: pencil, eraser, scissors or hand",
      description: "Pick the piano roll's tool: pencil (draws), eraser (takes notes off), scissors (trims a note's start and end), hand (moves a note). Answers with the tool.",
      inputSchema: { type: "object", properties: { tool: { type: "string", enum: [...TOOLS] } }, required: ["tool"] },
      execute: (a) => doors.current.pick(ToolArgs(a).tool),
    },
    {
      name: "desk_roll_notes", title: "Piano roll: the notes", group: "Piano roll", palette: false, annotations: { readOnlyHint: true },
      description: "The piano roll's notes as indexes for the other desk_ commands: each note's start s and length l in beats from the roll's left edge, its MIDI key m and velocity v. Also span (beats across), from (the song beat at the left edge), snap (the Grid in beats in the Quantize view, or null in Notes) and the tool.",
      execute: () => ({ ...view.current, notes: notes.current.map((n, index) => ({ index, ...n })) }),
    },
    {
      name: "desk_draw_note", title: "Piano roll: draw a note", group: "Piano roll", palette: false,
      description: "Draw a note on the piano roll as the pencil does: from beat start to beat end (beats from the roll's left edge) on MIDI key midi. In the Quantize view the start lands on the Grid line at or before it and the end on the nearest line; in Notes both stay exactly where given. Answers with the new note's index.",
      inputSchema: { type: "object", properties: { start: { type: "number" }, end: { type: "number" }, midi: { type: "integer", minimum: 0, maximum: 127 } }, required: ["start", "end", "midi"] },
      execute: (a) => { const { start, end, midi } = DrawArgs(a); return { index: doors.current.draw(start, end, midi, view.current.snap) }; },
    },
    {
      name: "desk_erase_note", title: "Piano roll: erase a note", group: "Piano roll", palette: false, annotations: { destructiveHint: true },
      description: "Take the note at index (from desk_roll_notes) off the piano roll, as the eraser does. Later notes' indexes move down one. Answers whether there was one.",
      inputSchema: { type: "object", properties: { index: { type: "integer", minimum: 0 } }, required: ["index"] },
      execute: (a) => ({ erased: doors.current.erase(IndexArgs(a).index) }),
    },
    {
      name: "desk_set_note_ends", title: "Piano roll: set a note's start and end", group: "Piano roll", palette: false,
      description: "Set where the note at index starts and/or ends, in beats from the roll's left edge, as the scissors' popover does; the other end stays. The end stays at least 1/64 beat after the start. Answers with the note as it is now, or null when there is none.",
      inputSchema: { type: "object", properties: { index: { type: "integer", minimum: 0 }, start: { type: "number" }, end: { type: "number" } }, required: ["index"] },
      execute: (a) => {
        const { index, start, end } = EndsArgs(a), n = notes.current[index];
        return n ? doors.current.trim(index, start ?? n.s, end ?? n.s + n.l, start === undefined ? "end" : "start") : null;
      },
    },
    {
      name: "desk_move_note", title: "Piano roll: move a note", group: "Piano roll", palette: false,
      description: "Move the note at index beats later (negative: earlier) and semis higher, as the hand does (its start onto the Grid in the Quantize view). Answers with the note as it is now, or null when there is none.",
      inputSchema: { type: "object", properties: { index: { type: "integer", minimum: 0 }, beats: { type: "number" }, semis: { type: "integer" } }, required: ["index", "beats"] },
      execute: (a) => { const { index, beats, semis } = MoveArgs(a); return doors.current.move(index, beats, semis ?? 0, view.current.snap); },
    },
  ]), []);

  const at = (e: { clientX: number; clientY: number }) => {
    const r = area.current!.getBoundingClientRect();
    const [t, k] = vertical ? [(e.clientY - r.top) / r.height, (e.clientX - r.left) / r.width] : [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    const b = Math.min(Math.max(t * loopBeats, 0), loopBeats);
    return { b, m: mOf(Math.min(Math.max(Math.floor(k * rows), 0), rows - 1)) };
  };
  const noteAt = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-k]");
    return el && area.current?.contains(el) ? Number(el.dataset.k) : -1;
  };

  // a tool's key: only while the letters are shortcuts (key-mode.ts), wherever the pointer is. Escape closes the edit popover wherever the pointer is.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "Escape" && edit) { setEdit(null); e.stopImmediatePropagation(); return; }
      if (letters !== "shortcuts" || e.altKey || e.metaKey || e.ctrlKey || e.repeat) return;
      const el = e.target as HTMLElement;
      if (el.tagName === "INPUT" || el.tagName === "SELECT" || el.tagName === "TEXTAREA") return;
      const pick = TOOLS.find((k) => TOOL[k].code === e.code);
      if (!pick) return;
      act.pick(pick);
      e.stopImmediatePropagation();
    };
    window.addEventListener("keydown", down, true);
    return () => window.removeEventListener("keydown", down, true);
  });

  // a press anywhere outside the popover closes it (a press on another note with the scissors opens that one's)
  useEffect(() => {
    if (!edit) return;
    const away = (e: PointerEvent) => { if (!pop.current?.contains(e.target as Node)) setEdit(null); };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [edit]);

  function open(k: number) {
    const n = notes.current[k];
    if (!n) return;
    const room = Math.max(ROOM, n.l);
    setEdit({ k, lo: Math.max(n.s - room, Math.min(n.s, 0)), hi: Math.min(n.s + n.l + room, Math.max(loopBeats, n.s + n.l)), group: session("trim") });
  }

  function down(e: React.PointerEvent) {
    if (e.button !== 0) return;
    const p = at(e);
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-k]");
    const k = el ? Number(el.dataset.k) : -1;
    const n = notes.current[k];
    if (tool === "scissors") { if (n) open(k); return; }
    try { area.current!.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone: the drag ends on the roll's own up */ }
    if (tool === "eraser") {
      const group = session("erase");
      setDrag({ t: "erase", group });
      if (n) act.erase(k, group);
    } else if (tool === "hand") {
      if (n) setDrag({ t: "move", was: n, now: n, b0: p.b, m0: p.m, x0: e.clientX, y0: e.clientY, moved: false, sounding: -1 });
    } else if (!n) {
      setDrag({ t: "draw", m: p.m, a: p.b, b: p.b, free: !snap });
      props.onPreview(p.m, true);
    }
  }

  function move(e: React.PointerEvent) {
    const drag = live.current;
    if (!drag) return;
    if (drag.t === "erase") { const k = noteAt(e.clientX, e.clientY); if (k >= 0) act.erase(k, drag.group); return; }
    const p = at(e);
    if (drag.t === "draw") { setDrag({ ...drag, b: p.b }); return; }
    const moved = drag.moved || Math.abs(e.clientX - drag.x0) > SLOP || Math.abs(e.clientY - drag.y0) > SLOP;
    if (!moved) return;
    const now = moveNote(drag.was, p.b - drag.b0, p.m - drag.m0, snap, loopBeats);
    // a note carried to another pitch is heard there
    let sounding = drag.sounding;
    if (now.m !== (sounding < 0 ? drag.was.m : sounding)) {
      if (sounding >= 0) props.onPreview(sounding, false);
      props.onPreview(now.m, true);
      sounding = now.m;
    }
    setDrag({ ...drag, now, moved, sounding });
  }

  function end(commit: boolean, e?: React.PointerEvent) {
    const drag = live.current;
    if (!drag) return;
    setDrag(null);
    if (drag.t === "erase") return;
    if (drag.t === "draw") {
      props.onPreview(drag.m, false);
      if (commit) act.draw(drag.a, drag.b, drag.m, drag.free ? null : grid);
      return;
    }
    if (drag.sounding >= 0) props.onPreview(drag.sounding, false);
    if (!commit || !drag.moved || !e) return;
    const p = at(e);
    act.move(findNote(notes.current, drag.was), p.b - drag.b0, p.m - drag.m0, snap);
  }

  /** A focused note from the keys: arrows move it along time and pitch, Shift stretches its end, Delete takes it off. */
  function key(e: React.KeyboardEvent, k: number) {
    const n = notes.current[k];
    if (!n) return;
    const step = snap ?? 1 / 32;
    const h = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0, v = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    // across is time and up is higher, or (turned) down is later and right is higher
    const dt = vertical ? -v : h, dm = vertical ? h : v;
    if (e.key === "Delete" || e.key === "Backspace") act.erase(k);
    else if (dt && e.shiftKey) act.trim(k, n.s, n.s + n.l + dt * step, "end");
    else if (dt || dm) act.move(k, dt * step, dm, snap);
    else return;
    e.preventDefault(); e.stopPropagation();
  }

  const draft = drag?.t === "draw" ? drawNote(drag.a, drag.b, drag.m, drag.free ? null : grid, loopBeats, grid, 0.8, !drag.free) : null;
  const place = (n: Note) => pos(n, idxOf(n.m), loopBeats, rows, vertical);
  const octave = (d: number) => setLow((l) => Math.min(Math.max(l + d * 12, 0), 127 - ROWS + 1));
  const held = drag?.t === "move" && drag.moved ? drag : null;
  const heldK = held ? findNote(t.notes, held.was) : -1;
  const editing = edit && t.notes[edit.k] ? edit : null;

  const keyCells = Array.from({ length: rows }, (_, i) => {
    const m = mOf(i);
    return props.lanes
      ? <div key={m} className="rk lane-name" style={{ color: props.lanes[high - m]?.color }}>{props.lanes[high - m]?.name}</div>
      : <div key={m} className={black(m) ? "rk black" : "rk"}>{m % 12 === 0 ? noteName(m) : ""}</div>;
  });
  const octUp = <button className="ghost tiny" onClick={() => octave(1)} title="Octave up" aria-label="Octave up">{vertical ? "▶" : "▲"}</button>;
  const octDown = <button className="ghost tiny" onClick={() => octave(-1)} title="Octave down" aria-label="Octave down">{vertical ? "◀" : "▼"}</button>;

  return (
    <div className={`roll tool-${tool}${props.lanes ? " lanes" : ""}${props.lock ? " locked" : ""}${vertical ? " vertical" : ""}`}
      style={{ "--track": props.color, "--rows": rows } as React.CSSProperties}>
      <div className="roll-tools" role="toolbar" aria-label="Piano roll tools">
        {TOOLS.map((k) => (
          <button key={k} className={tool === k ? "ghost tiny on" : "ghost tiny"} aria-pressed={tool === k} onClick={() => act.pick(k)}
            title={TOOL[k].tip} aria-label={k[0]!.toUpperCase() + k.slice(1)} data-tool={k}>
            <Icon d={TOOL[k].d} circles={TOOL[k].circles} />
            {letters === "shortcuts" && <kbd>{TOOL[k].key}</kbd>}
          </button>
        ))}
        <span className="silk roll-snap">{props.lock ? "Locked to the grid" : "Free"}</span>
        <span className="spacer" />
        {vertical && !props.lanes && <>{octDown}{octUp}</>}
        {props.onVertical && (
          <button className="ghost tiny" onClick={() => props.onVertical!(!vertical)} aria-pressed={vertical} data-turn
            title={vertical ? "Turn the roll on its side: keys down the left, time running right" : "Stand the roll up: keys along the top, time running down"}
            aria-label={vertical ? "Horizontal roll" : "Vertical roll"}>
            <Icon d={vertical ? TURN_SIDE : TURN_UP} />
          </button>
        )}
      </div>
      {vertical
        ? <div className="roll-keys" aria-hidden>{keyCells}</div>
        : <div className="roll-keys" aria-hidden>{props.lanes ? <span /> : octUp}{keyCells}{props.lanes ? <span /> : octDown}</div>}
      {vertical && <span aria-hidden />}
      <div
        className="roll-area" ref={area}
        style={{ "--cols": cols, "--beat": beatCols, "--bar": beatCols * BEATS_PER_BAR } as React.CSSProperties}
        onPointerDown={down} onPointerMove={move} onPointerUp={(e) => { move(e); end(true, e); }} onPointerCancel={() => end(false)}
        onContextMenu={(e) => {
          // right click takes a note off, with any tool
          const el = (e.target as HTMLElement).closest<HTMLElement>("[data-k]");
          if (!el) return;
          e.preventDefault();
          act.erase(Number(el.dataset.k));
        }}
      >
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className={!props.lanes && black(mOf(i)) ? "lane black" : "lane"} style={vertical ? { left: `${(i / rows) * 100}%` } : { top: `${(i / rows) * 100}%` }} />
        ))}
        {t.notes.map((n, k) => {
          const shown = k === heldK && held ? held.now : n;
          return shown.m < bottom || shown.m > high ? null : (
            <button
              key={k} data-k={k} className={k === heldK || k === editing?.k ? "note held" : "note"}
              aria-label={`${nameOf(shown.m)} at beat ${(shown.s + (props.from ?? 0) + 1).toFixed(2)}, ${shown.l.toFixed(2)} beats long. Arrows move it, Shift and arrows stretch it, Delete takes it off`}
              style={{ ...place(shown), ...(props.lanes ? { "--track": props.lanes[high - shown.m]?.color } : {}) } as React.CSSProperties}
              onKeyDown={(e) => key(e, k)}
            />
          );
        })}
        {draft && <div className="note draft" style={place(draft)} />}
        <Playhead loopBeats={loopBeats} from={props.from} vertical={vertical} />
      </div>
      {!vertical && <span className="silk vel-name" aria-hidden>Vel</span>}
      <Velocity notes={t.notes} loopBeats={loopBeats} nameOf={nameOf} colorOf={(n) => props.lanes?.[high - n.m]?.color} vertical={vertical}
        onVel={(k, v, group) => act.vel(k, v, group)} />
      {editing && area.current && (
        <Trim edit={editing} note={t.notes[editing.k]!} rect={area.current.getBoundingClientRect()} loopBeats={loopBeats} idx={idxOf(t.notes[editing.k]!.m)} rows={rows}
          vertical={vertical} from={props.from ?? 0} step={() => snap ?? 1 / 32} snapFor={snapFor} pop={pop}
          onTrim={(start, end, moved) => {
            // a start trimmed past another note's moves it in the list: the popover follows it
            const now = act.trim(editing.k, start, end, moved, editing.group);
            if (now && now.index !== editing.k) setEdit({ ...editing, k: now.index });
          }} />
      )}
    </div>
  );
}

/**
 * The scissors' popover: one third of the window wide whatever the zoom, under its note (over it near the bottom),
 * with a thumb for the note's start and one for its end over a range fixed while it is open. Drag either thumb,
 * touch-drag it, scroll over it or arrow it.
 */
function Trim(props: {
  edit: Edit; note: Note; rect: DOMRect; loopBeats: number; idx: number; rows: number; from: number; vertical: boolean;
  step(alt: boolean): number; snapFor(e: { altKey: boolean }): number | null;
  pop: React.RefObject<HTMLDivElement | null>;
  onTrim(start: number, end: number, moved: "start" | "end"): void;
}) {
  const { edit, note: n, rect: r, loopBeats } = props;
  const track = useRef<HTMLDivElement>(null);
  const span = edit.hi - edit.lo || 1;
  const pct = (b: number) => `${Math.min(Math.max((b - edit.lo) / span, 0), 1) * 100}%`;
  const set = (which: "start" | "end", b: number) =>
    props.onTrim(which === "start" ? b : n.s, which === "end" ? b : n.s + n.l, which);

  // the wheel over a thumb moves that end a step: down or right later, up or left earlier (not passive, so the
  // page doesn't scroll under it)
  const latest = useRef({ n, set, step: props.step });
  latest.current = { n, set, step: props.step };
  useEffect(() => {
    const el = props.pop.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      const which = (e.target as HTMLElement).closest<HTMLElement>("[data-end]")?.dataset.end;
      if (which !== "start" && which !== "end") return;
      e.preventDefault();
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (!d) return;
      const { n, set, step } = latest.current;
      set(which, (which === "start" ? n.s : n.s + n.l) + Math.sign(d) * step(e.altKey));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [props.pop]);

  const w = innerWidth / 3;
  const cx = props.vertical ? r.left + ((props.idx + 0.5) / props.rows) * r.width : r.left + ((n.s + n.l / 2) / loopBeats) * r.width;
  const below = props.vertical ? r.top + ((n.s + n.l) / loopBeats) * r.height + 8 : r.top + ((props.idx + 1) / props.rows) * r.height + 8;
  const above = props.vertical ? r.top + (n.s / loopBeats) * r.height - 8 - 88 : r.top + (props.idx / props.rows) * r.height - 8 - 88;
  const style: React.CSSProperties = {
    width: w, left: Math.min(Math.max(cx - w / 2, 0), Math.max(innerWidth - w, 0)),
    top: below + 88 > innerHeight && above > 0 ? above : below,
  };

  const thumb = (which: "start" | "end") => {
    const b = which === "start" ? n.s : n.s + n.l;
    const drag = (e: React.PointerEvent) => {
      const t = track.current!.getBoundingClientRect();
      set(which, snapBeat(edit.lo + ((e.clientX - t.left) / t.width) * span, props.snapFor(e)));
    };
    return (
      <button type="button" className="trim-thumb" data-end={which} style={{ left: pct(b) }} role="slider"
        aria-label={which === "start" ? "Start" : "End"} aria-valuemin={edit.lo} aria-valuemax={edit.hi} aria-valuenow={b}
        aria-valuetext={`beat ${(b + props.from + 1).toFixed(2)}`}
        onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) drag(e); }}
        onKeyDown={(e) => {
          const d = e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowDown" ? -1 : 0;
          if (!d) return;
          e.preventDefault();
          set(which, b + d * props.step(e.altKey));
        }} />
    );
  };

  return (
    <div className="trim-pop" ref={props.pop} style={style} role="dialog" aria-label={`Trim ${noteName(n.m)}`}>
      <div className="trim-head silk">
        <span>{noteName(n.m)}</span>
        <span>beat {(n.s + props.from + 1).toFixed(2)} to {(n.s + n.l + props.from + 1).toFixed(2)}</span>
      </div>
      <div className="trim-track" ref={track}>
        <div className="trim-fill" style={{ left: pct(n.s), right: `calc(100% - ${pct(n.s + n.l)})` }} />
        {thumb("start")}
        {thumb("end")}
      </div>
    </div>
  );
}

/** The Snap magnet, the roll's and the drum grid's (lucide, ISC). */
export const MAGNET = ["m12 15 4 4", "M2.352 10.648a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l6.029-6.029a1 1 0 1 1 3 3l-6.029 6.029a1.205 1.205 0 0 0 0 1.704l2.296 2.296a1.205 1.205 0 0 0 1.704 0l6.365-6.367A1 1 0 0 0 8.716 4.282z", "m5 8 4 4"];

export function Icon({ d, circles = [] }: { d: string[]; circles?: [number, number][] }) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {circles.map(([cx, cy]) => <circle key={`${cx}:${cy}`} cx={cx} cy={cy} r="3" />)}
      {d.map((p) => <path key={p} d={p} />)}
    </svg>
  );
}

/** Lucide rectangle-horizontal and rectangle-vertical (ISC): the turn button shows the way the roll will go. */
const TURN_SIDE = ["M2 8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"];
const TURN_UP = ["M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"];

/** A note's box: time along the roll, its key's row (or, turned, its column) across it. */
function pos(n: Note, idx: number, loopBeats: number, rows: number, vertical: boolean): React.CSSProperties {
  const at = `${(n.s / loopBeats) * 100}%`, long = `${(Math.min(n.l, loopBeats - n.s) / loopBeats) * 100}%`;
  const across = `${(idx / rows) * 100}%`, wide = `${100 / rows}%`;
  return vertical
    ? { top: at, height: long, left: across, width: wide, opacity: 0.45 + 0.55 * n.v }
    : { left: at, width: long, top: across, height: wide, opacity: 0.45 + 0.55 * n.v };
}

/**
 * The velocity lane under the roll: a bar per note where it starts, as tall as it is loud. Drag a bar up or down (the
 * nearest bar to where you press), or focus it and use the arrows. One drag is one undo step.
 */
function Velocity(props: {
  notes: Note[]; loopBeats: number; nameOf(m: number): string; colorOf(n: Note): string | undefined; vertical: boolean;
  onVel(k: number, v: number, group?: string): void;
}) {
  const lane = useRef<HTMLDivElement>(null);
  const held = useRef<{ k: number; group: string } | null>(null);
  const v = props.vertical;
  /** How loud a press is: up the lane, or (turned) out to the right. */
  const vAt = (e: { clientX: number; clientY: number }) => {
    const r = lane.current!.getBoundingClientRect();
    return v ? (e.clientX - r.left) / r.width : 1 - (e.clientY - r.top) / r.height;
  };
  function down(e: React.PointerEvent) {
    if (e.button !== 0 || !props.notes.length) return;
    const r = lane.current!.getBoundingClientRect();
    const len = v ? r.height : r.width;
    const b = ((v ? e.clientY - r.top : e.clientX - r.left) / len) * props.loopBeats;
    const k = props.notes.reduce((best, n, i) => (Math.abs(n.s - b) < Math.abs(props.notes[best]!.s - b) ? i : best), 0);
    if ((Math.abs(props.notes[k]!.s - b) / props.loopBeats) * len > 12) return;
    try { lane.current!.setPointerCapture(e.pointerId); } catch { /* gone already */ }
    held.current = { k, group: session("vel") };
    props.onVel(k, vAt(e), held.current.group);
  }
  function move(e: React.PointerEvent) {
    const h = held.current;
    if (h) props.onVel(h.k, vAt(e), h.group);
  }
  return (
    <div className={v ? "vel-lane turned" : "vel-lane"} ref={lane} aria-label="Velocity" onPointerDown={down} onPointerMove={move}
      onPointerUp={() => { held.current = null; }} onPointerCancel={() => { held.current = null; }}>
      {props.notes.map((n, k) => n.s < 0 || n.s >= props.loopBeats ? null : (
        <button key={k} className="vel" role="slider" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(n.v * 100)}
          aria-label={`Velocity of ${props.nameOf(n.m)} at beat ${(n.s + 1).toFixed(2)}`}
          style={{ ...(v ? { top: `${(n.s / props.loopBeats) * 100}%`, width: `${n.v * 100}%` } : { left: `${(n.s / props.loopBeats) * 100}%`, height: `${n.v * 100}%` }), ...(props.colorOf(n) ? { "--track": props.colorOf(n) } : {}) } as React.CSSProperties}
          onKeyDown={(e) => {
            const d = e.key === "ArrowUp" || e.key === "ArrowRight" ? 0.05 : e.key === "ArrowDown" || e.key === "ArrowLeft" ? -0.05 : 0;
            if (!d) return;
            props.onVel(k, n.v + d);
            e.preventDefault(); e.stopPropagation();
          }} />
      ))}
    </div>
  );
}

function defaultLow(t: TrackDoc) {
  if (!t.notes.length) return Math.max(t.root - 5, 0);
  const lo = Math.min(...t.notes.map((n) => n.m)), hi = Math.max(...t.notes.map((n) => n.m));
  return Math.max(Math.min(Math.round((lo + hi) / 2) - 12, 127 - ROWS + 1), 0);
}
