// The Green Room's Event tab (src/green-room.ts): a night as a poster you fill in by answering When, Who and What. Every
// answer has ready-made ones to tap and a "Dial it in" for the rest, so a night is two taps (Make it, Open the room) or as
// exact as you like. Making it puts the event on your eqosys account; its room is named for it, and only you can open it
// (guest-list.ts nightRoom). Each level then has a pass to copy, and under it all is every level's night, before, during and
// after. The plan is src/event-plan.ts; `state()` is the harness (qgreen.event).
import "./event-menu.css";
import { events, opensFor, PLAYS, RUN_SHEET, type Event, type Plays, type Said } from "@rustybuns/util/events";
import { check, oneOf } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import { dates, DESKS, deskOf, doorsOf, DRUMS, freshPlan, hoursOf, INSTRUMENTS, partsOf, phaseOf, PHASES, Plan, placeOf, planOf, roomHref } from "./event-plan.ts";
import { permSvg } from "./perms.ts";

const DRAFT = "qollab-studio:night";
const PLACES: [string, string][] = [["sound-stage", "Sound stage"], ["desert-gathering", "Desert gathering"], ["barn", "The barn"], ["basement", "Basement"], ["live-room", "Live room"], ["desk-concert", "Desk concert"], ["scoring-hall", "Scoring hall"]];
const PLAY_WORDS: Record<Plays, string> = { artist: "Artists", vip: "VIPs", guest: "Everyone" };
const ACCESS_WORDS = [["anyone", "Anyone"], ["rsvp", "RSVP"], ["invite", "Invite only"]] as const;
const lucide = (paths: string, size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
const SHIELD = '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>';
const STAR = '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>';
const TICKET = '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>';
const MEGAPHONE = '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>';
const LEFT = '<path d="m15 18-6-6 6-6"/>', RIGHT = '<path d="m9 18 6-6-6-6"/>', X = '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';
const LEVEL_ICON: Record<string, string> = { owner: permSvg("lead", 18), promoter: lucide(MEGAPHONE), security: lucide(SHIELD), crew: permSvg("mix", 18), artist: permSvg("play", 18), vip: lucide(STAR), guest: lucide(TICKET) };

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const day = (at: number) => new Date(at).toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
const local = (at: number) => new Date(at - new Date(at).getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export interface EventMenuHost { url: () => string; token: () => string | null; name: () => string; ready: Promise<unknown> }

export function mountEventMenu(box: HTMLElement, host: EventMenuHost) {
  const api = events({ url: host.url, token: host.token });
  let mine: Event[] = [], on: Event | null = null, level = "owner", said = "", bad = false, busy = false;
  let link = ""; // a pass this browser wouldn't copy, shown to copy by hand
  const dialled = new Set<string>();
  const kept = (() => { try { return check(Plan, parseJson(localStorage.getItem(DRAFT) ?? "")); } catch { return null; } })();
  // a plan kept from another day starts over from now: its Friday has been
  let draft: Plan | null = kept && kept.start !== null && kept.start < Date.now() ? { ...kept, start: null } : kept;
  let plan: Plan = draft ?? freshPlan(host.name());

  const say = (words: string, wrong = false) => { said = words; bad = wrong; };
  /** The answer, or null with why in the status line. */
  const got = <T>(r: Said<T>): T | null => { if (r.ok) return r.value; say(r.error, true); return null; };
  const place = (e: Event, at = plan.place) => ({ ...e.where, room: `${location.origin}${roomHref(e, at)}` });
  const keepMine = (e: Event) => { mine = mine.some((m) => m.id === e.id) ? mine.map((m) => (m.id === e.id ? e : m)) : [e, ...mine]; if (on?.id === e.id) on = e; };

  // ---- what you change: a draft stays in this browser, a made night saves to your account ----
  let timer = 0, saving: Promise<void> = Promise.resolve();
  function change(next: Partial<Plan>) {
    plan = { ...plan, ...next };
    if (on) { say("Saving…"); clearTimeout(timer); timer = window.setTimeout(save, 500); }
    else { draft = plan; try { localStorage.setItem(DRAFT, JSON.stringify(plan)); } catch { /* no storage: it lasts till you leave */ } }
    draw();
  }
  /** Send what's unsaved now, one save at a time so an older answer never lands on a newer one. */
  function save(): Promise<void> {
    clearTimeout(timer); timer = 0;
    const e = on, p = plan;
    if (!e) return saving;
    saving = saving.then(async () => {
      const next = got(await api.edit(e.id, { ...partsOf(p, e.when.start ?? e.at, e), where: place({ ...e, name: p.name.trim() || "Our night" }, p.place) }));
      if (next) { keepMine(next); say("Saved"); }
      draw();
    });
    return saving;
  }
  const settled = () => (timer ? save() : saving);

  async function pick(e: Event | null) {
    if (busy) return;
    await settled();
    on = e; link = ""; say("");
    plan = e ? planOf(e, placeOf(e) ?? "sound-stage") : draft ?? freshPlan(host.name());
    draw();
  }
  async function make() {
    if (busy) return;
    busy = true; say("Making it…"); draw();
    const e = got(await api.make({ kind: "party", ...partsOf(plan, Date.now()) }));
    // the room is named for the event, so its link goes on once there is one
    const roomed = e && got(await api.edit(e.id, { where: place(e) }));
    busy = false;
    if (e) {
      on = roomed ?? e; keepMine(on);
      plan = planOf(on, plan.place); draft = null;
      try { localStorage.removeItem(DRAFT); } catch { /* no storage */ }
      if (roomed) say("It's on. Open the room, then hand out the passes.");
    }
    draw();
  }
  /** A pass: the event's page, with an invite for a level above a plain guest's. Yours for that level again if it's still open. */
  async function pass(role: string) {
    if (!on || busy) return;
    const e = on, now = Date.now(), page = `${host.url()}/e/${e.id}`;
    busy = true; link = "";
    let code = "";
    if (role !== "guest" || plan.access === "invite") {
      code = e.guests.invites.find((i) => i.role === role && i.by === e.guests.owner && i.left !== 0 && (i.until ?? Infinity) > now)?.code ?? "";
      if (!code) {
        const made = got(await api.invite(e.id, role));
        if (made) { code = made; keepMine({ ...e, guests: { ...e.guests, invites: [...e.guests.invites, { code: made, role, by: e.guests.owner, at: now, used: 0 }] } }); }
        else { busy = false; return draw(); }
      }
    }
    const url = code ? `${page}?invite=${code}` : page, name = RUN_SHEET.find((r) => r.role === role)?.name ?? role;
    busy = false;
    try { await navigator.clipboard.writeText(url); say(`${name} pass copied. Send it to them.`); } catch { link = url; say(`Copy the ${name} pass:`); }
    draw();
  }
  function again() {
    const from = plan.start ?? Date.now(), week = new Date(from);
    while (week.getTime() <= Date.now()) week.setDate(week.getDate() + 7);
    draft = { ...plan, start: week.getTime() };
    void pick(null);
  }

  // ---- drawing ----
  const chip = (act: string, value: string, name: string, pressed: boolean, sub = "") =>
    `<button type="button" class="chip" data-act="${act}" data-v="${esc(value)}" aria-pressed="${pressed}">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ""}</button>`;
  const card = (id: string, word: string, answer: string, quick: string, more: string) => `<section class="ev-ask" data-ask="${id}" aria-labelledby="ev-${id}">
      <header><h2 id="ev-${id}">${word}</h2><p class="answer">${answer}</p></header>${quick}
      <button type="button" class="dial" data-act="dial" data-v="${id}" aria-expanded="${dialled.has(id)}">${dialled.has(id) ? "Less" : "Dial it in"}</button>
      ${dialled.has(id) ? `<div class="more">${more}</div>` : ""}</section>`;

  function whenCard(): string {
    const from = plan.start ?? Date.now(), picked = dates(Date.now());
    return card("when", "When?", plan.start === null ? "As soon as you make it" : `${esc(day(plan.start))}, ${esc(clock(plan.start))}`,
      `<div class="chips">${picked.map((d) => chip("date", d.start === null ? "" : String(d.start), d.name, d.start === plan.start)).join("")}</div>`,
      `<label>Starts<input type="datetime-local" data-k="start" value="${local(from)}"></label>
       <label>Doors<select data-k="doors">${[[0, "When it starts"], [15, "15 minutes before"], [30, "30 minutes before"], [60, "An hour before"]].map(([v, w]) => `<option value="${v}"${v === plan.doors ? " selected" : ""}>${w}</option>`).join("")}</select></label>
       <label>Runs for<select data-k="hours">${[1, 2, 3, 4].map((v) => `<option value="${v}"${v === plan.hours ? " selected" : ""}>${v} hour${v === 1 ? "" : "s"}</option>`).join("")}</select></label>
       <p class="note">The room stays open four hours from the first person you let in, and a soundcheck counts.</p>
       <form class="acts" data-form="act"><label>Who's on, in order<input data-k="act" maxlength="80" placeholder="Artist or DJ"></label><button type="submit"${plan.acts.length >= 12 ? " disabled" : ""}>Add</button></form>
       ${plan.acts.length ? `<ol class="sets">${partsOf(plan, from).when.sets.map((s, i) => `<li><b>${esc(clock(s.at))}</b> ${esc(s.who)}<button type="button" class="x" data-act="unact" data-v="${i}" aria-label="Take ${esc(s.who)} off">${lucide(X, 14)}</button></li>`).join("")}</ol>` : ""}`);
  }

  /** What a level may do in the room, in a few words. */
  function does(role: string): string {
    const open = plan.channels.filter((c) => c === "guest" || c === role).length;
    if (role === "vip" || role === "guest") return open === plan.channels.length ? "Plays everything" : open ? `Plays ${open} channel${open === 1 ? "" : "s"}` : "Watches and talks";
    return ({ owner: "Runs everything", promoter: "Runs the room with you", security: "Blocks trouble", crew: "Mixer and lights", artist: "Plays every channel" } as Record<string, string>)[role] ?? "";
  }
  function whoCard(): string {
    const when = partsOf(plan, plan.start ?? Date.now()).when;
    const rows = RUN_SHEET.map((r) => {
      const opens = opensFor(r.role, when), names = on ? Object.values(on.guests.guests).filter((g) => g.role === r.role).map((g) => g.name) : [];
      const gets = r.role === "owner" ? "Opens the room" : opens === undefined ? "Any time after you open" : plan.start === null && !on ? (r.role === "vip" ? "30 minutes early" : "At doors") : `From ${clock(opens)}`;
      return `<li data-level="${r.role}"><span class="badge">${LEVEL_ICON[r.role]}</span><span class="who"><b>${r.name}</b><small>${names.length && dialled.has("who") ? esc(names.join(", ")) : esc(does(r.role))}</small></span><span class="gets">${esc(gets)}</span>
        ${r.role === "owner" ? `<span class="you">You</span>` : `<button type="button" class="pass" data-act="pass" data-v="${r.role}"${on ? "" : " disabled"} aria-label="Copy the ${r.name} pass"${on ? "" : ` title="Make the night first"`}>Copy pass</button>`}</li>`;
    }).join("");
    return card("who", "Who?", { anyone: "Anyone with the link is a guest", rsvp: "Guests RSVP first", invite: "Only people with a pass" }[plan.access],
      `<div class="chips">${ACCESS_WORDS.map(([v, w]) => chip("access", v, w, plan.access === v)).join("")}</div><ol class="ladder">${rows}</ol>`,
      on ? `<p class="note">Everyone on a level is named above. <a href="${esc(host.url())}/e/${on.id}/host" target="_blank" rel="noopener">Remove or block people</a> on the event's page.</p>` : `<p class="note">Make the night, and each level gets its own pass to send. Whoever opens it joins at that level.</p>`);
  }

  function strip(name: string, channels: readonly number[]): string {
    const at = plan.channels[channels[0]!]!, n = channels.map((c) => c + 1);
    return `<label class="strip" data-plays="${at}"><span class="ch">${n.length > 1 ? `${n[0]}-${n[n.length - 1]}` : n[0]}</span>
      <input type="range" min="0" max="2" step="1" value="${PLAYS.indexOf(at)}" data-k="ch-${channels.join("-")}" aria-label="Who plays ${esc(name)}" aria-valuetext="${PLAY_WORDS[at]}"><b>${esc(name)}</b><small>${PLAY_WORDS[at]}</small></label>`;
  }
  function whatCard(): string {
    const id = deskOf(plan.channels), strips = INSTRUMENTS.flatMap((i) => (i.channels.length > 1 && plan.split ? i.channels.map((c, k) => strip(DRUMS[k]!, [c])) : [strip(i.name, i.channels)]));
    const open = plan.channels.filter((c) => c !== "artist").length;
    return card("what", "What?", id ? DESKS.find((d) => d.id === id)!.does : `${open} of ${plan.channels.length} channels open past the artists`,
      `<div class="chips">${DESKS.map((d) => chip("desk", d.id, d.name, d.id === id)).join("")}</div><div class="desk" role="group" aria-label="Who plays each instrument">${strips.join("")}</div>`,
      `<label class="tick"><input type="checkbox" data-k="split"${plan.split ? " checked" : ""}> A fader for each drum</label>
       <p class="note">Slide a fader up to let more people play it. In the room you can still change any one person.</p>`);
  }

  function poster(): string {
    const at = plan.start, phase = on ? phaseOf(plan, Date.now()) : "before", name = PLACES.find(([id]) => id === plan.place)?.[1] ?? "Your room";
    const go = !on ? `<button type="button" class="go" data-act="make"${busy ? " disabled" : ""}>${plan.start === null ? "Go live now" : "Make the night"}</button>`
      : phase === "after" && plan.place === "yours" ? `<a class="go" href="#build">Take it live again</a>`
      : phase === "after" ? `<button type="button" class="go" data-act="again">Run it again</button>`
      : `<a class="go" href="${esc(roomHref({ ...on, name: plan.name }, plan.place))}" target="_blank" rel="noopener">${phase === "during" ? "Walk in" : "Open the room"}</a>`;
    // a setup of yours taken live has its own room: no ready-made place to swap it for, nor a picture of one
    const own = plan.place === "yours", turn = (by: number, words: string, way: string) => own ? "" : `<button type="button" data-act="place" data-v="${by}" aria-label="${words}">${lucide(way)}</button>`;
    return `<article class="ev-poster${phase === "during" && on ? " live" : ""}">
      <div class="shot">${own ? "" : `<img src="/places/${esc(plan.place)}.jpg" alt="" width="360" height="225">`}<i class="beam"></i><i class="beam two"></i>
        <div class="place">${turn(-1, "The place before", LEFT)}<span>${esc(name)}</span>${turn(1, "The next place", RIGHT)}</div></div>
      <div class="bill">
        <p class="stamp">${on ? (phase === "during" ? "On now" : phase === "after" ? "That was" : "Coming up") : "Your next night"}</p>
        <textarea data-k="name" rows="2" maxlength="80" aria-label="The night's name">${esc(plan.name)}</textarea>
        <p class="date">${at === null ? "Right now" : `${esc(day(at))}<b>${esc(clock(at))}</b>`}</p>
        ${plan.acts.length ? `<p class="acts-line">${plan.acts.map(esc).join(" · ")}</p>` : ""}
      </div>
      <div class="stub">${go}<p class="ev-said${bad ? " bad" : ""}" role="status">${esc(said)}</p>${link ? `<input class="link" readonly value="${esc(link)}" aria-label="The pass">` : ""}</div>
    </article>`;
  }

  function sheet(): string {
    const r = RUN_SHEET.find((x) => x.role === level) ?? RUN_SHEET[0]!, now = on ? phaseOf(plan, Date.now()) : "before";
    return `<section class="ev-run" aria-labelledby="ev-run"><h2 id="ev-run">How the night goes for</h2>
      <div class="chips">${RUN_SHEET.map((x) => chip("level", x.role, x.name, x.role === r.role)).join("")}</div>
      <ol>${PHASES.map((p) => `<li class="${p === now ? "on" : ""}"><b>${{ before: "Before", during: "During", after: "After" }[p]}</b><p>${esc(r[p])}</p></li>`).join("")}</ol></section>`;
  }

  function draw() {
    const was = document.activeElement instanceof HTMLElement && box.contains(document.activeElement) ? document.activeElement : null;
    const find = was?.dataset.k ? `[data-k="${was.dataset.k}"]` : was?.dataset.act ? `[data-act="${was.dataset.act}"][data-v="${CSS.escape(was.dataset.v ?? "")}"]` : "";
    // text being typed isn't in the plan until it's committed, so a redraw from a save landing gives it back
    const typing = was instanceof HTMLInputElement && was.type === "text" || was instanceof HTMLTextAreaElement ? { value: was.value, at: was.selectionStart } : null;
    box.innerHTML = `${mine.length ? `<nav class="ev-nights" aria-label="Your nights">${chip("night", "", "New night", !on)}${mine.map((e) => chip("night", e.id, e.name, on?.id === e.id, e.when.start === undefined ? "" : new Date(e.when.start).toLocaleDateString([], { day: "numeric", month: "short" }))).join("")}</nav>` : ""}
      <div class="ev-main">${poster()}<div class="ev-asks">${whenCard()}${whoCard()}${whatCard()}</div></div>${sheet()}`;
    const back = find ? box.querySelector<HTMLElement>(find) : null;
    if (typing && (back instanceof HTMLInputElement || back instanceof HTMLTextAreaElement)) { back.value = typing.value; back.focus({ preventScroll: true }); back.setSelectionRange(typing.at, typing.at); }
    else back?.focus({ preventScroll: true });
  }

  const acts: Record<string, (v: string) => void> = {
    night: (v) => void pick(mine.find((e) => e.id === v) ?? null),
    date: (v) => change({ start: v ? Number(v) : on ? Date.now() : null }),
    access: (v) => { const access = check(oneOf(["anyone", "rsvp", "invite"]), v); if (access) change({ access }); },
    desk: (v) => { const d = DESKS.find((x) => x.id === v); if (d) change({ channels: [...d.channels], split: false }); },
    place: (v) => { const i = PLACES.findIndex(([id]) => id === plan.place); change({ place: PLACES[(Math.max(0, i) + Number(v) + PLACES.length) % PLACES.length]![0] }); },
    dial: (v) => { if (!dialled.delete(v)) dialled.add(v); draw(); },
    level: (v) => { level = v; draw(); },
    unact: (v) => change({ acts: plan.acts.filter((_, i) => i !== Number(v)) }),
    pass: (v) => void pass(v), make: () => void make(), again,
  };
  box.addEventListener("click", (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-act]") : null;
    if (b) acts[b.dataset.act ?? ""]?.(b.dataset.v ?? "");
  });
  box.addEventListener("submit", (e) => {
    e.preventDefault();
    const act = box.querySelector<HTMLInputElement>('[data-k="act"]'), name = act?.value.trim();
    if (!act || !name || plan.acts.length >= 12) return;
    act.value = "";
    change({ acts: [...plan.acts, name] });
  });
  box.addEventListener("change", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement || t instanceof HTMLSelectElement || t instanceof HTMLTextAreaElement)) return;
    const k = t.dataset.k ?? "";
    if (k === "name") change({ name: t.value.replace(/\s+/g, " ").trim() || plan.name });
    else if (k === "start") { const at = new Date(t.value).getTime(); if (Number.isFinite(at)) change({ start: at }); }
    else if (k === "doors") change({ doors: doorsOf(Number(t.value)) });
    else if (k === "hours") change({ hours: hoursOf(Number(t.value)) });
    else if (k === "split" && t instanceof HTMLInputElement) {
      // back to one fader: the drums go where the first of them is
      const drums = INSTRUMENTS[0]!.channels;
      change({ split: t.checked, channels: t.checked ? plan.channels : plan.channels.map((c, i) => (drums.includes(i) ? plan.channels[drums[0]!]! : c)) });
    }
    else if (k.startsWith("ch-")) { const which = k.slice(3).split("-").map(Number), to = PLAYS[Number(t.value)]; if (to) change({ channels: plan.channels.map((c, i) => (which.includes(i) ? to : c)) }); }
  });
  // a name is one line; Enter is done with it
  box.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target instanceof HTMLTextAreaElement) { e.preventDefault(); e.target.blur(); } });
  // leaving with a change still waiting sends it
  addEventListener("pagehide", () => { if (timer) void save(); });

  draw();
  const listed = host.ready.then(async () => {
    if (!host.token()) return;
    if (!draft && !on) plan = freshPlan(host.name());
    const r = await api.list();
    if (r.ok) mine = [...r.value.filter((e) => placeOf(e) !== null)].sort((a, b) => (b.when.start ?? 0) - (a.when.start ?? 0));
    draw();
  });

  return {
    state: () => ({ plan, on: on?.id ?? null, nights: mine.map((e) => e.id), said, bad, link, level, open: box.querySelector<HTMLAnchorElement>("a.go")?.getAttribute("href") ?? null }),
    listed, settled,
  };
}
