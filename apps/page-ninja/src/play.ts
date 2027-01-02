// The game on top of a page: it runs inside that page, so the page itself is the level. Every screenful is one level;
// the door scrolls down to the next. Bundled into one script (src/serve.ts), for a fetched copy or as a bookmark.
import { check, obj, oneOf } from "@rustybuns/util/guard";
import { build, DOOR_R, DRONE_R, droneAt, GOLD_R, MINE_R, SWITCH_R, touches, type Level } from "./level.ts";
import { draw, limp, pose } from "./ninja.ts";
import { readPage, type Thing } from "./read-page.ts";
import { at, body, guesses, LEFT, RIGHT, step, UP, type Body, type Point, type World } from "./sim.ts";

const Order = obj({ pageNinja: oneOf(["retry", "way", "skip", "quit"]) });
const TIME = 75, GOLD_TIME = 1.5, BLUE = "#3b82f6";
const KEYS: Record<string, number> = { ArrowLeft: LEFT, KeyA: LEFT, ArrowRight: RIGHT, KeyD: RIGHT, ArrowUp: UP, KeyW: UP, Space: UP, KeyZ: UP };

declare global { interface Window { pageNinja?: { state(): unknown; stop(): void; order(o: string): void } } }

interface Bit { x: number; y: number; vx: number; vy: number; turn: number; spin: number; text: string; color: string; life: number }

