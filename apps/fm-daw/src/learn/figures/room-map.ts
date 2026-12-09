// Figure `room-map` (the Tour's "One account, every room.", #7509): every place in Qollab Studio you can walk into, as
// doors under the front door's three lanes (SECTORS, in their TONES). Each door is a real one: the apps are PATHS (their
// name, what you do there, their first step and their address), each with the rune its button has in the Green Room
// (runes.ts); under Learn, every How it works path that has lessons (HOW_IT_WORKS), opening on its first lesson. A door
// that asks you to sign in (a PATHS `signIn`: the rooms you share) shows a lock; Show signed in turns them as one
// eqosys sign-in would, every lock at once. Tap a door to read it and open it. Play the map walks every door in order,
// each with a note (a guitar-like tone from toy-kit, low for Learn, up through Studio to Event); while it plays, a tapped
// door rings too. Nothing sounds before that tap.
// Presets: data-lane="all|learn|studio|event|locked" (which doors stand out; default all), data-signed="1" (start
// signed in). The host's data-signed and data-picked say the state.
import { HOW_IT_WORKS, PATHS, pathLessons, SECTORS, TONES, type SectorId } from "../../paths.ts";
import { RUNES } from "../../runes.ts";
import type { MountFigure } from "./index.ts";
import { choice, dataPick, figureFrame, legendItem, note, setReadout } from "./figure-ui.ts";
import { GUITAR, toneWave, toySound } from "./toy-kit.ts";

/** One door on the map. */
export interface Door { id: string; lane: SectorId; name: string; does: string; first: string; href: string; lock: boolean; rune: string | null }

/** Every door, lane by lane: each app, and under Learn each How it works path at its first lesson. */
export function doors(): Door[] {
  const apps = PATHS.map((p): Door => ({ id: p.id, lane: p.sector, name: p.name, does: p.does, first: p.first, href: p.href, lock: p.signIn, rune: RUNES[p.id].d }));
  const paths = HOW_IT_WORKS.flatMap((p): Door[] => {
    const first = pathLessons(p)[0];
    return first ? [{ id: `path-${p.id}`, lane: "learn", name: p.name, does: p.why, first: `Lesson 1: ${first.name}`, href: first.href, lock: false, rune: null }] : [];
  });
  return SECTORS.flatMap((s) => [...apps, ...paths].filter((d) => d.lane === s.id));
}

const LANES = ["all", "learn", "studio", "event", "locked"] as const;
type Lane = (typeof LANES)[number];
// A minor pentatonic up from A3, one step a door: Learn low, Event high
const STEPS = [0, 3, 5, 7, 10];
const pitch = (i: number) => 220 * 2 ** ((12 * Math.floor(i / STEPS.length) + STEPS[i % STEPS.length]!) / 12);
const GAP = 0.36;

