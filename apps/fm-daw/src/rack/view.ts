// The pedal rack (#6663): the board as flat faces in one row, guitar in, the tiles in chain order with the amp among
// them, cab, out. A plugin window, not a room. It keeps no state of its own: it draws `host.state()` every few frames,
// so a change made anywhere else on the page shows here, and its controls change that same board (host.ts).
import "./rack.css";
import { h, iconButton } from "../amp/dom.ts";
import { icon } from "../amp/icons.ts";
import { knob, type KnobEl } from "../amp/knob.ts";
import { AMP_SLOT, grip } from "../amp/pedalboard.ts";
import { rackHere, type RackOptions } from "./open.ts";
import type { RackHost, RackKnob, RackTile } from "./host.ts";

export interface RackView {
  open(o?: RackOptions): void;
  close(): void;
  isOpen(): boolean;
  /** Called every frame: meters, and anything changed since the last draw. */
  frame(): void;
}

interface Face { el: HTMLElement; shape: string; knobs: Map<string, KnobEl>; sync(t: RackTile): void }

/** A knob for each of `list`, turned through `turn`. */
function knobRow(list: RackKnob[], turn: (key: string, v: number) => void): { el: HTMLElement; knobs: Map<string, KnobEl> } {
  const knobs = new Map(list.map((k) => [k.key, knob(k.label, k.value, k.dflt, (v) => turn(k.key, v), "small")]));
  return { el: h("div", "rack-knobs", ...[...knobs.values()].map((k) => k.el)), knobs };
}
const turnTo = (knobs: Map<string, KnobEl>, list: RackKnob[]) => { for (const k of list) knobs.get(k.key)?.set(k.value); };

