// Figure `jam-clock` (the Tour's "Practice room", #7509): four friends in one practice room from four places, with the
// studio's own shared clock (clock.ts) doing the work. You made the room, so you lead the clock; each friend runs a real
// `Clock` that pings yours over a pretend network (each place its own distance and wobble) and settles on the answers
// that came back fastest, exactly as a page in the jam room does. Each friend's computer starts seconds off, so you
// watch the error fall to a few milliseconds. The room is the guest tier's (tiers.ts: its seats and its hour) and its
// link is the studio door's own `inviteLink`. Count in (a bar of clicks, jam-take.ts COUNT_IN) and the band plays; you
// pick how you hear them, the jam room's three ways (LISTENS, DESK_MS, playAt): a loop late, at the desk, or as it comes.
// Turn the shared clock off and each friend counts from their own computer's time. Nothing sounds before Play.
// Presets: data-step ("invite", "join" or "play"; default invite), data-listen (a LISTENS id; default loop),
// data-clock="off" (start with the shared clock off).
import { Clock, DESK_MS, LISTENS, beatAt, playAt, type Listen } from "../../clock.ts";
import { BEATS_PER_BAR } from "../../project.ts";
import { COUNT_IN } from "../../studio/jam-take.ts";
import { inviteLink, roomId } from "../../studio/door.ts";
import { LIVE_ROOM } from "../../studio/rooms/index.ts";
import { tier } from "../../tiers.ts";
import type { MountFigure } from "./index.ts";
import { choice, dataPick, ELECTRON, HOLE, LAMP, legendItem, palette, setReadout, SPARK, type Palette } from "./figure-ui.ts";
import { GUITAR, say, seeded, toneWave, toyFrame, toySound } from "./toy-kit.ts";

const BPM = 100, SPB = 60000 / BPM, BAR = BEATS_PER_BAR;
/** The room's loop: two bars, so "a loop late" is 4.8 s at 100 BPM. */
const LOOP = 2 * BAR;
const ROOM = tier("guest");
const ROOM_NAME = "Friday practice";

type Voice = "keys" | "bass" | "shaker" | "lead";
interface Player { name: string; place: string; lat: number; jit: number; skew: number; voice: Voice; color: string; part: readonly (readonly [number, number])[] }
/** The four players: where they are, how far away (one way, ms) and how much that wobbles, how far off their own
 *  computer's clock starts (ms), and what they play in each bar (beat, MIDI). You are the leader: no distance, no error. */
const PLAYERS: readonly Player[] = [
  { name: "You", place: "at home", lat: 0, jit: 0, skew: 0, voice: "keys", color: LAMP, part: [[0, 57], [0, 60], [0, 64], [2, 55], [2, 59], [2, 62]] },
  { name: "Sam", place: "across town", lat: 9, jit: 3, skew: 2437, voice: "bass", color: ELECTRON, part: [[0, 45], [1, 45], [2, 43], [3, 43]] },
  { name: "Ada", place: "two cities over", lat: 28, jit: 9, skew: -913, voice: "shaker", color: SPARK, part: [[0.5, 0], [1.5, 0], [2.5, 0], [3.5, 0]] },
  { name: "Kit", place: "over the sea", lat: 74, jit: 22, skew: 5161, voice: "lead", color: HOLE, part: [[0, 69], [1.5, 72], [2, 74], [3, 76]] },
];

const STEPS = [
  { id: "invite", words: "Invite" },
  { id: "join", words: "Join" },
  { id: "count", words: "Count in" },
  { id: "play", words: "Play" },
] as const;
type Step = (typeof STEPS)[number]["id"];
const LISTEN_WORDS: Record<Listen, string> = { loop: "A loop late", desk: "At the desk", now: "As it comes" };

/** A note on its way to you: who played it, the beat they stamped it with, when they played it and when it reached
 *  you (both on your clock, ms). A count-in click has m = -1 (high) or -2. */
interface Hit { who: number; m: number; b: number; sent: number; arrive: number }
/** A ping in flight, for the picture: friend `who`, leaving at `from`, landing at `to`, going up (to you) or down. */
interface Flight { who: number; from: number; to: number; up: boolean }

