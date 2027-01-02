// Qollab Studio's front door (/door.html), a landing page (#6019): the live field at dusk (src/front-hero.ts) fills the
// screen behind everything, crowded up under the title, LEARN, BUILD and EVENT as lanes down the grass, each
// with a list of its apps. Scroll and the
// lane buttons slide up into the tabs along the top, and each lane's shelf follows one after another: its paths as
// things swinging in the dark (src/front-shelf.ts), each card opening on its app's first step and sliding in as it
// comes onto the screen, the lane you are reading lit on the field behind. The night's air hides behind one small
// button in the corner. After the shelves, the pedal-to-show chain, what works today, and a word for crews and for
// classes. `qdoor` is the harness for probes and the journey tests (test/front-door.test.ts).
import "./brand.css";
import "./studio/fonts.css";
import { clamp } from "@rustybuns/util";
import { mountHero } from "./front-hero.ts";
import { mountShelf, type ShelfItem } from "./front-shelf.ts";
import { eqosys } from "@rustybuns/util/eqosys";
import { APP, EQOSYS, SIGN_IN_FROM } from "./account.ts";
import { keepScheme } from "./scheme-client.ts";
import { SKIN } from "./guest-list.ts";
import { lessonsDone, onLessonsDone } from "./lessons-done.ts";
import { mountLearnBoard } from "./learn-board.ts";
import { lessonHref, lessonOpen, LOCK, lockSay, roles } from "./lesson-lock.ts";
import { COURSE_PAGE, DEMOS, DOOR, FLOWS, ICON, iconSvg, LESSON_GROUPS, LESSONS, PATHS, pathOf, SECTORS, STUDIO_RECORD, stepHref, TONES, TOUR_PAGE, type Newest, type PathId, type Sector, type SectorId } from "./paths.ts";
import { myDesigns } from "./studio/my-designs.ts";
import { newest } from "./studio/designs.ts";
import { keptClient } from "./kept-client.ts";
import { newestOf, PedalsReply, SetsReply, StacksReply } from "./kept.ts";
import { joinDialog } from "./join-dialog.ts";
import { addCommands } from "@rustybuns/util/commands";
import { mountShell } from "./shell.ts";
import { check, obj, str } from "@rustybuns/util/guard";
import { followTheme } from "./ui/theme.ts";
import { loadFont, wearFont } from "./studio/font-pick.ts";

// Event's Join (join-dialog.ts): a code or a link in, that room or listen page out; a bad entry says why and stays here
const joining = joinDialog();
/** The face the field paints each lane's word in on the grass: Qollab's thick one (brand.css). */
const FACE = '400 100px "Russo One", sans-serif';
/** The thing each path stands as on its lane's shelf. */
const ITEMS: Record<PathId, ShelfItem> = { learn: "guitar", planner: "stack", daw: "screen", instruments: "turntable", amps: "amp", builder: "board", eurorack: "board", speakers: "stack", playground: "mic", event: "wedge" };
const isSector = (v: string): v is SectorId => SECTORS.some((s) => s.id === v);

