// Qollab Studio's first-visit join (#7528, part of #7527): the first time a new account opens the Green Room or the
// studio door, four short steps over the page in place of the walk straight into a studio. 1 "Pick your interests"
// (chips, any number, or Skip), 2 "Who is playing with you?" (one), 3 "Pick your studio": two or three ready-made studios that fit
// (join-picks.ts), See all, and Build your own (the studio builder), 4 "Edit <the studio>" (#7531): a checklist ticked from the picks, each thing 3D or App
// (studio/addables.ts), and Done walks you into a room of your own there, which adds them on Enter (studio/main.ts). The answers go in your You record
// (you.ts, on your account), changed later in You > Interests; it asks once, and only when the account has said this
// is your first time. `qjoin` is the harness (test/join-journey.test.ts, `bun run probe fm-daw`).
import { INTERESTS, INTEREST_WORDS, itemsFor, PICK_ROOMS, roomsFor, WHO, WHO_WORDS, type Interest, type PickRoom, type Who } from "./join-picks.ts";
import { ADDABLE_IDS, ADDABLES, firstForm, formsOf, FORMS, type AddableId, type Form } from "./studio/addables.ts";
import { icon } from "./amp/icons.ts";
import { arr, check, obj, oneOf, str } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import { keepYouNow, loadYou, setYou, youOnAccount } from "./you-keep.ts";
import { homeFirst } from "./you.ts";
import { homeStar, homeStudio, withStar } from "./home-star.ts";

