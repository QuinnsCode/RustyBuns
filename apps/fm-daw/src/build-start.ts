// Build's quick start (#8183): a level select for rooms. The ready-made rooms and your saved setups stand side by side,
// each its own picture; press one, tick what is in it, and Go walks you in. Save keeps what you picked with your other
// designs (studio/my-designs.ts). A saved one also has Take it live: an event with that gear, and its link to send
// (studio/take-live.ts). One picker for the Green Room's Build tab, the level select's Build landing and, in a
// dialog, the front door. The rooms and what goes in them are data (studio/setup.ts). Each page loads this when Build
// is first opened, as it brings every room with it. `qbuild` is the harness (test/build-start-journey.test.ts).
import "./build-start.css";
import { iconSvg } from "./paths.ts";
import { loadRecent, remember, saveRecent, studios } from "./studio/door.ts";
import { myDesigns } from "./studio/my-designs.ts";
import { GEAR, GEAR_WORDS, gearIn, outfit, seshBuiltKey, walkIn, type Gear } from "./studio/setup.ts";
import type { StudioDef } from "./studio/room.ts";
import { takeLive, type LiveHost } from "./studio/take-live.ts";

// lucide (ISC): drum, piano, audio-waveform, guitar, mic, disc-3, play, bookmark, x, check, house, radio, copy
const ICONS: Record<Gear | "go" | "save" | "close" | "check" | "room" | "live" | "copy", string> = {
  drums: '<path d="m2 2 8 8"/><path d="m22 2-8 8"/><ellipse cx="12" cy="9" rx="10" ry="5"/><path d="M7 13.4v7.9"/><path d="M12 14v8"/><path d="M17 13.4v7.9"/><path d="M2 9v8a10 5 0 0 0 20 0V9"/>',
  keys: '<path d="M18.5 8c-1.4 0-2.6-.8-3.2-2A6.87 6.87 0 0 0 2 9v11a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-8.5C22 9.6 20.4 8 18.5 8"/><path d="M2 14h20"/><path d="M6 14v4"/><path d="M10 14v4"/><path d="M14 14v4"/><path d="M18 14v4"/>',
  bass: '<path d="M2 13a2 2 0 0 0 2-2V7a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0V4a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0v-4a2 2 0 0 1 2-2"/>',
  guitar: '<path d="m11.9 12.1 4.514-4.514"/><path d="M20.1 2.3a1 1 0 0 0-1.4 0l-1.114 1.114A2 2 0 0 0 17 4.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 17.828 7h1.344a2 2 0 0 0 1.414-.586L21.7 5.3a1 1 0 0 0 0-1.4z"/><path d="m6 16 2 2"/><path d="M8.2 9.9C8.7 8.8 9.8 8 11 8c2.8 0 5 2.2 5 5 0 1.2-.8 2.3-1.9 2.8l-.9.4A2 2 0 0 0 12 18a4 4 0 0 1-4 4c-3.3 0-6-2.7-6-6a4 4 0 0 1 4-4 2 2 0 0 0 1.8-1.2z"/>',
  booth: '<path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/>',
  dj: '<circle cx="12" cy="12" r="10"/><path d="M6 12c0-1.7.7-3.2 1.8-4.2"/><circle cx="12" cy="12" r="2"/><path d="M18 12c0 1.7-.7 3.2-1.8 4.2"/>',
  go: '<polygon points="6 3 20 12 6 21 6 3"/>',
  save: '<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/>',
  live: '<path d="M16.247 7.761a6 6 0 0 1 0 8.478"/><path d="M19.075 4.933a10 10 0 0 1 0 14.134"/><path d="M4.925 19.067a10 10 0 0 1 0-14.134"/><path d="M7.753 16.239a6 6 0 0 1 0-8.478"/><circle cx="12" cy="12" r="2"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  room: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
};

