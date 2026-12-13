// A festival's stage crew and its crowd (#7573), over the studio builder (/rooms.html) and only there, only with
// ?festival in the link: festivals come after launch and stay off every public page (#6622). The crew takes three
// steps in the join's style (join-flow.ts): 1 "Your stage" (a name, and its look in the Stage Builder), 2 "Set times"
// (drag on the host's hours, snapped to 15 minutes, never outside them), 3 "Invite acts" (a link per set). The crowd's
// timetable has a column per live stage; star sets, and a clash mark shows where two of yours overlap. Every change is
// festival.ts's (askStage, setSlots, clashes, liveStages), so a refused one says why. The festival is kept in this
// browser, as builder.ts keeps the studio you built (YOURS). `window.qfest` is the harness: state(), view(v), load(festival).
// The host (#7577, `?festival=host`) takes four steps in the same style: 1 "The grounds" (the festival's name, and a
// build locked in under Old or the studio you built), 2 "Days and hours", 3 "The noise limit", 4 "Who adds stages"
// (approve, invite or open; under Invite, "Make an invite link" per crew, #7611: `?festival&invite=<code>` puts the
// opening browser's crew on `invited` and opens the crew steps); then "Stage asks" lists the crews asking, each with Approve or Turn away (hostSets, approve).
import { arr, check, int, obj } from "@rustybuns/util/guard";
import { MAX_STAGES } from "./builder.ts";
import { ADDS, approve, askStage, clashes, festival, FestivalG, hostSets, invite, liveStages, MAX_DAYS, MAX_INVITED, NOISE, openInvites, setSlots, takeInvite, STEP, type Adds, type Festival, type Result, type Slot, type Stage, type Star } from "./festival.ts";
import { BUILDS, readStore } from "./stage-build.ts";
import { myKey } from "../ui/me.ts";

/** Where this browser keeps the festival, and the sets you starred. */
export const FESTIVAL = "qollab-studio:festival";
export const STARS = "qollab-studio:festival-stars";
const StarsG = arr(obj({ index: int(0, MAX_STAGES - 1), start: int(0, 100_000) }), 200);
/** A set a click (no drag) on the timeline makes, minutes; and the timetable's height per minute, px. */
const SET = 60, PX = 1.1;