followTheme();
// headings and buttons in this viewer's You > Look pick, again on a page the back button brings back
wearFont(loadFont(), false);
addEventListener("pageshow", () => wearFont(loadFont(), false));
// lucide (ISC): layout-grid
const ICON_ROOMS = '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>';
/** Build's quick start over the door, loaded when it is first asked for: it carries every room. */
const pickRoom = async () => (await import("./build-start.ts")).openBuildStart({ token, ready: eq.ready, url: eq.eqosysUrl, name: () => eq.login()?.name ?? "" });
/** A lane's line: plain, with its weighed word strong, or as the console prompt whose last word rolls (door.html .roll). */
const writeLine = (p: HTMLElement, s: Sector) => {
  if (s.rolls) {
    p.classList.add("console");
    p.innerHTML = `<span class="said"></span><span class="prompt" aria-hidden="true">Build your <span class="roll"><span></span></span></span>`;
    p.querySelector(".said")!.textContent = s.line;
    // the first word again at the end, so the roll comes round without jumping back
    for (const [word, path] of [...s.rolls, s.rolls[0]!]) {
      const a = document.createElement("a");
      a.href = pathOf(path).href; a.tabIndex = -1; a.textContent = word; a.title = pathOf(path).name;
      p.querySelector(".roll > span")!.append(a);
    }
    return;
  }
  const [before, after] = s.weigh ? s.line.split(s.weigh) : [s.line];
  p.textContent = before!;
  if (s.weigh) {
    const strong = document.createElement("strong");
    strong.textContent = s.weigh;
    p.append(strong, after ?? "");
  }
};
/** A lane's apps, in the order its list and its shelf show them. */
const appsOf = (id: SectorId) => PATHS.filter((p) => p.sector === id);
/** A lane's apps as a plain bulleted list of links. */
const appList = (id: SectorId) => {
  const ul = document.createElement("ul");
  ul.className = "apps";
  // the lane's one way in for someone new, ahead of its apps
  const start = SECTORS.find((s) => s.id === id)!.start, first = document.createElement("li"), link = document.createElement("a");
  first.className = "start";
  link.href = start.href; link.dataset.start = id; link.innerHTML = iconSvg(start.icon, 18); link.append(start.fork?.host ?? start.say);
  first.append(link); ul.append(first);
  // Build's quick start (build-start.ts): pick a room, what is in it, go
  if (id === "studio") {
    const pick = document.createElement("a");
    pick.href = "#rooms"; pick.dataset.rooms = ""; pick.setAttribute("aria-haspopup", "dialog");
    pick.innerHTML = iconSvg(ICON_ROOMS, 18); pick.append("Pick your room");
    pick.addEventListener("click", (e) => { e.preventDefault(); void pickRoom(); });
    first.append(pick);
  }
  // Event forks (#6551): host, or join with the code or link you were sent (the dialog below)
  // Learn lists its lessons, each a link that starts it, under where it is done
  if (start.fork) {
    const join = document.createElement("a");
    join.href = "#join"; join.dataset.join = ""; join.setAttribute("aria-haspopup", "dialog");
    join.innerHTML = iconSvg(start.fork.icon, 18); join.append(start.fork.join);
    join.addEventListener("click", (e) => { e.preventDefault(); joining.ask(); });
    first.append(join);
  }
  // the lessons are one course, in order: a lesson finished (lessons-done.ts) wears a check for its icon
  const done = id === "learn" ? lessonsDone() : [];
  if (id === "learn") LESSON_GROUPS.forEach((g) => {
    const head = document.createElement("li"), say = document.createElement("span");
    head.className = "group"; say.className = "feat"; say.textContent = g.say; head.append(say); ul.append(head);
    for (const l of g.lessons) {
      const li = document.createElement("li"), a = document.createElement("a"), n = LESSONS.indexOf(l) + 1, finished = done.includes(l.id), open = lessonOpen(l.id, roles());
      li.className = `${n <= 4 ? "lesson" : "lesson more"}${finished ? " done" : ""}`;
      a.href = lessonHref(l, roles()); a.dataset.lesson = l.id; a.textContent = l.name;
      a.title = `Lesson ${n} of ${LESSONS.length}, about ${l.minutes} minutes${finished ? ", done" : ""}. ${l.does}${open ? "" : ` ${lockSay(roles()) ?? ""}`}`;
      if (finished) a.setAttribute("aria-label", `${l.name}, done`);
      li.insertAdjacentHTML("afterbegin", iconSvg(finished ? ICON.done : open ? pathOf(l.on).icon : LOCK, 18));
      li.append(a); ul.append(li);
    }
  });
  // the course's teacher page, and how far you have come through it
  if (id === "learn") {
    const li = document.createElement("li"), a = document.createElement("a");
    li.className = "lesson course"; a.href = COURSE_PAGE; a.dataset.course = "";
    a.textContent = done.length ? `${done.length} of ${LESSONS.length} done · Course plan` : "Course plan for teachers";
    a.title = `All ${LESSONS.length} lessons in order, with minutes and what each teaches, to print`;
    li.insertAdjacentHTML("afterbegin", iconSvg(ICON.course, 18));
    li.append(a); ul.append(li);
  }
  for (const p of id === "learn" ? [] : appsOf(id)) {
    const li = document.createElement("li"), a = document.createElement("a");
    a.href = p.href; a.dataset.app = p.id; a.textContent = p.name; a.title = p.does;
    li.insertAdjacentHTML("afterbegin", iconSvg(p.icon, 18));
    const feat = document.createElement("span");
    feat.className = "feat"; // a lane with one app has the room to give each feature its own line
    feat.textContent = appsOf(id).length === 1 ? p.features.replaceAll(" · ", "\n") : p.features;
    li.append(a, feat); ul.append(li);
  }
  const soon = SECTORS.find((s) => s.id === id)!.soon;
  if (soon) { const li = document.createElement("li"), say = document.createElement("span"); li.className = "soon"; say.textContent = "More soon!"; say.title = soon; li.append(say); ul.append(li); }
  return ul;
};
const shelf = mountShelf();
const list = document.getElementById("paths")!;
for (const s of SECTORS) {
  const section = document.createElement("section");
  section.className = "sector";
  section.dataset.sector = s.id;
  section.style.setProperty("--tone", TONES[s.id]);
  section.innerHTML = `<h2></h2><p class="line"></p><div class="cards"></div>`;
  section.querySelector("h2")!.textContent = s.word;
  writeLine(section.querySelector<HTMLElement>(".line")!, s);
  const cards = section.querySelector(".cards")!;
  cards.before(appList(s.id));
  // Learn's shelf: the paths, the tune-your-view quiz on a first visit (learn-board.ts)
  if (s.id === "learn") { const board = document.createElement("div"); board.className = "lb"; cards.before(board); onLessonsDone(mountLearnBoard(board).redraw); }
  for (const p of appsOf(s.id)) {
    const a = document.createElement("a");
    a.className = "path";
    a.href = p.href;
    a.dataset.path = p.id;
    a.title = `${p.name}: opens on ${p.first}`;
    a.innerHTML = `<span class="item"><canvas aria-hidden="true"></canvas></span><span class="text"><span class="icon">${iconSvg(p.icon, 20)}</span><b></b><span class="does"></span><span class="open">Open ${iconSvg(ICON.arrow, 16)}</span></span>`;
    a.querySelector("b")!.textContent = p.name;
    a.querySelector(".does")!.textContent = p.does;
    if (p.signIn) a.querySelector(".does")!.insertAdjacentHTML("afterend", '<span class="tag">Sign in with eqosys</span>');
    shelf.add(a.querySelector("canvas")!, ITEMS[p.id], TONES[s.id]);
    cards.append(a);
  }
  list.append(section);
}