/** `framed`: the window over another page (open.ts), where closing means telling that page. */
export function mountRack(host: RackHost, parent: HTMLElement, framed: (() => void) | null): RackView {
  const title = h("h2", "", "Pedal rack");
  const presets = h("select", "devices rack-presets");
  presets.setAttribute("aria-label", "Board preset");
  presets.addEventListener("change", () => { host.load(presets.value); presets.blur(); draw(); });
  const nameBox = h("input", "rack-name");
  nameBox.setAttribute("aria-label", "Name this board");
  nameBox.placeholder = "Name this board";
  nameBox.maxLength = 40;
  const saveForm = h("form", "rack-save", nameBox, iconButton("save", "Save this board", () => saveForm.requestSubmit()));
  saveForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (host.save(nameBox.value)) { nameBox.value = ""; nameBox.blur(); say(""); }
    else say("Type a name of your own first (the ready-made boards keep theirs).");
    draw();
  });
  const forget = iconButton("trash-2", "Delete this saved board", () => { host.forget(presets.value); draw(); });
  const sources = [iconButton("repeat", "Play the riff", () => void play("riff")), iconButton("guitar", "Play your guitar (audio input)", () => void play("guitar"))];
  const devices = h("select", "devices");
  devices.setAttribute("aria-label", "Guitar input");
  devices.addEventListener("change", () => void play("guitar", devices.value));
  const power = h("button", "start rack-power", icon("power"), "Plug in");
  power.type = "button";
  power.addEventListener("click", () => void host.start().then(draw).catch((e) => say(String(e))));
  const level = h("input", "level");
  Object.assign(level, { type: "range", min: "-60", max: "0", step: "1" });
  level.setAttribute("aria-label", "Output level");
  level.addEventListener("input", () => host.setLevel(Number(level.value)));
  const shut = iconButton("x", "Close the rack (Esc)", () => close());
  const bar = h("header", "rack-bar", title,
    h("div", "group", iconButton("chevron-left", "Previous board ([)", () => { host.step(-1); draw(); }), presets, iconButton("chevron-right", "Next board (])", () => { host.step(1); draw(); }), forget),
    saveForm, h("span", "spacer"), power, h("div", "group", ...sources, devices), h("label", "group", icon("volume-2", 16), level), shut);
  const note = h("p", "note");
  note.setAttribute("role", "status");
  const say = (words: string) => { note.textContent = words; };

  const meter = (label: string) => {
    const fill = h("i");
    const bar = h("div", "rack-meter", fill);
    bar.setAttribute("role", "meter");
    bar.setAttribute("aria-label", `${label} level`);
    return { bar, set: (peak: number) => { const v = peak > 0.001 ? Math.max(0, Math.min(1, 1 + Math.log10(peak) / 3)) : 0; fill.style.height = `${v * 100}%`; bar.setAttribute("aria-valuenow", v.toFixed(2)); } };
  };
  const inMeter = meter("Input"), outMeter = meter("Output");
  const inSource = h("span", "rack-sub");
  const end = (cls: string, name: string, ...kids: Node[]) => h("section", `rack-end ${cls}`, h("span", "pedal-name", name), ...kids);
  const input = end("in", "In", inMeter.bar, inSource);
  const output = end("out", "Out", outMeter.bar);
  const cab = knobRow(host.state().cab, (key, v) => host.knob("cab", key, v));
  const cabEnd = end("cab", "Cab", h("div", "rack-cones", h("i"), h("i")), cab.el);
  const add = h("button", "rack-add", icon("plus", 26), h("span", "", "Add"));
  add.type = "button";
  add.title = "Add a pedal (A)";
  const picker = h("div", "rack-picker");
  picker.hidden = true;
  picker.setAttribute("role", "menu");
  const pick = (open: boolean) => {
    picker.hidden = !open;
    if (!open) return;
    const spare = host.state().spare;
    picker.replaceChildren(...(spare.length ? spare.map((p) => {
      const b = h("button", "rack-choice", h("strong", "", p.name), h("span", "", p.blurb));
      b.type = "button"; b.dataset.add = p.id; b.setAttribute("role", "menuitem");
      b.addEventListener("click", () => { host.add(p.id); pick(false); draw(); });
      return b;
    }) : [h("p", "", "Every pedal is on the rack.")]));
    picker.querySelector("button")?.focus();
  };
  add.addEventListener("click", () => pick(!!picker.hidden));
  const floor = h("div", "rack-floor", input, add, cabEnd, output);
  const el = h("div", "rack-window", bar, note, floor, picker);
  el.hidden = true;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-label", "Pedal rack");
  parent.append(el);

  const faces = new Map<string, Face>();
  const shown = () => host.state().tiles.map((t) => t.id);
  function face(t: RackTile, shape: string): Face {
    const row = knobRow(t.knobs, (key, v) => host.knob(t.id, key, v));
    const slot = h("div", "slot");
    const handle = grip(t.id, t.name, floor, shown, (to) => { host.move(t.id, to); draw(); });
    if (t.id === AMP_SLOT) {
      const models = h("select", "devices");
      models.setAttribute("aria-label", "Amp head");
      models.append(...host.state().amps.map((a) => new Option(a.name, a.id)));
      models.addEventListener("change", () => { host.setAmp(models.value); models.blur(); draw(); });
      slot.append(h("div", "slot-top", handle), h("div", "rack-head", models, row.el, h("span", "rack-sub", "loop after it")));
      return { el: slot, shape, knobs: row.knobs, sync: (now) => { models.value = host.state().amp; turnTo(row.knobs, now.knobs); } };
    }
    const foot = h("button", "footswitch");
    foot.type = "button";
    foot.addEventListener("click", () => { host.toggle(t.id); draw(); });
    const mode = t.mode === undefined ? null : h("button", "pill mode");
    if (mode) { mode.type = "button"; mode.title = "Chorus, flanger or delay"; mode.addEventListener("click", () => { host.mode(); draw(); }); }
    const body = h("div", `pedal ${t.id}`, h("span", "pedal-led"), row.el, ...(mode ? [mode] : []), h("span", "pedal-name", t.name), foot);
    // a click on the face itself bypasses too; its knobs and buttons keep their own clicks
    body.addEventListener("click", (e) => { if (e.target === body) { host.toggle(t.id); draw(); } });
    slot.append(h("div", "slot-top", handle, iconButton("x", `Take ${t.name} off the rack`, () => { host.remove(t.id); draw(); })), body);
    return {
      el: slot, shape, knobs: row.knobs,
      sync: (now) => {
        body.classList.toggle("lit", now.on);
        foot.setAttribute("aria-pressed", String(now.on));
        foot.title = now.on ? `Bypass ${now.name}` : `Switch ${now.name} on`;
        foot.setAttribute("aria-label", foot.title);
        if (mode) mode.textContent = now.mode ?? "";
        turnTo(row.knobs, now.knobs);
      },
    };
  }

  const options = (select: HTMLSelectElement, list: [value: string, label: string][], value: string) => {
    const key = JSON.stringify(list);
    if (select.dataset.list !== key) { select.dataset.list = key; select.replaceChildren(...list.map(([v, label]) => new Option(label, v))); }
    select.value = value;
  };
  let drawn = "", frames = 0;
  function draw() {
    const s = host.state(), key = JSON.stringify(s);
    if (key === drawn) return;
    drawn = key;
    s.tiles.forEach((t, i) => {
      // a face is built once and kept (a drag or a turn holds on to it); another amp has its own knobs
      const shape = t.knobs.map((k) => `${k.key}:${k.dflt}`).join();
      let f = faces.get(t.id);
      if (!f || f.shape !== shape) { f?.el.remove(); f = face(t, shape); faces.set(t.id, f); floor.append(f.el); }
      f.el.dataset.slot = t.id;
      f.el.hidden = false;
      f.el.style.order = String(i);
      f.el.classList.toggle("in-loop", t.inLoop);
      f.sync(t);
    });
    // off the rack: hidden, and out of the grip's reach
    for (const [id, f] of faces) if (!s.tiles.some((t) => t.id === id)) { f.el.hidden = true; delete f.el.dataset.slot; }
    options(presets, [...(s.preset ? [] : [["", "Your board"] as [string, string]]), ...s.presets.map((p): [string, string] => [p.name, p.name])], s.preset);
    forget.hidden = !s.presets.some((p) => p.own && p.name === s.preset);
    turnTo(cab.knobs, s.cab);
    sources.forEach((b, i) => b.setAttribute("aria-pressed", String(s.source === (i ? "guitar" : "riff"))));
    devices.hidden = s.source !== "guitar" || !s.devices.length;
    options(devices, s.devices.map((d): [string, string] => [d.id, d.label]), s.devices.find((d) => d.on)?.id ?? "");
    inSource.textContent = s.source === "guitar" ? "Guitar" : "Riff";
    power.hidden = s.started;
    level.value = String(s.level);
  }
  async function play(src: "riff" | "guitar", device?: string) {
    await host.setSource(src, device);
    if (!host.state().started) await host.start().catch((e) => say(String(e)));
    draw();
  }

  function close() {
    if (el.hidden) return;
    pick(false);
    if (framed) return framed();
    el.hidden = true;
    document.documentElement.classList.remove("rack-open");
  }
  window.addEventListener("keydown", (e) => {
    if (el.hidden || e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    const n = Number(e.key), pedals = host.state().tiles.filter((t) => t.id !== AMP_SLOT);
    if (e.key === "Escape") { if (picker.hidden) close(); else pick(false); }
    else if (e.key === "a" || e.key === "A") pick(!!picker.hidden);
    else if (e.key === "[") host.step(-1);
    else if (e.key === "]") host.step(1);
    else if (Number.isInteger(n) && n >= 1 && n <= pedals.length) host.toggle(pedals[n - 1]!.id);
    else return;
    e.preventDefault();
    draw();
  });

  const view: RackView = {
    open(o = {}) {
      el.hidden = false;
      document.documentElement.classList.add("rack-open");
      drawn = "";
      draw();
      if (o.source) void host.setSource(o.source).then(draw);
    },
    close,
    isOpen: () => !el.hidden,
    frame() {
      if (el.hidden) return;
      // a few times a second is enough to follow what changed elsewhere; the meters move every frame
      if (++frames % 6 === 0) draw();
      const m = host.meters();
      inMeter.set(m.in);
      outMeter.set(m.out);
    },
  };
  rackHere((o) => view.open(o));
  return view;
}
