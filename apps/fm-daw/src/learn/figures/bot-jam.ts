// Figure `bot-jam` (the Tour's "Wait, is that your robot?", #7509): three seats in a two-bar loop. The robot is the
// desk's own drum machine: a groove from drums.ts (applyGroove) played on the default FM kit by the desk's own engine
// (TsEngine through renderProject, the bounce path), never a stand-in sample. The friend is the demo beat's bass line
// on the same engine. You tap five pads (A minor pentatonic, a guitar-like note from toy-kit). Every tap is kept, and
// from the next time round the robot plays your phrase back pulled onto its grid by the desk's own quantize
// (quantize.ts, the desk's Quantize button), as hard as the Pull slider says. The picture shows each tap where you played
// it (a ring) and where the robot put it (a dot). Nothing sounds before Play; the loop runs silently until then.
// The drawn robot stands in for an avatar look the studio doesn't have yet (#7544).
// Presets: data-seats="robot,friend,you" (which seats play; default all), data-groove (a GROOVES id: floor, liquid,
// late, half, break, steppers; default floor), data-pull (0 to 100, default 100), data-grid ("8" or "16", default 16),
// data-demo="1" (start with a loose phrase already played, so the pull shows before anyone taps).
import { loopBeats, type Note } from "../../project.ts";
import { quantize, quantizeNote } from "../../quantize.ts";
import { BASS, BotReply, DEMO, GROOVE_IDS, PADS, SEATS, bandProject, grooveOf, offGrid, type BotAsk, type GrooveId, type SeatId } from "./bot-band.ts";
import type { MountFigure } from "./index.ts";
import { choice, dataNumber, dataPick, ELECTRON, HOLE, legendItem, LAMP, palette, setReadout, slider, type Palette } from "./figure-ui.ts";
import { GUITAR, say, toneWave, toyFrame, toySound } from "./toy-kit.ts";
import { check } from "@rustybuns/util/guard";

/** A kept tap: where you played it (beats), and on which time round, so it isn't played back over itself. */
interface Tap { note: Note; pass: number }
/** At most this many taps are kept: older ones drop off. */
const KEEP = 24;

