// The Tour's one page script (#7509): /tour.html is the index of every Tour page (tour.ts finds them), and
// /tour.html?page=<id> draws one: a hero (the promise and a live figure), its stops (each a live figure, what you see,
// why it matters, a way deeper), who it's for, and the call to action into the real room. Figures load when on screen
// and are freed when off (learn/figure-host.ts); sound waits for a tap on a figure's own Play. window.qtour drives it.
import "../brand.css";
import "../learn/page.css";
import "./tour.css";
import { addCommands } from "@rustybuns/util/commands";
import { check, obj, oneOf, str } from "@rustybuns/util/guard";
import { mountPalette } from "@rustybuns/util/palette";
import { figureHosts, still } from "../learn/figure-host.ts";
import { DOOR, ICON, iconSvg, PAGE, setTitle, titleOf } from "../paths.ts";
import { TOUR, TOUR_INDEX, tourHref, type TourCut, type TourPage } from "./tour.ts";

// lucide (ISC): arrow-left, arrow-right, arrow-down-to-line, users, compass
const BACK = '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>';
const ON = '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>';
const DEEPER = '<path d="M12 17V3"/><path d="m6 11 6 6 6-6"/><path d="M19 21H5"/>';
const PEOPLE = '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>';
const COMPASS = '<path d="m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z"/><circle cx="12" cy="12" r="10"/>';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const link = (href: string, cls: string, svg: string, text: string, after = false) => {
  const a = el("a", cls), i = el("span", "tr-icon");
  a.href = href; i.innerHTML = iconSvg(svg, 18);
  if (after) a.append(text, i); else a.append(i, text);
  return a;
};
const { figure, live } = figureHosts();

/** The way back to the index and out to the front door, over every Tour page. */
function bar(onIndex: boolean): HTMLElement {
  const nav = el("nav", "tr-bar");
  if (!onIndex) nav.append(link(TOUR_INDEX, "tr-back", COMPASS, PAGE.showcase.name));
  nav.append(link(DOOR, "tr-back", BACK, "Qollab Studio"));
  return nav;
}

/** Title, description and the share card, for this page (a link posted somewhere reads these). */
function meta(showing: string, description: string) {
  const title = titleOf("showcase", showing);
  setTitle("showcase", showing);
  const set = (attr: "name" | "property", key: string, value: string) => {
    let m = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
    if (!m) { m = el("meta"); m.setAttribute(attr, key); document.head.append(m); }
    m.content = value;
  };
  set("name", "description", description);
  set("property", "og:title", title);
  set("property", "og:description", description);
  set("property", "og:url", location.href);
}

/** The page's trailer: a button per cut over one video. Nothing loads and nothing sounds until a tap on Play, which
 *  loads that cut and plays it with sound (the house rule: sound only after a tap). Picking another cut stops it. */
function reel(t: NonNullable<TourPage["trailer"]>): HTMLElement {
  const sec = el("section", "tr-trailer");
  sec.dataset.part = "trailer";
  const box = el("div", "tr-reel"), video = el("video", "tr-video"), play = el("button", "tr-reel-play"), cuts = el("div", "tr-reel-cuts");
  video.preload = "none";
  video.playsInline = true;
  const label = el("span");
  play.type = "button";
  play.innerHTML = iconSvg(ICON.play, 28);
  play.append(label);
  box.append(video, play);
  let cut: TourCut = t.cuts[0]!;
  const buttons = t.cuts.map((c) => {
    const b = el("button", "tr-reel-cut", c.title);
    b.type = "button";
    b.addEventListener("click", () => pick(c));
    cuts.append(b);
    return b;
  });
  function pick(c: TourCut) {
    cut = c;
    video.pause();
    video.removeAttribute("src");
    video.controls = false;
    video.load();
    video.poster = c.poster;
    play.hidden = false;
    label.textContent = "Play, with sound";
    play.setAttribute("aria-label", `Play the trailer, with sound: ${c.title}`);
    t.cuts.forEach((x, i) => buttons[i]!.setAttribute("aria-pressed", String(x === c)));
    sec.dataset.cut = c.id;
  }
  play.addEventListener("click", () => {
    video.src = cut.file;
    video.controls = true;
    play.hidden = true;
    void video.play().catch(() => { play.hidden = false; });
  });
  pick(cut);
  sec.append(el("h2", undefined, t.title), el("p", "tr-reel-say", t.say), box, cuts);
  return sec;
}