// each card slides up into place as it comes onto the screen, and stays
const rise = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { e.target.classList.add("in"); rise.unobserve(e.target); } }, { rootMargin: "0px 0px -8% 0px" });
for (const a of list.querySelectorAll(".path")) rise.observe(a);

// the field is the menu, and scrolling reads it: under the field each lane's shelf stands one after another. Scrolling
// off the field slides the lane buttons up into the tabs, and the lane you are reading lights on the field behind, the
// camera flown over it. A lane button, its strip of grass or a tab scrolls to its shelf; #studio lands on it from a link.
const tabs = document.getElementById("tabs")!, tabFor = new Map<SectorId, HTMLButtonElement>();
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const shelfOf = (id: string) => list.querySelector<HTMLElement>(`.sector[data-sector="${id}"]`);
const go = (id: string | null, now = still) => {
  const el = id ? shelfOf(id) : null, behavior: ScrollBehavior = now ? "auto" : "smooth";
  if (el) el.scrollIntoView({ behavior, block: "start" }); else scrollTo({ top: 0, behavior });
};
for (const s of SECTORS) {
  const b = document.createElement("button");
  b.type = "button"; b.role = "tab"; b.dataset.tab = s.id; b.textContent = s.word; b.style.setProperty("--tone", TONES[s.id]);
  b.addEventListener("click", () => go(s.id));
  tabs.querySelector(".tablist")!.append(b); tabFor.set(s.id, b);
}
const hero = mountHero(document.getElementById("hero")!, SECTORS.map((s) => ({ id: s.id, word: s.word, tone: TONES[s.id], face: FACE, list: appList(s.id) })), go);
// more lessons finished, on your account or in another tab: Learn's lists tick them, on its lane and on its shelf
onLessonsDone(() => { for (const ul of document.querySelectorAll('[data-lane="learn"] .apps, [data-sector="learn"] .apps')) ul.replaceChildren(...appList("learn").childNodes); });
document.getElementById("field-back")!.addEventListener("click", () => go(null));