// lucide (ISC): drum, sliders-vertical, disc-3, users, mic, guitar, graduation-cap, ticket, radio, user, book-open, arrow-right, arrow-left, check
const ICON: Record<Interest | Who | "next" | "back" | "check", string> = {
  beats: '<path d="m2 2 8 8"/><path d="m22 2-8 8"/><ellipse cx="12" cy="9" rx="10" ry="5"/><path d="M7 13.4v7.9"/><path d="M12 14v8"/><path d="M17 13.4v7.9"/><path d="M2 9v8a10 5 0 0 0 20 0V9"/>',
  mix: '<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M2 14h4"/><path d="M10 8h4"/><path d="M18 16h4"/>',
  dj: '<circle cx="12" cy="12" r="10"/><path d="M6 12c0-1.7.7-3.2 1.8-4.2"/><circle cx="12" cy="12" r="2"/><path d="M18 12c0 1.7-.7 3.2-1.8 4.2"/>',
  band: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  sing: '<path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/>',
  guitar: '<path d="m11.9 12.1 4.514-4.514"/><path d="M20.1 2.3a1 1 0 0 0-1.4 0l-1.114 1.114A2 2 0 0 0 17 4.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 17.828 7h1.344a2 2 0 0 0 1.414-.586L21.7 5.3a1 1 0 0 0 0-1.4z"/><path d="m6 16 2 2"/><path d="M8.2 9.9C8.7 8.8 9.8 8 11 8c2.8 0 5 2.2 5 5 0 1.2-.8 2.3-1.9 2.8l-.9.4A2 2 0 0 0 12 18a4 4 0 0 1-4 4c-3.3 0-6-2.7-6-6a4 4 0 0 1 4-4 2 2 0 0 0 1.8-1.2z"/>',
  learn: '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  host: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
  stream: '<path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"/><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"/><circle cx="12" cy="12" r="2"/><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"/><path d="M19.1 4.9C23 8.8 23 15.1 19.1 19"/>',
  solo: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  friends: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
  class: '<path d="M12 7v14"/><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/>',
  crowd: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
  next: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
};
const svg = (k: keyof typeof ICON, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;

// graphite and gold; berry red only on the one thing to press on each step. Rings, never a one-sided border.
const CSS = `#qjoin{--j-bg:#1e2124;--j-card:#26292c;--j-ink:#ece8e3;--j-mute:#a5a09a;--j-line:#33373b;--j-gold:var(--qs-main,#ffb000);--j-on:var(--qs-on-main,#111315);--j-accent:var(--qs-accent,#d92d5a);position:fixed;inset:0;z-index:90;display:grid;place-items:center;padding:16px;background:rgba(12,13,15,.72);backdrop-filter:blur(6px);overflow-y:auto;font:15px/1.45 system-ui,sans-serif;color:var(--j-ink)}
:root[data-theme="light"] #qjoin{--j-bg:#fbfaf8;--j-card:#f1eee9;--j-ink:#1f2326;--j-mute:#5d646a;--j-line:#ddd6ce;background:rgba(40,36,32,.45)}
#qjoin,#qjoin *{box-sizing:border-box}
#qjoin[hidden]{display:none}
#qjoin .box{width:min(720px,100%);min-width:0;background:var(--j-bg);border-radius:20px;padding:24px;box-shadow:0 0 0 1px var(--j-line),0 30px 60px -12px rgba(0,0,0,.6)}
#qjoin .dots{display:flex;gap:6px;margin-bottom:14px}#qjoin .dots i{width:28px;height:4px;border-radius:2px;background:var(--j-line)}#qjoin .dots i.on{background:var(--j-gold)}
#qjoin h2{margin:0 0 4px;font:400 clamp(24px,4vw,32px)/1.1 var(--qs-head,system-ui),sans-serif}
#qjoin .lead{margin:0 0 18px;color:var(--j-mute)}
#qjoin .chips{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px}
#qjoin .chips[role="radiogroup"]{grid-template-columns:repeat(2,minmax(0,1fr))}
#qjoin .chip{display:flex;align-items:center;gap:8px;min-width:0;min-height:48px;padding:8px 12px;border:0;border-radius:12px;background:var(--j-card);color:var(--j-ink);font:500 15px/1.2 system-ui,sans-serif;text-align:left;cursor:pointer;box-shadow:inset 0 0 0 1px var(--j-line)}
#qjoin .chip>svg{flex:none}
@media(max-width:480px){#qjoin .chip{gap:6px;padding:6px 8px;font-size:13px}}
#qjoin .chip:hover{box-shadow:inset 0 0 0 1px var(--j-gold)}
#qjoin .chip[aria-pressed="true"],#qjoin .chip[aria-checked="true"]{background:var(--j-gold);color:var(--j-on);box-shadow:none}
#qjoin .rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px}
#qjoin .room{display:flex;flex-direction:column;padding:0;border:0;border-radius:14px;overflow:hidden;background:var(--j-card);color:var(--j-ink);text-align:left;cursor:pointer;box-shadow:inset 0 0 0 1px var(--j-line);font:inherit}
#qjoin .room:hover{box-shadow:inset 0 0 0 2px var(--j-gold)}
#qjoin .room .pic{aspect-ratio:16/10;background:#15171a;overflow:hidden}#qjoin .room img{width:100%;height:100%;object-fit:cover;display:block}
#qjoin .room .txt{display:flex;flex-direction:column;gap:4px;padding:10px 12px 12px;flex:1}
#qjoin .room b{font:400 18px/1.15 var(--qs-head,system-ui),sans-serif}#qjoin .room small{color:var(--j-mute);font-size:13px}
#qjoin .room .go{align-self:flex-start;margin-top:auto;display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:var(--j-line);font:600 13px system-ui,sans-serif}
#qjoin .room.best .go{background:var(--j-accent);color:#fff}
#qjoin .room.scratch{background:transparent;box-shadow:inset 0 0 0 1px var(--j-line);outline:1px dashed var(--j-mute);outline-offset:-1px}#qjoin .room.scratch .txt{justify-content:center;padding:16px}
#qjoin .foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:22px}
#qjoin .ghost{min-height:44px;padding:8px 14px;border:0;border-radius:999px;background:none;color:var(--j-mute);font:500 15px system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
#qjoin .ghost:hover{color:var(--j-ink);background:var(--j-card)}
#qjoin .next{min-height:44px;padding:8px 20px;border:0;border-radius:999px;background:var(--j-accent);color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:8px}
#qjoin .next:disabled{background:var(--j-line);color:var(--j-mute);cursor:default}
#qjoin .list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}
#qjoin .list li{display:flex;align-items:center;gap:8px;padding:4px 6px 4px 4px;border-radius:14px;background:var(--j-card);box-shadow:inset 0 0 0 1px var(--j-line)}
#qjoin .tick{flex:1;min-width:0;display:flex;align-items:center;gap:10px;min-height:44px;padding:6px 8px;border:0;border-radius:10px;background:none;color:var(--j-ink);font:500 15px system-ui,sans-serif;text-align:left;cursor:pointer}
#qjoin .tick .name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#qjoin .box-tick{display:grid;place-items:center;flex:none;width:22px;height:22px;border-radius:7px;box-shadow:inset 0 0 0 2px var(--j-line);color:transparent}
#qjoin .tick[aria-checked="true"] .box-tick{background:var(--j-gold);box-shadow:none;color:var(--j-on)}
#qjoin .tick[aria-checked="false"] .name{color:var(--j-mute)}
#qjoin .forms{display:flex;flex:none;padding:3px;border-radius:999px;background:var(--j-bg);box-shadow:inset 0 0 0 1px var(--j-line)}
#qjoin .form{min-width:48px;min-height:36px;padding:0 10px;border:0;border-radius:999px;background:none;color:var(--j-mute);font:600 13px system-ui,sans-serif;cursor:pointer}
#qjoin .form[aria-checked="true"]{background:var(--j-gold);color:var(--j-on)}
#qjoin .only{flex:none;min-width:54px;text-align:center;color:var(--j-mute);font:600 13px system-ui,sans-serif}
#qjoin button:focus-visible{outline:2px solid var(--j-accent);outline-offset:2px}
@media (max-width:600px){#qjoin{padding:8px;place-items:start center}#qjoin .box{padding:18px 16px;border-radius:16px}#qjoin .rooms{grid-template-columns:1fr}#qjoin .room{flex-direction:row}#qjoin .room .pic{width:38%;aspect-ratio:auto;flex:none}}
#qjoin .home-cell .room{width:100%}@media (max-width:600px){#qjoin .home-cell .room .txt{padding-right:52px}}`;

type Step = 1 | 2 | 3 | 4;
/** A row of step 4's checklist: the thing, ticked or not, and the form it goes in as. */
interface Row { id: AddableId; on: boolean; form: Form }
let root: HTMLElement | null = null;
let step: Step = 1, picked: Interest[] = [], who: Who | "" = "", all = false;
/** Step 4: the room picked on step 3, and its checklist. */
let room: PickRoom | null = null, list: Row[] = [];
/** Where the last walk went (the harness reads it; the page is leaving). */
let went: string | null = null;
/** Whether it has decided yet: false until the account answers (or can't). */
let decided = false;

/** The catalog things these picks name (join-picks.ts PICKS), in its order. */
const gearFor = (xs: readonly Interest[]): AddableId[] => itemsFor(xs).flatMap((id) => ADDABLE_IDS.filter((x) => x === id));
const shown = (): PickRoom[] => all ? Object.values(PICK_ROOMS) : roomsFor(picked, who);

function draw() {
  if (!root) return;
  const box = root.querySelector<HTMLElement>(".box")!;
  box.innerHTML = `<div class="dots" aria-hidden="true">${[1, 2, 3, 4].map((n) => `<i class="${n <= step ? "on" : ""}"></i>`).join("")}</div><h2 id="qjoin-h"></h2><p class="lead"></p><div class="body"></div><div class="foot"></div>`;
  const h = box.querySelector("h2")!, lead = box.querySelector(".lead")!, body = box.querySelector<HTMLElement>(".body")!, foot = box.querySelector<HTMLElement>(".foot")!;
  const button = (cls: string, html: string, run: () => void) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.innerHTML = html; b.addEventListener("click", run); return b; };
  if (step === 1) {
    h.textContent = "Pick your interests"; lead.textContent = "As many as you like.";
    const chips = document.createElement("div"); chips.className = "chips"; chips.setAttribute("aria-label", "Pick your interests");
    for (const i of INTERESTS) {
      const b = button("chip", `${svg(i)}<span></span>`, () => { picked = INTERESTS.filter((x) => x === i ? !picked.includes(i) : picked.includes(x)); draw(); });
      b.querySelector("span")!.textContent = INTEREST_WORDS[i]; b.dataset.interest = i; b.setAttribute("aria-pressed", String(picked.includes(i)));
      chips.append(b);
    }
    body.append(chips);
    const next = button("next", `Next ${svg("next")}`, () => { step = 2; draw(); }); next.disabled = !picked.length;
    foot.append(button("ghost skip", "Skip", skip), next);
  } else if (step === 2) {
    h.textContent = "Who is playing with you?"; lead.textContent = "Pick one. You can change it any time in You > Interests.";
    const chips = document.createElement("div"); chips.className = "chips"; chips.setAttribute("role", "radiogroup"); chips.setAttribute("aria-label", "Who is playing with you?");
    for (const w of WHO) {
      const b = button("chip", `${svg(w)}<span></span>`, () => { who = w; draw(); });
      b.querySelector("span")!.textContent = WHO_WORDS[w]; b.dataset.who = w; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(who === w));
      chips.append(b);
    }
    body.append(chips);
    const next = button("next", `Next ${svg("next")}`, () => { step = 3; all = false; draw(); }); next.disabled = !who;
    foot.append(button("ghost", `${svg("back")} Back`, () => { step = 1; draw(); }), next);
  } else if (step === 3) {
    h.textContent = "Pick your studio"; lead.textContent = all ? "Every ready-made studio. Pick one to make it yours, or build your own." : "Ready-made studios for what you picked. Pick one to make it yours, or build your own.";
    const grid = document.createElement("div"); grid.className = "rooms";
    // the best fit keeps its mark; your home studio, starred, comes first (#8094)
    const fits = shown(), best = all ? null : fits[0];
    homeFirst(fits, homeStudio(), (r) => r.studio).forEach((r) => {
      const b = button(`room${r === best ? " best" : ""}`, `<span class="pic"><img alt="" loading="lazy" decoding="async" width="360" height="225"></span><span class="txt"><b></b><small></small><span class="go">Pick this studio ${svg("next", 14)}</span></span>`, () => pick(r));
      b.dataset.room = r.id;
      const img = b.querySelector("img")!; img.src = `/places/${r.pic}.jpg`; img.addEventListener("error", () => img.remove());
      b.querySelector("b")!.textContent = r.name; b.querySelector("small")!.textContent = r.has;
      b.setAttribute("aria-label", `${r.name}: ${r.has}. Pick this studio`);
      grid.append(r.studio ? withStar(b, homeStar(r.studio, r.name, draw), true) : b);
    });
    // or none of them: an empty room you draw yourself, in the studio builder
    const scratch = button("room scratch", `<span class="txt"><b>Build your own</b><small>An empty room: put in only what you want</small><span class="go">Open the builder ${svg("next", 14)}</span></span>`, () => fromScratch());
    grid.append(scratch);
    body.append(grid);
    foot.append(button("ghost", `${svg("back")} Back`, () => { step = 2; draw(); }),
      button("ghost see-all", all ? "Just the ones for me" : "See all", () => { all = !all; draw(); }));
  } else if (room) {
    const r = room;
    h.textContent = `Edit ${r.name.replace(/^The /, "the ")}`;
    lead.textContent = "Your own copy of it. What's ticked goes in, from what you picked: untick any, and pick 3D gear or its app on a screen. You can add anything later.";
    const ul = document.createElement("ul"); ul.className = "list"; ul.setAttribute("aria-label", "Things to add");
    for (const row of list) {
      const a = ADDABLES[row.id], li = document.createElement("li"); li.dataset.add = row.id;
      const tick = button("tick", `<span class="box-tick">${svg("check", 14)}</span>`, () => { row.on = !row.on; draw(); });
      tick.setAttribute("role", "checkbox"); tick.setAttribute("aria-checked", String(row.on));
      tick.append(icon(a.icon)); const name = document.createElement("span"); name.className = "name"; name.textContent = a.name; tick.append(name);
      li.append(tick);
      const forms = formsOf(a);
      if (forms.length > 1) {
        const seg = document.createElement("span"); seg.className = "forms"; seg.setAttribute("role", "radiogroup"); seg.setAttribute("aria-label", `${a.name} as`);
        for (const f of forms) {
          const b = button("form", f === "3d" ? "3D" : "App", () => { row.form = f; row.on = true; draw(); });
          b.dataset.form = f; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(row.form === f));
          b.setAttribute("aria-label", `${a.name} ${f === "3d" ? "in 3D" : "as a screen"}`);
          seg.append(b);
        }
        li.append(seg);
      } else {
        const one = document.createElement("span"); one.className = "only"; one.textContent = forms[0] === "3d" ? "3D" : "App"; li.append(one);
      }
      ul.append(li);
    }
    body.append(ul);
    const n = list.filter((x) => x.on).length;
    foot.append(button("ghost", `${svg("back")} Back`, () => { step = 3; draw(); }),
      button("next done", `${n ? `Add ${n} and walk in` : "Walk in"} ${svg("next")}`, () => void walk(r, list.filter((x) => x.on))));
  }
}