// lucide (ISC): lock, lock-open, book-open
const icon = (body: string) => `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const LOCK = icon('<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>');
const OPEN = icon('<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>');
const BOOK = '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>';

const CSS = `
.rm-pass { margin: 0; display: flex; align-items: flex-start; gap: 8px; font-size: 13px; color: var(--qs-soft, #99a2a7); }
.rm-pass svg { flex: none; margin-top: 2px; }
.rm-pass b { color: var(--qs-text, #eef1f2); }
.rm-lanes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr)); gap: 10px; }
.rm-lane { border: 1px solid var(--qs-line, #2a2f33); border-radius: 12px; padding: 10px; display: flex; flex-wrap: wrap; gap: 6px; align-content: flex-start; background: var(--qs-bg, #111315); transition: opacity .2s; }
.rm-lane h4 { flex: 1 0 100%; margin: 0 0 2px; font: 700 13px var(--q-thin, system-ui, sans-serif); letter-spacing: .08em; text-transform: uppercase; color: var(--tone); }
.rm .rm-door { position: relative; justify-content: flex-start; border-radius: 10px; padding: 6px 10px; text-align: left; font-weight: 600; transition: opacity .2s, border-color .2s; }
.rm .rm-door svg.rune { width: 18px; height: 18px; flex: none; fill: none; stroke: var(--tone); stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
.rm .rm-door .rm-lock { margin-left: 2px; display: inline-flex; color: var(--qs-soft, #99a2a7); }
.rm .rm-door[data-lock=shut] .rm-lock { color: var(--qs-main, #b5774a); }
.rm .rm-door[aria-pressed=true] { background: var(--qs-panel, #191c1f); color: var(--qs-text, #eef1f2); border-color: var(--tone); }
.rm .rm-door.rm-ring { animation: rm-ring .5s ease-out; }
.rm .rm-door.rm-ring::after { content: ""; position: absolute; inset: -4px; border-radius: 14px; border: 2px solid var(--tone); opacity: 0; animation: rm-halo .5s ease-out; pointer-events: none; }
@keyframes rm-ring { 30% { border-color: var(--tone); } }
@keyframes rm-halo { 0% { opacity: .9; } 100% { opacity: 0; } }
.rm-dim { opacity: .38; }
.rm-card { border: 1px solid var(--qs-line, #2a2f33); border-radius: 12px; padding: 10px 12px; display: grid; gap: 4px; background: var(--qs-bg, #111315); }
.rm-card h5 { margin: 0; font: 700 15px var(--q-thin, system-ui, sans-serif); }
.rm-card p { margin: 0; font-size: 13px; }
.rm-card .rm-soft { color: var(--qs-soft, #99a2a7); }
.rm-card a { justify-self: start; color: var(--qs-main, #b5774a); font-weight: 700; }
@media (prefers-reduced-motion: reduce) { .rm .rm-door.rm-ring, .rm .rm-door.rm-ring::after { animation: none; } }
`;

export const mount: MountFigure = (el, { still }) => {
  const all = doors();
  const lane: Lane = dataPick(el, "lane", LANES) ?? "all";
  let signed = el.dataset.signed === "1", picked: Door | null = null;
  const f = figureFrame(el, "Every place in Qollab Studio you can walk into, under Learn, Studio and Event, and which ones one sign-in opens");
  f.root.classList.add("rm");
  const style = document.createElement("style");
  style.textContent = CSS;
  f.root.prepend(style);

  const pass = document.createElement("p");
  pass.className = "rm-pass";
  const lanes = document.createElement("div");
  lanes.className = "rm-lanes";
  const card = document.createElement("div");
  card.className = "rm-card";
  card.setAttribute("aria-live", "polite");
  f.pic.append(pass, lanes, card);

  const buttons = new Map<string, HTMLButtonElement>();
  for (const s of SECTORS) {
    const box = document.createElement("section");
    box.className = "rm-lane";
    box.style.setProperty("--tone", TONES[s.id]);
    const h = document.createElement("h4");
    h.textContent = s.word;
    box.append(h);
    for (const d of all.filter((x) => x.lane === s.id)) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "rm-door";
      b.dataset.door = d.id;
      b.innerHTML = d.rune
        ? `<svg class="rune" viewBox="0 0 24 24" aria-hidden="true"><path d="${d.rune}"/></svg>`
        : `<svg class="rune" viewBox="0 0 24 24" aria-hidden="true">${BOOK}</svg>`;
      b.append(d.name);
      if (d.lock) { const l = document.createElement("span"); l.className = "rm-lock"; b.append(l); }
      b.addEventListener("click", () => { pick(d); ring(d); });
      buttons.set(d.id, b);
      box.append(b);
    }
    if (lane !== "all" && lane !== "locked" && lane !== s.id) box.classList.add("rm-dim");
    lanes.append(box);
  }
  legendItem(f, TONES.learn, "box", "Learn");
  legendItem(f, TONES.studio, "box", "Studio");
  legendItem(f, TONES.event, "box", "Event");

  const locked = all.filter((d) => d.lock);
  const show = () => {
    pass.innerHTML = signed
      ? `${OPEN}<span><b>Signed in with eqosys.</b> One account: every door is open, and each room knows your name and your character.</span>`
      : `${LOCK}<span><b>Signed out.</b> ${all.length - locked.length} of ${all.length} doors open as you are. The ${locked.length} rooms you share ask for one sign-in.</span>`;
    for (const d of all) {
      const b = buttons.get(d.id)!;
      b.setAttribute("aria-pressed", String(picked?.id === d.id));
      if (lane === "locked") b.classList.toggle("rm-dim", !d.lock);
      if (d.lock) {
        b.dataset.lock = signed ? "open" : "shut";
        b.querySelector(".rm-lock")!.innerHTML = signed ? OPEN : LOCK;
        b.setAttribute("aria-label", `${d.name}, ${signed ? "open" : "needs sign-in"}`);
      }
    }
    if (picked) {
      const d = picked, shut = d.lock && !signed;
      card.innerHTML = "";
      const h = document.createElement("h5"), does = document.createElement("p"), first = document.createElement("p"), a = document.createElement("a");
      h.textContent = d.name;
      does.textContent = d.does;
      first.className = "rm-soft";
      first.textContent = shut ? "A room you share: sign in with eqosys first, then you walk straight in." : `You land on: ${d.first}.`;
      a.href = d.href;
      a.textContent = shut ? "Sign in and open it" : "Open it";
      card.append(h, does, first, a);
    } else {
      card.innerHTML = `<p class="rm-soft">Tap any door to see what's behind it.</p>`;
    }
    setReadout(f, [["Doors", String(all.length)], ["Open now", String(signed ? all.length : all.length - locked.length)], ["Sign-ins", "1"]]);
    el.dataset.signed = signed ? "1" : "0";
    el.dataset.picked = picked?.id ?? "";
  };
  const pick = (d: Door) => { picked = d; show(); };

  // the map's sound: one note a door; a tap rings the tapped door while it plays
  let out: AudioNode | null = null;
  const chime = (ctx: AudioContext, i: number, at: number) => {
    if (!out) return;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.setPeriodicWave(toneWave(ctx, GUITAR));
    o.frequency.value = pitch(i);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.5, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, at + 1.1);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + 1.2);
  };
  const flash = (d: Door) => {
    const b = buttons.get(d.id);
    if (!b || still) return;
    b.classList.remove("rm-ring");
    void b.offsetWidth;
    b.classList.add("rm-ring");
  };
  const sound = toySound(f, "Play the map", (ctx, o) => {
    out = o;
    let i = 0;
    let next = ctx.currentTime + 0.05;
    const walk = setInterval(() => {
      while (next < ctx.currentTime + 0.2) {
        const d = all[i % all.length]!, at = next, k = i % all.length;
        chime(ctx, k, at);
        setTimeout(() => flash(d), Math.max(0, (at - ctx.currentTime) * 1000));
        i++;
        next += i % all.length === 0 ? GAP * 3 : GAP;
      }
    }, 50);
    return () => { clearInterval(walk); out = null; };
  });
  const ring = (d: Door) => {
    flash(d);
    const ctx = sound.live();
    if (ctx) chime(ctx, all.indexOf(d), ctx.currentTime + 0.01);
  };

  choice(f, "Account", [{ id: "out", words: "Signed out" }, { id: "in", words: "Show signed in" }], signed ? "in" : "out", (id) => {
    signed = id === "in";

    show();
    if (signed) for (const d of locked) flash(d);
  });
  note(f, "Show signed in shows what one sign-in opens; it doesn't sign you in. The links do open the real rooms.");
  show();
  return f.dispose;
}