// lucide (ISC): ticket, clock, link, star, triangle-alert, plus, x, arrow-right, arrow-left, check, palette, map-pin,
// minus, volume-2
const ICON = {
  pin: '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  minus: '<path d="M5 12h14"/>',
  noise: '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>',
  stage: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  clash: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  next: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  look: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/>',
} as const;
const svg = (k: keyof typeof ICON, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

// the join's graphite and gold (join-flow.ts); berry red only on the one thing to press. Rings, never a one-sided border.
const CSS = `#qfest{--j-bg:#1e2124;--j-card:#26292c;--j-ink:#ece8e3;--j-mute:#a5a09a;--j-line:#33373b;--j-gold:var(--qs-main,#ffb000);--j-on:var(--qs-on-main,#111315);--j-gold-ink:color-mix(in srgb,var(--qs-main,#ffb000) 55%,#111315);--j-accent:var(--qs-accent,#d92d5a);--j-clash:#e07a6a;position:fixed;inset:0;z-index:90;display:grid;place-items:center;padding:16px;background:rgba(12,13,15,.72);backdrop-filter:blur(6px);overflow-y:auto;font:15px/1.45 system-ui,sans-serif;color:var(--j-ink)}
:root[data-theme="light"] #qfest{--j-bg:#fbfaf8;--j-card:#f1eee9;--j-ink:#1f2326;--j-mute:#5d646a;--j-line:#ddd6ce;--j-clash:#b3412f;background:rgba(40,36,32,.45)}
#qfest,#qfest *{box-sizing:border-box}
#qfest[hidden],#qfest-back[hidden]{display:none}
#qfest .box{width:min(720px,100%);min-width:0;background:var(--j-bg);border-radius:20px;padding:24px;box-shadow:0 0 0 1px var(--j-line),0 30px 60px -12px rgba(0,0,0,.6)}
#qfest .box.wide{width:min(1100px,100%)}
#qfest .dots{display:flex;gap:6px;margin-bottom:14px}#qfest .dots i{width:28px;height:4px;border-radius:2px;background:var(--j-line)}#qfest .dots i.on{background:var(--j-gold)}
#qfest h2{margin:0 0 4px;font:400 clamp(24px,4vw,32px)/1.1 var(--qs-head,system-ui),sans-serif}
#qfest .lead{margin:0 0 18px;color:var(--j-mute)}
#qfest .why{margin:12px 0 0;color:var(--j-clash);font-weight:600}
#qfest label.name{display:flex;flex-direction:column;gap:6px;color:var(--j-mute);font-size:13px}
#qfest input{min-height:44px;padding:8px 14px;border:0;border-radius:12px;background:var(--j-card);color:var(--j-ink);font:500 16px system-ui,sans-serif;box-shadow:inset 0 0 0 1px var(--j-line)}
#qfest input:focus{outline:none;box-shadow:inset 0 0 0 2px var(--j-gold)}
#qfest .chip{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:8px 16px;border:0;border-radius:999px;background:var(--j-card);color:var(--j-ink);font:500 15px system-ui,sans-serif;cursor:pointer;box-shadow:inset 0 0 0 1px var(--j-line)}
#qfest .chip:hover{box-shadow:inset 0 0 0 1px var(--j-gold)}
#qfest .row{display:flex;flex-wrap:wrap;align-items:center;gap:10px;margin-top:14px}
#qfest .places{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}
#qfest .place{padding:4px 10px;border-radius:999px;background:var(--j-card);color:var(--j-mute);font:600 12px system-ui,sans-serif;box-shadow:inset 0 0 0 1px var(--j-line)}
#qfest .place.mine{background:var(--j-gold-ink);color:#fff;box-shadow:none}
#qfest .day{margin-top:10px}#qfest .day b{display:block;margin-bottom:6px;font:600 13px system-ui,sans-serif;color:var(--j-mute)}
#qfest .track{position:relative;height:64px;border-radius:12px;background:var(--j-card);box-shadow:inset 0 0 0 1px var(--j-line);touch-action:none;cursor:crosshair;overflow:hidden}
#qfest .track .hr{position:absolute;top:0;bottom:0;width:1px;background:var(--j-line)}
#qfest .track .hr span{position:absolute;bottom:2px;left:3px;font:500 10px system-ui,sans-serif;color:var(--j-mute)}
#qfest .slot,#qfest .ghost-slot{position:absolute;top:6px;height:34px;border-radius:9px;pointer-events:none}
#qfest .slot{background:var(--j-gold);box-shadow:inset 0 0 0 1px var(--j-bg)}
#qfest .ghost-slot{box-shadow:inset 0 0 0 2px var(--j-gold);color:var(--j-ink);font:600 12px/34px system-ui,sans-serif;padding:0 8px;white-space:nowrap;overflow:hidden}
#qfest .list.sets{margin-top:10px}#qfest .list.sets .ghost{min-height:40px;padding:8px}
#qfest .list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
#qfest .list li{border:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 6px 6px 14px;border-radius:14px;background:var(--j-card);box-shadow:inset 0 0 0 1px var(--j-line)}
#qfest .foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:22px;flex-wrap:wrap}
#qfest .ghost{min-height:44px;padding:8px 14px;border:0;border-radius:999px;background:none;color:var(--j-mute);font:500 15px system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
#qfest .ghost:hover{color:var(--j-ink);background:var(--j-card)}
#qfest .next{min-height:44px;padding:8px 20px;border:0;border-radius:999px;background:var(--j-accent);color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:8px}
#qfest .next:disabled{background:var(--j-line);color:var(--j-mute);cursor:default}
#qfest .tt-scroll{overflow-x:auto;max-width:100%;border-radius:14px;box-shadow:inset 0 0 0 1px var(--j-line)}
#qfest .tt{display:grid;min-width:min-content}
#qfest .tt .head{position:sticky;top:0;padding:10px 8px;font:400 17px/1.15 var(--qs-head,system-ui),sans-serif;background:var(--j-bg);box-shadow:inset 0 -1px 0 var(--j-line);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#qfest .tt .times,#qfest .tt .col{position:relative}
#qfest .tt .col{box-shadow:inset 1px 0 0 var(--j-line)}
#qfest .tt .times span{position:absolute;right:6px;transform:translateY(-50%);font:500 11px system-ui,sans-serif;color:var(--j-mute)}
#qfest .tt .times span:first-child{transform:none}
#qfest .set{position:absolute;left:4px;right:4px;display:flex;flex-direction:column;align-items:flex-start;gap:2px;padding:6px 8px;border:0;border-radius:10px;background:var(--j-card);color:var(--j-ink);text-align:left;font:500 13px/1.2 system-ui,sans-serif;cursor:pointer;overflow:hidden;box-shadow:inset 0 0 0 1px var(--j-line)}
#qfest .set small{color:var(--j-mute);font-size:11px}
#qfest .set .st{position:absolute;right:6px;top:6px;color:var(--j-mute)}
#qfest .set[aria-pressed="true"]{background:var(--j-gold-ink);color:#fff;box-shadow:none}
#qfest .set[aria-pressed="true"] small,#qfest .set[aria-pressed="true"] .st{color:#fff}
#qfest .set[aria-pressed="true"] .st svg{fill:currentColor}
#qfest .set.clash{box-shadow:0 0 0 2px var(--j-clash)}
#qfest .mark{display:inline-flex;align-items:center;gap:4px;margin-top:auto;padding:1px 7px;border-radius:999px;background:var(--j-bg);color:var(--j-clash);font:700 11px system-ui,sans-serif}
#qfest .day-name{margin:14px 0 6px;font:600 13px system-ui,sans-serif;color:var(--j-mute)}
#qfest .chip[aria-pressed="true"]{box-shadow:inset 0 0 0 2px var(--j-gold)}
#qfest .opts{display:flex;flex-direction:column;gap:8px}
#qfest .opt{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;padding:12px 16px;border:0;border-radius:14px;background:var(--j-card);color:var(--j-ink);text-align:left;font:600 15px system-ui,sans-serif;cursor:pointer;box-shadow:inset 0 0 0 1px var(--j-line)}
#qfest .asks li{flex-wrap:wrap;padding-top:6px;padding-bottom:6px}#qfest .asks .row{margin:0 0 0 auto;flex-wrap:nowrap;gap:4px}
#qfest .opt small{color:var(--j-mute);font:400 13px system-ui,sans-serif}
#qfest .invites{margin-top:14px}#qfest .note{margin:10px 0 0;color:var(--j-mute);font-size:13px}
#qfest .opt[aria-pressed="true"]{box-shadow:inset 0 0 0 2px var(--j-gold)}
#qfest .list li.dayrow{flex-wrap:wrap;justify-content:flex-start;gap:0 16px;padding:4px 6px 4px 14px}#qfest .dayrow .drop{margin-left:auto}
#qfest .dayrow>b{min-width:52px;font:600 14px system-ui,sans-serif}
#qfest .edge{display:inline-flex;align-items:center;gap:2px;color:var(--j-mute);font-size:13px}
#qfest .edge output{min-width:44px;text-align:center;color:var(--j-ink);font:600 15px system-ui,sans-serif}
#qfest .edge .ghost{padding:8px 12px}
#qfest .loud{display:flex;align-items:baseline;gap:12px;margin-bottom:8px}
#qfest .loud b{font:400 40px/1 var(--qs-head,system-ui),sans-serif}#qfest .loud span{color:var(--j-gold);font-weight:600}
#qfest input[type=range],#qfest input[type=range]:focus{width:100%;min-height:44px;padding:0;background:none;box-shadow:none;accent-color:var(--j-gold)}
#qfest .bands{display:flex;justify-content:space-between;color:var(--j-mute);font-size:12px}
#qfest button:focus-visible{outline:2px solid var(--j-accent);outline-offset:2px}
#qfest-back{position:fixed;left:16px;bottom:16px;z-index:89;min-height:44px;padding:8px 16px;border:0;border-radius:999px;background:var(--qs-main,#ffb000);color:var(--qs-on-main,#111315);font:600 15px system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:8px;box-shadow:0 10px 30px -8px rgba(0,0,0,.6)}
@media (max-width:600px){#qfest{padding:8px;place-items:start center}#qfest .box{padding:18px 16px;border-radius:16px}}`;

type View = "crew" | "crowd" | "host";
let root: HTMLElement | null = null, back: HTMLButtonElement | null = null;
let f: Festival, me = "", view: View = "crew", step: 1 | 2 | 3 = 1, why = "", name = "", stars: Star[] = [], copied = "";
/** The host's step (5 is the stage asks), and the festival name as typed before Next keeps it. */
let hstep: 1 | 2 | 3 | 4 | 5 = 1, fname = "";
/** This visit came in on an invite link that took. */
let invitedNow = false;
let openLook: () => void = () => {};

function read(): Festival | null {
  try { const s = localStorage.getItem(FESTIVAL); return s ? check(FestivalG, JSON.parse(s)) : null; } catch { return null; }
}
function keep() {
  try { localStorage.setItem(FESTIVAL, JSON.stringify(f)); localStorage.setItem(STARS, JSON.stringify(stars)); } catch { /* this visit only */ }
}
const mine = () => f.stages.find((s) => s.crew === me) ?? null;

/** 14:00, or 01:30 past midnight; with more than one day, the day too. */
function clock(m: number): string {
  const t = `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  if (f.days.length < 2) return t;
  const d = f.days.findIndex((x) => m >= x.open && m <= x.close);
  return `Day ${d + 1} ${t}`;
}
const span = (s: { start: number; end: number }) => `${clock(s.start)} to ${clock(s.end)}`;

function button(cls: string, html: string, run: () => void): HTMLButtonElement {
  const b = document.createElement("button"); b.type = "button"; b.className = cls; b.innerHTML = html; b.addEventListener("click", run); return b;
}

/** An edit's answer: the new festival is kept, or the old one stays and says why. */
function apply(r: Result): boolean {
  if (!r.ok) { why = r.why; draw(); return false; }
  f = r.festival; why = ""; keep(); draw(); return true;
}

/** Hand the crew's sets to the festival: they stay only if the festival takes them. */
function slots(next: Slot[]): boolean {
  const s = mine();
  return !!s && apply(setSlots(f, me, s.index, [...next].sort((a, b) => a.start - b.start)));
}

/** The next free set on day `d`: after the last one, an hour long or to closing. */
function addSet(d = 0): boolean {
  const day = f.days[d], s = mine();
  if (!day || !s) return false;
  const start = Math.max(day.open, ...s.slots.filter((x) => x.start >= day.open && x.end <= day.close).map((x) => x.end));
  if (start + STEP > day.close) { why = "that day is full"; draw(); return false; }
  return slots([...s.slots, { start, end: Math.min(start + SET, day.close), act: null, from: "stage" }]);
}

function draw() {
  if (!root) return;
  root.hidden = false;
  if (back) back.hidden = true;
  const box = root.querySelector<HTMLElement>(".box")!;
  box.className = view === "crowd" ? "box wide" : "box";
  // the crew's three steps, or the host's four (the asks after them keep all four lit)
  const dots = view === "crew" ? [3, step] : view === "host" ? [4, hstep] : null;
  box.innerHTML = `${dots ? `<div class="dots" aria-hidden="true">${Array.from({ length: dots[0]! }, (_, i) => `<i class="${i < dots[1]! ? "on" : ""}"></i>`).join("")}</div>` : ""}<h2 id="qfest-h"></h2><p class="lead"></p><div class="body"></div><p class="why" role="status"></p><div class="foot"></div>`;
  const h = box.querySelector("h2")!, lead = box.querySelector(".lead")!, body = box.querySelector<HTMLElement>(".body")!, foot = box.querySelector<HTMLElement>(".foot")!;
  box.querySelector(".why")!.textContent = why;
  if (view === "crowd") return timetable(h, lead, body, foot);
  if (view === "host") return hosting(h, lead, body, foot);
  const s = mine();
  if (step === 1) {
    h.textContent = "Your stage";
    if (s) {
      lead.textContent = s.on ? `${s.name} is on the grounds, in place ${s.index + 1}.` : `${s.name} waits for the host to say yes.`;
    } else {
      lead.textContent = `${invitedNow ? `You're invited to ${f.name}. ` : ""}Name it. It takes the next free place on the grounds.`;
      const label = document.createElement("label"); label.className = "name"; label.textContent = "Stage name";
      const input = document.createElement("input"); input.maxLength = 60; input.value = name; input.placeholder = "The Gold Tent";
      input.addEventListener("input", () => { name = input.value; next.disabled = !name.trim(); });
      label.append(input); body.append(label);
    }
    body.append(places(s));
    const row = document.createElement("div"); row.className = "row";
    row.append(button("chip look", `${svg("look")} Its look in the Stage Builder`, () => { if (root) root.hidden = true; if (back) back.hidden = false; openLook(); }));
    body.append(row);
    const next = button("next", `Next ${svg("next")}`, () => {
      if (!mine()) {
        const r = askStage(f, me, name.trim());
        if (!r.ok) { why = r.why; return draw(); }
        f = r.festival; keep();
      }
      why = ""; step = 2; draw();
    });
    next.disabled = (!s && !name.trim()) || (!!s && !s.on);
    foot.append(button("ghost timetable", `${svg("clock")} Timetable`, () => go("crowd")), next);
  } else if (step === 2 && s) {
    h.textContent = "Set times";
    lead.textContent = `Drag across the host's hours for a set. It snaps to ${STEP} minutes; a tap makes an hour.`;
    f.days.forEach((d, i) => body.append(dayTrack(d, i, s.slots)));
    const row = document.createElement("div"); row.className = "row";
    row.append(button("chip add", `${svg("plus")} Add a set`, () => addSet()));
    body.append(row);
    const next = button("next", `Next ${svg("next")}`, () => { why = ""; step = 3; draw(); }); next.disabled = !s.slots.length;
    foot.append(button("ghost", `${svg("back")} Back`, () => { why = ""; step = 1; draw(); }), next);
  } else if (s) {
    h.textContent = "Invite acts";
    lead.textContent = "Send each act its set's link.";
    const ul = document.createElement("ul"); ul.className = "list"; ul.setAttribute("aria-label", "Sets");
    for (const t of s.slots) {
      const li = document.createElement("li"), link = actLink(s.index, t.start);
      const words = document.createElement("span"); words.textContent = `${span(t)}${t.act ? `, ${t.act}` : ""}`;
      li.append(words, button("chip copy", `${svg(copied === link ? "check" : "link")} ${copied === link ? "Copied" : "Copy link"}`, () => {
        copied = link; void navigator.clipboard?.writeText(link).catch(() => {}); draw();
      }));
      li.dataset.set = `${s.index}-${t.start}`;
      ul.append(li);
    }
    body.append(ul);
    foot.append(button("ghost", `${svg("back")} Back`, () => { step = 2; draw(); }), button("next done", `Done ${svg("check")}`, () => go("crowd")));
  }
}