function start() {
  const host = document.createElement("div"), root = host.attachShadow({ mode: "closed" }), canvas = document.createElement("canvas"), g = canvas.getContext("2d")!;
  // Set by script, not in a style attribute or tag, so a strict page's own rules don't refuse it.
  Object.assign(host.style, { all: "initial", position: "fixed", inset: "0", zIndex: "2147483647", cursor: "crosshair", touchAction: "none" });
  Object.assign(canvas.style, { width: "100%", height: "100%", display: "block" });
  root.append(canvas);
  document.documentElement.append(host);
  const lit = new Highlight(), sheet = new CSSStyleSheet(), stop = new AbortController(), { signal } = stop;
  CSS.highlights.set("page-ninja", lit);
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

  let w = 0, h = 0, things: Thing[] = [], level: Level | null = null, me: Body = body(0, 0), faces: HTMLImageElement[] = [];
  let screen = 0, tick = 0, keys = 0, cursor: Point = { x: 0, y: 0 }, hook: { thing: Thing; to: Point } | null = null, asked = false;
  let phase: "reading" | "play" | "dead" | "done" = "reading", began = false, open = false, clock = TIME, gold = new Set<number>(), total = 0, falls = 0, why = "";
  let face = 1, stride = 0, doll: ((w: World) => Point[]) | null = null, auto = -1, bits: Bit[] = [], tail: Point[] = [];
  let ink = "#111", paper = "#fff", accent = "#e5484d", frame = 0, last = 0, owed = 0, hinted = false;

  /** Ink that shows on this page: dark on a light page, light on a dark one. */
  const colors = () => {
    let el: Element | null = document.elementFromPoint(w / 2, h / 2), bg = "";
    for (; el && !bg; el = el.parentElement) { const c = getComputedStyle(el).backgroundColor; if (!/, 0\)$|transparent/.test(c)) bg = c; }
    const dot = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
    dot.fillStyle = "#fff"; dot.fillRect(0, 0, 1, 1);
    dot.fillStyle = bg || (matchMedia("(prefers-color-scheme: dark)").matches && getComputedStyle(document.documentElement).colorScheme.includes("dark") ? "#111" : "#fff");
    dot.fillRect(0, 0, 1, 1);
    const [r = 255, gr = 255, b = 255] = dot.getImageData(0, 0, 1, 1).data, dark = r * 0.3 + gr * 0.59 + b * 0.11 < 128;
    paper = `rgb(${r} ${gr} ${b})`; ink = dark ? "#f4f4f5" : "#18181b"; accent = dark ? "#ff6369" : "#dc2626";
    sheet.replaceSync(`::highlight(page-ninja) { background-color: ${dark ? "#facc1540" : "#facc1566"}; }`);
  };

  const read = () => {
    w = innerWidth; h = innerHeight;
    const dpr = devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    host.style.display = "none";
    things = readPage(w, h);
    colors();
    host.style.display = "block";
    faces = things.flatMap((t) => (t.img && t.img.complete && t.img.naturalWidth && t.w < 120 && t.h < 120 ? [t.img] : []));
    let seed = screen + 1;
    for (const c of location.href) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619) >>> 0;
    level = build(things, w, h, seed, screen);
    return level !== null;
  };
  const again = () => {
    if (!level) return;
    me = body(level.start.x, level.start.y);
    gold = new Set(level.gold.keys());
    tick = 0; clock = TIME; open = began = false; hook = null; doll = null; auto = -1; bits = []; tail = []; face = 1; phase = "play"; why = "";
    lit.clear();
    tell();
  };
  const settle = () => new Promise<void>((ok) => setTimeout(() => requestAnimationFrame(() => ok()), 250));
  /** Down the page to the next screenful with enough on it, or the end. */
  const next = async () => {
    phase = "reading";
    lit.clear();
    for (;;) {
      const from = scrollY;
      scrollTo({ top: from + innerHeight * 0.92, behavior: "instant" });
      if (scrollY - from < 60) { phase = "done"; tell(); return; }
      await settle();
      if (signal.aborted) return;
      screen++;
      if (read()) return again();
    }
  };
  const die = (how: string) => {
    if (phase !== "play") return;
    const words = things[lastOn]?.words?.toString().replace(/\s+/g, "") || "ouch";
    doll = limp(pose(me, face, stride, null), me.vx, me.vy);
    for (let i = 0; i < 16; i++) bits.push({ x: me.x, y: me.y, vx: me.vx * 0.5 + Math.random() * 5 - 2.5, vy: -Math.random() * 4.5, turn: 0, spin: Math.random() * 0.4 - 0.2, text: words[i % words.length]!, color: i % 3 ? ink : accent, life: 150 });
    phase = "dead"; why = how; hook = null; falls++;
    tell();
  };
  let lastOn = -1;

  const inReach = () => guesses(things.filter((t) => t.hook), me, cursor);
  const shoot = () => { const best = inReach()[0]; if (best && phase === "play") hook = { thing: best.box, to: best.to }; };

  const play = () => {
    if (!level) return;
    let press = keys;
    if (auto >= 0) { press = level.way[auto++] ?? 0; if (auto > level.way.length) auto = -1; hook = null; began = true; }
    if (press || hook) began = true;
    step(level.world, me, press, hook?.to);
    // The drones start with him, so a level is the same every time.
    if (began) { tick++; clock -= 1 / 60; }
    if (me.vx > 0.3) face = 1; else if (me.vx < -0.3) face = -1;
    stride += Math.abs(me.vx);
    if (me.ground || me.wall) {
      const on = at(level.world, level.world.hull, me.ground ? me.x : me.x + me.wall, me.ground ? me.y + 1 : me.y) - 1, t = things[on];
      if (t) { lastOn = on; if (t.words) lit.add(t.words); }
    }
    for (const i of gold) if (touches(me, level.gold[i]!, GOLD_R)) { gold.delete(i); clock += GOLD_TIME; }
    if (!open && touches(me, level.switch, SWITCH_R)) { open = true; tell(); }
    if (me.dead) return die("Too far to fall");
    if (level.mines.some((m) => touches(me, m, MINE_R))) return die("Mine");
    if (level.drones.some((d) => touches(me, droneAt(d, tick), DRONE_R))) return die("Caught");
    if (clock <= 0) return die("Out of time");
    if (open && touches(me, level.door, DOOR_R)) { total += level.gold.length - gold.size; hinted = true; void next(); }
  };

  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    owed = Math.min(owed + (now - last) * 0.06, 5);
    last = now;
    for (; owed >= 1; owed--) {
      if (phase === "play") play();
      for (const b of bits) { b.x += b.vx; b.y += b.vy += 0.12; b.turn += b.spin; b.life--; }
      bits = bits.filter((b) => b.life > 0);
      if (doll && level) limbs = doll(level.world);
    }
    paint();
  };
  let limbs: Point[] = [];

  const pill = (text: string, y: number, big = false) => {
    g.font = `${big ? 600 : 500} ${big ? 20 : 13}px ui-monospace, Menlo, monospace`;
    const wide = g.measureText(text).width + 28, tall = big ? 42 : 28;
    g.fillStyle = ink; g.beginPath(); g.roundRect((w - wide) / 2, y - tall / 2, wide, tall, 8); g.fill();
    g.fillStyle = paper; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, w / 2, y + 1);
  };
  const ring = (p: Point, r: number, color: string) => { g.fillStyle = color; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill(); };

  const ropes = () => {
    if (phase !== "play" || auto >= 0) return;
    const list = hook ? [{ box: hook.thing, to: hook.to }] : asked ? inReach() : [];
    const hand = { x: me.x, y: me.y - 7 };
    list.toReversed().forEach(({ box, to }, i) => {
      const best = i === list.length - 1;
      for (const halo of [true, false]) {
        g.strokeStyle = halo ? paper : best ? BLUE : ink;
        g.lineWidth = (best ? (hook ? 3 : 2.5) : 1.2) + (halo ? 3 : 0);
        g.globalAlpha = best ? 1 : 0.55;
        g.beginPath(); g.moveTo(hand.x, hand.y);
        // The guess is pulled straight; the others hang off it in curves.
        if (best) g.lineTo(to.x, to.y); else g.quadraticCurveTo((hand.x + to.x) / 2, Math.min(hand.y, to.y) - 18, to.x, to.y);
        g.stroke();
      }
      ring(to, best ? 4.5 : 3, best ? BLUE : ink);
      if (best) {
        g.globalAlpha = 0.35; g.strokeStyle = BLUE; g.lineWidth = 6; g.beginPath(); g.roundRect(box.x - 5, box.y - 5, box.w + 10, box.h + 10, 8); g.stroke();
        g.globalAlpha = 1; g.lineWidth = 2; g.stroke();
      }
      g.globalAlpha = 1;
    });
  };

  const paint = () => {
    g.clearRect(0, 0, w, h);
    if (phase === "reading") return pill("Reading the page", h / 2);
    if (level && phase !== "done") {
      const { door, switch: sw } = level;
      // The door, and the switch that opens it.
      g.lineWidth = 2; g.strokeStyle = ink; g.fillStyle = open ? "#22c55e" : paper;
      g.beginPath(); g.rect(door.x - 10, door.y - 15, 20, 24); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(door.x, door.y - 15); g.lineTo(door.x, door.y + 9); g.stroke();
      if (!open) { g.fillStyle = ink; g.fillRect(door.x - 4, door.y - 5, 8, 7); }
      g.fillStyle = open ? "#22c55e" : BLUE;
      g.beginPath(); g.roundRect(sw.x - 8, sw.y - 2, 16, 11, 2); g.fill(); g.strokeStyle = ink; g.lineWidth = 1.5; g.stroke();
      if (!open) { g.globalAlpha = 0.5; g.strokeStyle = BLUE; g.beginPath(); g.arc(sw.x, sw.y + 3, 14 + Math.sin(performance.now() / 250) * 3, 0, 7); g.stroke(); g.globalAlpha = 1; }
      for (const i of gold) { const p = level.gold[i]!; g.fillStyle = "#facc15"; g.strokeStyle = "#854d0e"; g.lineWidth = 1.2; g.beginPath(); g.rect(p.x - 4, p.y - 4, 8, 8); g.fill(); g.stroke(); }
      for (const m of level.mines) {
        g.strokeStyle = accent; g.lineWidth = 1.6; g.beginPath();
        for (let a = 0; a < 4; a++) { const c = Math.cos(a * Math.PI / 4) * 7, s = Math.sin(a * Math.PI / 4) * 7; g.moveTo(m.x - c, m.y - s); g.lineTo(m.x + c, m.y + s); }
        g.stroke(); ring(m, 3.8, accent);
      }
      // A drone wears one of the page's own small pictures.
      level.drones.forEach((d, i) => {
        const p = droneAt(d, tick), img = faces[i % (faces.length || 1)];
        ring(p, DRONE_R + 2, accent); ring(p, DRONE_R, paper);
        if (img) { g.save(); g.beginPath(); g.arc(p.x, p.y, DRONE_R, 0, 7); g.clip(); g.drawImage(img, p.x - DRONE_R, p.y - DRONE_R, DRONE_R * 2, DRONE_R * 2); g.restore(); }
        else ring({ x: p.x + Math.sign(me.x - p.x) * 3, y: p.y }, 3.2, ink);
      });
      ropes();
      const j = doll ? limbs : pose(me, face, stride, hook?.to ?? null), head = j[0];
      if (head) {
        // His headband's tail follows his head.
        tail = [{ ...head }, ...tail].slice(0, 9);
        g.strokeStyle = accent; g.lineWidth = 2; g.lineCap = "round"; g.beginPath(); g.moveTo(head.x, head.y);
        tail.forEach((t, i) => g.lineTo(t.x - face * i * 0.9, t.y + Math.sin(performance.now() / 90 + i) * i * 0.12));
        g.stroke();
        draw(g, j, ink, paper);
        g.strokeStyle = accent; g.lineWidth = 1.8; g.beginPath(); g.moveTo(head.x - 2.8, head.y - 0.6); g.lineTo(head.x + 2.8, head.y - 0.6); g.stroke();
      }
      g.textAlign = "center"; g.textBaseline = "middle"; g.font = "700 13px ui-monospace, Menlo, monospace";
      for (const b of bits) { g.save(); g.globalAlpha = Math.min(1, b.life / 40); g.translate(b.x, b.y); g.rotate(b.turn); g.fillStyle = b.color; g.fillText(b.text, 0, 0); g.restore(); }
      g.fillStyle = clock < 15 ? accent : "#facc15"; g.fillRect(0, 0, w * Math.max(0, Math.min(1, clock / TIME)), 4);
    }
    if (phase === "dead") pill(`${why}. Space to go again`, h / 2, true);
    else if (phase === "done") pill(screen || total ? `End of the page. ${total} gold, ${falls} ${falls === 1 ? "fall" : "falls"}` : "Not enough on this page to stand on", h / 2, true);
    else if (!began && !hinted) pill("A D run   Space jump   Hold click to swing   Blue switch opens the door", h - 30);
  };

  const state = () => ({
    phase, level: screen + 1, open, clock: Math.round(clock), gold: gold.size, total, falls, why, things: things.length, hooked: hook !== null, showing: auto >= 0,
    me: { x: Math.round(me.x), y: Math.round(me.y) }, url: location.href, reach: phase === "play" ? inReach().map((r) => ({ x: Math.round(r.to.x), y: Math.round(r.to.y) })) : [],
  });
  const tell = () => { if (parent !== window) parent.postMessage({ pageNinja: { phase, level: screen + 1, total, falls } }, "*"); };
  const quit = () => {
    stop.abort();
    cancelAnimationFrame(frame);
    host.remove();
    CSS.highlights.delete("page-ninja");
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet);
    delete window.pageNinja;
  };
  const order = (o: string) => {
    if (o === "quit") return quit();
    if (phase === "reading" || phase === "done") return;
    if (o === "retry") again();
    if (o === "way") { again(); auto = 0; }
    if (o === "skip") void next();
  };

  const listen = <K extends keyof WindowEventMap>(type: K, fn: (e: WindowEventMap[K]) => void) => addEventListener(type, fn, { capture: true, passive: false, signal });
  const mine = (e: Event) => { e.preventDefault(); e.stopImmediatePropagation(); };
  listen("keydown", (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = KEYS[e.code];
    mine(e);
    if (e.code === "Escape") return quit();
    if (e.repeat) return;
    if (phase === "dead" && (k === UP || e.code === "Enter")) return again();
    if (k) { keys |= k; if (auto >= 0) auto = -1; }
    else if (e.code === "KeyR") order("retry");
    else if (e.code === "KeyH") order("way");
    else if (e.code === "KeyN") order("skip");
    else if (e.code === "KeyE") shoot();
  });
  listen("keyup", (e) => { const k = KEYS[e.code]; if (k) keys &= ~k; if (e.code === "KeyE") hook = null; if (!e.metaKey && !e.ctrlKey) mine(e); });
  listen("pointermove", (e) => { cursor = { x: e.clientX, y: e.clientY }; asked = true; });
  listen("pointerdown", (e) => { mine(e); cursor = { x: e.clientX, y: e.clientY }; asked = true; if (phase === "dead") again(); else { auto = -1; shoot(); } });
  for (const t of ["pointerup", "pointercancel"] as const) listen(t, () => { hook = null; });
  for (const t of ["click", "mousedown", "mouseup", "wheel", "touchmove", "contextmenu"] as const) listen(t, mine);
  listen("blur", () => { keys = 0; hook = null; });
  let resized = 0;
  listen("resize", () => { clearTimeout(resized); resized = window.setTimeout(() => { if (!signal.aborted && phase !== "reading") { if (read()) again(); else void next(); } }, 300); });
  listen("message", (e) => { const o = e.source === parent && parent !== window && check(Order, e.data); if (o) order(o.pageNinja); });

  window.pageNinja = { state, stop: quit, order };
  frame = requestAnimationFrame((t) => { last = t; loop(t); });
  void (async () => {
    // Pictures and fonts move words about, so wait for them, but not for ever.
    const loaded = document.readyState === "complete" ? null : new Promise((ok) => addEventListener("load", ok, { once: true }));
    await Promise.race([Promise.all([loaded, document.fonts.ready]), new Promise((ok) => setTimeout(ok, 5000))]);
    await settle();
    if (signal.aborted) return;
    if (read()) again(); else await next();
  })();
}

// The bookmark pressed twice stops the game.
if (window.pageNinja) window.pageNinja.stop(); else start();
