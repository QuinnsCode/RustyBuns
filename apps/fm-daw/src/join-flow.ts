// Qollab Studio's first-visit join (#7528, part of #7527): the first time a new account opens the Green Room or the
// studio door, three short steps over the page in place of the walk straight into a studio. 1 "What are you into?"
// (chips, any number, or Skip), 2 "Who with?" (one), 3 "Rooms for you": two or three ready-made rooms that fit
// (join-picks.ts), and See all. Picking one walks you into a room of your own there. The answers go in your You record
// (you.ts, on your account), changed later in You > Interests; it asks once, and only when the account has said this
// is your first time. `qjoin` is the harness (test/join-journey.test.ts, `bun run probe fm-daw`).
import { INTERESTS, INTEREST_WORDS, PICK_ROOMS, roomsFor, WHO, WHO_WORDS, type Interest, type PickRoom, type Who } from "./join-picks.ts";
import { keepYouNow, loadYou, setYou, youOnAccount } from "./you-keep.ts";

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

// graphite and clay; pine teal only on the one thing to press on each step. Rings, never a one-sided border.
const CSS = `#qjoin{--j-bg:#1e2124;--j-card:#26292c;--j-ink:#ece8e3;--j-mute:#a5a09a;--j-line:#33373b;--j-clay:#b5774a;--j-teal:#2f7f78;position:fixed;inset:0;z-index:90;display:grid;place-items:center;padding:16px;background:rgba(12,13,15,.72);backdrop-filter:blur(6px);overflow-y:auto;font:15px/1.45 system-ui,sans-serif;color:var(--j-ink)}
:root[data-theme="light"] #qjoin{--j-bg:#fbfaf8;--j-card:#f1eee9;--j-ink:#1f2326;--j-mute:#5d646a;--j-line:#ddd6ce;background:rgba(40,36,32,.45)}
#qjoin,#qjoin *{box-sizing:border-box}
#qjoin[hidden]{display:none}
#qjoin .box{width:min(720px,100%);background:var(--j-bg);border-radius:20px;padding:24px;box-shadow:0 0 0 1px var(--j-line),0 30px 60px -12px rgba(0,0,0,.6)}
#qjoin .dots{display:flex;gap:6px;margin-bottom:14px}#qjoin .dots i{width:28px;height:4px;border-radius:2px;background:var(--j-line)}#qjoin .dots i.on{background:var(--j-clay)}
#qjoin h2{margin:0 0 4px;font:400 clamp(24px,4vw,32px)/1.1 var(--qs-head,system-ui),sans-serif}
#qjoin .lead{margin:0 0 18px;color:var(--j-mute)}
#qjoin .chips{display:flex;flex-wrap:wrap;gap:8px}
#qjoin .chip{display:inline-flex;align-items:center;gap:8px;min-height:44px;padding:8px 16px;border:0;border-radius:999px;background:var(--j-card);color:var(--j-ink);font:500 15px system-ui,sans-serif;cursor:pointer;box-shadow:inset 0 0 0 1px var(--j-line)}
#qjoin .chip:hover{box-shadow:inset 0 0 0 1px var(--j-clay)}
#qjoin .chip[aria-pressed="true"],#qjoin .chip[aria-checked="true"]{background:var(--j-clay);color:#fff;box-shadow:none}
#qjoin .rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px}
#qjoin .room{display:flex;flex-direction:column;padding:0;border:0;border-radius:14px;overflow:hidden;background:var(--j-card);color:var(--j-ink);text-align:left;cursor:pointer;box-shadow:inset 0 0 0 1px var(--j-line);font:inherit}
#qjoin .room:hover{box-shadow:inset 0 0 0 2px var(--j-clay)}
#qjoin .room .pic{aspect-ratio:16/10;background:#15171a;overflow:hidden}#qjoin .room img{width:100%;height:100%;object-fit:cover;display:block}
#qjoin .room .txt{display:flex;flex-direction:column;gap:4px;padding:10px 12px 12px;flex:1}
#qjoin .room b{font:400 18px/1.15 var(--qs-head,system-ui),sans-serif}#qjoin .room small{color:var(--j-mute);font-size:13px}
#qjoin .room .go{align-self:flex-start;margin-top:auto;display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:var(--j-line);font:600 13px system-ui,sans-serif}
#qjoin .room.best .go{background:var(--j-teal);color:#fff}
#qjoin .foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:22px}
#qjoin .ghost{min-height:44px;padding:8px 14px;border:0;border-radius:999px;background:none;color:var(--j-mute);font:500 15px system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
#qjoin .ghost:hover{color:var(--j-ink);background:var(--j-card)}
#qjoin .next{min-height:44px;padding:8px 20px;border:0;border-radius:999px;background:var(--j-teal);color:#fff;font:600 15px system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:8px}
#qjoin .next:disabled{background:var(--j-line);color:var(--j-mute);cursor:default}
#qjoin button:focus-visible{outline:2px solid var(--j-teal);outline-offset:2px}
@media (max-width:600px){#qjoin{padding:8px;place-items:start center}#qjoin .box{padding:18px 16px;border-radius:16px}#qjoin .rooms{grid-template-columns:1fr}#qjoin .room{flex-direction:row}#qjoin .room .pic{width:38%;aspect-ratio:auto;flex:none}}`;