function drawPage(p: TourPage): HTMLElement {
  const main = el("main", "tr");
  main.dataset.page = p.id;

  const hero = el("header", "tr-hero");
  hero.dataset.part = "hero";
  hero.append(el("p", "tr-kicker", titleOf("showcase")), el("h1", undefined, p.title), el("p", "tr-promise", p.promise),
    figure(p.hero.figure, "lc-big tr-big", p.hero.set), el("p", "tr-hero-say", p.hero.say));

  const stops = el("div", "tr-stops");
  p.sections.forEach((s, i) => {
    const sec = el("section", "tr-stop");
    sec.dataset.part = s.id;
    const words = el("div", "tr-words");
    words.append(el("p", "tr-step", `${String(i + 1).padStart(2, "0")} · ${s.kicker}`), el("h2", undefined, s.title));
    for (const line of s.say) words.append(el("p", undefined, line));
    words.append(el("p", "tr-why", s.why));
    if (s.more) words.append(link(s.more.href, "tr-more", DEEPER, s.more.name));
    sec.append(words, figure(s.figure, "tr-figure", s.set));
    stops.append(sec);
  });

  const who = el("section", "tr-who");
  who.dataset.part = "who";
  const ul = el("ul");
  for (const w of p.forWho) { const li = el("li"), i = el("span", "tr-icon"); i.innerHTML = iconSvg(PEOPLE, 18); li.append(i, w); ul.append(li); }
  who.append(el("h2", undefined, "Who it's for"), ul);

  const cta = el("section", "tr-cta");
  cta.dataset.part = "try";
  const go = link(p.tryIt.href, "tr-go", ON, p.tryIt.name, true);
  go.dataset.try = "";
  cta.append(el("h2", undefined, "Try it"), el("p", undefined, p.tryIt.say), go);

  main.append(bar(false), hero, ...(p.trailer ? [reel(p.trailer)] : []), stops, who, cta);
  const others = TOUR.filter((o) => o.id !== p.id);
  if (others.length) {
    const more = el("section", "tr-others");
    more.dataset.part = "others";
    more.append(el("h2", undefined, "More of the Showcase"), cards(others));
    main.append(more);
  }
  return main;
}

/** A card per page: its title and promise, the whole card a link. */
function cards(pages: readonly TourPage[]): HTMLElement {
  const list = el("ul", "tr-cards");
  for (const p of pages) {
    const li = el("li"), a = el("a", "tr-card");
    a.href = tourHref(p.id); a.dataset.tour = p.id;
    a.append(el("b", undefined, p.title), el("span", undefined, p.description));
    li.append(a); list.append(li);
  }
  return list;
}

function drawIndex(): HTMLElement {
  const main = el("main", "tr tr-index");
  const hero = el("header", "tr-hero");
  hero.dataset.part = "hero";
  hero.append(el("p", "tr-kicker", titleOf("showcase")), el("h1", undefined, "From an electron to a band in a room"),
    el("p", "tr-promise", "Sound you can hear and see, with you, your friend, your robot. Each page is one part of it, live, for someone who has never seen it."));
  const list = el("section", "tr-list");
  list.dataset.part = "pages";
  list.append(cards(TOUR));
  main.append(bar(true), hero, list);
  return main;
}

const asked = check(oneOf(TOUR.map((p) => p.id)), new URLSearchParams(location.search).get("page"));
const shown = TOUR.find((p) => p.id === asked) ?? null;
document.body.append(shown ? drawPage(shown) : drawIndex());
if (shown) meta(shown.title, shown.description);
else meta("", "From an electron to a band playing in a 3D room: live pages you can touch, one for each thing Qollab Studio offers.");

const state = () => ({
  page: shown?.id ?? null,
  pages: TOUR.map((p) => p.id),
  parts: [...document.querySelectorAll<HTMLElement>("[data-part]")].map((s) => s.dataset.part),
  figures: [...live].map(([host, f]) => ({ id: f.id, state: host.dataset.figure, on: !!f.dispose })),
  tryIt: shown?.tryIt.href ?? null,
  trailer: (() => { const v = document.querySelector<HTMLVideoElement>(".tr-video"); return v ? { cut: v.closest<HTMLElement>("[data-cut]")?.dataset.cut ?? null, loaded: !!v.getAttribute("src"), playing: !v.paused, muted: v.muted } : null; })(),
  still,
});
const Open = obj({ id: str() });
const open = (args: unknown) => {
  const id = check(Open, args)?.id;
  const p = TOUR.find((t) => t.id === id);
  if (!p) return { ok: false, why: `No Tour page by that id. These are: ${TOUR.map((t) => t.id).join(", ")}.` };
  location.assign(tourHref(p.id));
  return { ok: true, href: tourHref(p.id) };
};
Object.assign(window, { qtour: { state, open: (id: string) => open({ id }) } });
addCommands([
  { name: "qtour_state", title: "This Showcase page", group: PAGE.showcase.name, description: "The Tour page shown (null on the index), every page's id, the parts in page order, each live figure (id, on or off), the trailer (which cut, loaded, playing), where its Try it goes.", annotations: { readOnlyHint: true }, execute: state },
  { name: "qtour_open", title: "Open a Showcase page…", group: PAGE.showcase.name, ask: "a Showcase page's id", description: "Go to a Tour page by its id (qtour_state lists them).", inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] }, execute: open },
  { name: "qtour_index", title: "Showcase: every page", group: PAGE.showcase.name, description: "The Tour's index.", agent: false, execute: () => location.assign(TOUR_INDEX) },
  ...TOUR.map((p) => ({ name: `qtour_go_${p.id.replace(/-/g, "_")}`, title: `Showcase: ${p.title}`, group: PAGE.showcase.name, description: p.description, agent: false, execute: () => location.assign(tourHref(p.id)) })),
]);
mountPalette({ button: true, placeholder: "Tour…" });
