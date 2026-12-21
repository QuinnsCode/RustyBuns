// The jam room's show desk (#6474): the room's lights as DMX fixtures, a few faders and scenes, and the four doors
// into one control map (../control/map.ts): MIDI, OSC (through the local bridge, scripts/show-bridge.ts), the desk's
// own buttons with Cmd+K and WebMCP, and OBS, which the same controls switch. DMX goes out through the bridge
// (Art-Net, sACN) or a USB dongle (Web Serial). The lamps go to the room too, on its light desk's setting
// (stage-lights.ts) behind the Lights grant, so everyone sees what the desk sets; the room's Full, Dim and Dark are
// controls here as well, and dim only the lamps the desk leaves alone (fixtures.ts).
// Opened with ?view=stream (an OBS browser source), it only mirrors the lights another desk sends through the bridge.
import "./show.css";
import { hex } from "@rustybuns/util/bytes";
import { PORTS } from "@rustybuns/util/ports";
import { connectSocket, type Link } from "@rustybuns/util/socket";
import type { Command } from "@rustybuns/util/commands";
import { arr, check, num, obj, or, rec, str } from "@rustybuns/util/guard";
import { icon } from "../amp/icons.ts";
import { scopeLine } from "../scope-line.ts";
import { CHANNELS, enttecFrame, FOOTPRINT, litAt, slot, UNIVERSE, type Channel } from "../control/dmx.ts";
import { fixturesIn, type Fixture } from "../control/fixtures.ts";
import { controlMap, learnedMap, type Control, type Drove, type Signal } from "../control/map.ts";
import { keyLabel, midiSignal } from "../control/midi.ts";
import { oscAddress, oscSignal, type OscArg } from "../control/osc.ts";
import { connectObs, OBS_URL, type Obs } from "../control/obs.ts";
import { readWire, type Wire } from "../control/wire.ts";
import { MASTER_MIN } from "../project.ts";
import { LESSONS } from "./lessons.ts";
import { BEAM_WORDS, LIGHT_LEVELS, type StageLights } from "./stage-lights.ts";

/** What starts with a saved cue or a lesson: OBS controls pressed once, in order (kept in this browser). */
const Presses = arr(str(300, { re: /^obs\./ }), 8);
const Saved = obj({ cues: or(rec(Presses, 32), {}), lessons: or(rec(Presses, 32), {}) });
const SAVED = "qollab-studio:show-obs-presses";
const loadSaved = () => { try { const t = localStorage.getItem(SAVED); return (t && check(Saved, JSON.parse(t))) || { cues: {}, lessons: {} }; } catch { return { cues: {}, lessons: {} }; } };

/** The room hears a moving fader at most this often. */
const SHARE_MS = 100;
const BRIDGE_URL = `ws://127.0.0.1:${PORTS.showBridge}`;

/** Web Serial, as far as a DMX dongle needs it. */
interface DmxPort { open(o: { baudRate: number }): Promise<void>; readonly writable: WritableStream<Uint8Array> | null }
type WithSerial = Navigator & { serial?: { requestPort(): Promise<DmxPort> } };

export interface ShowDeps {
  scene: { traverse(f: (o: object) => void): void };
  /** ?view=stream: no desk, only the lights the bridge hands on. */
  stream: boolean;
  /** The room's level in dB, MASTER_MIN to 0; `set` answers why not, or null. */
  master: { value(): number; set(db: number): string | null };
  /** Start a setup lesson, or leave it (null): why not, or null. */
  lesson(id: string | null): string | null;
  /** The room's light desk: its level, and a change to it (the desk's lamps among them), why not or null. */
  lights: { now(): StageLights; set(change: Partial<StageLights>): string | null; truss: boolean };
  /** Whether you hold the grant: the lights, or the console for the room's level. */
  may(can: "lights" | "mix"): boolean;
  say(text: string): void;
  onToggle(open: boolean): void;
}

