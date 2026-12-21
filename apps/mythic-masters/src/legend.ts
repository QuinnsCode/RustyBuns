// The shared event in the page (#8242): the Book's warnings, the ring on the map, the one hook that brings the legend up,
// and the owner's sheet in the Cmd+K menu. The words are content/legend-calls.json; when and where come from the edge
// (net/event.ts). The sheet is only a form: the edge decides who may use it, and tells an owner they are one.
import { esc } from "@rustybuns/util";
import { addCommands } from "@rustybuns/util/commands";
import { check, obj, str, type Of } from "@rustybuns/util/guard";
import { getJson } from "@rustybuns/util/http";
import { peek } from "@rustybuns/util/token";
import raw from "../content/legend-calls.json";
import { EventWatch, LATE_MS, LEGENDS, Reply, REGIONS_BUILT, type Ask, type Called, type LegendId } from "./net/event.ts";
import { REGIONS } from "./regions.ts";
import type { MapPin } from "./world/view.ts";
import { arenaOf } from "./world/world.ts";

const Said = obj({ here: str(240), away: str(240) });
const Words = obj({ names: obj({ megalodon: str(40), leviathan: str(40), "blue-ox": str(40) }), nervous: Said, birds: Said, up: Said, off: str(240) });
export const WORDS: Of<typeof Words> = Words(raw);

export const PLACES = REGIONS.slice(0, REGIONS_BUILT);
const placeOf = (n: number) => PLACES[n - 1]?.name ?? "wild";
/** A line for whoever stands in region `here`, about event `e`. */
export const lineFor = (said: Of<typeof Said>, e: Pick<Called, "what" | "region">, here: number): string =>
  (e.region === here ? said.here : said.away).replaceAll("{region}", placeOf(e.region)).replaceAll("{name}", WORDS.names[e.what]);

/** Tonight is eight in the evening where the owner sits, or tomorrow's once that has gone. */
export function tonight(now: number): number {
  const d = new Date(now);
  d.setHours(20, 0, 0, 0);
  if (d.getTime() <= now) d.setDate(d.getDate() + 1);
  return d.getTime();
}
const clock = (at: number) => new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const dayOf = (at: number, now: number) => (new Date(at).toDateString() === new Date(now).toDateString() ? "today" : "tomorrow");

export interface LegendOpts {
  /** The region you stand in, or null when nothing can be said or done now (the title, a fight, a scene, an open page). */
  here: () => number | null;
  /** The Book says a line over the world. */
  say: (line: string) => void;
  /** Every bird near you goes up. */
  startle: () => void;
  /** The hook: bring `what` up in region `region`, where you stand. False when it can't come up here now; it is asked again. */
  onEvent: (what: LegendId, region: number) => boolean;
  /** Where in region `region` to meet `what`; null when it has nowhere there to come up (a sea beast and no sea). */
  meet: (what: LegendId, region: number) => { x: number; z: number } | null;
  /** Where you are, for how far and which way. */
  me: () => { x: number; z: number };
  /** The signed-in player's token, or null. */
  token: () => string | null;
}

const WAYS = ["east", "southeast", "south", "southwest", "west", "northwest", "north", "northeast"];
/** "Be on the shore, 1.9 km north.": how to get from `me` to `to`; nothing once you are there. */
export function wayTo(me: { x: number; z: number }, to: { x: number; z: number }, sea: boolean): string {
  const dx = to.x - me.x, dz = to.z - me.z, d = Math.hypot(dx, dz);
  if (d < 250) return "";
  const way = WAYS[(Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) + 8) % 8]!;
  return ` Be ${sea ? "on the shore" : "out in the open"}, ${d < 950 ? `${Math.round(d / 50) * 50} m` : `${(d / 1000).toFixed(1)} km`} ${way}.`;
}

const KEPT = "mm-event";
/** What the edge says no with, in words for the sheet. */
const NO: Record<number, string> = { 401: "Sign in again: your sign-in ran out.", 403: "The edge says this account is not an owner.", 409: "Someone changed it first. This is what is there now." };