/** The grounds' places, each free, a stage's (yours lit), or a stage still asking the host. */
function places(yours: Stage | null): HTMLElement {
  const el = document.createElement("div"); el.className = "places"; el.setAttribute("aria-label", "Places on the grounds");
  for (let i = 0; i < MAX_STAGES; i++) {
    const t = f.stages.find((x) => x.index === i), p = document.createElement("span");
    p.className = `place${t && t === yours ? " mine" : ""}`; p.textContent = t ? `${t.name}${t.on ? "" : ", asking"}` : `Place ${i + 1} free`;
    el.append(p);
  }
  return el;
}

/** The noise limit's plain word: under a club's, a park's, or a festival field's. */
const band = (db: number) => (db <= 92 ? "club" : db <= 99 ? "park" : "festival field");
const ADDS_WORDS: Record<Adds, [string, string]> = {
  approve: ["Approve", "Crews ask; a stage goes up when you say yes."],
  invite: ["Invite", "Only crews you invite put a stage up."],
  open: ["Open", "Any crew with the link puts a stage up."],
};
/** The builds the festival can be on: the studio you built, and each one locked in under Old. */
function grounds(): { id: string; name: string }[] {
  let orders: { id: string; name: string }[] = [];
  try { orders = readStore(localStorage.getItem(BUILDS)).orders; } catch { /* none kept */ }
  return [{ id: "yours", name: "The studio you built" }, ...orders.map((o) => ({ id: o.id, name: o.name }))];
}
const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