const SCENES = { full: null, warm: [255, 170, 90], cool: [90, 150, 255], blackout: null, release: null } as const;
type Scene = keyof typeof SCENES;
const COLOURS = ["red", "green", "blue"] as const;
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

export function mountShow(o: ShowDeps) {
  const universe = new Uint8Array(UNIVERSE);
  let found: Fixture[] = [];
  const lamps = () => (found.length ? found : (found = fixturesIn(o.scene)));
  /** What each fixture last got, so one the desk never touched is left alone. */
  const shown: string[] = [];
  let bridge: Link<Wire> | null = null, bridgeUp = false;
  let serial: WritableStreamDefaultWriter<Uint8Array> | null = null;
  let obs: Obs | null = null;
  const saved = loadSaved();
  const keep = () => { try { localStorage.setItem(SAVED, JSON.stringify(saved)); } catch { /* private window: this visit only */ } };
  /** Press each one through the control map, as a person's press goes; what can't be done (OBS not connected) says why, and nothing waits. */
  function pressAll(ids: readonly string[] | undefined): string | null {
    let why: string | null = null;
    for (const id of ids ?? []) { const r = map.drive(id, 1); if (!r.ok) { why ??= r.why; o.say(r.why); } }
    return why;
  }
  /** A lesson has started (from the show desk or the ? card): its OBS presses go once. */
  const lessonStarted = (id: string) => { pressAll(saved.lessons[id]); };
  /** Keep a cue (new, or its presses changed), or a lesson's presses; an empty list keeps nothing for a lesson. */
  function saveCue(name: string, presses: string[]) { saved.cues[name] = presses; keep(); }
  function setLessonPresses(id: string, presses: string[]) { if (presses.length) saved.lessons[id] = presses; else delete saved.lessons[id]; keep(); }

  // ---- the lights

  function apply() {
    lamps().forEach((f, i) => {
      const lit = litAt(universe, i), key = lit ? JSON.stringify(lit) : "";
      if (key === (shown[i] ?? "")) return;
      shown[i] = key;
      f.set(lit);
    });
  }
  const channels = () => universe.slice(0, lamps().length * FOOTPRINT);
  /** To the lamps here and whatever this browser has plugged in. */
  function send() {
    apply();
    if (!lamps().length) return;
    const data = channels();
    bridge?.send({ t: "dmx", data: [...data] });
    void serial?.write(enttecFrame(data)).catch(() => { serial = null; o.say("The DMX dongle stopped answering"); paint(); });
  }
  /** The universe as the room last had it, to go back to when a change of ours isn't let through. */
  const room = new Uint8Array(UNIVERSE);
  // a fader moves many times a second: the room hears at most one change each SHARE_MS, and the last one always
  let pending: ReturnType<typeof setTimeout> | null = null, dirty = false;
  function share(): string | null {
    if (pending) { dirty = true; return null; }
    const data = channels(), why = o.lights.set({ lamps: data.some(Boolean) ? [...data] : undefined });
    if (why) { universe.set(room); send(); return why; }
    room.set(universe);
    pending = setTimeout(() => { pending = null; if (dirty) { dirty = false; const w = share(); if (w) { o.say(w); paint(); } } }, SHARE_MS);
    return null;
  }
  /** A change of ours: out here, and to the room. */
  function out(): string | null {
    send();
    return share();
  }
  /** The room's lamps, as someone's desk (or ours) set them: none means every lamp is the room's own again. */
  function follow(data: readonly number[] | undefined) {
    // a change of ours still on its way wins over an older copy
    if (dirty) return;
    const next = new Uint8Array(UNIVERSE);
    next.set(data ?? []);
    room.set(next);
    if (next.some((v, i) => v !== universe[i])) { universe.set(next); send(); paint(); }
    else apply();
  }
  /** The first touch of a fixture starts it at full, in its own colour, pointed straight ahead. */
  function take(i: number) {
    if (!litAt(universe, i)) universe.set([255, ...lamps()[i]!.home, 128, 128], i * FOOTPRINT);
  }
  function setChannel(which: number[], ch: Channel, v: number) {
    for (const i of which) { take(i); universe[slot(i, ch)] = Math.round(v * 255); }
    return out();
  }
  function scene(name: Scene) {
    lamps().forEach((f, i) => {
      if (name === "release") return void universe.fill(0, i * FOOTPRINT, (i + 1) * FOOTPRINT);
      take(i);
      universe[slot(i, "dimmer")] = name === "blackout" ? 0 : 255;
      const colour = SCENES[name] ?? (name === "full" ? f.home : null);
      if (colour) universe.set(colour, slot(i, "red"));
    });
    return out();
  }

  // ---- what can be driven

  const level = (id: string, label: string, drive: (v: number) => string | null, value: () => number): Control => ({ id, label, kind: "level", drive, value });
  const press = (id: string, label: string, drive: () => string | null): Control => ({ id, label, kind: "press", drive: () => drive() });
  const lightControls = (prefix: string, label: string, which: number[]) => CHANNELS.map((ch) => level(`${prefix}.${ch}`, `${label}: ${ch}`, (v) => setChannel(which, ch, v),
      () => (litAt(universe, which[0]!) ? universe[slot(which[0]!, ch)]! / 255 : ch === "dimmer" ? 1 : ch === "pan" || ch === "tilt" ? 0.5 : lamps()[which[0]!]!.home[COLOURS.indexOf(ch)]! / 255)));
  const obsDo = (type: string, data?: Record<string, string>) => () => (obs ? (obs.send(type, data), null) : "OBS isn't connected: the show desk connects it");

  function controls(): Control[] {
    const l = lamps(), all = l.map((_, i) => i);
    return [
      ...(l.length ? [
        ...lightControls("lights", "All lights", all),
        ...l.flatMap((f, i) => lightControls(`light.${i + 1}`, f.name, [i])),
        ...(Object.keys(SCENES) as Scene[]).map((s) => press(`scene.${s}`, `Lights: ${cap(s)}`, () => scene(s))),
      ] : []),
      // the room's own light desk, the same setting its buttons change: dims what the desk above leaves alone
      ...LIGHT_LEVELS.map((v) => press(`room.lights.${v}`, `Room lights: ${cap(v)}`, () => o.lights.set({ level: v }))),
      ...(o.lights.truss ? [
        ...["Mixed", ...BEAM_WORDS].map((name, i) => press(`room.heads.${name.toLowerCase()}`, `Moving heads: ${name}`, () => o.lights.set({ beam: i - 1 }))),
        press("room.lasers.on", "Lasers: on", () => o.lights.set({ lasers: true })),
        press("room.lasers.off", "Lasers: off", () => o.lights.set({ lasers: false })),
      ] : []),
      level("room.level", "Room level", (v) => o.master.set(Math.round(MASTER_MIN * (1 - v))), () => 1 - o.master.value() / MASTER_MIN),
      ...LESSONS.map((x) => press(`lesson.${x.id}`, `Lesson: ${x.title}`, () => o.lesson(x.id) ?? (lessonStarted(x.id), null))),
      ...Object.keys(saved.cues).map((name) => press(`cue.${name}`, `Cue: ${name}`, () => pressAll(saved.cues[name]))),
      press("lesson.leave", "Leave the lesson", () => o.lesson(null)),
      press("obs.record", "OBS: record, or stop", obsDo("ToggleRecord")),
      press("obs.record.start", "OBS: start recording", obsDo("StartRecord")),
      press("obs.record.stop", "OBS: stop recording", obsDo("StopRecord")),
      press("obs.stream", "OBS: stream, or stop", obsDo("ToggleStream")),
      press("obs.stream.start", "OBS: start the stream", obsDo("StartStream")),
      press("obs.stream.stop", "OBS: stop the stream", obsDo("StopStream")),
      ...(obs?.scenes() ?? []).map((name) => press(`obs.scene.${name}`, `OBS scene: ${name}`, obsDo("SetCurrentProgramScene", { sceneName: name }))),
    ];
  }

  const learned = learnedMap("qollab-studio:control-map");
  const map = controlMap(controls, learned);

  // ---- the doors

  const sendOsc = (address: string, args: OscArg[]) => bridgeUp && !!bridge?.send({ t: "osc", address, args });
  /** What was just driven, said back over OSC, so a TouchOSC fader or a mixer follows (never back to who sent it). */
  function drove(r: Drove | null, fromOsc = false) {
    if (r?.ok && !fromOsc) sendOsc(oscAddress(r.id), [r.value]);
    if (r && !r.ok) o.say(r.why);
    paint();
    return r;
  }
  const drive = (id: string, value = 1) => drove(map.drive(id, value))!;
  const door = (s: Signal) => {
    const was = map.armed(), r = drove(map.handle(s), s.source === "osc");
    if (was && !map.armed()) o.say(`${s.source === "osc" ? s.key : `${s.source} ${keyLabel(s.key)}`} now drives ${was}`);
    return r;
  };

  const midi = (device: string, data: ArrayLike<number>) => { const s = midiSignal(device, data); return s && door(s); };
  let access: MIDIAccess | null = null;
  async function connectMidi(): Promise<string> {
    if (!("requestMIDIAccess" in navigator)) return "This browser has no MIDI";
    if (!access) {
      try { access = await navigator.requestMIDIAccess({ sysex: false }); } catch { return "MIDI wasn't allowed"; }
      const heard = new WeakSet<MIDIInput>();
      const listen = () => {
        for (const input of access!.inputs.values()) {
          if (heard.has(input)) continue;
          heard.add(input);
          // beside the room's own listener (ui/input.ts), which plays the notes
          input.addEventListener("midimessage", (e) => { if (e instanceof MIDIMessageEvent && e.data) midi(input.name ?? "a controller", e.data); });
          void input.open();
        }
      };
      access.addEventListener("statechange", listen);
      listen();
    }
    const names = [...access.inputs.values()].map((i) => i.name ?? "a controller");
    return names.length ? `MIDI: ${names.join(", ")}` : "No MIDI controller found: plug one in, it joins when it appears";
  }

  function connectBridge(url = BRIDGE_URL): Promise<boolean> {
    bridge?.close();
    bridgeUp = false;
    return new Promise((done) => {
      bridge = connectSocket<Wire, Wire>(url, {
        decode: readWire,
        onMessage(m) {
          if (m.t === "osc") { if (!o.stream) door(oscSignal(m)); }
          else if (o.stream) { universe.fill(0); universe.set(m.data); apply(); }
        },
        onOpen() { bridgeUp = true; done(true); if (!o.stream && shown.some(Boolean)) send(); paint(); },
        onClose({ seen, tries }) {
          bridgeUp = false;
          done(false);
          paint();
          // a bridge that was never there isn't asked for again, but the stream view waits for one
          return o.stream || seen || tries < 3 ? 2000 : null;
        },
      });
    });
  }

  async function connectSerial(): Promise<string> {
    const api = (navigator as WithSerial).serial;
    if (!api) return "This browser has no Web Serial: use Chrome or Edge, or the bridge";
    try {
      const port = await api.requestPort();
      await port.open({ baudRate: 57600 });
      serial = port.writable?.getWriter() ?? null;
    } catch { return "The dongle didn't open"; }
    send();
    paint();
    return serial ? "DMX dongle connected" : "The dongle didn't open";
  }

  async function obsConnect(url: string, password: string): Promise<string> {
    obs?.close();
    obs = null;
    try {
      obs = await connectObs(url, password, { changed: () => paint(true), said: o.say, closed: () => { obs = null; paint(true); o.say("OBS went away"); } });
    } catch (e) { return e instanceof Error ? e.message : "No OBS there"; }
    paint(true);
    return "OBS connected";
  }

  // ---- the desk

  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: { [name: string]: string | boolean } = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag), plain: HTMLElement = e;
    Object.assign(plain, props);
    plain.append(...kids);
    return e;
  };
  const button = (text: string, act: () => void) => { const b = el("button", { type: "button" }, text); b.addEventListener("click", act); return b; };
  const row = (...kids: (Node | string)[]) => el("div", { className: "sd-row" }, ...kids);
  const status = el("p", { className: "sd-status" });
  const note = (text: string) => { status.textContent = text; };

  const faders: { id: string; input: HTMLInputElement }[] = [];
  const swatches: { prefix: string; input: HTMLInputElement }[] = [];
  function fader(id: string, label: string) {
    const input = el("input", { type: "range", min: "0", max: "1", step: "0.01" });
    input.setAttribute("aria-label", label);
    input.dataset.control = id;
    input.addEventListener("input", () => drive(id, Number(input.value)));
    faders.push({ id, input });
    return input;
  }
  function swatch(prefix: string, label: string) {
    const input = el("input", { type: "color" });
    input.setAttribute("aria-label", `${label}: colour`);
    input.addEventListener("input", () => COLOURS.forEach((c, i) => drive(`${prefix}.${c}`, parseInt(input.value.slice(1 + i * 2, 3 + i * 2), 16) / 255)));
    swatches.push({ prefix, input });
    return input;
  }

  const lightRows = el("div"), roomLights = el("div"), pick = el("select"), pairs = el("ul"), obsLive = el("div"), startRow = el("div");
  const cueName = el("input", { type: "text", placeholder: "New cue name", spellcheck: false });
  cueName.setAttribute("aria-label", "New cue name");
  const startTarget = el("select"), startAction = el("select");
  startTarget.setAttribute("aria-label", "When this starts");
  startAction.setAttribute("aria-label", "Press this OBS control");
  const targetKey = () => startTarget.value.split(":") as [string, string];
  startTarget.addEventListener("change", () => paint(true));
  startAction.addEventListener("change", () => {
    const [kind, id] = targetKey(), presses = startAction.value ? [startAction.value] : [];
    if (kind === "cue") saveCue(id, presses); else setLessonPresses(id, presses);
    note(startAction.value ? "Saved: it presses that when it starts" : "Saved: it presses nothing");
    paint(true);
  });
  const saveCueBtn = button("", () => {
    const name = cueName.value.trim();
    if (!name || name in saved.cues) return note(name ? "A cue with that name is already saved" : "Name the cue first");
    saveCue(name, []);
    cueName.value = "";
    startTarget.append(el("option", { value: `cue:${name}` }, name));
    startTarget.value = `cue:${name}`;
    paint(true);
  });
  saveCueBtn.append(icon("plus"), " Save cue");
  const learnButton = button("Learn", () => { map.arm(map.armed() ? null : pick.value); paint(); });
  const bridgeUrl = el("input", { type: "text", value: BRIDGE_URL, spellcheck: false });
  bridgeUrl.setAttribute("aria-label", "Bridge address");
  const obsUrl = el("input", { type: "text", value: OBS_URL, spellcheck: false });
  obsUrl.setAttribute("aria-label", "OBS address");
  const obsPass = el("input", { type: "password", placeholder: "OBS password", autocomplete: "off" });
  obsPass.setAttribute("aria-label", "OBS password");
  const shut = () => { if (box.hidden) return; box.hidden = true; o.onToggle(false); };
  const close = button("", shut);
  close.append(icon("x")); close.title = "Close"; close.setAttribute("aria-label", "Close the show desk");
  // One tab for each thing the desk changes, so the room's lights, the stage's lamps and the sound never share one.
  // The first three are the event's, each behind its grant; Connections is this computer's own.
  const tab = (name: string, can: "lights" | "mix" | null, line: HTMLElement, ...kids: Node[]) => {
    const refused = el("p", { className: "sd-status", hidden: true }, `The leader grants ${can === "mix" ? "Console" : "Lights"}.`);
    const body = el("fieldset", {}, ...kids), pane = el("div", { hidden: true }, line, refused, body);
    const pick = button(name, () => { on = name; paint(); });
    pick.setAttribute("role", "tab"); pane.setAttribute("role", "tabpanel"); pane.setAttribute("aria-label", name);
    return { name, can, refused, body, pane, pick };
  };
  const tabs = [
    tab("Room lights", "lights", scopeLine("event", "How bright the whole room is, for everyone."), roomLights),
    tab("Stage DMX", "lights", scopeLine("event", "Each stage lamp, for everyone. A lamp set here no longer follows the room lights."), lightRows),
    tab("Sound", "mix", scopeLine("event", "The room's level, for everyone. Your own volume is in You."), row(el("span", {}, "Level"), fader("room.level", "Room level"))),
    tab("Connections", null, scopeLine("you", "This computer's MIDI, DMX and OBS, and what they drive."),
      row(button("MIDI", () => void connectMidi().then(note)), button("USB DMX", () => void connectSerial().then(note))),
      row(bridgeUrl, button("Bridge", () => void connectBridge(bridgeUrl.value).then((ok) => note(ok ? "Bridge connected: OSC, Art-Net and sACN go through it" : "No bridge there: bun scripts/show-bridge.ts in apps/fm-daw")))),
      row(pick, learnButton),
      pairs,
      el("h3", {}, "OBS"), row(obsUrl), row(obsPass, button("Connect", () => void obsConnect(obsUrl.value, obsPass.value).then(note))),
      obsLive,
      el("h3", {}, "When this starts"), startRow, row(cueName, saveCueBtn),
      status),
  ];
  let on = "Room lights";
  const tabRow = el("div", { className: "sd-tabs" }, ...tabs.map((t) => t.pick));
  tabRow.setAttribute("role", "tablist"); tabRow.setAttribute("aria-label", "What the desk changes");
  const box = el("section", { id: "show-desk", hidden: true }, el("header", {}, el("h2", {}, "Show desk"), close), tabRow, ...tabs.map((t) => t.pane));
  box.setAttribute("aria-label", "Show desk");
  // typing and fader keys here aren't walking or playing
  for (const t of ["keydown", "keyup"]) box.addEventListener(t, (e) => { if (e instanceof KeyboardEvent && e.code !== "Escape") e.stopPropagation(); });
  if (!o.stream) document.body.append(box);

  /** The parts that follow the room and OBS: built when the desk opens, and again when OBS's scenes change. */
  function build() {
    const l = lamps();
    faders.splice(0, faders.length, ...faders.filter((f) => f.id === "room.level"));
    swatches.length = 0;
    lightRows.replaceChildren(...(l.length ? [
      row(el("span", {}, "All"), fader("lights.dimmer", "All lights: dimmer"), swatch("lights", "All lights")),
      row(el("span", {}, "Pan"), fader("lights.pan", "All lights: pan")),
      row(el("span", {}, "Tilt"), fader("lights.tilt", "All lights: tilt")),
      ...l.map((f, i) => row(el("span", {}, f.name), fader(`light.${i + 1}.dimmer`, `${f.name}: dimmer`), swatch(`light.${i + 1}`, f.name))),
      row(...(Object.keys(SCENES) as Scene[]).map((s) => button(cap(s), () => drive(`scene.${s}`)))),
    ] : [el("p", {}, "This room has no lamps the desk can run.")]));
    pick.setAttribute("aria-label", "Control to pair with MIDI or OSC");
    const was = pick.value;
    pick.replaceChildren(...controls().map((c) => el("option", { value: c.id }, c.label)));
    if (was) pick.value = was;
    const was2 = startTarget.value;
    startTarget.replaceChildren(...LESSONS.map((x) => el("option", { value: `lesson:${x.id}` }, `Lesson: ${x.title}`)), ...Object.keys(saved.cues).map((n) => el("option", { value: `cue:${n}` }, `Cue: ${n}`)));
    if (was2) startTarget.value = was2;
    const [kind, id] = targetKey(), now = (kind === "cue" ? saved.cues : saved.lessons)[id]?.[0] ?? "";
    const actions = [["", "Nothing"], ["obs.record.start", "Start recording"], ["obs.record.stop", "Stop recording"], ...(obs?.scenes() ?? []).map((n): [string, string] => [`obs.scene.${n}`, `Switch to scene ${n}`])];
    if (now && !actions.some(([v]) => v === now)) actions.push([now, now.startsWith("obs.scene.") ? `Switch to scene ${now.slice(10)}` : now]);
    startAction.replaceChildren(...actions.map(([v, t]) => el("option", { value: v }, t)));
    startAction.value = now;
    startRow.className = "sd-row";
    startRow.replaceChildren(startTarget, startAction);
    obsLive.replaceChildren(...(obs ? [
      row(...obs.scenes().map((name) => { const b = button(name, () => drive(`obs.scene.${name}`)); b.setAttribute("aria-pressed", String(name === obs?.current())); return b; })),
      row(button("Record", () => drive("obs.record")), button("Stream", () => drive("obs.stream"))),
    ] : []));
  }

  function paint(again = false) {
    if (box.hidden) return;
    if (again) build();
    for (const t of tabs) {
      const yours = !t.can || o.may(t.can);
      t.pick.setAttribute("aria-selected", String(t.name === on));
      t.pane.hidden = t.name !== on; t.refused.hidden = yours; t.body.disabled = !yours;
    }
    const all = controls();
    const at = (id: string) => all.find((c) => c.id === id)?.value?.() ?? 0;
    for (const f of faders) if (document.activeElement !== f.input) f.input.value = String(at(f.id));
    for (const s of swatches) s.input.value = `#${hex(Uint8Array.from(COLOURS, (c) => Math.round(at(`${s.prefix}.${c}`) * 255)))}`;
    const l = o.lights.now(), picks = (name: string, ...of: [string, string, boolean][]) => row(el("span", {}, name), ...of.map(([word, id, lit]) => { const b = button(word, () => drive(id)); b.setAttribute("aria-pressed", String(lit)); return b; }));
    roomLights.replaceChildren(
      picks("Room", ...LIGHT_LEVELS.map((v): [string, string, boolean] => [cap(v), `room.lights.${v}`, l.level === v])),
      ...(o.lights.truss ? [
        picks("Heads", ...["Mixed", ...BEAM_WORDS].map((w, i): [string, string, boolean] => [w, `room.heads.${w.toLowerCase()}`, l.beam === i - 1])),
        picks("Lasers", ["On", "room.lasers.on", l.lasers], ["Off", "room.lasers.off", !l.lasers]),
      ] : []));
    learnButton.textContent = map.armed() ? "Move a control…" : "Learn";
    learnButton.setAttribute("aria-pressed", String(!!map.armed()));
    pairs.replaceChildren(...Object.entries(learned.all()).flatMap(([source, keys]) => Object.entries(keys).map(([key, id]) => {
      const said = source === "osc" ? key : `${source} ${keyLabel(key)}`;
      const forget = button("", () => { learned.forget(source, key); paint(); });
      forget.append(icon("x", 14)); forget.title = `Forget ${said}`; forget.setAttribute("aria-label", forget.title);
      return el("li", {}, el("span", {}, `${said} → ${all.find((c) => c.id === id)?.label ?? id}`), forget);
    })));
  }
  function open() {
    if (o.stream) return;
    box.hidden = false;
    o.onToggle(true);
    paint(true);
  }

  // ---- Cmd+K and WebMCP: the same drive

  const DriveArgs = obj({ control: str(300), value: num(0, 1, 1) });
  const ControlArg = obj({ control: str(300) });
  const OscArgs = obj({ address: str(300, { re: /^\// }), value: num(-1e9, 1e9, 1) });
  const bad = { ok: false, why: "Those aren't the tool's arguments. Its inputSchema says what it takes." };
  const press_ = (name: string, title: string, id: string): Command => ({ name, title, group: "Show", description: `${title} (the show desk's ${id}).`, execute: () => drive(id) });
  const commands: Command[] = o.stream ? [] : [
    { name: "studio_show_desk", group: "Show", title: "Show desk: lights, MIDI, OSC, OBS", description: "Open the show desk.", execute: () => open() },
    { name: "studio_show_controls", group: "Show", title: "List the show desk's controls", palette: false, annotations: { readOnlyHint: true },
      description: "Every control the show desk can drive (id, label, level or press, a level's value 0 to 1), the OSC address each answers to is /qollab/ and its id with slashes.",
      execute: () => ({ controls: controls().map((c) => ({ id: c.id, label: c.label, kind: c.kind, ...(c.value ? { value: Math.round(c.value() * 1000) / 1000 } : {}) })) }) },
    { name: "studio_show_drive", group: "Show", title: "Drive a show control", ask: "control id and value 0 to 1",
      description: "Set a level (value 0 to 1) or press a button on the show desk: light.1.dimmer, lights.red, scene.warm, room.level, lesson.pa, obs.record.",
      inputSchema: { type: "object", properties: { control: { type: "string" }, value: { type: "number", description: "0 to 1; left out: 1" } }, required: ["control"] },
      execute: (a) => { const args = check(DriveArgs, a); return args ? drive(args.control, args.value) : bad; } },
    { name: "studio_show_learn", group: "Show", title: "Pair a control with MIDI or OSC", ask: "control id",
      description: "The next MIDI or OSC message that comes in drives this control from now on.",
      inputSchema: { type: "object", properties: { control: { type: "string" } }, required: ["control"] },
      execute: (a) => { const args = check(ControlArg, a); if (!args) return bad; const armed = map.arm(args.control); paint(); return armed ? { ok: true, armed } : { ok: false, why: `No control ${args.control}` }; } },
    { name: "studio_osc_send", group: "Show", title: "Send an OSC message", ask: "address, such as /cue/1/start", palette: false,
      description: "Send one OSC message through the local bridge to its --osc-out targets (a mixer, QLab, TouchOSC).",
      inputSchema: { type: "object", properties: { address: { type: "string" }, value: { type: "number" } }, required: ["address"] },
      execute: (a) => { const args = check(OscArgs, a); if (!args) return bad; return sendOsc(args.address, [args.value]) ? { ok: true } : { ok: false, why: "No bridge: connect it on the show desk" }; } },
    press_("studio_lights_warm", "Lights: warm", "scene.warm"),
    press_("studio_lights_cool", "Lights: cool", "scene.cool"),
    press_("studio_lights_blackout", "Lights: blackout", "scene.blackout"),
    press_("studio_lights_release", "Lights: back to the room's own", "scene.release"),
    press_("studio_obs_record", "OBS: record, or stop", "obs.record"),
    press_("studio_obs_stream", "OBS: stream, or stop", "obs.stream"),
  ];

  if (o.stream) {
    document.body.classList.add("stream-view");
    const port = Number(new URLSearchParams(location.search).get("bridge"));
    void connectBridge(port > 0 && port < 65536 ? `ws://127.0.0.1:${port}` : BRIDGE_URL);
  }

  return {
    commands, open, close: shut, isOpen: () => !box.hidden, paint, drive, midi, lessonStarted, saveCue, setLessonPresses,
    /** Let go of OBS from here (the test's way to have it gone). */
    obsClose: () => { obs?.close(); obs = null; paint(true); }, connectBridge, obsConnect, follow,
    learn: (id: string | null) => { const armed = map.arm(id); paint(); return armed; },
    /** The fixtures as they burn, the channels as sent, the pairings and what's connected. */
    state: () => ({ fixtures: lamps().map((f) => ({ name: f.name, ...f.seen() })), dmx: [...channels()], learned: structuredClone(learned.all()), armed: map.armed(), bridge: bridgeUp, obs: obs ? { scenes: obs.scenes(), current: obs.current() } : null }),
  };
}