// ---- the checklist's picks, handed to the room: the jam room (studio/main.ts) adds them on Enter, through the Add path ----
const PICKED = "qollab-studio:join-add";
const Picked = obj({ room: str(64), items: arr(obj({ id: oneOf(ADDABLE_IDS), form: oneOf(FORMS) }), ADDABLE_IDS.length, { drop: true }) });
/** What the join's checklist left for this room to add, or none. */
export function pickedFor(roomId: string): { id: AddableId; form: Form }[] {
  let v: unknown = null;
  try { v = parseJson(localStorage.getItem(PICKED)); } catch { /* no storage */ }
  const p = check(Picked, v);
  return p && p.room === roomId ? p.items : [];
}
/** The room took them: they aren't added again. */
export function pickedDone() { try { localStorage.removeItem(PICKED); } catch { /* no storage */ } }

/** Step 3's pick: a room with a jam room goes on to its checklist; the gear room's own page opens at once. */
function pick(r: PickRoom) {
  if (r.href || !r.studio) { void walk(r, []); return; }
  room = r;
  list = gearFor(picked).map((id) => ({ id, on: true, form: firstForm(ADDABLES[id]) }));
  step = 4; draw();
  root?.querySelector<HTMLButtonElement>(".tick")?.focus();
}

/** Step 3's Build your own: the answers kept, and the studio builder opens on its empty room (#8095). */
function fromScratch() { keep(true, gearFor(picked)); went = "/rooms.html?start=empty"; location.assign(went); }