/** One opening or closing time with an hour earlier and later on either side. */
function edge(i: number, k: "open" | "close"): HTMLElement {
  const d = f.days[i]!, el = document.createElement("span"); el.className = "edge";
  const word = k === "open" ? "opens" : "closes";
  const shift = (by: number) => {
    const days = f.days.map((x, j) => (j === i ? { ...x, [k]: x[k] + by } : x));
    if (days[i]![k] < 0) { why = "the festival starts on its first day"; return draw(); }
    apply(hostSets(f, me, { days }));
  };
  const less = button("ghost hour", svg("minus", 16), () => shift(-60)), more = button("ghost hour", svg("plus", 16), () => shift(60));
  less.dataset.hour = `${i}-${k}-`; more.dataset.hour = `${i}-${k}+`;
  less.setAttribute("aria-label", `Day ${i + 1} ${word} an hour earlier`); more.setAttribute("aria-label", `Day ${i + 1} ${word} an hour later`);
  const t = document.createElement("output"); t.textContent = hhmm(d[k]);
  el.append(k === "open" ? "Opens" : "Closes", less, t, more);
  return el;
}

/** The host's four steps, then the stages asking. Only the host gets past the first line. */
function hosting(h: HTMLElement, lead: Element, body: HTMLElement, foot: HTMLElement) {
  const toTimetable = () => button("ghost timetable", `${svg("clock")} Timetable`, () => go("crowd"));
  const backTo = (n: typeof hstep) => button("ghost", `${svg("back")} Back`, () => { why = ""; hstep = n; draw(); });
  const nextTo = (n: typeof hstep, ok = () => true) => button("next", `Next ${svg("next")}`, () => { if (ok()) { why = ""; hstep = n; draw(); } });
  if (me !== f.host) {
    h.textContent = "Host";
    lead.textContent = `Only ${f.name}'s host sets it up.`;
    foot.append(toTimetable());
    return;
  }
  if (hstep === 1) {
    h.textContent = "The grounds";
    lead.textContent = "Name the festival and pick where it happens. Crews claim the stage places on it.";
    const label = document.createElement("label"); label.className = "name"; label.textContent = "Festival name";
    const input = document.createElement("input"); input.maxLength = 60; input.value = fname; input.placeholder = "Night Field";
    input.addEventListener("input", () => { fname = input.value; next.disabled = !fname.trim(); });
    label.append(input); body.append(label);
    const row = document.createElement("div"); row.className = "row"; row.setAttribute("aria-label", "Grounds");
    for (const g of grounds()) {
      const b = button("chip ground", `${svg("pin")} `, () => apply(hostSets(f, me, { grounds: g.id })));
      b.append(g.name); b.dataset.grounds = g.id; b.setAttribute("aria-pressed", String(f.grounds === g.id));
      row.append(b);
    }
    body.append(row);
    const next = nextTo(2, () => fname.trim() === f.name || apply(hostSets(f, me, { name: fname.trim() })));
    next.disabled = !fname.trim();
    foot.append(toTimetable(), next);
  } else if (hstep === 2) {
    h.textContent = "Days and hours";
    lead.textContent = `Up to ${MAX_DAYS} days, each up to 20 hours. A day can run past midnight.`;
    const ul = document.createElement("ul"); ul.className = "list"; ul.setAttribute("aria-label", "Days");
    f.days.forEach((_, i) => {
      const li = document.createElement("li"); li.className = "dayrow"; li.dataset.day = String(i);
      const b = document.createElement("b"); b.textContent = `Day ${i + 1}`;
      li.append(b, edge(i, "open"), edge(i, "close"));
      if (f.days.length > 1) {
        const x = button("ghost drop", svg("x", 16), () => apply(hostSets(f, me, { days: f.days.filter((_, j) => j !== i) })));
        x.setAttribute("aria-label", `Take off day ${i + 1}`); li.append(x);
      }
      ul.append(li);
    });
    body.append(ul);
    const row = document.createElement("div"); row.className = "row";
    const add = button("chip add", `${svg("plus")} Add a day`, () => {
      const last = f.days[f.days.length - 1]!;
      apply(hostSets(f, me, { days: [...f.days, { open: last.open + 1440, close: last.close + 1440 }] }));
    });
    add.disabled = f.days.length >= MAX_DAYS;
    row.append(add); body.append(row);
    foot.append(backTo(1), nextTo(3));
  } else if (hstep === 3) {
    h.textContent = "The noise limit";
    lead.textContent = "How loud it may be at the fence. Neighbours close by want it lower.";
    const loud = document.createElement("div"); loud.className = "loud";
    const db = document.createElement("b"), word = document.createElement("span");
    const say = (v: number) => { db.textContent = `${v} dB`; word.textContent = band(v); };
    loud.append(db, word);
    const range = document.createElement("input"); range.type = "range"; range.min = String(NOISE.lo); range.max = String(NOISE.hi); range.step = "1";
    range.value = String(f.noiseDb); range.setAttribute("aria-label", "Noise limit at the fence, dB");
    range.addEventListener("input", () => say(Number(range.value)));
    range.addEventListener("change", () => apply(hostSets(f, me, { noiseDb: Number(range.value) })));
    say(f.noiseDb);
    const bands = document.createElement("div"); bands.className = "bands"; bands.setAttribute("aria-hidden", "true");
    bands.innerHTML = `<span>${NOISE.lo} club</span><span>park</span><span>festival field ${NOISE.hi}</span>`;
    body.append(loud, range, bands);
    foot.append(backTo(2), nextTo(4, () => Number(range.value) === f.noiseDb || apply(hostSets(f, me, { noiseDb: Number(range.value) }))));
  } else if (hstep === 4) {
    h.textContent = "Who adds stages";
    lead.textContent = "Each stage is a crew's own event on your grounds.";
    const opts = document.createElement("div"); opts.className = "opts"; opts.setAttribute("aria-label", "Who adds stages");
    for (const a of ADDS) {
      const b = button("opt", "<b></b><small></small>", () => apply(hostSets(f, me, { adds: a })));
      b.querySelector("b")!.textContent = ADDS_WORDS[a][0]; b.querySelector("small")!.textContent = ADDS_WORDS[a][1];
      b.dataset.adds = a; b.setAttribute("aria-pressed", String(f.adds === a));
      opts.append(b);
    }
    body.append(opts);
    if (f.adds === "invite") body.append(invites());
    foot.append(backTo(3), nextTo(5));
  } else {
    h.textContent = "Stage asks";
    const asking = f.stages.filter((s) => !s.on).sort((a, b) => a.index - b.index);
    lead.textContent = asking.length ? `${asking.length === 1 ? "A crew asks" : `${asking.length} crews ask`} for a stage.` : "No crew is asking. Send crews the link to ask for a stage.";
    if (asking.length) {
      const ul = document.createElement("ul"); ul.className = "list asks"; ul.setAttribute("aria-label", "Stage asks");
      for (const s of asking) {
        const li = document.createElement("li"); li.dataset.stage = String(s.index);
        const words = document.createElement("span"); words.textContent = `${s.name}, place ${s.index + 1}`;
        const row = document.createElement("span"); row.className = "row";
        row.append(
          button("ghost refuse", `${svg("x", 16)} Turn away`, () => apply(approve(f, me, s.index, false))),
          button("chip approve", `${svg("check", 16)} Approve`, () => apply(approve(f, me, s.index))),
        );
        li.append(words, row); ul.append(li);
      }
      body.append(ul);
    }
    body.append(places(null));
    const link = `${location.origin}/rooms.html?festival`, row = document.createElement("div"); row.className = "row";
    row.append(button("chip copy", `${svg(copied === link ? "check" : "link")} ${copied === link ? "Copied" : "Copy the crews' link"}`, () => {
      copied = link; void navigator.clipboard?.writeText(link).catch(() => {}); draw();
    }));
    body.append(row);
    foot.append(backTo(4), button("next done", `Timetable ${svg("next")}`, () => go("crowd")));
  }
}