let reading: SectorId | null = null, frame = 0;
function read() {
  frame = 0;
  // 0 on the field, 1 once you have scrolled half a screen off it: the buttons are in the tabs and the field has dimmed
  const p = clamp(scrollY / (innerHeight * 0.55), 0, 1);
  document.body.style.setProperty("--p", p.toFixed(3));
  document.body.classList.toggle("scrolled", p >= 1);
  hero.morph(p, new Map([...tabFor].map(([k, b]) => [k, b.getBoundingClientRect()])));
  // the lane whose shelf crosses the upper third of the screen; none above the first shelf or past the last
  const line = innerHeight * 0.35;
  let now: SectorId | null = null;
  for (const s of SECTORS) { const r = shelfOf(s.id)!.getBoundingClientRect(); if (r.top <= line && r.bottom > line) now = s.id; }
  if (now === reading) return;
  reading = now; hero.lane(now);
  for (const [k, b] of tabFor) b.setAttribute("aria-selected", String(k === now));
  history.replaceState(null, "", now ? `#${now}` : location.pathname + location.search);
}
const soon = () => { frame ||= requestAnimationFrame(read); };
addEventListener("scroll", soon, { passive: true });
addEventListener("resize", soon);

// the night's air: an easter egg behind one small button in the corner of the field
const air = document.getElementById("air")!, egg = document.getElementById("air-egg")!;
egg.innerHTML = iconSvg(ICON.thermometer, 15);
const showAir = (open: boolean) => { air.hidden = !open; egg.setAttribute("aria-expanded", String(open)); };
egg.addEventListener("click", () => showAir(air.hidden !== false));
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!air.hidden) showAir(false); else if (reading) go(null);
});
showAir(false);
const asked = location.hash.slice(1);
if (isSector(asked)) go(asked, true);
read();
// the foot of the door, in pictures: the whole walk from nothing to the show, a row for each kind of person, every step
// a link that opens its tool; then what is live under each lane. The sentence a step had is its hover tip.
const flows = document.getElementById("flows")!;
/** Each step's link and the step, to point again at your newest design once your account answers. */
const stepLinks: [HTMLAnchorElement, (typeof FLOWS)[number]["steps"][number]][] = [];
/** Your newest saved design's id, signed in (none: every step opens its tool's first step). */
let newestKept: Newest = {};
for (const f of FLOWS) {
  const row = document.createElement("div"), who = document.createElement("span"), steps = document.createElement("ol");
  row.className = "flow"; row.dataset.flow = f.id; row.style.setProperty("--tone", TONES[pathOf(f.icon).sector]);
  who.className = "who"; who.innerHTML = `<span class="node">${iconSvg(pathOf(f.icon).icon, 24)}</span><b></b>`;
  who.querySelector("b")!.textContent = f.who;
  steps.className = "steps";
  f.steps.forEach((s, i) => {
    const p = pathOf(s.path), li = document.createElement("li");
    li.style.setProperty("--tone", TONES[p.sector]);
    li.innerHTML = `<a href="${stepHref(s)}" data-step="${i + 1}"><span class="node">${iconSvg(p.icon, 26)}</span><b></b></a>`;
    li.querySelector("b")!.textContent = s.say;
    li.querySelector("a")!.title = s.does;
    stepLinks.push([li.querySelector("a")!, s]);
    steps.append(li);
  });
  row.append(who, steps); flows.append(row);
}
const live = document.getElementById("live")!;
for (const s of SECTORS) {
  const col = document.createElement("li"), word = document.createElement("b"), row = document.createElement("div");
  col.style.setProperty("--tone", TONES[s.id]);
  word.textContent = s.word;
  for (const p of appsOf(s.id)) {
    const a = document.createElement("a");
    a.href = p.href; a.title = p.does; a.innerHTML = iconSvg(p.icon, 18); a.append(p.name);
    row.append(a);
  }
  if (s.soon) { const more = document.createElement("span"); more.className = "more"; more.textContent = "More soon!"; more.title = s.soon; row.append(more); }
  col.append(word, row); live.append(col);
}