function keep(answered: boolean, gear: AddableId[] = []) {
  setYou(answered ? { interests: picked, who, joined: Date.now(), gear: [...new Set([...loadYou().gear, ...gear])] } : { joined: Date.now() });
  keepYouNow();
}
function close() { if (root) root.hidden = true; }
/** Skip: no questions, and never again; the page you're on is today's start. */
function skip() { keep(false); close(); }
/** Into a room of your own in `r` (the jam room) with the checklist's `items` to add there, or the gear room's own page. */
async function walk(r: PickRoom, items: Row[]) {
  if (r.href || !r.studio) { keep(true, gearFor(picked)); went = r.href ?? "/studio.html"; location.assign(went); return; }
  keep(true, items.map((x) => x.id));
  const door = await import("./studio/door.ts");
  const name = "My studio", id = door.roomId(name);
  door.saveRecent(door.remember(door.loadRecent(), { room: id, name, studio: r.studio, mine: true, at: Date.now() }));
  try { localStorage.setItem(PICKED, JSON.stringify({ room: id, items: items.map(({ id: thing, form }) => ({ id: thing, form })) })); } catch { /* private window: added by hand */ }
  went = door.inviteLink(location.origin, id, r.studio, name);
  location.assign(went);
}

/** Open the join from its first step, with what you said last time picked. */
function open() {
  if (!root) {
    const style = document.createElement("style"); style.textContent = CSS; document.head.append(style);
    root = document.createElement("div"); root.id = "qjoin";
    root.setAttribute("role", "dialog"); root.setAttribute("aria-modal", "true"); root.setAttribute("aria-labelledby", "qjoin-h");
    root.innerHTML = `<div class="box"></div>`;
    document.body.append(root);
  }
  const y = loadYou();
  step = 1; picked = [...y.interests]; who = y.who; all = false; room = null; list = [];
  root.hidden = false;
  draw();
  root.querySelector<HTMLButtonElement>(".chip")?.focus();
}

const harness = {
  state: () => ({
    decided, open: !!root && !root.hidden, step, picked: [...picked], who, all, went,
    rooms: root && !root.hidden && step === 3 ? [...root.querySelectorAll<HTMLElement>(".room:not(.scratch)")].map((b) => ({ id: b.dataset.room ?? "", name: b.querySelector("b")?.textContent ?? "", best: b.classList.contains("best"), picture: !!b.querySelector("img"), home: b.parentElement?.querySelector(".home-star")?.getAttribute("aria-pressed") === "true" })) : [],
    room: step === 4 ? room?.id ?? null : null,
    list: step === 4 ? list.map((x) => ({ ...x, forms: formsOf(ADDABLES[x.id]) })) : [],
  }),
  open: () => { open(); return harness.state(); },
};
declare global { interface Window { qjoin: typeof harness } }

/** Ask once: when you're signed in and your account says you've never answered (or skipped), open the join over this page. */
export async function joinOnce(o: { token: () => string | null; ready: Promise<unknown> }): Promise<void> {
  window.qjoin = harness;
  const answered = await youOnAccount(o.token, o.ready);
  if (answered && o.token() && !loadYou().joined) open();
  decided = true;
}