export function mountLegend(o: LegendOpts) {
  let far = 0; // the event you were told of from too far off, so it is said once
  const met = new Map<string, { x: number; z: number } | null>();
  const meet = (what: LegendId, region: number) => { const key = `${what}:${region}`; let at = met.get(key); if (at === undefined) met.set(key, at = o.meet(what, region)); return at; };
  /** The way there, for a sea beast: the ox comes up wherever you stand. */
  const way = (what: LegendId, region: number) => { const at = what === "blue-ox" ? null : meet(what, region); return at ? wayTo(o.me(), at, true) : ""; };
  const watch = new EventWatch({
    url: "/event",
    onWarn(stage, e) {
      const here = o.here();
      if (here === null) return false;
      if (stage === "birds" && here === e.region) o.startle();
      o.say(lineFor(WORDS[stage], e, here) + (here === e.region ? way(e.what, e.region) : ""));
      return true;
    },
    onEvent(what, region) {
      const here = o.here();
      if (here === null) return false;
      const up = here !== region || o.onEvent(what, region);
      if (up) { if (here !== region) o.say(lineFor(WORDS.up, { what, region }, here)); } // where you stand, the titan's own omen speaks
      else if (watch.next && far !== watch.next.n) { far = watch.next.n; o.say(lineFor(WORDS.up, { what, region }, 0) + way(what, region)); }
      return up;
    },
    onOff: () => { if (o.here() === null) return false; o.say(WORDS.off); return true; },
    kept: {
      get: () => { try { return Number(localStorage.getItem(KEPT)) || 0; } catch { return 0; } },
      set: (n) => { try { localStorage.setItem(KEPT, String(n)); } catch { /* no storage: a reload may bring it up twice */ } },
    },
  });

  // --- the owner's sheet ---
  let known: Reply | null = null, skew = 0, note = "", busy = false, ticking: ReturnType<typeof setInterval> | undefined;
  const sheet = Object.assign(document.createElement("dialog"), { className: "legend-call" });
  sheet.setAttribute("aria-label", "Call a legend up");
  document.body.append(sheet);
  sheet.addEventListener("keydown", (e) => e.stopPropagation()); // a letter picks from a list here; it doesn't walk you about
  sheet.addEventListener("close", () => clearInterval(ticking));
  sheet.addEventListener("click", (e) => {
    const t = e.target instanceof Element ? e.target : null;
    if (t === sheet || t?.closest("[data-close]")) sheet.close();
    else if (t?.closest("[data-clear]")) void send(null);
  });
  sheet.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = new FormData(sheet.querySelector("form")!), what = LEGENDS.find((l) => l.id === f.get("what")), now = Date.now() + skew;
    if (!what) return;
    if (!meet(what.id, Number(f.get("region")))) { note = `${WORDS.names[what.id]} has nowhere to come up in the ${placeOf(Number(f.get("region")))}. Pick a region with a shore.`; draw(); return; }
    const when = f.get("when");
    void send({ what: what.id, region: Number(f.get("region")), at: when === "five" ? now + 5 * 60_000 : when === "tonight" ? tonight(Date.now()) + skew : null });
  });

  const take = (r: Reply) => { known = r; skew = r.now - Date.now(); watch.hear(r); if (r.owner) offer(); };
  const head = () => { const t = o.token(); return t ? { authorization: `Bearer ${t}` } : null; };
  /** Ask the edge what is set, as the signed-in player: an owner is told so, and gets the sheet in the menu. */
  async function ask(): Promise<Reply | null> {
    const headers = head(), r = headers && await getJson("/event", Reply, { headers });
    if (r) take(r);
    return r;
  }
  async function send(call: Ask["call"]): Promise<Reply | null> {
    const headers = head();
    if (busy) return null;
    if (!headers) { note = NO[401]!; draw(); return null; }
    busy = true; note = ""; draw();
    const body: Ask = { was: known?.event?.n ?? null, call };
    const res = await fetch("/event", { method: "POST", headers, body: JSON.stringify(body) }).catch(() => null);
    const text = await res?.text().catch(() => "") ?? "", r = res?.ok || res?.status === 409 ? check(Reply, JSON.parse(text)) : null;
    busy = false;
    note = !res ? "No answer from the edge. Try again." : NO[res.status] ?? (res.ok ? (call ? "Called. Every open page hears of it in time." : "Cleared. Nothing is coming.") : `The edge said no: ${text.slice(0, 120)}.`);
    if (r) take(r);
    draw();
    return r;
  }

  function standing(): string {
    const e = known?.event, now = Date.now() + skew;
    if (!e || now > e.at + LATE_MS) return `<p class="set none">Nothing is called.</p>`;
    const left = Math.ceil((e.at - now) / 1000), at = e.at - skew;
    const when = left <= 0 ? "up now" : left < 600 ? `in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` : `${dayOf(at, Date.now())} at ${clock(at)}`;
    return `<p class="set"><b>${esc(WORDS.names[e.what])}</b> in the ${esc(placeOf(e.region))}, <b>${when}</b></p>`;
  }
  /** Draws the sheet round what is picked in it. */
  function draw() {
    if (!sheet.open) return;
    const old = sheet.querySelector("form"), f = old && new FormData(old), e = known?.event;
    const what = LEGENDS.find((l) => l.id === f?.get("what")) ?? LEGENDS[0], region = Number(f?.get("region") ?? what.home), when = f?.get("when") ?? "now", eve = tonight(Date.now());
    const pick = (name: string, value: string, on: boolean, label: string, small = "") => `<label><input type="radio" name="${name}" value="${value}"${on ? " checked" : ""}><span>${esc(label)}${small ? `<small>${esc(small)}</small>` : ""}</span></label>`;
    const calls = [...(known?.calls ?? [])].reverse();
    sheet.innerHTML = `<div class="note paper"><form><h2>Call a legend up</h2><p class="dim">For everyone who is playing, all at once.</p>
<div class="standing">${standing()}${e ? `<button type="button" data-clear${busy ? " disabled" : ""}>Clear it</button>` : ""}</div>
<fieldset><legend>Which</legend><div class="picks">${LEGENDS.map((l) => pick("what", l.id, l.id === what.id, WORDS.names[l.id])).join("")}</div></fieldset>
<label class="where">Where <select name="region">${PLACES.map((g) => `<option value="${g.n}"${g.n === region ? " selected" : ""}>${esc(g.name)}</option>`).join("")}</select></label>
<fieldset><legend>When</legend><div class="picks">${pick("when", "now", when === "now", "Now", "in about a minute")}${pick("when", "five", when === "five", "In 5 minutes", "with every warning")}${pick("when", "tonight", when === "tonight", dayOf(eve, Date.now()) === "today" ? "Tonight" : "Tomorrow night", clock(eve))}</div></fieldset>
<p class="told" role="status">${esc(note)}</p>
<div class="row"><button class="go"${busy ? " disabled" : ""}>${e ? "Call this instead" : "Call it up"}</button><button type="button" data-close>Close</button></div>
${calls.length ? `<details><summary>Last calls</summary><ul>${calls.map((c) => `<li>${esc(c.by.name)}, ${dayOf(c.on - skew, Date.now()) === "today" ? "" : `${new Date(c.on - skew).toLocaleDateString()} `}${clock(c.on - skew)}: ${c.event ? `${esc(WORDS.names[c.event.what])}, the ${esc(placeOf(c.event.region))}` : "cleared"}</li>`).join("")}</ul></details>` : ""}</form></div>`;
    // picking a legend moves the place to where it lives, until you pick a place yourself
    sheet.querySelectorAll<HTMLInputElement>("[name=what]").forEach((b) => b.addEventListener("change", () => { const l = LEGENDS.find((x) => x.id === b.value); if (l) sheet.querySelector("select")!.value = String(l.home); }));
  }
  function open() {
    if (sheet.open) return;
    note = "";
    sheet.showModal(); draw();
    ticking = setInterval(() => { const s = sheet.querySelector(".standing .set"); if (s) s.outerHTML = standing(); }, 1000);
    void ask().then(draw);
  }
  let offered = false;
  function offer() {
    if (offered) return;
    offered = true;
    // a person's only: an agent in the browser would be calling it as the owner
    addCommands([{ name: "mm_legend_call", title: "Call a legend up for everyone", group: "Owner", agent: false, description: "The owner's sheet: pick a legend, a region and when, see what is called, clear it.", execute: open }]);
  }

  return {
    /** Start listening; `live` false (no edge behind this page) only counts down what `preview` sets. */
    start: (live: boolean) => watch.start(live),
    /** Signed in: find out whether this player is an owner. */
    signedIn: () => void ask(),
    /** The ring on the map while one is coming or up. */
    pins(): MapPin[] { const e = watch.marked(); return e ? [{ ...(meet(e.what, e.region) ?? arenaOf(REGIONS[e.region - 1]!)), colour: "#c8281a", omen: true }] : []; },
    /** For an agent: play an event `inMs` from now on this page only. Nobody else hears of it. */
    preview(what: LegendId, region: number, inMs = 0) { watch.hear({ event: { n: Math.floor(Date.now() / 1000), what, region, at: Date.now() + inMs }, now: Date.now() }); return watch.state(); },
    off: () => watch.hear({ event: null, now: Date.now() }),
    /** The sheet as a guest sees it is no sheet at all: `open` is for a picture of it, and the edge still refuses its calls. */
    open, close: () => sheet.close(),
    call: (what: LegendId, region: number, at: number | null = null) => send({ what, region, at }), clear: () => send(null), poll: () => watch.poll(),
    /** `account` is your own eqosys id, which is what the edge's OWNERS lists. */
    state: () => ({ ...watch.state(), account: peek(o.token() ?? "")?.sub ?? null, owner: known?.owner ?? false, offered, note, sheet: sheet.open }),
  };
}
