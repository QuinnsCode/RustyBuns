// The sources' 2D apps over the jam room (#6664): the sidebar that lists every source (sources.ts), the button by the
// thing you walked up to, and each app. A played source's app is its track's lane and the console's is the desk, both
// as they were; your live input's setup, the guitar's and the plugin rack are panels here.
import { str, oneOf, obj, opt, bool, check } from "@rustybuns/util/guard";
import type { Command } from "@rustybuns/util/commands";
import { withChannel, withSend, type Channel } from "../desk.ts";
import { icon } from "../amp/icons.ts";
import { shapeName } from "../mixer.ts";
import type { Project } from "../project.ts";
import { openShape } from "../ui/shape-overlay.tsx";
import type { DeskModel } from "./desk-model.ts";
import type { Seat } from "./lane-model.ts";
import type { Spot } from "./room.ts";
import { SOURCE_IDS, SOURCES, sourceAt, sourceChannels, sourceOf, sourceTrack, type Source, type SourceId } from "./sources.ts";

/** Your live input as a source: which one your line carries now, and how to change it. */
export interface Input {
  on(): "vocal" | "guitar" | "aux" | null;
  /** Plug the source in (again: out). Aux takes an input device's id, or "tab" for another tab's sound. */
  plug(id: "vocal" | "guitar" | "aux", from?: string): Promise<void>;
  /** How loud it is now, 0 to 1. */
  level(): number;
  /** Whether you hear yourself here; with an argument, set it. */
  monitor(on?: boolean): boolean;
}

export interface SourceHost {
  project(): Project;
  spots(): readonly Spot[];
  /** Your person id, or null before the sesh has said. */
  me(): string | null;
  /** In the room and playing. */
  ready(): boolean;
  /** The seat you're at, or the free one you're standing by. */
  here(): { seat: string | null; near: string | null };
  desk: DeskModel;
  /** The track's lane, as if you sat there; false when there's no such track. */
  openLane(seat: Seat): boolean;
  closeLane(): void;
  /** The source whose lane is up, if one is. */
  laneSource(): SourceId | null;
  /** Something else is over the room (a lane, the decks, a card): the button by a source stays out of its way. */
  busy(): boolean;
  input: Input;
  /** Who voices a plugin track with their own plugin, by name. */
  voicing(track: number): string[];
  /** The sesh in FM DAW, where a plugin's own window opens. */
  daw(): string;
  /** A panel of ours opened or closed (the room lets go of the mouse while it's open). */
  onToggle(open: boolean): void;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...kids: (Node | string)[]) => {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...kids);
  return e;
};
const button = (attrs: Record<string, string>, press: () => void, ...kids: (Node | string)[]) => {
  const b = el("button", { type: "button", ...attrs }, ...kids);
  b.addEventListener("click", press);
  return b;
};
const named = (v: unknown) => check(oneOf(SOURCE_IDS), v);

