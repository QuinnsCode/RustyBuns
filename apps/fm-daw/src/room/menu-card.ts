// The gear room's start card. You land at a spot in the room (spots.ts): the card says what it is in one line, with one
// button to do it, and a tab for each of the others. With a lesson on, it is that lesson's steps instead. The same
// lesson is chalked on the board over the rack (chalkboard.ts).
// lucide (ISC): audio-lines, guitar, circuit-board, graduation-cap, tent, repeat, mouse, hand, rotate-cw, cable,
// circle-gauge, unplug, clipboard-list, plus, volume-2, volume-x, sliders-horizontal, log-out, play
import { LESSONS, RIG_LESSONS } from "../studio/lessons.ts";
import type { LessonView } from "../studio/page-lesson.ts";
import { lessonsDone } from "../lessons-done.ts";
import { SPOTS, spotOf, type SpotGo, type SpotId } from "./spots.ts";

const I = {
  music: '<path d="M2 10v3"/><path d="M6 6v11"/><path d="M10 3v18"/><path d="M14 8v7"/><path d="M18 5v13"/><path d="M22 10v3"/>',
  learn: '<path d="M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z"/><path d="M22 10v6"/><path d="M6 12.5V16a6 3 0 0 0 12 0v-3.5"/>',
  show: '<path d="M3.5 21 14 3"/><path d="M20.5 21 10 3"/><path d="M15.5 21 12 15l-3.5 6"/><path d="M2 21h20"/>',
  guitar: '<path d="m11.9 12.1 4.514-4.514"/><path d="M20.1 2.3a1 1 0 0 0-1.4 0l-1.114 1.114A2 2 0 0 0 17 4.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 17.828 7h1.344a2 2 0 0 0 1.414-.586L21.7 5.3a1 1 0 0 0 0-1.4z"/><path d="m6 16 2 2"/><path d="M8.23 9.85A3 3 0 0 1 11 8a5 5 0 0 1 5 5 3 3 0 0 1-1.85 2.77l-.92.38A2 2 0 0 0 12 18a4 4 0 0 1-4 4 6 6 0 0 1-6-6 4 4 0 0 1 4-4 2 2 0 0 0 1.85-1.23z"/>',
  mouse: '<rect x="5" y="2" width="14" height="20" rx="7"/><path d="M12 6v4"/>',
  hand: '<path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>',
  turn: '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  cable: '<path d="M17 19a1 1 0 0 1-1-1v-2a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2a1 1 0 0 1-1 1z"/><path d="M17 21v-2"/><path d="M19 14V6.5a1 1 0 0 0-7 0v11a1 1 0 0 1-7 0V10"/><path d="M21 21v-2"/><path d="M3 5V3"/><path d="M4 10a2 2 0 0 1-2-2V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2a2 2 0 0 1-2 2z"/><path d="M7 5V3"/>',
  knob: '<path d="M15.6 2.7a10 10 0 1 0 5.7 5.7"/><circle cx="12" cy="12" r="2"/><path d="M13.4 10.6 19 5"/>',
  unplug: '<path d="m19 5 3-3"/><path d="m2 22 3-3"/><path d="M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z"/><path d="M7.5 13.5 10 11"/><path d="M10.5 16.5 13 14"/><path d="m12 6 6 6 2.3-2.3a2.4 2.4 0 0 0 0-3.4l-2.6-2.6a2.4 2.4 0 0 0-3.4 0Z"/>',
  sheet: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  run: '<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/><path d="M16 17h4"/><path d="M4 13h4"/>',
  board: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M11 9h4a2 2 0 0 0 2-2V3"/><circle cx="9" cy="9" r="2"/><path d="M7 21v-4a2 2 0 0 1 2-2h4"/><circle cx="15" cy="15" r="2"/>',
  speakers: '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>',
  desk: '<path d="M10 5H3"/><path d="M12 19H3"/><path d="M14 3v4"/><path d="M16 17v4"/><path d="M21 12h-9"/><path d="M21 19h-5"/><path d="M21 5h-7"/><path d="M8 10v4"/><path d="M8 12H3"/>',
  out: '<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>',
  muted: '<path d="M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z"/><path d="m16.5 14.5 5-5"/><path d="m16.5 9.5 5 5"/>',
  play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
} as const;
type Icon = keyof typeof I;