export const mount: MountFigure = (el, { still }) => {
  let step: Step = dataPick(el, "step", ["invite", "join", "play"] as const) ?? "invite";
  let listen: Listen = dataPick(el, "listen", LISTENS) ?? "loop";
  let shared = el.dataset.clock !== "off";
  const pal: Palette = palette();
  const room = roomId(ROOM_NAME, seeded(7509));
  const link = new URL(inviteLink(location.origin, room, LIVE_ROOM.id, ROOM_NAME, "You"));

  // your clock, in ms since the room opened: it runs on the frame loop, and on the sound's own clock once it plays
  let T = 0;
  let snd: { ctx: AudioContext; t0: number } | null = null;
  // the friends: when each walks in, their real Clock, when their next ping leaves (your time), and its answer in flight
  const friends = PLAYERS.map((p, i) => ({ p, i, at: Infinity, clock: new Clock(), next: Infinity, wait: [] as { n: number; sent: number; at: number; got: number; land: number }[] }));
  friends[0]!.clock.lead();
  friends[0]!.at = 0;
  const flights: Flight[] = [];
  const hits: Hit[] = [];
  let countFrom = Infinity, playFrom = Infinity, made = -1;
  let wobble = 0;
  const jitter = (who: number, k: number) => PLAYERS[who]!.jit * seeded(1 + who * 7919 + ((k * 104729) % 2147483000))();

  const isIn = (i: number) => T >= friends[i]!.at;
  /** How far friend i's idea of your time is off (ms): their offset against the true one. Off, they keep their own. */
  const errOf = (i: number) => (i === 0 ? 0 : shared && isIn(i) ? friends[i]!.clock.offset + PLAYERS[i]!.skew : PLAYERS[i]!.skew);
  /** When you hear a hit, by the way you listen. With the shared clock off, stamps mean nothing: as it comes. */
  const heard = (h: Hit) => {
    const mode: Listen = shared ? listen : "now";
    if (h.who === 0) return h.b * SPB + (mode === "desk" ? DESK_MS : 0);
    const on = playAt(h.b, mode, LOOP);
    return on === null ? h.arrive : Math.max(h.arrive, on * SPB + (mode === "desk" ? DESK_MS : 0));
  };
  const shift = () => (shared && listen === "desk" ? DESK_MS : 0);

  function join(all: boolean) {
    friends.forEach((fr, i) => {
      if (i === 0 || fr.at !== Infinity) return;
      fr.at = all ? T : T + 700 * i;
      fr.next = fr.at;
    });
  }
  function setStep(s: Step) {
    step = s;
    if (s !== "invite") join(s !== "join");
    // the next bar not yet played (the bar ahead is already on its way)
    const nextBar = Math.max(Math.ceil(beatAt(T, BPM) / BAR + 0.01), made + 1) * BAR;
    if (s === "count") { countFrom = nextBar; playFrom = nextBar + COUNT_IN; }
    if (s === "play") { countFrom = Infinity; playFrom = nextBar; }
    if (s === "invite" || s === "join") { countFrom = playFrom = Infinity; }
    show();
  }

  /** Moves the room on to `now`: pings leave and land on each friend's real Clock, and every bar's notes are played. */
  function advance(now: number) {
    T = now;
    for (const fr of friends) {
      if (fr.i === 0 || T < fr.at) continue;
      const { lat, skew } = fr.p;
      while (fr.next <= T) {
        const leave = fr.next, k = Math.round(leave);
        const ping = fr.clock.ping(leave + skew);
        const up = leave + lat + jitter(fr.i, k), down = up + lat + jitter(fr.i, k + 50021);
        fr.wait.push({ n: ping.n, sent: ping.sent, at: up, got: down + skew, land: down });
        flights.push({ who: fr.i, from: leave, to: up, up: true }, { who: fr.i, from: up, to: down, up: false });
        fr.next = leave + fr.clock.every;
      }
      fr.wait = fr.wait.filter((w) => {
        if (w.land > T) return true;
        fr.clock.answer({ n: w.n, sent: w.sent, at: w.at, by: "leader" }, w.got);
        return false;
      });
      fr.clock.step(T + skew, T >= playFrom);
    }
    while (flights.length && flights[0]!.to < T - 50) flights.shift();
    // a bar ahead: each player plays their part on their own idea of the beat, and it travels to you
    const upTo = Math.floor(beatAt(T, BPM) / BAR) + 1;
    for (let bar = Math.max(made + 1, upTo - 2); bar <= upTo; bar++) {
      const b0 = bar * BAR;
      for (let who = 0; who < PLAYERS.length; who++) {
        // a friend comes in once they are in and, with the shared clock, once its first answer is back (as in the room)
        if (who > 0 && (!isIn(who) || (shared && friends[who]!.clock.source === null))) continue;
        const e = errOf(who), p = PLAYERS[who]!;
        // the count-in clicks on your machine; each friend hears their own, on their own count (the lights)
        if (who === 0 && b0 >= countFrom && b0 < playFrom) for (let k = 0; k < COUNT_IN; k++) hits.push({ who, m: k === 0 ? -1 : -2, b: b0 + k, sent: (b0 + k) * SPB, arrive: (b0 + k) * SPB });
        if (b0 >= playFrom) p.part.forEach(([at, m], n) => {
          const sent = (b0 + at) * SPB - e;
          hits.push({ who, m, b: b0 + at, sent, arrive: sent + p.lat + jitter(who, b0 * 8 + n) });
        });
      }
      made = bar;
    }
    const keep = hits.filter((h) => heard(h) > T - 2 * BAR * SPB);
    hits.length = 0; hits.push(...keep);
  }

  const { f, redraw, run } = toyFrame(el, {
    name: "Four friends in a practice room from four places: pings settling each one's clock, and the band as you hear it",
    still,
    height: (w) => (w < 560 ? Math.round(Math.max(420, w * 1.2)) : Math.round(Math.min(400, Math.max(300, w * 0.42)))),
    tick: (dt) => {
      // the sound's clock while it runs; a context that isn't running (no audio device, a suspended tab) would freeze
      // the room, so then the frame clock moves it on and the sound is re-anchored to wherever it got to
      const heardAt = snd && snd.ctx.state === "running" ? (snd.ctx.currentTime - snd.t0) * 1000 : -Infinity;
      if (heardAt > T) advance(heardAt);
      else { advance(T + dt * 1000); if (snd) snd.t0 = snd.ctx.currentTime - T / 1000; }
      ahead();
      if ((wobble += dt) > 0.25) { wobble = 0; show(); }
    },
    draw: (c) => draw(c.ctx, c.w, c.h),
  });
  legendItem(f, LAMP, "dot", "You: keys");
  legendItem(f, ELECTRON, "dot", "Sam: bass");
  legendItem(f, SPARK, "dot", "Ada: shaker");
  legendItem(f, HOLE, "dot", "Kit: lead");

  function draw(g: CanvasRenderingContext2D, w: number, h: number) {
    const narrow = w < 560;
    const map = narrow ? { x: 0, y: 0, w, h: h * 0.5 } : { x: 0, y: 0, w: w * 0.44, h };
    const lane = narrow ? { x: 8, y: h * 0.52, w: w - 16, h: h * 0.48 - 8 } : { x: w * 0.47, y: 12, w: w * 0.53 - 10, h: h - 24 };
    // the map: you in the middle of the left, each friend further away the longer the trip
    const hub = { x: map.x + map.w * 0.2, y: map.y + map.h / 2 };
    const spots = PLAYERS.map((p, i) => i === 0 ? hub : {
      x: hub.x + (map.w * 0.7 - 40) * (0.3 + 0.7 * Math.sqrt(p.lat / 74)),
      y: map.y + 24 + ((i - 1) / 2) * (map.h - 84),
    });
    const beatNow = beatAt(T - shift(), BPM);
    for (let i = 1; i < PLAYERS.length; i++) {
      const s = spots[i]!;
      g.globalAlpha = isIn(i) ? 0.7 : 0.2; g.strokeStyle = pal.line; g.lineWidth = 2; g.setLineDash([4, 5]);
      g.beginPath(); g.moveTo(hub.x, hub.y); g.lineTo(s.x, s.y); g.stroke(); g.setLineDash([]);
    }
    g.globalAlpha = 1;
    for (const fl of flights) {
      if (T < fl.from || T > fl.to) continue;
      const k = (T - fl.from) / Math.max(1, fl.to - fl.from), a = spots[fl.who]!, [p0, p1] = fl.up ? [a, hub] : [hub, a];
      g.fillStyle = fl.up ? PLAYERS[fl.who]!.color : pal.text;
      g.beginPath(); g.arc(p0.x + (p1.x - p0.x) * k, p0.y + (p1.y - p0.y) * k, 3.5, 0, 6.283); g.fill();
    }
    PLAYERS.forEach((p, i) => {
      const s = spots[i]!, on = isIn(i);
      // a light on each player's own count: with one clock they flash together, without it each on their own
      const own = beatAt(T + errOf(i), BPM), lit = own >= Math.min(countFrom, playFrom) && (own % 1) < 0.18 ? 1 : 0;
      g.globalAlpha = on ? 1 : 0.3;
      g.fillStyle = lit ? p.color : pal.panel; g.strokeStyle = p.color; g.lineWidth = 2.5;
      g.beginPath(); g.arc(s.x, s.y, i === 0 ? 15 : 12, 0, 6.283); g.fill(); g.stroke();
      const right = i > 0 && s.x > map.x + map.w - 90;
      say(g, p.name, s.x + (right ? -18 : 0), s.y + (i === 0 ? 26 : 22), { px: 12, color: pal.text, align: right ? "right" : "center" });
      const line = i === 0 ? "leads the clock" : !on ? "invited" : `${Math.round(Math.abs(errOf(i)))} ms off`;
      say(g, line, s.x + (right ? -18 : 0), s.y + (i === 0 ? 40 : 36), { px: 11, color: pal.soft, align: right ? "right" : "center" });
      g.globalAlpha = 1;
    });
    // the lanes: the last bar as you hear it, a row per player, on your beat
    const rowH = lane.h / PLAYERS.length, xOf = (beat: number) => lane.x + 40 + (beat / BAR) * (lane.w - 44);
    for (let k = 0; k <= BAR * 2; k++) {
      g.strokeStyle = pal.line; g.globalAlpha = k % 2 ? 0.25 : k % (BAR * 2) === 0 ? 1 : 0.6; g.lineWidth = k % 2 ? 1 : 1.5;
      g.beginPath(); g.moveTo(xOf(k / 2), lane.y); g.lineTo(xOf(k / 2), lane.y + lane.h); g.stroke();
    }
    g.globalAlpha = 1;
    const barNow = Math.floor(beatNow / BAR) * BAR;
    PLAYERS.forEach((p, i) => {
      const y = lane.y + rowH * (i + 0.5);
      say(g, p.name, lane.x, y, { px: 12, color: isIn(i) ? pal.text : pal.soft, align: "left" });
    });
    for (const hit of hits) {
      const at = heard(hit);
      if (at > T) continue;
      const bt = beatAt(at - shift(), BPM) - barNow, age = beatNow - (bt + barNow);
      if (bt < 0 || age > BAR) continue;
      const y = lane.y + rowH * (hit.who + 0.5);
      g.globalAlpha = Math.max(0.25, 1 - age / BAR);
      g.fillStyle = PLAYERS[hit.who]!.color;
      g.beginPath();
      if (hit.m < 0) g.roundRect(xOf(bt) - 2, y - rowH * 0.3, 4, rowH * 0.6, 2); else g.arc(xOf(bt), y, 5, 0, 6.283);
      g.fill();
    }
    g.globalAlpha = 1;
    g.strokeStyle = pal.text; g.lineWidth = 2;
    g.beginPath(); g.moveTo(xOf(beatNow - barNow), lane.y); g.lineTo(xOf(beatNow - barNow), lane.y + lane.h); g.stroke();
  }

  // the sound: the count-in's clicks and the band, each hit when you hear it, scheduled a little ahead
  let live: { ctx: AudioContext; out: AudioNode; timer: number; horizon: number; noise: AudioBuffer } | null = null;
  const voice = (who: number, m: number, at: number) => {
    if (!live) return;
    const { ctx, out } = live, g = ctx.createGain();
    g.connect(out);
    if (m < 0) {
      const o = ctx.createOscillator(); o.frequency.value = m === -1 ? 1760 : 1320;
      g.gain.setValueAtTime(0.3, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.05);
      o.connect(g); o.start(at); o.stop(at + 0.06); o.onended = () => g.disconnect();
      return;
    }
    const kind = PLAYERS[who]!.voice;
    if (kind === "shaker") {
      const s = ctx.createBufferSource(), hp = ctx.createBiquadFilter();
      s.buffer = live.noise; hp.type = "highpass"; hp.frequency.value = 6000;
      g.gain.setValueAtTime(0.25, at); g.gain.exponentialRampToValueAtTime(0.001, at + 0.07);
      s.connect(hp).connect(g); s.start(at); s.stop(at + 0.08); s.onended = () => g.disconnect();
      return;
    }
    const o = ctx.createOscillator(), len = kind === "keys" ? 0.5 : kind === "bass" ? 0.5 : 0.4, loud = kind === "keys" ? 0.09 : 0.22;
    if (kind === "lead") o.setPeriodicWave(toneWave(ctx, GUITAR)); else o.type = kind === "bass" ? "triangle" : "sine";
    o.frequency.value = 440 * 2 ** ((m - 69) / 12);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + 0.008); g.gain.setTargetAtTime(0, at + 0.02, len / 3);
    o.connect(g); o.start(at); o.stop(at + len * 2); o.onended = () => g.disconnect();
  };
  const ahead = () => {
    if (!live || !snd) return;
    const now = live.ctx.currentTime, until = now + 0.25, from = Math.max(live.horizon, now);
    for (const h of hits) {
      const at = snd.t0 + heard(h) / 1000;
      if (at >= from && at < until) voice(h.who, h.m, at);
    }
    live.horizon = until;
  };
  toySound(f, "Hear the room", (ctx, out) => {
    const noise = ctx.createBuffer(1, Math.round(ctx.sampleRate * 0.1), ctx.sampleRate), d = noise.getChannelData(0), r = seeded(42);
    for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
    snd = { ctx, t0: ctx.currentTime - T / 1000 };
    live = { ctx, out, noise, timer: window.setInterval(ahead, 40), horizon: ctx.currentTime };
    if (step === "invite" || step === "join") setStep("count");
    run(true);
    ahead();
    return () => {
      if (live) clearInterval(live.timer);
      live = null; snd = null;
      run(false);
    };
  });

  const stepRow = choice(f, "Step", STEPS, step, (s) => { setStep(s); settle(); });
  const listenRow = choice(f, "Hear the others", LISTENS.map((id) => ({ id, words: LISTEN_WORDS[id] })), listen, (id) => { listen = id; show(); settle(); });
  choice(f, "Shared clock", [{ id: "on", words: "On" }, { id: "off", words: "Off" }] as const, shared ? "on" : "off", (id) => { shared = id === "on"; show(); settle(); });

  function show() {
    for (const b of stepRow.querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.textContent === STEPS.find((s) => s.id === step)!.words));
    for (const b of listenRow.querySelectorAll("button")) b.disabled = !shared;
    const inRoom = friends.filter((fr) => isIn(fr.i)).length;
    const left = Math.max(0, ROOM.hours * 3600000 - T), mm = Math.floor(left / 60000), ss = Math.floor((left % 60000) / 1000);
    const others = friends.slice(1);
    const clocks = !others.some((fr) => isIn(fr.i)) ? "nobody else in yet"
      : others.map((fr) => `${fr.p.name} ${isIn(fr.i) ? `${fmt(Math.abs(errOf(fr.i)))} off` : "on the way"}`).join(", ");
    const late = (i: number) => {
      const mine = hits.filter((h) => h.who === i && h.m >= 0 && heard(h) <= T).slice(-8);
      if (!mine.length) return null;
      const aim = (h: Hit) => playAt(h.b, shared ? listen : "now", LOOP) ?? h.b;
      return mine.reduce((s, h) => s + Math.abs(heard(h) - shift() - aim(h) * SPB), 0) / mine.length;
    };
    const lates = others.flatMap((fr) => { const v = late(fr.i); return v === null ? [] : [[fr.p.name, v] as const]; });
    const offBeat = !lates.length ? "nobody playing yet" : lates.map(([n, v]) => `${n} ${fmt(v)}`).join(", ");
    const how = !shared ? "as it comes, each from their own beat 1"
      : listen === "loop" ? `on the beat, ${(LOOP * SPB / 1000).toFixed(1)} s behind (one loop)`
      : listen === "desk" ? `on the beat, the whole band ${DESK_MS} ms behind`
      : "as it comes: the further away, the later";
    setReadout(f, [
      ["Room ", `${ROOM_NAME}, ${inRoom} of ${ROOM.people} seats, ${mm}:${String(ss).padStart(2, "0")} left`],
      ["Invite ", `${link.pathname.slice(1)}?room=${room}`],
      ["Clocks ", clocks],
      ["You hear them ", how],
      ["Off the beat ", offBeat],
    ]);
    const settled = others.every((fr) => isIn(fr.i) && fr.clock.source === "leader" && Math.abs(errOf(fr.i)) < 25);
    f.host.dataset.state = `${step} ${listen} ${shared ? "on" : "off"} ${inRoom}`;
    f.host.dataset.clock = shared && settled ? "settled" : inRoom > 1 ? "settling" : "alone";
    redraw();
  }
  const fmt = (ms: number) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);
  /** A still picture (Reduce Motion) has no frames to move on: a change is drawn a few seconds on, the clocks settled and
   *  the band heard the way you picked. With the sound on, the room runs in its own time. */
  function settle() {
    if (!still || snd) return;
    for (const end = T + 8000; T < end;) advance(T + 50);
    show();
  }
  setStep(step);
  settle();
  return f.dispose;
};