/** One card: a ready-made room (`key` its id) or a setup of yours (`key` its design's id). */
interface Card { key: string; name: string; def: StudioDef; mine: boolean }
const theRoom = (name: string) => name.replace(/^The /, "the ");
const list = (gear: readonly Gear[]) => gear.map((g) => GEAR_WORDS[g]).join(", ");

export interface BuildStart { el: HTMLElement; state: () => { picked: string; gear: Gear[]; no: Gear[]; ready: string[]; mine: string[]; loaded: boolean; said: string; link: string | null } }

/** The picker, ready to go in a page: the first room is already picked, so Go works from the start. */
export function mountBuildStart(o: Omit<LiveHost, "origin"> & { ready: Promise<unknown> }): BuildStart {
  const kept = myDesigns(location.origin, o.token, localStorage);
  const ready: Card[] = studios().filter((s) => s.id !== "yours").map((s) => ({ key: s.id, name: s.name, def: s.def, mine: false }));
  let mine: Card[] = [], loaded = false, answered = true, picked = ready[0]!, gear = gearIn(picked.def), now = outfit(picked.def, gear), said = "";

  const el = document.createElement("section");
  el.className = "qbuild";
  el.setAttribute("aria-label", "Pick a room and walk in");
  el.innerHTML = `<div class="sets"><section class="ready"><h3>Ready to go</h3><div class="cards" role="radiogroup" aria-label="Ready-made rooms"></div></section><section class="yours"><h3>Yours</h3><div class="cards" role="radiogroup" aria-label="Your saved setups"></div></section></div>
<div class="load"><div class="with"><b class="called"></b><div class="gear" role="group" aria-label="What is in it"></div><p class="say" role="status"></p></div>
<div class="acts"><button class="save" type="button">${iconSvg(ICONS.save, 18)}Save</button><button class="live" type="button">${iconSvg(ICONS.live, 18)}<span>Take it live</span></button><a class="go">${iconSvg(ICONS.go, 20)}Go</a></div>
<form class="naming" hidden><label>Name it <input type="text" maxlength="60" autocomplete="off" spellcheck="false" enterkeyhint="done"></label><button type="submit">Save</button><button class="no" type="button" aria-label="Don't save">${iconSvg(ICONS.close, 18)}</button></form>
<div class="sent" hidden><label>Send this link <input type="text" readonly></label><button class="copy" type="button">${iconSvg(ICONS.copy, 18)}<span>Copy link</span></button></div></div>`;
  const $ = <T extends HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const naming = $<HTMLFormElement>(".naming"), input = naming.querySelector("input")!;

  function card(c: Card): HTMLButtonElement {
    const b = document.createElement("button"), on = c.key === picked.key, has = gearIn(c.def);
    b.type = "button"; b.className = "room"; b.dataset.key = c.key;
    b.setAttribute("role", "radio"); b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1;
    b.setAttribute("aria-label", `${c.name}. ${has.length ? `In it: ${list(has)}` : "No instruments in it yet"}`);
    b.innerHTML = `<span class="pic">${iconSvg(ICONS.room, 28)}<img alt="" loading="lazy" decoding="async" width="360" height="225"><i>${iconSvg(ICONS.check, 16)}</i></span><b></b><span class="has" aria-hidden="true">${has.map((g) => iconSvg(ICONS[g], 15)).join("")}</span>`;
    b.querySelector("b")!.textContent = c.name;
    // a setup made from a ready-made room shows that room; one built from nothing keeps the house
    const img = b.querySelector("img")!;
    img.addEventListener("error", () => img.remove());
    img.src = `/places/${c.def.id}.jpg`;
    b.addEventListener("click", () => choose(c));
    return b;
  }
  function drawCards() {
    $(".ready .cards").replaceChildren(...ready.map(card));
    if (mine.length) return $(".yours .cards").replaceChildren(...mine.map(card));
    const none = document.createElement("p");
    none.className = "none"; none.textContent = !loaded ? "Looking for yours…" : answered ? "Save a setup and it waits for you here." : "Your account didn't answer. Yours will be here next time.";
    $(".yours .cards").replaceChildren(none);
  }
  function drawLoad() {
    $(".load .called").textContent = picked.name;
    $(".gear").replaceChildren(...GEAR.map((g) => {
      const b = document.createElement("button"), on = gear.includes(g) && !now.no.includes(g);
      b.type = "button"; b.dataset.gear = g; b.setAttribute("aria-pressed", String(on));
      b.innerHTML = `${iconSvg(ICONS[g], 20)}<span></span>`; b.querySelector("span")!.textContent = GEAR_WORDS[g];
      b.addEventListener("click", () => {
        gear = GEAR.filter((x) => x === g ? !on : gear.includes(x) && !now.no.includes(x));
        now = outfit(picked.def, gear);
        said = now.no.length ? `No room for the ${list(now.no).toLowerCase()} in here. Take something out first.` : "";
        drawLoad();
        $(`.gear [data-gear="${g}"]`).focus({ preventScroll: true });
      });
      return b;
    }));
    $(".say").textContent = said;
    drawLive();
    // live, Go is the way into the event; else a room of your own
    $<HTMLAnchorElement>(".go").href = liveLink() ?? to().href;
    $(".go").setAttribute("aria-label", `Go: walk into ${theRoom(picked.name)}`);
  }
  /** The setups taken live from here, by card: the gear that went, and its link to send. */
  const lives = new Map<string, { def: StudioDef; link: string }>();
  let going = false;
  /** The live link of what is picked. Its gear changed since: none, till it is taken live again (the same event, the same link). */
  const liveLink = () => { const l = lives.get(picked.key); return l?.def === now.def ? l.link : null; };
  function drawLive() {
    const link = liveLink();
    $(".live").hidden = !picked.mine;
    // still in the tab order while it works, so the press keeps its focus
    $(".live").setAttribute("aria-disabled", String(going));
    $(".live span").textContent = going ? "Taking it live…" : "Take it live";
    $(".sent").hidden = !link;
    if (link) $<HTMLInputElement>(".sent input").value = link;
  }
  async function goLive() {
    if (going || !picked.mine) return;
    const c = picked, def = now.def;
    going = true; said = ""; drawLoad();
    await o.ready;
    const got = await takeLive({ ...o, origin: location.origin }, { id: c.key, name: c.name, def });
    going = false;
    if (got.ok) lives.set(c.key, { def, link: got.link });
    // picked another meanwhile: what happened is said by name
    said = `${c === picked ? "" : `${c.name}: `}${got.ok ? "It's live. Send the link, then press Go: the doors open when you walk in." : got.why}`;
    drawLoad();
  }
  $(".live").addEventListener("click", () => void goLive());
  $(".copy").addEventListener("click", async () => {
    const field = $<HTMLInputElement>(".sent input"), words = $(".copy span");
    try { await navigator.clipboard.writeText(field.value); words.textContent = "Copied"; setTimeout(() => { words.textContent = "Copy link"; }, 1600); }
    catch { field.focus(); field.select(); said = "This browser won't copy it. The link is selected: copy it by hand."; $(".say").textContent = said; }
  });
  /** Where Go leads: drawn once per pick, so the link you see is the one you walk. */
  let way: { from: StudioDef; name: string; to: ReturnType<typeof walkIn> } | null = null;
  function to() {
    if (way?.from !== now.def || way.name !== picked.name) way = { from: now.def, name: picked.name, to: walkIn(location.origin, now.def, picked.name) };
    return way.to;
  }
  function choose(c: Card) {
    picked = c; gear = gearIn(c.def); now = outfit(c.def, gear); said = "";
    for (const b of el.querySelectorAll<HTMLElement>(".room")) { const on = b.dataset.key === c.key; b.setAttribute("aria-checked", String(on)); b.tabIndex = on ? 0 : -1; }
    naming.hidden = true; $(".acts").hidden = false;
    drawLoad();
  }
  // arrows move the pick, as in any set of radios
  $(".sets").addEventListener("keydown", (e) => {
    const by = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!by) return;
    e.preventDefault(); e.stopPropagation();
    const all = [...ready, ...mine], c = all[(all.findIndex((x) => x.key === picked.key) + by + all.length) % all.length]!;
    choose(c);
    [...el.querySelectorAll<HTMLElement>(".room")].find((b) => b.dataset.key === c.key)?.focus();
  });
  $(".go").addEventListener("click", (e) => {
    if (liveLink()) return;
    const t = to();
    // the room as you set it goes ahead of you: the jam room reads it for this sesh, and hands it to whoever joins
    if (t.built) try { localStorage.setItem(seshBuiltKey(t.room), JSON.stringify(t.built)); } catch {
      e.preventDefault(); said = "This browser won't keep changes to a room. Pick one as it comes."; return drawLoad();
    }
    saveRecent(remember(loadRecent(), { room: t.room, name: picked.name, studio: t.studio, mine: true, at: Date.now() }));
  });
  const nameIt = (on: boolean) => { naming.hidden = !on; $(".acts").hidden = on; };
  $(".save").addEventListener("click", () => {
    nameIt(true);
    input.value = picked.mine ? picked.name : `My ${picked.name.replace(/^The /, "")}`;
    input.focus(); input.select();
  });
  naming.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); nameIt(false); $(".save").focus(); } });
  naming.querySelector(".no")!.addEventListener("click", () => { nameIt(false); $(".save").focus(); });
  naming.addEventListener("submit", (e) => {
    e.preventDefault();
    const name = input.value.trim().slice(0, 60);
    if (!name) return input.focus();
    void keep(name);
  });
  /** Saves what is picked under `name`: over the setup of yours that has that name, else as a new one. */
  async function keep(name: string) {
    const had = mine.find((m) => m.name === name), id = had?.key ?? `d-${crypto.randomUUID().slice(0, 13)}`, def = { ...now.def, name };
    const done = await kept.keep({ id, name, at: Date.now(), def });
    if (!done.ok) { said = done.why; return drawLoad(); }
    const c: Card = { key: id, name, def, mine: true };
    mine = [c, ...mine.filter((m) => m.key !== id)];
    drawCards(); choose(c);
    said = "Saved. It's under Yours."; drawLoad();
    $(".go").focus({ preventScroll: true });
  }
  async function load() {
    await o.ready;
    const got = await kept.list();
    const old = new Set(mine.map((m) => m.key)); // saved while the account was answering
    mine = [...mine, ...(got ?? []).filter((m) => !old.has(m.design.id)).map((m) => ({ key: m.design.id, name: m.design.name, def: m.design.def, mine: true }))];
    loaded = true; answered = got !== null;
    drawCards();
  }
  drawCards(); drawLoad(); void load();

  const it: BuildStart = { el, state: () => ({ picked: picked.key, gear: gearIn(now.def), no: now.no, ready: ready.map((c) => c.key), mine: mine.map((c) => c.name), loaded, said, link: liveLink() }) };
  window.qbuild = it.state;
  return it;
}

/** The picker over the page, for the front door: Esc, the X or a press outside it closes it. */
export function openBuildStart(o: Parameters<typeof mountBuildStart>[0]) {
  let d = document.querySelector<HTMLDialogElement>("dialog.qbuild-over");
  if (!d) {
    d = document.createElement("dialog");
    d.className = "qbuild-over"; d.setAttribute("aria-label", "Build: pick your room");
    d.innerHTML = `<header><h2>Pick your room</h2><button class="x" type="button" aria-label="Close">${iconSvg(ICONS.close, 20)}</button></header>`;
    const over = d;
    over.querySelector(".x")!.addEventListener("click", () => over.close());
    over.addEventListener("click", (e) => { if (e.target === over) over.close(); });
    over.append(mountBuildStart(o).el);
    document.body.append(over);
  }
  d.showModal();
}

declare global { interface Window { qbuild?: BuildStart["state"] } }