const svg = (i: Icon) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[i]}</svg>`;
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** What you can build in the room, as the chalkboard lists it. */
export const BUILDS: readonly string[] = [
  "Guitar into an amp into a cab: you hear it",
  "Pedals in a row between the guitar and the amp",
  "Two pedals side by side on Q Split",
  "Patch the sound wall, right of the rack",
  "Send from the mixer through a pedal and back",
];

/** Each key: its keycap (or the pointer move), an icon, and what it does. */
const KEYS: readonly { key: string; icon: Icon; words: string }[] = [
  { key: "WASD", icon: "mouse", words: "Walk. The mouse looks" },
  { key: "Shift", icon: "run", words: "Hold to run (or the left stick in, or the right trigger)" },
  { key: "Click", icon: "hand", words: "Pick a box up. Click again to set it down" },
  { key: "Q E", icon: "turn", words: "Turn the box you hold" },
  { key: "Click", icon: "cable", words: "Take a cable from a jack, then click another jack" },
  { key: "Drag", icon: "knob", words: "Turn a knob" },
  { key: "G", icon: "unplug", words: "Let go of a cable (or right-click)" },
  { key: "B", icon: "sheet", words: "A pedal's build sheet: schematic, board, parts, kit" },
  { key: "H", icon: "eye", words: "In a lesson: show me where the next step is" },
  { key: "N", icon: "plus", words: "A new sound wall module" },
  { key: "Drop", icon: "board", words: "Drop a tscircuit board's JSON: it stands as a pedal" },
  { key: "M", icon: "speakers", words: "Speakers up or down" },
  { key: "Tab", icon: "desk", words: "The desk: your strip and its sends" },
  { key: "Esc", icon: "out", words: "Pause: let go of the mouse" },
];

/** A step's job as what to do and how: "Cable X into Y: F on ..." and "Cable X (an amp ...)" each split in two. */
export function stepWords(job: string): { what: string; how: string } {
  const m = /^([^(:]+?)(: | \()(.*)$/.exec(job);
  if (!m) return { what: job, how: "" };
  return { what: m[1]!, how: m[2] === ": " ? m[3]! : m[3]!.replace(/\)$/, "") };
}

const SPOT_ICON: Record<SpotId, Icon> = { music: "music", gear: "guitar", design: "board", learn: "learn", show: "show" };
/** The room's lessons, and the next one you haven't finished (the first again once they all are). */
const OFFER = RIG_LESSONS.flatMap((id) => LESSONS.filter((l) => l.id === id));
export const nextRigLesson = () => { const done = lessonsDone(); return OFFER.find((l) => !done.includes(l.id)) ?? OFFER[0]!; };

// `ghost` is what a pad's d-pad stops on (../room-states.ts padCard)
const goButton = (g: SpotGo, main: boolean) => {
  const id = main ? ' id="play" class="ghost"' : ' class="also ghost"', words = `${main ? svg("play") : ""}<span>${esc(g.say)}</span>`;
  return "href" in g ? `<a${id} href="${g.href}">${words}</a>` : `<button${id} type="button" data-run="${g.run}">${words}</button>`;
};
function spotCard(at: SpotId): string {
  const s = spotOf(at), learn = at === "learn";
  const all = learn ? `<details><summary>All ${OFFER.length} lessons</summary><ol class="offer">${OFFER.map((l) => `<li><button type="button" data-lesson="${l.id}">${esc(l.title)}</button></li>`).join("")}</ol></details>` : "";
  return `<nav class="spots" aria-label="Where to">${SPOTS.map((x) => `<button type="button" data-spot="${x.id}"${x.id === at ? ' aria-current="true"' : ""}>${svg(SPOT_ICON[x.id])}<span>${esc(x.tab)}</span></button>`).join("")}</nav>
<div class="spot"><div class="spot-say" aria-live="polite"><h1>${esc(s.at)}</h1><p id="menu-now">${esc(learn ? `Next: ${nextRigLesson().title}.` : s.line)}</p></div>
<div class="spot-go">${goButton(s.go, true)}${s.also ? goButton(s.also, false) : ""}</div></div>${all}`;
}
function lessonCard(s: LessonView): string {
  const now = s.done ? "You finished this lesson. The rig is yours: keep playing." : `Step ${s.next + 1} of ${s.steps.length} is next. The steps are on the chalkboard too.`;
  const steps = s.steps.map((st, i) => {
    const w = stepWords(st.job), next = i === s.next;
    return `<li class="${st.done ? "done" : next ? "next" : ""}"><b>${esc(w.what)}</b>${next && w.how ? `<span>${esc(w.how)}</span>` : ""}${next && st.why ? `<span class="why">${esc(st.why)}</span>` : ""}</li>`;
  }).join("");
  return `<h1>${esc(s.title)}</h1><p id="menu-now" aria-live="polite">${now}</p><ol class="steps">${steps}</ol>
<div class="spot-go">${goButton({ say: s.done ? "Walk in" : s.next ? "Back to the lesson" : "Start the lesson", run: "play" }, true)}<button type="button" class="also" data-lesson="leave">Leave the lesson</button></div>`;
}

/** The card as things stand: the lesson that is on, else the spot you are at. Redrawn only when what it says changes. */
export function drawMenu(card: HTMLElement, s: LessonView | null, at: SpotId): void {
  const key = JSON.stringify(s ?? [at, nextRigLesson().id]);
  if (card.dataset.said === key) return;
  card.dataset.said = key;
  const held = card.contains(document.activeElement) ? document.activeElement?.closest<HTMLElement>("[data-spot]") : null;
  card.classList.toggle("on-lesson", !!s);
  card.innerHTML = s ? lessonCard(s) : spotCard(at);
  if (held) card.querySelector<HTMLElement>(`[data-spot="${at}"]`)?.focus({ preventScroll: true }); // the arrow keys keep their place
}

/** The speakers button: an icon and its key, the words in its tip. */
export function speakersButton(el: HTMLElement, up: boolean): void {
  const words = up ? "Speakers up: M brings them down" : "Speakers down: click or M brings them up";
  el.innerHTML = `${svg(up ? "speakers" : "muted")}<kbd>M</kbd>`;
  el.classList.add("tip", "below");
  el.dataset.tip = words;
  el.setAttribute("aria-label", words);
}

/** Tap a tip to show it (touch has no hover); tap anywhere else to hide it. */
export function tapTips(root: Document): void {
  root.addEventListener("click", (e) => {
    const t = e.target instanceof Element ? e.target.closest(".tip") : null;
    for (const on of root.querySelectorAll(".tip.on")) if (on !== t) on.classList.remove("on");
    t?.classList.toggle("on");
  });
}

/** The keys as a list: on the start card and under the pause menu's Keys. */
export const keysList = () => `<ul class="keys-list">${KEYS.map((k) => `<li><span class="key">${svg(k.icon)}<kbd>${k.key}</kbd></span><span>${esc(k.words)}</span></li>`).join("")}</ul>`;