export function mountSources(host: SourceHost) {
  /** The panel of ours that is up: your input's, the guitar's or the plugin rack's. */
  let panel: SourceId | null = null, listing = false, drawn = "";
  let devices: { id: string; name: string }[] = [], device = "";

  const open = el("button", { id: "sources-open", type: "button", title: "Every sound source in this studio", "aria-label": "Open the source list" }, icon("list"), el("span", {}, "Sources"));
  const side = el("aside", { id: "sources", "aria-label": "Sources" });
  const near = el("button", { id: "source-near", type: "button" });
  const box = el("section", { id: "source-app", role: "dialog" });
  document.body.append(open, side, near, box);

  const channels = (id: SourceId) => sourceChannels(id, host.project(), host.spots(), host.me());
  const strips = (id: SourceId) => { const d = host.desk.desk(); return channels(id).flatMap((c) => d.channels.find((x) => x.id === c) ?? []); };

  /** Which source's app is up, whoever drew it. */
  const showing = (): SourceId | null => panel ?? host.laneSource() ?? (host.desk.isOpen() ? "console" : null);
  const list = () => SOURCES.map((s) => {
    const on = strips(s.id);
    return {
      id: s.id, name: s.name, app: s.app, inRoom: host.spots().some((x) => s.spots.includes(x.kind)),
      channels: s.id === "console" ? ["Master"] : on.map((c) => c.name),
      mute: !!on.length && on.every((c) => c.mute), solo: !!on.length && on.every((c) => c.solo),
    };
  });

  function close() {
    if (panel) { panel = null; box.replaceChildren(); host.onToggle(false); }
    draw();
  }
  function show(id: SourceId, from?: string | null): { ok: true } | { ok: false; why: string } {
    if (!host.ready()) return { ok: false, why: "Walk into the room first" };
    const s = sourceOf(id);
    listing = false;
    if (panel) close();
    host.closeLane();
    host.desk.close();
    if (s.app === "desk") host.desk.open();
    else if (s.app === "lane") {
      const track = sourceTrack(id, host.project(), host.spots(), from);
      if (!host.openLane({ label: s.name, drums: id === "drums", track })) { draw(); return { ok: false, why: `This groove has no track for the ${s.name.toLowerCase()}` }; }
    } else {
      panel = id;
      host.onToggle(true);
      mount(s);
      if (id === "aux") void findDevices();
    }
    draw();
    return { ok: true };
  }

  /** Mute or solo every channel of a source (left out: the other way round). */
  function set(id: SourceId, key: "mute" | "solo", on?: boolean): { ok: boolean; why?: string; on?: boolean } {
    const mine = strips(id);
    if (!mine.length) return { ok: false, why: `The ${sourceOf(id).name.toLowerCase()} has no channel on the desk` };
    const to = on ?? !mine.every((c) => c[key]);
    const done = host.desk.set(mine.reduce((d, c) => withChannel(d, c.id, { [key]: to }), host.desk.desk()));
    draw();
    return done ? { ok: true, on: to } : { ok: false, why: host.desk.state().refused ?? "Read only" };
  }

  // ---- the panels ----
  let meter: HTMLElement | null = null;
  const channel = (): Channel | null => { const id = panel && channels(panel)[0]; return (id && host.desk.desk().channels.find((c) => c.id === id)) || null; };
  function slider(label: string, min: number, max: number, step: number, value: number, words: (v: number) => string, move: (v: number) => void) {
    const out = el("output", {}, words(value)), input = el("input", { type: "range", min: `${min}`, max: `${max}`, step: `${step}`, "aria-label": label });
    input.value = `${value}`;
    input.addEventListener("input", () => { out.textContent = words(Number(input.value)); move(Number(input.value)); });
    return el("label", { class: "sa-knob" }, el("span", {}, label), input, out);
  }

  /** The guitar's app. #6663: once the 2D pedalboard rack is on main, `openRack()` from "../rack/open.ts" (its own full-screen window) replaces this Q Amp frame. */
  const guitarApp = () => el("iframe", { class: "sa-frame", src: "/amp.html", title: "Q Amp", allow: "microphone; autoplay" });

  function mount(s: Source) {
    box.dataset.source = s.id;
    box.setAttribute("aria-label", `${s.name}'s app`);
    const head = el("header", {}, el("h2", {}, icon(s.icon), s.name), button({ class: "sa-x", "aria-label": "Close", title: "Close (Esc)" }, close, icon("x")));
    box.replaceChildren(head, el("div", { class: "sa-body" }));
    body(s);
  }
  function body(s: Source) {
    const into = box.querySelector<HTMLElement>(".sa-body")!;
    meter = null;
    if (s.app === "amp") {
      const on = host.input.on() === "guitar";
      into.replaceChildren(button({ class: "sa-plug", "aria-pressed": `${on}` }, () => void host.input.plug("guitar"), icon("guitar"), on ? "Unplug from the room" : "Plug my guitar into the room"), guitarApp());
      return;
    }
    if (s.app === "plugins") {
      const p = host.project();
      const rows = p.tracks.flatMap((t, i) => [t.plugin, t.insert].flatMap((plug) => (plug ? [el("li", {}, el("b", {}, plug.name), el("span", {}, ` on ${t.name}${host.voicing(i).length ? `, played by ${host.voicing(i).join(", ")}` : ""}`))] : [])));
      into.replaceChildren(rows.length ? el("ul", { class: "sa-rack" }, ...rows) : el("p", {}, "No plugin on any track yet."),
        el("p", { class: "sa-note" }, "Add a plugin and open its own window in FM DAW, on this sesh."),
        el("a", { class: "sa-plug", href: host.daw(), target: "_blank", rel: "noopener" }, icon("cpu"), "Open FM DAW"));
      return;
    }
    const id = s.id === "aux" ? "aux" : "vocal", on = host.input.on() === id, c = channel();
    meter = el("i");
    const from = el("select", { "aria-label": "Input" }, ...[{ id: "", name: "The browser's default input" }, ...devices, { id: "tab", name: "Another tab's sound" }].map((d) => el("option", { value: d.id }, d.name)));
    from.value = device;
    from.addEventListener("change", () => { device = from.value; });
    into.replaceChildren(
      ...(id === "aux" ? [el("label", { class: "sa-knob" }, el("span", {}, "Input"), from)] : []),
      button({ class: "sa-plug", "aria-pressed": `${on}` }, () => void host.input.plug(id, device || undefined), icon(s.icon), on ? "Unplug" : id === "aux" ? "Plug it in" : "Plug in my mic"),
      el("div", { class: "sa-meter", role: "meter", "aria-label": "Input level" }, meter),
    );
    if (!c) return void into.append(el("p", { class: "sa-note" }, "Your channel appears once the sesh knows you."));
    const move = (to: (c: Channel) => Parameters<DeskModel["set"]>[0]) => { const now = channel(); if (now) host.desk.set(to(now)); };
    into.append(
      slider("Gain", -24, 24, 0.5, c.gain, (v) => `${v > 0 ? "+" : ""}${v} dB`, (v) => move((n) => withChannel(host.desk.desk(), n.id, { gain: v }))),
      slider("Reverb send", 0, 1, 0.01, c.sends[0] ?? 0, (v) => `${Math.round(v * 100)}%`, (v) => move((n) => withSend(host.desk.desk(), n.id, 1, v))),
      button({ class: "sa-eq" }, () => {
        const at = { channel: c.id };
        openShape({ title: shapeName(host.desk.desk(), at), sampleRate: host.desk.host.sampleRate?.() ?? 48000, doc: () => host.desk.shapeDoc(at), onChange: (eq) => void host.desk.shape(at, eq), readOnly: () => host.desk.state().readOnly });
      }, icon("audio-waveform"), "EQ"),
      button({ class: "sa-monitor", "aria-pressed": `${host.input.monitor()}` }, () => { host.input.monitor(!host.input.monitor()); redraw(); }, icon("headphones"), "Hear myself"),
    );
  }
  const redraw = () => { if (panel) body(sourceOf(panel)); };
  async function findDevices() {
    const all = await navigator.mediaDevices?.enumerateDevices?.().catch(() => []) ?? [];
    devices = all.filter((d) => d.kind === "audioinput" && d.deviceId && d.deviceId !== "default").map((d, i) => ({ id: d.deviceId, name: d.label || `Input ${i + 1}` }));
    if (panel === "aux") redraw();
  }

  // ---- the sidebar and the button by the thing ----
  const toggle = (on = !listing) => { listing = on; if (on) { close(); host.closeLane(); host.desk.close(); host.onToggle(true); } else host.onToggle(false); draw(); };
  open.addEventListener("click", () => toggle());
  const nearby = (): { id: SourceId; spot: string } | null => {
    const at = host.here(), spot = at.seat ?? at.near;
    const s = sourceAt(host.spots().find((x) => x.id === spot)?.kind);
    return s && spot ? { id: s.id, spot } : null;
  };
  near.addEventListener("click", () => { const n = nearby(); if (n) show(n.id, n.spot); });

  function draw() {
    const ready = host.ready();
    open.hidden = !ready || listing || !!panel || host.desk.isOpen();
    const n = nearby();
    // seated at a played instrument or the desk, the lane and the mixer have their own way in
    near.hidden = !ready || !n || listing || !!panel || host.busy() || (!!host.here().seat && ["lane", "desk"].includes(sourceOf(n.id).app));
    if (n && !near.hidden && near.dataset.source !== `${n.id} ${host.here().seat}`) {
      near.dataset.source = `${n.id} ${host.here().seat}`;
      near.replaceChildren(icon(sourceOf(n.id).icon), `Open ${sourceOf(n.id).name.toLowerCase()}`, el("kbd", {}, host.here().seat ? "Tab" : "O"));
    }
    box.hidden = !panel;
    side.hidden = !listing || !ready;
    if (side.hidden) { drawn = ""; return; }
    const rows = list(), key = JSON.stringify(rows);
    if (key === drawn) return;
    drawn = key;
    side.replaceChildren(el("header", {}, el("h2", {}, "Sources"), button({ class: "sa-x", "aria-label": "Close the source list" }, () => toggle(false), icon("x"))),
      ...rows.map((r) => {
        const s = sourceOf(r.id), flag = (k: "mute" | "solo", letter: string) =>
          button({ class: `src-${k}`, "aria-pressed": `${r[k]}`, "aria-label": `${k === "mute" ? "Mute" : "Solo"} ${s.name}`, title: k === "mute" ? "Mute" : "Solo" }, () => void set(r.id, k), letter);
        return el("div", { class: "src-row", "data-source": r.id },
          button({ class: "src-open", title: `Open ${s.name.toLowerCase()}'s app` }, () => void show(r.id), icon(s.icon), el("b", {}, s.name), el("small", {}, [r.channels.join(", ") || "no channel yet", ...(r.inRoom ? [] : ["not in the room"])].join(" · "))),
          ...(r.id === "console" || !r.channels.length ? [] : [flag("mute", "M"), flag("solo", "S")]));
      }), el("a", { class: "src-add", href: "/rooms.html" }, icon("plus"), "Add sources in the studio builder"));
  }

  // the input panels: the meter moves every frame it's up; the rest is drawn again when what it shows has changed
  let was = "";
  setInterval(() => {
    if (meter) meter.style.width = `${Math.round(Math.min(1, host.input.level()) * 100)}%`;
    if (!panel) return;
    const key = JSON.stringify([panel, host.input.on(), !!channel(), panel === "plugins" ? host.project().tracks.map((t, i) => [t.plugin?.name, t.insert?.name, host.voicing(i)]) : null]);
    if (key !== was) { const first = !was.startsWith(`["${panel}"`); was = key; if (!first) redraw(); }
  }, 100);
  setInterval(draw, 250);

  /** For Cmd+K and WebMCP: the list's rows, as commands. */
  const Flag = obj({ source: str(20), on: opt(bool()) });
  const flagCommand = (key: "mute" | "solo"): Command => ({
    group: "Sources", name: `studio_source_${key}`, title: `${key === "mute" ? "Mute" : "Solo"} a source`, ask: SOURCE_IDS.join(", "),
    description: `${key === "mute" ? "Mute" : "Solo"} every desk channel of a source (${SOURCE_IDS.join(", ")}), or undo it; \`on\` sets it either way.`,
    inputSchema: { type: "object", properties: { source: { type: "string", enum: SOURCE_IDS }, on: { type: "boolean" } }, required: ["source"] },
    execute: (args) => { const a = check(Flag, args), id = named(a?.source); return id ? set(id, key, a?.on) : { ok: false, why: `Say which source: ${SOURCE_IDS.join(", ")}` }; },
  });
  const commands: Command[] = [
    { group: "Sources", name: "studio_sources", title: "Sources: every sound source", description: "List every sound source in the studio with its desk channels, mute and solo.", annotations: { readOnlyHint: true }, answers: false,
      execute: (_, via) => { if (via === "palette") toggle(true); return list(); } },
    ...SOURCES.map((s): Command => ({ group: "Sources", name: `studio_open_${s.id}`, title: `Open ${s.name.toLowerCase()}`, description: `Open the ${s.name.toLowerCase()}'s 2D app over the room.`, execute: () => show(s.id) })),
    flagCommand("mute"), flagCommand("solo"),
  ];

  return {
    commands,
    open: show,
    close: () => { if (listing) toggle(false); close(); },
    /** The sidebar or a panel of ours is up. */
    isOpen: () => listing || !!panel,
    /** O, standing by a source: its app. */
    openNear: () => { const n = nearby(); return n ? show(n.id, n.spot) : { ok: false as const, why: "Walk up to a sound source" }; },
    state: () => ({ list: list(), listing, open: showing() }),
    set,
  };
}
export type Sources = ReturnType<typeof mountSources>;