// sign in with eqosys, top right in the shared bar: the jam room's own client (studio/page.ts), so one sign-in here is the
// same session there. Sign in opens eqosys beside the page; the chip redraws on the way back.
const eq = eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio", skin: SKIN });
// the shared bar (shell.ts): see-through over the field, solid once you have scrolled off it (door.html), the logo,
// the look in settings, You and the account where every page has them; the chip is the door's own, in the bar's slot
const qs = mountShell({ page: "landing", see: true, eq, account: false, search: "Learn, Build, Event…" });
const chips = [qs.slot("account")];
// once signed in, the door is the Green Room (src/green-room.ts); the full map (?map=1) stays where it is
const toGreenRoom = () => { if (eq.login() && new URLSearchParams(location.search).get("map") !== "1") location.replace(DOOR); };
const drawChips = (note?: string) => { for (const c of chips) eq.accountChip(c, { ...(note ? { note } : {}), onSignIn: toGreenRoom, onSignOut: () => drawChips() }); };
drawChips();
// signed in, a step opens your own setup (#6623): the newest design on your Profile, where the step's tool can open one
const token = () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; };
keepScheme({ token, ready: eq.ready }); // the picked colour scheme (src/scheme.ts), on the map too (#7370)
async function aimSteps() {
  const mine = token() ? await myDesigns(location.origin, token, localStorage).list() : null;
  const [pedals, stacks, sets] = await Promise.all([keptClient("pedals", PedalsReply, location.origin, token), keptClient("stacks", StacksReply, location.origin, token), keptClient("sets", SetsReply, location.origin, token)].map((k) => k.list()));
  newestKept = {
    ...(mine ? { designs: newest(mine.map((m) => m.design))?.id } : {}),
    ...(pedals ? { pedals: newestOf(pedals) } : {}), ...(stacks ? { stacks: newestOf(stacks) } : {}), ...(sets ? { sets: newestOf(sets) } : {}),
  };
  for (const [a, s] of stepLinks) a.href = stepHref(s, newestKept);
}
void eq.finishSignIn().then((back) => { if (back?.login && !back.error) toGreenRoom(); else if (back) drawChips(back.error); }).then(() => eq.ready).then(aimSteps); // back from eqosys with ?code=&state=

// "Not sure? Try a demo": one button under the title, four things that make a sound in one click, or no thanks
const demo = document.querySelector<HTMLDialogElement>("#demo")!;
for (const d of DEMOS) {
  const p = pathOf(d.path), a = document.createElement("a");
  a.href = p.href; a.dataset.demo = d.id; a.title = p.does;
  a.innerHTML = iconSvg(p.icon, 34); a.append(d.say);
  demo.querySelector(".picks")!.append(a);
}
document.getElementById("demo-ask")!.addEventListener("click", () => demo.showModal());
demo.addEventListener("click", (e) => { if (e.target === demo) demo.close(); }); // a click on the dark around it