export const mount: MountFigure = (el, { still }) => {
  const seats = new Set<SeatId>((el.dataset.seats ?? "robot,friend,you").split(",").flatMap((s) => SEATS.filter((x) => x.id === s.trim()).map((x) => x.id)));
  if (!seats.size) for (const s of SEATS) seats.add(s.id);
  let grooveId: GrooveId = dataPick(el, "groove", GROOVE_IDS) ?? "floor";
  let pull = (dataNumber(el, "pull", 0, 100) ?? 100) / 100;
  let grid = dataPick(el, "grid", ["8", "16"] as const) === "8" ? 0.5 : 0.25;
  const taps: Tap[] = el.dataset.demo === "1" ? DEMO.map((note) => ({ note, pass: -1 })) : [];

  let p = bandProject(grooveOf(grooveId));
  const beats = loopBeats(p);
  let drums: Note[][] = [], bass: Note[] = [];
  const read = () => { drums = [0, 1, 2].map((i) => p.tracks[i]!.notes); bass = p.tracks[BASS]!.notes; };
  read();
  const kept = () => quantize(taps.map((t) => t.note), grid, pull, beats);

  // the clock, in beats from the first Play: it runs silently until then, and off the sound's own clock after
  let beat = 0, pass = 0;
  let snd: { ctx: AudioContext; t0: number; spb: number } | null = null;
  const pal: Palette = palette();
  /** Moves the clock on: to the sound's own time while it plays, else by `dt` seconds. */
  const move = (dt: number) => {
    const at = snd ? (snd.ctx.currentTime - snd.t0) / snd.spb : pass * beats + beat + (dt * p.bpm) / 60;
    pass = Math.floor(at / beats); beat = at - pass * beats;
  };

  const { f, redraw, run } = toyFrame(el, {
    name: "A robot on drums, a friend on bass and you on five pads: your taps, and where the robot pulls them onto its beat",
    still,
    height: (w) => Math.round(Math.min(380, Math.max(250, w < 560 ? w * 0.86 : w * 0.42))),
    tick: move,
    draw: (c) => draw(c.ctx, c.w, c.h),
  });
  legendItem(f, HOLE, "band", "Robot: the drum machine");
  legendItem(f, ELECTRON, "band", "Friend: bass");
  legendItem(f, LAMP, "ring", "Your tap");
  legendItem(f, LAMP, "dot", "Where the robot plays it");

  function draw(g: CanvasRenderingContext2D, w: number, h: number) {
    const narrow = w < 520, left = narrow ? 64 : 104, x0 = left, x1 = w - 10;
    const top = 10, rowH = (h - top - 22) / 3, on = (s: SeatId) => seats.has(s);
    const xOf = (b: number) => x0 + (b / beats) * (x1 - x0);
    const rows = { robot: top, friend: top + rowH, you: top + 2 * rowH };
    // the grid: a line every sixteenth, stronger on beats, strongest on bars
    for (let i = 0; i <= beats * 4; i++) {
      g.strokeStyle = pal.line; g.globalAlpha = i % 16 === 0 ? 1 : i % 4 === 0 ? 0.7 : 0.25; g.lineWidth = i % 16 === 0 ? 2 : 1;
      g.beginPath(); g.moveTo(xOf(i / 4), top); g.lineTo(xOf(i / 4), top + 3 * rowH); g.stroke();
    }
    g.globalAlpha = 1;
    for (let b = 0; b < beats; b++) say(g, String((b % 4) + 1), xOf(b + 0.12), h - 10, { px: 11, color: pal.soft, align: "left" });

    const near = (s: number) => { const d = (((beat - s) % beats) + beats) % beats; return d < 0.25 ? 1 - d / 0.25 : 0; };
    // the robot: kick, snare and hat as steps that light as the playhead crosses them
    seatName(g, "robot", rows.robot, rowH, narrow, on("robot"));
    const laneH = (rowH - 16) / 3;
    drums.forEach((notes, lane) => {
      const y = rows.robot + 8 + lane * laneH;
      for (const n of notes) {
        const k = near(n.s);
        g.globalAlpha = on("robot") ? 0.35 + 0.65 * Math.max(k, n.v * 0.5) : 0.15;
        g.fillStyle = k > 0 ? LAMP : HOLE;
        g.beginPath(); g.roundRect(xOf(n.s) + 1, y + 2, Math.max(3, xOf(0.25) - x0 - 2), laneH - 4, 3); g.fill();
      }
    });
    g.globalAlpha = 1;
    // the friend: the bass line, high notes higher
    seatName(g, "friend", rows.friend, rowH, narrow, on("friend"));
    const lo = Math.min(...bass.map((n) => n.m)), hi = Math.max(...bass.map((n) => n.m));
    for (const n of bass) {
      const y = rows.friend + rowH - 12 - ((n.m - lo) / Math.max(1, hi - lo)) * (rowH - 28);
      g.globalAlpha = on("friend") ? 0.55 + 0.45 * near(n.s) : 0.15;
      g.fillStyle = ELECTRON;
      g.beginPath(); g.roundRect(xOf(n.s), y - 4, Math.max(4, xOf(n.l) - x0), 8, 4); g.fill();
    }
    g.globalAlpha = 1;
    // you: each tap where you played it, and where the robot plays it back
    seatName(g, "you", rows.you, rowH, narrow, on("you"));
    const yOf = (m: number) => rows.you + rowH - 10 - (PADS.findIndex((q) => q.m === m) / (PADS.length - 1)) * (rowH - 22);
    const q = kept();
    g.globalAlpha = on("you") ? 1 : 0.2;
    for (const t of taps) {
      const to = quantizeNote(t.note, grid, pull, beats), y = yOf(t.note.m);
      if (Math.abs(to.s - t.note.s) > 0.01) { g.strokeStyle = pal.soft; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xOf(t.note.s), y); g.lineTo(xOf(to.s), y); g.stroke(); }
      g.strokeStyle = LAMP; g.lineWidth = 2; g.beginPath(); g.arc(xOf(t.note.s), y, 6, 0, 6.283); g.stroke();
    }
    for (const n of q) { g.fillStyle = LAMP; g.beginPath(); g.arc(xOf(n.s), yOf(n.m), 4 + 3 * near(n.s), 0, 6.283); g.fill(); }
    g.globalAlpha = 1;
    // the playhead
    g.strokeStyle = pal.text; g.lineWidth = 2;
    g.beginPath(); g.moveTo(xOf(beat), top); g.lineTo(xOf(beat), top + 3 * rowH); g.stroke();
  }

  /** A seat's name, and a small picture of who sits there: a robot whose eyes light on the kick, or a person. */
  function seatName(g: CanvasRenderingContext2D, seat: SeatId, y: number, h: number, narrow: boolean, on: boolean) {
    const cx = narrow ? 30 : 46, cy = y + h / 2 - 8, words = SEATS.find((s) => s.id === seat)!.words;
    g.globalAlpha = on ? 1 : 0.35;
    g.fillStyle = pal.panel; g.strokeStyle = seat === "robot" ? HOLE : seat === "friend" ? ELECTRON : LAMP; g.lineWidth = 2;
    if (seat === "robot") {
      const kick = drums[0]!.some((n) => { const d = (((beat - n.s) % beats) + beats) % beats; return d < 0.12; });
      g.beginPath(); g.moveTo(cx, cy - 16); g.lineTo(cx, cy - 22); g.stroke();
      g.beginPath(); g.arc(cx, cy - 24, 3, 0, 6.283); g.fillStyle = kick ? LAMP : HOLE; g.fill();
      g.fillStyle = pal.panel; g.beginPath(); g.roundRect(cx - 15, cy - 16, 30, 24, 6); g.fill(); g.stroke();
      g.fillStyle = kick && on ? LAMP : pal.soft;
      g.beginPath(); g.roundRect(cx - 9, cy - 8, 6, 6, 2); g.roundRect(cx + 3, cy - 8, 6, 6, 2); g.fill();
      g.fillRect(cx - 7, cy + 2, 14, 2);
    } else {
      const nod = seat === "friend" && on ? Math.max(0, Math.cos((beat % 1) * Math.PI)) * 3 : 0;
      g.beginPath(); g.arc(cx, cy - 6 + nod, 9, 0, 6.283); g.fill(); g.stroke();
      g.beginPath(); g.arc(cx, cy + 16, 14, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    }
    say(g, words, cx, cy + 22, { px: 12, color: on ? pal.text : pal.soft });
    g.globalAlpha = 1;
  }

  // the sound: the robot's and the friend's loops (rendered by the desk's engine in a worker) under your notes, all on
  // the sound's own clock. Your seat sounds at once; the two loops join, in step, as soon as their groove is rendered.
  const baked = new Map<GrooveId, BotReply>();
  let worker: Worker | null = null, asked = 0;
  let live: { ctx: AudioContext; robot: GainNode; friend: GainNode; you: GainNode; srcs: AudioBufferSourceNode[]; timer: number; horizon: number } | null = null;
  const seatGain = (s: SeatId) => (seats.has(s) ? 1 : 0);
  const buffer = (ctx: AudioContext, data: Float32Array, peak: number) => {
    const n = data.length >> 1, b = ctx.createBuffer(2, n, ctx.sampleRate);
    let max = 1e-6;
    for (const v of data) max = Math.max(max, Math.abs(v));
    const k = peak / max, l = b.getChannelData(0), r = b.getChannelData(1);
    for (let i = 0; i < n; i++) { l[i] = data[2 * i]! * k; r[i] = data[2 * i + 1]! * k; }
    return b;
  };
  /** One of your notes: a pluck at `at` on the sound's clock. */
  const pluck = (ctx: AudioContext, into: AudioNode, m: number, at: number) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.setPeriodicWave(toneWave(ctx, GUITAR)); o.frequency.value = 440 * 2 ** ((m - 69) / 12);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.22, at + 0.005); g.gain.setTargetAtTime(0, at + 0.005, 0.3);
    o.connect(g).connect(into); o.start(at); o.stop(at + 1.6);
    o.onended = () => g.disconnect();
  };
  /** Puts the clock on the sound's time at the place it has reached (after Play, or a groove that changes the tempo). */
  const anchor = (ctx: AudioContext) => {
    const spb = 60 / p.bpm;
    snd = { ctx, t0: ctx.currentTime - (pass * beats + beat) * spb, spb };
    if (live) live.horizon = ctx.currentTime;
  };
  /** Starts the two loops in step with the clock, once this groove is rendered; asks the worker for it if not. */
  const loops = () => {
    if (!live || !snd) return;
    for (const s of live.srcs) { try { s.stop(); } catch { /* not started */ } s.disconnect(); }
    live.srcs = [];
    const r = baked.get(grooveId);
    if (!r) {
      f.host.dataset.band = "baking";
      if (!worker) {
        worker = new Worker(new URL("./bot-jam-worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = (e: MessageEvent) => {
          const got = check(BotReply, e.data);
          if (!got) return;
          baked.set(got.groove, got);
          if (got.id === asked) loops();
        };
      }
      worker.postMessage({ id: ++asked, groove: grooveId, rate: live.ctx.sampleRate } satisfies BotAsk);
      return;
    }
    const { ctx, t0, spb } = snd, at = ctx.currentTime + 0.03, into = (at - t0) / spb;
    live.srcs = ([[r.robot, live.robot, 0.5], [r.friend, live.friend, 0.3]] as const).map(([data, g, peak]) => {
      const s = ctx.createBufferSource(), b = buffer(ctx, data, peak);
      s.buffer = b; s.loop = true; s.connect(g);
      s.start(at, ((((into % beats) + beats) % beats) * spb) % b.duration);
      return s;
    });
    f.host.dataset.band = "on";
  };
  /** Schedules your kept phrase a little ahead: each tap from the time round after you played it. */
  const ahead = () => {
    if (!live || !snd) return;
    const { ctx, t0, spb } = snd, until = ctx.currentTime + 0.25, from = Math.max(live.horizon, ctx.currentTime);
    for (let k = Math.floor((from - t0) / spb / beats); k * beats * spb + t0 < until; k++) {
      const played = new Set<string>();
      for (const t of taps) {
        // that first round, you were the one playing it
        if (t.pass >= k) continue;
        const n = quantizeNote(t.note, grid, pull, beats), key = `${n.s}:${n.m}`, at = t0 + (k * beats + n.s) * spb;
        if (played.has(key) || at < from || at >= until) continue;
        played.add(key);
        pluck(ctx, live.you, n.m, at);
      }
    }
    live.horizon = until;
  };
  f.host.dataset.band = "off";
  const sound = toySound(f, "Play with the band", (ctx, out) => {
    const robot = ctx.createGain(), friend = ctx.createGain(), you = ctx.createGain(), cut = ctx.createBiquadFilter();
    cut.type = "lowpass"; cut.frequency.value = 6000;
    robot.connect(cut).connect(out); friend.connect(out); you.connect(out);
    robot.gain.value = seatGain("robot"); friend.gain.value = seatGain("friend"); you.gain.value = seatGain("you");
    live = { ctx, robot, friend, you, srcs: [], timer: window.setInterval(() => ahead(), 40), horizon: ctx.currentTime };
    anchor(ctx);
    loops();
    ahead();
    run(true);
    return () => {
      if (!live) return;
      clearInterval(live.timer);
      for (const s of live.srcs) { try { s.stop(); } catch { /* not started */ } }
      live = null; snd = null;
      run(false);
      f.host.dataset.band = "off";
    };
  });
  f.onDispose(() => worker?.terminate());

  // your pads: a note now (when the sound is on) and a tap kept where you played it
  const padRow = document.createElement("div");
  padRow.className = "lf-seg bj-pads";
  padRow.setAttribute("role", "group");
  padRow.setAttribute("aria-label", "Your pads");
  let tapped = performance.now();
  const pads = PADS.map((pd) => {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = pd.words; b.dataset.pad = String(pd.m);
    const hit = (e: Event) => {
      e.preventDefault();
      if (!seats.has("you")) return;
      // a silent still picture (Reduce Motion) has no frames to move its clock, so a tap moves it on by the time gone by
      const now = performance.now();
      move(still ? (now - tapped) / 1000 : 0);
      tapped = now;
      const ctx = sound.live();
      if (ctx && live) pluck(ctx, live.you, pd.m, ctx.currentTime);
      taps.push({ note: { s: Math.round(beat * 1e4) / 1e4, l: 0.5, m: pd.m, v: 0.9 }, pass });
      if (taps.length > KEEP) taps.shift();
      show();
    };
    b.addEventListener("pointerdown", hit);
    b.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") hit(e); });
    padRow.append(b);
    return b;
  });
  const style = document.createElement("style");
  style.textContent = `.bj-pads { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
.bj-pads button { min-height: 56px; font-size: 18px; font-weight: 700; justify-content: center; text-align: center; touch-action: manipulation; }
.bj-pads[aria-disabled="true"] button { opacity: .4; }`;
  f.root.append(style);
  f.controls.prepend(padRow);

  // the seats: each a switch
  const seatRow = document.createElement("div");
  seatRow.className = "lf-seg";
  seatRow.setAttribute("role", "group");
  seatRow.setAttribute("aria-label", "Seats");
  const seatLabel = document.createElement("span");
  seatLabel.textContent = "Seats";
  seatRow.append(seatLabel);
  for (const s of SEATS) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = s.words; b.dataset.seat = s.id;
    b.setAttribute("aria-pressed", String(seats.has(s.id)));
    b.addEventListener("click", () => {
      if (seats.has(s.id)) seats.delete(s.id); else seats.add(s.id);
      b.setAttribute("aria-pressed", String(seats.has(s.id)));
      if (live && snd) live[s.id].gain.setTargetAtTime(seatGain(s.id), snd.ctx.currentTime, 0.03);
      show();
    });
    seatRow.append(b);
  }
  f.controls.append(seatRow);

  choice(f, "Groove", GROOVE_IDS.map((id) => ({ id, words: grooveOf(id).name })), grooveId, (id) => {
    grooveId = id; p = bandProject(grooveOf(id)); read();
    const ctx = sound.live();
    if (ctx && live) { anchor(ctx); loops(); }
    show();
  });
  slider(f, { label: "Pull onto the beat", min: 0, max: 100, step: 5, value: Math.round(pull * 100), show: (v) => `${v}%`, onInput: (v) => { pull = v / 100; show(); } });
  choice(f, "Grid", [{ id: "8", words: "Eighths" }, { id: "16", words: "Sixteenths" }] as const, grid === 0.5 ? "8" : "16", (id) => { grid = id === "8" ? 0.5 : 0.25; show(); });
  const clearRow = document.createElement("div");
  clearRow.className = "lf-seg";
  const clear = document.createElement("button");
  clear.type = "button"; clear.textContent = "Clear your notes"; clear.dataset.clear = "";
  clear.addEventListener("click", () => { taps.length = 0; show(); });
  clearRow.append(clear);
  f.controls.append(clearRow);

  function show() {
    padRow.setAttribute("aria-disabled", String(!seats.has("you")));
    for (const b of pads) b.disabled = !seats.has("you");
    const ms = (b: number) => `${Math.round((b * 60000) / p.bpm)} ms`;
    const raw = taps.map((t) => t.note), q = kept();
    setReadout(f, [
      ["Robot ", `${grooveOf(grooveId).name}, ${p.bpm} BPM`],
      ["Your notes ", taps.length ? `${taps.length} kept` : "tap a pad"],
      ["Off the beat ", taps.length ? `${ms(offGrid(raw, grid))} as played, ${ms(offGrid(q, grid))} as the robot plays them` : "nothing yet"],
    ]);
    f.host.dataset.state = `${grooveId} ${[...seats].sort().join(",")} ${Math.round(pull * 100)} ${grid === 0.5 ? 8 : 16} ${taps.length}`;
    redraw();
  }
  show();
  return f.dispose;
};