/** An invite link (#7611): opening it puts that browser's crew on the festival's `invited` and opens the crew steps. */
const inviteLink = (code: string) => `${location.origin}/rooms.html?festival&invite=${code}`;

/** Under the Invite choice: a link per crew, each to copy, and the plain truth that a link can be forged for now. */
function invites(): HTMLElement {
  const wrap = document.createElement("div"); wrap.className = "invites";
  const codes = openInvites(f);
  if (codes.length) {
    const ul = document.createElement("ul"); ul.className = "list"; ul.setAttribute("aria-label", "Invite links");
    codes.forEach((code, i) => {
      const li = document.createElement("li"), link = inviteLink(code), words = document.createElement("span");
      words.textContent = `Invite link ${i + 1}`;
      li.dataset.invite = code; li.dataset.link = link;
      li.append(words, button("chip copy", `${svg(copied === link ? "check" : "link")} ${copied === link ? "Copied" : "Copy link"}`, () => {
        copied = link; void navigator.clipboard?.writeText(link).catch(() => {}); draw();
      }));
      ul.append(li);
    });
    wrap.append(ul);
  }
  const row = document.createElement("div"); row.className = "row";
  const make = button("chip make-invite", `${svg("plus")} Make an invite link`, () => {
    // getRandomValues, not randomUUID: that one needs https, and a studio on the LAN may be plain http
    const code = `inv-${Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, "0")).join("")}`;
    if (apply(invite(f, me, code))) { copied = inviteLink(code); void navigator.clipboard?.writeText(copied).catch(() => {}); draw(); }
  });
  make.disabled = f.invited.length >= MAX_INVITED;
  row.append(make); wrap.append(row);
  const note = document.createElement("p"); note.className = "note";
  note.textContent = "One link per crew. Until festivals live on your account, anyone who knows how can forge one.";
  wrap.append(note);
  return wrap;
}