/** What the door offers, in words: each lane, its way in and its apps, and the demos. What an agent reads first. */
const offers = () => ({
  what: "Qollab Studio's landing page. Three lanes: Learn (how to set gear up), Build (pick a room and what is in it, make music, plan the sound), Event (play it live with people).",
  signedIn: !!eq.login(),
  lanes: SECTORS.map((s) => ({
    id: s.id, word: s.word, for: s.line, start: { say: s.start.say, href: s.start.href },
    apps: appsOf(s.id).map((p) => ({ id: p.id, name: p.name, does: p.does, href: p.href, needsSignIn: p.signIn })),
  })),
  demos: DEMOS.map((d) => ({ id: d.id, say: d.say, href: pathOf(d.path).href })),
  flows: FLOWS.map((f) => ({ id: f.id, who: f.who, steps: f.steps.map((s) => ({ say: s.say, does: s.does, href: stepHref(s, newestKept) })) })),
  lessons: LESSONS.map((l) => ({ id: `lesson-${l.id}`, name: l.name, does: l.does, href: l.href, needsSignIn: l.signIn })),
});
const Pick = obj({ id: str(40) });
const Entry = obj({ entry: str(2000) });
/** Goes where `id` names (an app, a lane's way in, or a demo), or says what the ids are. */
const openById = (args: unknown) => {
  const id = check(Pick, args)?.id ?? "";
  const href = PATHS.find((p) => p.id === id)?.href ?? SECTORS.find((s) => s.id === id)?.start.href ?? DEMOS.map((d) => ({ ...d, href: pathOf(d.path).href })).find((d) => d.id === id)?.href ?? LESSONS.find((l) => `lesson-${l.id}` === id)?.href;
  if (!href) return { ok: false, why: `No "${id}" here.`, ids: [...SECTORS.map((s) => s.id), ...PATHS.map((p) => p.id), ...DEMOS.map((d) => d.id), ...LESSONS.map((l) => `lesson-${l.id}`)] };
  location.assign(href);
  return { ok: true, href };
};
addCommands([
  { name: "qdoor_offers", title: "What can I do here?", group: "Qollab Studio", description: "The landing page in words: the three lanes (Learn, Build, Event; Build's id is studio), each lane's way in for someone new, its apps (what each does, its address, whether it asks for a sign-in), the one-click demos, Learn's lessons, and the flows (the walk from nothing to the show for a DJ, a musician, a crew, a class), each step with its address. Read this first, match it to what the person wants, then call qdoor_open.", annotations: { readOnlyHint: true }, execute: offers },
  { name: "qdoor_open", title: "Open…", group: "Qollab Studio", ask: "learn, studio, event, an app, a demo or a lesson", description: "Go to a lane's way in (learn, studio, event), an app (planner, daw, instruments, amps, builder, speakers, playground) a demo (beat, mix, amp, stage) or a lesson (lesson-guitar, lesson-beat, ...) by its id from qdoor_offers. Studio's way in is a room of your own, sat at the keys.", inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] }, execute: openById },
  { name: "qdoor_demo", title: "Not sure? Try a demo", group: "Qollab Studio", description: "Opens the demo picker a person sees: four things that make a sound in one click.", agent: false, execute: () => demo.showModal() },
  { name: "qdoor_join", title: "Join with a code or link", group: "Start", ask: "the code or link you were sent", description: "Join an event or a room as a guest: `entry` is the link you were sent (a room's or a listen page's) or the room's code (words joined by dashes). Goes there, or says why it can't.", inputSchema: { type: "object", properties: { entry: { type: "string" } }, required: ["entry"] }, execute: (args: unknown) => { const e = check(Entry, args); if (!e) { joining.ask(); return { ok: false, why: "Give an entry: the code or the link." }; } return joining.go(e.entry); } },
  { name: "qdoor_studio_record", title: "Build: walk in recording", group: "Start", description: "Build's way in, already in Record: a room of your own, sat at the keys, counting in to record what you play (Jam is one press away).", execute: () => { location.assign(STUDIO_RECORD); return { ok: true, href: STUDIO_RECORD }; } },
  { name: "qdoor_rooms", title: "Build: pick your room", group: "Start", description: "Build's quick start: pick a room, pick what is in it, and walk in.", agent: false, execute: () => void pickRoom() },
  { name: "qdoor_tour", title: "See the Showcase", group: "Start", description: "The Showcase: marketing pages for someone new, one per thing Qollab Studio offers, from an electron to a band in a room, with live demos inside.", execute: () => { location.assign(TOUR_PAGE); return { ok: true, href: TOUR_PAGE }; } },
  ...SECTORS.map((s) => ({ name: `qdoor_${s.id}`, title: `${s.word}: ${s.start.say.toLowerCase()}`, group: "Start", description: `${s.word}'s way in.`, agent: false, execute: () => location.assign(s.start.href) })),
]);

