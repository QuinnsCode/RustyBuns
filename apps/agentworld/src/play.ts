// A land's small game as data: what the kit's spawn, pickup, zone, gate, walker, goal, talk, carry, hearts and level
// calls (kit.ts) say, and the land's tune, and the one
// set of rules that plays it. The sealed frame and Agent Galaxy both run the rules below: the galaxy never runs a
// neighbour's code, so a game reaches it as these checked numbers and words. Each visitor plays their own copy.
//
// The kit is a string, and carries these functions as their own source (`step.toString()`). So each one stands alone:
// nothing from outside it, no function made inside it (a bundler may wrap one in a helper the frame hasn't got).
// play.test.ts runs them from their source.
import { arr, bool, int, num, obj, opt, str, type Of } from "@rustybuns/util/guard";

// Half a plot (land.ts's PLOT, which imports this file).
const spot = num(-100, 100);
/** What a counter is called: "lantern", "flag". */
const name = str(16, { min: 1, re: /^[a-z0-9 ]+$/ });
const words = str(80, { min: 1, re: /^\P{C}+$/u });
const Needs = arr(obj({ n: name, k: int(1, 99) }), 6);

/** A round place that does something as a visitor comes in or goes: adds one to the counter `n` (once), says `enter` or
 *  `leave`, sends them `back` to the start, or takes a heart (`hurt`; with no hearts in the game, that is `back`). With `a` it goes where that mover goes; `take` hides the mover once it
 *  has counted (a pickup). */
const Spot = obj({ x: spot, z: spot, r: num(1, 60), a: opt(int(0, 63)), take: opt(bool()), n: opt(name), enter: opt(words), leave: opt(words), back: opt(bool()), hurt: opt(bool()) });
/** A gate: mover `a` stands in a `w` by `d` way at x, z till the counters reach `needs` (with none, till the win). */
const Gate = obj({ a: int(0, 63), x: spot, z: spot, w: num(1, 200), d: num(1, 200), needs: Needs });
const label = str(24, { min: 1, re: /^\P{C}+$/u });
/** Someone at x, z who speaks `lines` one at a time to whoever is within r, then offers `choices`: one may add to a
 *  counter (once a go) and be answered. */
const Talk = obj({ x: spot, z: spot, r: num(1, 60), name: label, lines: arr(str(160, { min: 1, re: /^\P{C}+$/u }), 12, { min: 1 }),
  choices: opt(arr(obj({ say: str(40, { min: 1, re: /^\P{C}+$/u }), n: opt(name), reply: opt(str(160, { min: 1, re: /^\P{C}+$/u })) }), 3)) });
/** A thing (mover `a`) picked up within r of x, z, carried one at a time, and put down for good within `tr` of tx, tz. */
const Item = obj({ a: int(0, 63), x: spot, z: spot, r: num(1, 60), tx: spot, tz: spot, tr: num(1, 60), name: label, n: opt(name), say: opt(words) });
/** What a level is called: a file of the world's, without its .js. */
export const LevelName = str(24, { min: 1, re: /^[a-z0-9][a-z0-9_-]*$/ });
const Door = obj({ to: LevelName, x: spot, z: spot, r: num(1, 60), needs: Needs });
/** The counters a visitor takes through a door. */
export const Counts = arr(obj({ n: name, k: int(1, 9999) }), 40);
/** A door gone through: the level behind it and the counters. */
export const Went = obj({ to: LevelName, n: Counts });
export type Went = Of<typeof Went>;
/** A short loop: a note a beat (60 is middle C, 0 a rest), `beat` seconds each. */
export const Tune = obj({ notes: arr(int(0, 96), 64, { min: 1 }), beat: num(0.08, 2) });
export type Tune = Of<typeof Tune>;
/** `goal`: the counters that win it, in `time` seconds from the first thing counted, and what it says then. */
export const Game = obj({
  spawn: opt(obj({ x: spot, z: spot })), spots: arr(Spot, 60), gates: arr(Gate, 16),
  goal: opt(arr(obj({ n: name, k: int(1, 99) }), 6, { min: 1 })), time: opt(num(5, 600)), win: opt(words),
  talks: opt(arr(Talk, 12)), items: opt(arr(Item, 12)), doors: opt(arr(Door, 4)), hearts: opt(int(1, 9)),
});
export type Game = Of<typeof Game>;