type Step = 1 | 2 | 3;
let root: HTMLElement | null = null;
let step: Step = 1, picked: Interest[] = [], who: Who | "" = "", all = false;
/** Where the last walk went (the harness reads it; the page is leaving). */
let went: string | null = null;
/** Whether it has decided yet: false until the account answers (or can't). */
let decided = false;

const shown = (): PickRoom[] => all ? Object.values(PICK_ROOMS) : roomsFor(picked, who);

function draw() {
  if (!root) return;
  const box = root.querySelector<HTMLElement>(".box")!;
  box.innerHTML = `<div class="dots" aria-hidden="true">${[1, 2, 3].map((n) => `<i class="${n <= step ? "on" : ""}"></i>`).join("")}</div><h2 id="qjoin-h"></h2><p class="lead"></p><div class="body"></div><div class="foot"></div>`;
  const h = box.querySelector("h2")!, lead = box.querySelector(".lead")!, body = box.querySelector<HTMLElement>(".body")!, foot = box.querySelector<HTMLElement>(".foot")!;
  const button = (cls: string, html: string, run: () => void) => { const b = document.createElement("button"); b.type = "button"; b.className = cls; b.innerHTML = html; b.addEventListener("click", run); return b; };
  if (step === 1) {
    h.textContent = "What are you into?"; lead.textContent = "Pick as many as you like.";
    const chips = document.createElement("div"); chips.className = "chips"; chips.setAttribute("aria-label", "What are you into?");
    for (const i of INTERESTS) {
      const b = button("chip", `${svg(i)}<span></span>`, () => { picked = INTERESTS.filter((x) => x === i ? !picked.includes(i) : picked.includes(x)); draw(); });
      b.querySelector("span")!.textContent = INTEREST_WORDS[i]; b.dataset.interest = i; b.setAttribute("aria-pressed", String(picked.includes(i)));
      chips.append(b);
    }
    body.append(chips);
    const next = button("next", `Next ${svg("next")}`, () => { step = 2; draw(); }); next.disabled = !picked.length;
    foot.append(button("ghost skip", "Skip", skip), next);
  } else if (step === 2) {
    h.textContent = "Who with?"; lead.textContent = "Pick one. You can change it any time in You > Interests.";
    const chips = document.createElement("div"); chips.className = "chips"; chips.setAttribute("role", "radiogroup"); chips.setAttribute("aria-label", "Who with?");
    for (const w of WHO) {
      const b = button("chip", `${svg(w)}<span></span>`, () => { who = w; draw(); });
      b.querySelector("span")!.textContent = WHO_WORDS[w]; b.dataset.who = w; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(who === w));
      chips.append(b);
    }
    body.append(chips);
    const next = button("next", `Next ${svg("next")}`, () => { step = 3; all = false; draw(); }); next.disabled = !who;
    foot.append(button("ghost", `${svg("back")} Back`, () => { step = 1; draw(); }), next);
  } else {
    h.textContent = "Rooms for you"; lead.textContent = all ? "Every ready-made room. Pick one to walk in." : "Ready-made rooms that fit what you picked. Pick one to walk in.";
    const grid = document.createElement("div"); grid.className = "rooms";
    shown().forEach((r, n) => {
      const b = button(`room${n === 0 && !all ? " best" : ""}`, `<span class="pic"><img alt="" loading="lazy" decoding="async" width="360" height="225"></span><span class="txt"><b></b><small></small><span class="go">Walk in ${svg("next", 14)}</span></span>`, () => void walk(r));
      b.dataset.room = r.id;
      const img = b.querySelector("img")!; img.src = `/places/${r.pic}.jpg`; img.addEventListener("error", () => img.remove());
      b.querySelector("b")!.textContent = r.name; b.querySelector("small")!.textContent = r.has;
      b.setAttribute("aria-label", `${r.name}: ${r.has}. Walk in`);
      grid.append(b);
    });
    body.append(grid);
    foot.append(button("ghost", `${svg("back")} Back`, () => { step = 2; draw(); }),
      button("ghost see-all", all ? "Just the ones for me" : "See all", () => { all = !all; draw(); }));
  }
}

function keep(answered: boolean) {
  setYou(answered ? { interests: picked, who, joined: Date.now() } : { joined: Date.now() });
  keepYouNow();
}
function close() { if (root) root.hidden = true; }
/** Skip: no questions, and never again; the page you're on is today's start. */
function skip() { keep(false); close(); }
/** Into a room of your own in `r` (the jam room), or the gear room's own page. */
async function walk(r: PickRoom) {
  keep(true);
  if (r.href || !r.studio) { went = r.href ?? "/studio.html"; location.assign(went); return; }
  const door = await import("./studio/door.ts");
  const name = "My studio", room = door.roomId(name);
  door.saveRecent(door.remember(door.loadRecent(), { room, name, studio: r.studio, mine: true, at: Date.now() }));
  went = door.inviteLink(location.origin, room, r.studio, name);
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
  step = 1; picked = [...y.interests]; who = y.who; all = false;
  root.hidden = false;
  draw();
  root.querySelector<HTMLButtonElement>(".chip")?.focus();
}

const harness = {
  state: () => ({
    decided, open: !!root && !root.hidden, step, picked: [...picked], who, all, went,
    rooms: root && !root.hidden && step === 3 ? [...root.querySelectorAll<HTMLElement>(".room")].map((b) => ({ id: b.dataset.room ?? "", name: b.querySelector("b")?.textContent ?? "", best: b.classList.contains("best"), picture: !!b.querySelector("img") })) : [],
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