declare global { interface Window { qdoor: typeof harness } }
const harness = {
  /** Each card as drawn: its path, the word it sits under, its name, where it goes, whether its name sits on one line, and the page's overflow. */
  state: () => ({
    paths: [...list.querySelectorAll<HTMLAnchorElement>("a.path")].map((a) => {
      const b = a.querySelector("b")!, line = parseFloat(getComputedStyle(b).lineHeight);
      const sector = a.closest<HTMLElement>(".sector")?.dataset.sector;
      const shown = a.getClientRects().length > 0;
      return { id: a.dataset.path, sector, name: b.textContent, href: a.getAttribute("href"), shown, oneLine: shown && b.getBoundingClientRect().height <= line * 1.2 && b.scrollWidth <= b.clientWidth };
    }),
    /** The three lanes, each with the links its field card lists and whether each is on the screen. */
    lanes: [...document.querySelectorAll<HTMLElement>(".lane")].map((c) => ({
      id: c.dataset.lane,
      apps: [...c.querySelectorAll<HTMLAnchorElement>("a[data-app]")].map((a) => {
        const r = a.getBoundingClientRect();
        return { id: a.dataset.app, name: a.textContent, href: a.getAttribute("href"), onScreen: a.checkVisibility({ visibilityProperty: true }) && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight };
      }),
    })),
    /** The lane that is open on the field, or null. */
    lane: hero.state().lane,
    overflowX: document.documentElement.scrollWidth > innerWidth,
    /** The account chip: where it lives (in the You menu since #7936, else the bar), whether it is on the screen, its words, and its box. */
    account: chips.map((c) => {
      const r = c.getBoundingClientRect();
      return { at: c.closest("#qs-you-panel") ? "you" : "bar", shown: c.getClientRects().length > 0 && r.width > 0, text: c.textContent?.trim() ?? "", left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top) };
    }),
    /** The You chip, the bar's one menu top right: on the screen or not, and its box. */
    you: (() => {
      const c = qs.you.chip, r = c.getBoundingClientRect();
      return { shown: c.getClientRects().length > 0 && r.width > 0, left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top) };
    })(),
  }),
  /** Scrolls to a lane's shelf (learn, studio or event), or back up to the field with null, as its button or tab does. */
  lane: (id: SectorId | null) => go(id),
  /** Each lane's way in on its field card, and the demo picker: open or not, and its picks. */
  starts: () => ({
    starts: [...document.querySelectorAll<HTMLAnchorElement>(".lane a[data-start]")].map((a) => ({ lane: a.dataset.start, say: a.textContent, href: a.getAttribute("href"), shown: a.checkVisibility({ visibilityProperty: true }) })),
    soon: [...document.querySelectorAll<HTMLElement>(".lane .soon")].map((li) => ({ lane: li.closest<HTMLElement>("[data-lane]")?.dataset.lane, say: li.textContent, links: li.querySelectorAll("a").length })),
    flows: [...document.querySelectorAll<HTMLElement>(".flow")].map((f) => ({ id: f.dataset.flow, steps: [...f.querySelectorAll<HTMLAnchorElement>(".steps a")].map((a) => a.getAttribute("href")) })),
    lessons: [...document.querySelectorAll<HTMLAnchorElement>(".lane a[data-lesson]")].map((a) => ({ id: a.dataset.lesson, href: a.getAttribute("href"), shown: a.checkVisibility({ visibilityProperty: true }) })),
    demo: { open: demo.open, picks: [...demo.querySelectorAll<HTMLAnchorElement>("a[data-demo]")].map((a) => ({ id: a.dataset.demo, say: a.textContent, href: a.getAttribute("href") })) },
  }),
  /** Opens the demo picker, as its button under the title does. */
  demo: () => document.getElementById("demo-ask")!.click(),
  /** Walks through a path's door, as a click on its card. */
  open: (id: PathId) => list.querySelector<HTMLAnchorElement>(`a[data-path="${id}"]`)?.click(),
  /** The open lane's shelf: each thing, whether it is on the screen, picked (nearest the middle) and drawn. */
  shelf: () => shelf.state(),
  /** The live field: `hero.state()` as drawn, `hero.set({ tempC, humidity, bank })` as the sliders and the mountain button. */
  hero,
};
window.qdoor = harness;