/** One visitor's go: the counters (and `base`, those they came through a door with, which a new go starts from), which
 *  spots counted and which they stand in (talks from 200, doors from 300), when each gate opened, when the clock started,
 *  when they won, and the last thing said; the hearts left (null: all) and until when they are safe; the thing in their
 *  hands and when each was put down; who they talk to, at which line, the answer they are being given and the choice each
 *  talk counted; and the door they went through. Times are seconds the visitor has been playing, summed frame by frame. */
export interface Go {
  n: Record<string, number>; got: Record<number, number>; in: Record<number, boolean>; open: Record<number, number>;
  from: number | null; won: number | null; away: boolean; say: string; at: number;
  base: Record<string, number>; hp: number | null; safe: number; hand: number | null; used: Record<number, number>;
  talk: number | null; line: number; reply: string; chose: Record<number, number>; to: string | null;
}
export const newGo = (base: Record<string, number> = {}): Go => ({
  n: { ...base }, got: {}, in: {}, open: {}, from: null, won: null, away: false, say: "", at: 0,
  base, hp: null, safe: 0, hand: null, used: {}, talk: null, line: 0, reply: "", chose: {}, to: null,
});

export type Happened = "" | "got" | "won" | "hurt" | "back" | "again" | "level";
/** The visitor is at x, z at `t` seconds; `where[a]` is where a mover is now ([x, z]). Changes `s`, and answers what
 *  happened: "got" (something counted, taken in hand or put down, or a gate opened), "won", "hurt" (a heart gone), "back" (put
 *  them at the spawn), "again" (a new go, from standing on the spawn after a win), "level" (they went through a door:
 *  `s.to` is where), or "". */
export function step(game: Game, s: Go, x: number, z: number, t: number, where: Readonly<Record<number, readonly [number, number]>>): Happened {
  let what: Happened = "";
  let over = game.time !== undefined && s.from !== null && s.won === null && t - s.from >= game.time;
  if (over) { s.say = "Time's up. Try again"; s.at = t; what = "back"; }
  if (s.won !== null && game.spawn) {
    const off = Math.hypot(x - game.spawn.x, z - game.spawn.z);
    if (off > 8) s.away = true;
    else if (s.away && off < 4) { over = true; s.say = "A new go"; s.at = t; what = "again"; }
  }
  if (over) {
    s.n = { ...s.base }; s.got = {}; s.in = {}; s.open = {}; s.from = null; s.won = null; s.away = false;
    s.hp = null; s.hand = null; s.used = {}; s.talk = null; s.chose = {};
    return what;
  }
  for (let i = 0; i < game.spots.length; i++) {
    const p = game.spots[i]!, on = p.a === undefined ? undefined : where[p.a];
    if (p.take && s.got[i] !== undefined) continue;
    const inside = Math.hypot(x - (on ? on[0] : p.x), z - (on ? on[1] : p.z)) <= p.r;
    // Hearts: one goes as you come in, and another each time the safe moment after it has passed with you still there.
    if (p.hurt && game.hearts && inside) {
      if (t < s.safe) continue;
      s.in[i] = true;
      s.hp = (s.hp === null ? game.hearts : s.hp) - 1;
      s.safe = t + 1.5; s.at = t;
      if (s.hp > 0) { s.say = p.enter || "Ouch!"; what = "hurt"; continue; }
      s.hp = null; s.in = {}; s.talk = null; s.say = "Out of hearts. Back to the start";
      return "back";
    }
    if (inside === (s.in[i] === true)) continue;
    s.in[i] = inside;
    if (!inside) { if (p.leave) { s.say = p.leave; s.at = t; } continue; }
    if (p.enter) { s.say = p.enter; s.at = t; }
    if (p.n !== undefined && s.got[i] === undefined) {
      s.got[i] = t;
      s.n[p.n] = (s.n[p.n] || 0) + 1;
      if (s.from === null) s.from = t;
      what = "got";
    }
    if (p.back || p.hurt) {
      if (!p.enter) { s.say = "Back to the start"; s.at = t; }
      s.in = {}; s.talk = null;
      return "back";
    }
  }
  const items = game.items || [];
  for (let i = 0; i < items.length; i++) {
    const p = items[i]!;
    if (s.hand === null && s.used[i] === undefined && Math.hypot(x - p.x, z - p.z) <= p.r) {
      s.hand = i; s.say = "You carry the " + p.name; s.at = t; what = "got";
    } else if (s.hand === i && Math.hypot(x - p.tx, z - p.tz) <= p.tr) {
      s.hand = null; s.used[i] = t; s.say = p.say || "The " + p.name + " is in its place"; s.at = t; what = "got";
      if (p.n !== undefined) { s.n[p.n] = (s.n[p.n] || 0) + 1; if (s.from === null) s.from = t; }
    }
  }
  const talks = game.talks || [];
  for (let i = 0; i < talks.length; i++) {
    const p = talks[i]!, inside = Math.hypot(x - p.x, z - p.z) <= p.r;
    if (inside === (s.in[200 + i] === true)) continue;
    s.in[200 + i] = inside;
    if (!inside) { if (s.talk === i) s.talk = null; continue; }
    // They remember a choice that counted: only its answer is left to say.
    const chose = s.chose[i];
    s.talk = i; s.line = 0; s.reply = chose === undefined ? "" : p.choices?.[chose]?.reply || p.lines[p.lines.length - 1]!;
  }
  if (game.goal && s.won === null) {
    let met = true;
    for (let i = 0; i < game.goal.length; i++) if ((s.n[game.goal[i]!.n] || 0) < game.goal[i]!.k) met = false;
    if (met) { s.won = t; s.say = game.win || "You win!"; s.at = t; what = "won"; }
  }
  for (let j = 0; j < game.gates.length; j++) {
    const needs = game.gates[j]!.needs;
    let met = s.open[j] === undefined && (needs.length > 0 || s.won !== null);
    for (let i = 0; i < needs.length; i++) if ((s.n[needs[i]!.n] || 0) < needs[i]!.k) met = false;
    if (!met) continue;
    s.open[j] = t;
    if (what !== "won") { s.say = "A gate opens"; s.at = t; what = "got"; }
  }
  const doors = game.doors || [];
  for (let i = 0; i < doors.length; i++) {
    const p = doors[i]!, inside = Math.hypot(x - p.x, z - p.z) <= p.r;
    if (inside === (s.in[300 + i] === true)) continue;
    s.in[300 + i] = inside;
    if (!inside) continue;
    let lacks = "";
    for (let j = 0; j < p.needs.length; j++) {
      const want = p.needs[j]!, has = s.n[want.n] || 0;
      if (has < want.k) lacks += (lacks ? ", " : "") + want.n + " " + has + "/" + want.k;
    }
    s.at = t;
    if (lacks) { s.say = "The door is shut: " + lacks; continue; }
    s.say = "Through the door"; s.to = p.to; s.talk = null;
    return "level";
  }
  return what;
}