/** A set's link: the builder's timetable with that set in it (the act's own page is the stage screens', #7575). */
const actLink = (index: number, start: number) => `${location.origin}/rooms.html?festival=crowd&set=${index}-${start}`;

/** One day of the host's hours as a track: drag for a set, snapped and held inside the hours; × takes one off. */
function dayTrack(d: { open: number; close: number }, i: number, have: Slot[]): HTMLElement {
  const wrap = document.createElement("div"); wrap.className = "day";
  if (f.days.length > 1) { const b = document.createElement("b"); b.textContent = `Day ${i + 1}`; wrap.append(b); }
  const track = document.createElement("div"); track.className = "track"; track.dataset.day = String(i);
  track.setAttribute("aria-label", `${clock(d.open)} to ${clock(d.close)}`);
  const len = d.close - d.open, at = (m: number) => `${((m - d.open) / len) * 100}%`;
  for (let m = Math.ceil(d.open / 60) * 60; m < d.close; m += 60) {
    const hr = document.createElement("i"); hr.className = "hr"; hr.style.left = at(m);
    if ((m - d.open) % 120 === 0) { const t = document.createElement("span"); t.textContent = clock(m).slice(-5, -3); hr.append(t); }
    track.append(hr);
  }
  // the sets as blocks on the track, and in words under it, each with its × (a phone's track is too narrow for words)
  const ul = document.createElement("ul"); ul.className = "list sets"; ul.setAttribute("aria-label", "Your sets");
  for (const t of have.filter((x) => x.start >= d.open && x.end <= d.close)) {
    const el = document.createElement("div"); el.className = "slot"; el.dataset.start = String(t.start); el.title = span(t);
    el.style.left = at(t.start); el.style.width = `${((t.end - t.start) / len) * 100}%`;
    track.append(el);
    const li = document.createElement("li"), words = document.createElement("span"); words.textContent = span(t);
    const x = button("ghost drop", svg("x", 16), () => slots(have.filter((y) => y !== t)));
    x.setAttribute("aria-label", `Take off ${span(t)}`);
    li.append(words, x); ul.append(li);
  }
  const minute = (e: PointerEvent) => {
    const r = track.getBoundingClientRect();
    const m = d.open + ((e.clientX - r.left) / r.width) * len;
    return Math.min(d.close, Math.max(d.open, Math.round(m / STEP) * STEP));
  };
  let from: number | null = null, ghost: HTMLElement | null = null, moved = false;
  track.addEventListener("pointerdown", (e) => {
    from = minute(e); moved = false;
    try { track.setPointerCapture(e.pointerId); } catch { /* a synthetic press has none */ }
    ghost = document.createElement("div"); ghost.className = "ghost-slot"; track.append(ghost);
  });
  track.addEventListener("pointermove", (e) => {
    if (from === null || !ghost) return;
    const to = minute(e); if (to !== from) moved = true;
    const a = Math.min(from, to), b = Math.max(from, to);
    ghost.style.left = at(a); ghost.style.width = `${((b - a) / len) * 100}%`; ghost.textContent = b > a ? span({ start: a, end: b }) : "";
  });
  track.addEventListener("pointerup", (e) => {
    if (from === null) return;
    const to = minute(e);
    let a = Math.min(from, to), b = Math.max(from, to);
    from = null; ghost?.remove(); ghost = null;
    if (!moved || b - a < STEP) { a = Math.min(a, d.close - STEP); b = Math.min(a + SET, d.close); }
    slots([...have, { start: a, end: b, act: null, from: "stage" }]);
  });
  wrap.append(track);
  if (ul.childElementCount) wrap.append(ul);
  return wrap;
}