/** What the one a visitor talks to is saying, and the buttons under it; null when nobody is. */
export function talking(game: Game, s: Go): { name: string; text: string; buttons: string[] } | null {
  const p = s.talk === null ? undefined : (game.talks || [])[s.talk];
  if (!p) return null;
  if (s.reply) return { name: p.name, text: s.reply, buttons: ["Bye"] };
  const buttons: string[] = [], choices = p.choices || [];
  if (s.line < p.lines.length - 1) buttons.push("Next");
  else for (let i = 0; i < choices.length; i++) buttons.push(choices[i]!.say);
  return { name: p.name, text: p.lines[s.line]!, buttons: buttons.length ? buttons : ["Bye"] };
}

/** The visitor pressed button `k` of `talking`. "got" when the choice counted. */
export function answer(game: Game, s: Go, k: number, t: number): "" | "got" {
  const p = s.talk === null ? undefined : (game.talks || [])[s.talk];
  if (!p || s.talk === null) return "";
  const choices = p.choices || [];
  if (!s.reply && s.line < p.lines.length - 1) { if (k === 0) s.line++; return ""; }
  if (s.reply || !choices.length) { if (k === 0) { s.talk = null; s.reply = ""; } return ""; }
  const c = choices[k];
  if (!c) return "";
  if (c.n !== undefined) {
    s.chose[s.talk] = k;
    s.n[c.n] = (s.n[c.n] || 0) + 1;
    if (s.from === null) s.from = t;
  }
  s.reply = c.reply || "";
  if (!s.reply) s.talk = null;
  return c.n === undefined ? "" : "got";
}

/** Where each thing the visitor carries or has put down is now: [x, z, 1 in their hands or 0 on the ground]. */
export function carried(game: Game, s: Go, x: number, z: number): Record<number, [number, number, number]> {
  const out: Record<number, [number, number, number]> = {}, items = game.items || [];
  for (let i = 0; i < items.length; i++) {
    const p = items[i]!;
    if (s.hand === i) out[p.a] = [x, z, 1];
    else if (s.used[i] !== undefined) out[p.a] = [p.tx, p.tz, 0];
  }
  return out;
}

/** Whether a shut gate stands at x, z. */
export function shut(game: Game, s: Go, x: number, z: number): boolean {
  for (let j = 0; j < game.gates.length; j++) {
    const g = game.gates[j]!;
    if (s.open[j] === undefined && Math.abs(x - g.x) <= g.w / 2 && Math.abs(z - g.z) <= g.d / 2) return true;
  }
  return false;
}

/** How tall each mover a game puts away still stands at `t`: 1 is whole, 0 is gone (half a second after it was taken, or
 *  its gate opened). */
export function heights(game: Game, s: Go, t: number): Record<number, number> {
  const out: Record<number, number> = {};
  for (let i = 0; i < game.spots.length; i++) {
    const p = game.spots[i]!, when = s.got[i];
    if (p.take && p.a !== undefined) out[p.a] = when === undefined ? 1 : Math.max(0, Math.min(1, 1 - (t - when) * 2));
  }
  for (let j = 0; j < game.gates.length; j++) {
    const when = s.open[j];
    out[game.gates[j]!.a] = when === undefined ? 1 : Math.max(0, Math.min(1, 1 - (t - when) * 2));
  }
  return out;
}

/** The game's line on screen: "lantern 2/5 · flag 0/1 · 0:43". */
export function score(game: Game, s: Go, t: number): string {
  let line = "";
  const goal = game.goal || [];
  for (let i = 0; i < goal.length; i++) line += (line ? " · " : "") + goal[i]!.n + " " + Math.min(goal[i]!.k, s.n[goal[i]!.n] || 0) + "/" + goal[i]!.k;
  if (game.hearts) line = "hearts " + (s.hp === null ? game.hearts : s.hp) + "/" + game.hearts + (line ? " · " : "") + line;
  if (game.time === undefined) return line;
  const left = Math.ceil(Math.max(0, game.time - (s.from === null ? 0 : (s.won === null ? t : s.won) - s.from)));
  return line + (line ? " · " : "") + Math.floor(left / 60) + ":" + (left % 60 < 10 ? "0" : "") + (left % 60);
}

/** Show what `talking` says in `host`: the name, the words and a button each (`data-k`; whoever owns `host` listens).
 *  Words only, never markup: they are a neighbour's. */
export function card(host: HTMLElement, talk: { name: string; text: string; buttons: string[] } | null): void {
  const key = talk ? JSON.stringify(talk) : "";
  if (host.dataset.key === key) return;
  host.dataset.key = key;
  host.replaceChildren();
  host.hidden = !talk;
  if (!talk) return;
  const who = document.createElement("b"), text = document.createElement("p");
  who.textContent = talk.name; text.textContent = talk.text;
  host.append(who, text);
  for (let i = 0; i < talk.buttons.length; i++) {
    const b = document.createElement("button"), hint = document.createElement("kbd");
    b.type = "button"; b.dataset.k = String(i); b.textContent = talk.buttons[i]!;
    hint.textContent = talk.buttons.length > 1 ? String(i + 1) : "E";
    b.append(hint);
    host.append(b);
  }
}

/** Which button of a talk a key presses (E is the first, or 1 to 3), or -1. */
export function talkKey(code: string): number {
  return code === "KeyE" ? 0 : ["Digit1", "Digit2", "Digit3"].indexOf(code);
}

/** Keep a tune going: called every frame, it books the notes of the next quarter second, softly. A tab put away draws no
 *  frames, so it falls quiet. */
export function sing(tune: Tune, at: { next: number; i: number }, ears: AudioContext): void {
  const now = ears.currentTime;
  if (at.next < now) at.next = now + 0.05;
  while (at.next < now + 0.25) {
    const n = tune.notes[at.i++ % tune.notes.length]!;
    if (n > 0) {
      const o = ears.createOscillator(), v = ears.createGain(), long = tune.beat * 1.6;
      o.type = "triangle";
      o.frequency.value = 440 * Math.pow(2, (n - 69) / 12);
      v.gain.setValueAtTime(0.0001, at.next);
      v.gain.linearRampToValueAtTime(0.04, at.next + 0.02);
      v.gain.exponentialRampToValueAtTime(0.0005, at.next + long);
      o.connect(v).connect(ears.destination);
      o.start(at.next); o.stop(at.next + long);
    }
    at.next += tune.beat;
  }
}