/** What the crowd's timetable shows: each live stage's sets, starred or not, and whether one of yours clashes. */
function shown() {
  const clash = new Set(clashes(f, stars).flat().map((s) => `${s.index}-${s.start}`));
  return liveStages(f).flatMap((s) => s.slots.map((t) => {
    const id = `${s.index}-${t.start}`;
    return { stage: s.name, index: s.index, start: t.start, end: t.end, act: t.act, starred: stars.some((x) => x.index === s.index && x.start === t.start), clash: clash.has(id) };
  }));
}

function timetable(h: HTMLElement, lead: Element, body: HTMLElement, foot: HTMLElement) {
  h.textContent = f.name;
  const sets = shown(), n = new Set(sets.filter((x) => x.clash).map((x) => `${x.index}-${x.start}`)).size;
  lead.textContent = n ? `${n} of your starred sets clash.` : "Star the sets you want. Two of yours that overlap get a clash mark.";
  const stages = liveStages(f);
  if (!stages.length) { const p = document.createElement("p"); p.textContent = "No stages yet."; body.append(p); }
  else f.days.forEach((d, di) => {
    if (f.days.length > 1) { const t = document.createElement("p"); t.className = "day-name"; t.textContent = `Day ${di + 1}`; body.append(t); }
    const scroll = document.createElement("div"); scroll.className = "tt-scroll";
    const grid = document.createElement("div"); grid.className = "tt"; grid.setAttribute("aria-label", "Timetable");
    grid.style.gridTemplateColumns = `48px repeat(${stages.length}, minmax(132px, 1fr))`;
    const tall = `${(d.close - d.open) * PX}px`;
    const corner = document.createElement("div"); corner.className = "head"; grid.append(corner);
    for (const s of stages) { const th = document.createElement("div"); th.className = "head"; th.dataset.stage = String(s.index); th.textContent = s.name; grid.append(th); }
    const times = document.createElement("div"); times.className = "times"; times.style.height = tall;
    for (let m = Math.ceil(d.open / 60) * 60; m < d.close; m += 60) {
      const t = document.createElement("span"); t.style.top = `${(m - d.open) * PX}px`; t.textContent = clock(m).slice(-5); times.append(t);
    }
    grid.append(times);
    for (const s of stages) {
      const col = document.createElement("div"); col.className = "col"; col.style.height = tall; col.dataset.stage = String(s.index);
      col.style.backgroundImage = `repeating-linear-gradient(to bottom, transparent 0 ${60 * PX - 1}px, var(--j-line) ${60 * PX - 1}px ${60 * PX}px)`;
      col.style.backgroundPosition = `0 ${((60 - (d.open % 60)) % 60) * PX}px`;
      for (const t of sets.filter((x) => x.index === s.index && x.start >= d.open && x.end <= d.close)) {
        const b = button(`set${t.clash ? " clash" : ""}`, `<b></b><small></small><span class="st">${svg("star", 14)}</span>${t.clash ? `<span class="mark">${svg("clash", 12)} Clash</span>` : ""}`, () => {
          stars = t.starred ? stars.filter((x) => !(x.index === t.index && x.start === t.start)) : [...stars, { index: t.index, start: t.start }];
          keep(); draw();
        });
        b.querySelector("b")!.textContent = t.act ?? "Open set"; b.querySelector("small")!.textContent = span(t);
        b.dataset.set = `${t.index}-${t.start}`; b.setAttribute("aria-pressed", String(t.starred));
        b.setAttribute("aria-label", `${t.act ?? "Open set"}, ${s.name}, ${span(t)}${t.starred ? ", starred" : ""}${t.clash ? ", clashes" : ""}`);
        b.style.top = `${(t.start - d.open) * PX + 2}px`; b.style.height = `${(t.end - t.start) * PX - 4}px`;
        col.append(b);
      }
      grid.append(col);
    }
    scroll.append(grid); body.append(scroll);
  });
  if (me === f.host) foot.append(button("ghost host", `${svg("pin")} Host`, () => go("host")));
  foot.append(button("ghost crew", `${svg("stage")} Your stage`, () => go("crew")), button("ghost close", `${svg("x")} Close`, close));
}

function go(v: View) { view = v; why = ""; if (v === "crew") step = mine()?.slots.length ? 2 : 1; if (v === "host") fname = f.name; draw(); }
function close() { if (root) root.hidden = true; if (back) back.hidden = false; }

const harness = {
  state: () => ({ view, step: view === "host" ? hstep : step, why, open: !!root && !root.hidden, mine: mine(), timetable: shown(), festival: f }),
  view: (v: View) => go(v),
  /** A probe's festival (a fresh browser has none kept): false when it isn't one. */
  load: (v: unknown) => { const g = check(FestivalG, v); if (!g) return false; f = g; keep(); go(view); return true; },
};
declare global { interface Window { qfest: typeof harness } }

/** Open the festival over the builder when its link says so (`?festival`, `?festival=crowd` for the timetable,
 * `?festival=host` for the host's steps). */
export function mountFestival(o: { look: () => void }): void {
  const q = new URLSearchParams(location.search);
  if (!q.has("festival") || root) return;
  openLook = o.look;
  me = myKey().slice(0, 32);
  f = read() ?? festival("festival", "Your festival", me, "yours");
  try { stars = check(StarsG, JSON.parse(localStorage.getItem(STARS) ?? "[]")) ?? []; } catch { stars = []; }
  const style = document.createElement("style"); style.textContent = CSS; document.head.append(style);
  root = document.createElement("div"); root.id = "qfest"; root.setAttribute("role", "dialog"); root.setAttribute("aria-labelledby", "qfest-h");
  root.innerHTML = `<div class="box"></div>`;
  back = button("", `${svg("stage")} Festival`, () => draw()); back.id = "qfest-back"; back.hidden = true;
  document.body.append(root, back);
  window.qfest = harness;
  const v = q.get("festival");
  view = v === "crowd" ? "crowd" : v === "host" ? "host" : "crew";
  // an invite link: this browser's crew goes on the festival's invited list, or the crew steps say why not
  if (q.has("invite")) {
    const r = takeInvite(f, me, q.get("invite"));
    if (r.ok) { f = r.festival; keep(); invitedNow = true; } else why = r.why;
    view = "crew";
  }
  step = mine()?.slots.length ? 2 : 1;
  fname = f.name;
  draw();
}
