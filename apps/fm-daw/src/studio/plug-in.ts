// Plug in: its own button in the room's top bar and its own panel, for everything that comes in from outside the page.
// Three ways, side by side: add an audio source (mic, guitar, line in), tap into a sound already playing on this
// computer (another tab), hook up MIDI (what's connected, and a light when a key is pressed). One sound goes in at a
// time, so what's in now stands on top with its level and its way out. main.ts does the plugging (PlugHost).
import "./plug-in.css";
import { icon } from "../amp/icons.ts";

/** What your line can carry. */
export type Plug = "mic" | "guitar" | "line" | "tab";
export const PLUGS: Record<Plug, { name: string; icon: string; does: string }> = {
  mic: { name: "Mic", icon: "mic", does: "Your voice, straight to everyone" },
  guitar: { name: "Guitar", icon: "guitar", does: "Through your pedals and amp" },
  line: { name: "Line in", icon: "audio-waveform", does: "A synth, a mixer, any box with an output" },
  tab: { name: "Another tab", icon: "monitor", does: "Pick the tab, then tick its audio box" },
};

export interface MidiNow {
  /** The gear that's connected, by name; null when the browser has no MIDI or wasn't allowed it. */
  names: readonly string[] | null;
  /** When a key or knob last moved (performance.now()), 0 for never. */
  heardAt: number;
  /** The instrument it plays: the one you sit at, or null standing. */
  plays: string | null;
}

export interface PlugHost {
  /** What's in now. */
  now(): Plug | null;
  /** Put it in: null when it went, else why not. */
  plug(what: Plug): Promise<string | null>;
  unplug(): Promise<void>;
  /** How loud what's in is, 0 to 1. */
  level(): number;
  /** Whether you hear yourself; with an argument, set it. */
  monitor(on?: boolean): boolean;
  /** Its gain, reverb and EQ (the source's own panel). */
  tune(what: Plug): void;
  /** The sound card picker: which device and which of its jacks. */
  card(): void;
  midi(): MidiNow;
  /** Ask the browser for MIDI again. */
  findMidi(): Promise<void>;
  onToggle(open: boolean): void;
}

/** What the MIDI card says. */
export function midiWords(m: MidiNow, supported: boolean): string {
  if (!supported) return "This browser has no MIDI. Chrome and Edge do.";
  if (!m.names) return "MIDI isn't allowed yet. Press Find my gear, then allow it.";
  if (!m.names.length) return "Nothing connected yet. Plug a keyboard into this computer and it shows up here.";
  return m.plays ? `Plays the ${m.plays.toLowerCase()} you sit at.` : "Sit at an instrument and it plays that one.";
}

/** The light by the MIDI gear stays on this long after a key. */
const HEARD_MS = 400;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", ...kids: (Node | string)[]) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...kids);
  return e;
};
const press = (cls: string, run: () => void, ...kids: (Node | string)[]) => {
  const b = el("button", cls, ...kids);
  b.type = "button";
  b.addEventListener("click", run);
  return b;
};

export function mountPlugIn(host: PlugHost) {
  const canTap = !!navigator.mediaDevices && "getDisplayMedia" in navigator.mediaDevices, canMidi = "requestMIDIAccess" in navigator;
  let busy = false, timer = 0, drawn = "";

  const button = press("qs-plug-btn", () => toggle(), icon("plug", 20), el("span", "", "Plug in"));
  button.id = "plug-open"; button.title = "Plug in a sound or MIDI gear"; button.hidden = true;
  button.setAttribute("aria-haspopup", "dialog"); button.setAttribute("aria-expanded", "false"); button.setAttribute("aria-label", "Plug in");

  const panel = el("div", "qs-plug"); panel.id = "qs-plug"; panel.hidden = true;
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Plug in");
  const close = press("qs-plug-x", () => toggle(false), icon("x")); close.setAttribute("aria-label", "Close");
  const nowBox = el("div", "qs-plug-now"), said = el("p", "qs-plug-said");
  said.setAttribute("role", "status");

  const picks = new Map<Plug, HTMLButtonElement>();
  const pick = (what: Plug) => {
    const p = PLUGS[what], b = press("qs-plug-pick", () => void swap(what), icon(p.icon, 20), el("span", "", el("b", "", p.name), el("small", "", p.does)));
    b.dataset.plug = what;
    picks.set(what, b);
    return b;
  };
  const way = (id: string, ic: string, title: string, line: string, ...kids: Node[]) => {
    const s = el("section", "qs-plug-way", el("h3", "", icon(ic, 20), title), el("p", "", line), ...kids);
    s.dataset.way = id;
    return s;
  };
  const jack = press("qs-plug-more", () => host.card(), icon("settings", 16), "Choose the input and jack");
  const gear = el("ul", "qs-plug-gear"), midiSaid = el("p", "qs-plug-note");
  const find = press("qs-plug-more", () => { said.textContent = ""; void host.findMidi().then(draw); }, icon("rotate-ccw", 16), "Find my gear");
  find.hidden = !canMidi;
  const tap = pick("tab");
  tap.disabled = !canTap;
  panel.append(
    el("header", "", el("h2", "", "Plug in"), close), nowBox, said,
    el("div", "qs-plug-ways",
      way("source", "mic", "Add an audio source", "Something you play or sing into.", pick("mic"), pick("guitar"), pick("line"), jack),
      way("tap", "cable", "Tap into a sound", "Something already playing on this computer.", tap, ...(canTap ? [] : [el("p", "qs-plug-note", "This browser can't share a tab's sound. Chrome and Edge on a computer can.")])),
      way("midi", "keyboard-music", "Hook up MIDI", "Keys and pads that play the room's instruments.", gear, midiSaid, find)),
  );
  document.body.append(panel);

  /** Put `what` in, in place of what's in; pressed while it's in, take it out. */
  async function swap(what: Plug | null): Promise<string | null> {
    if (busy) return "Still plugging the last one in";
    busy = true; said.textContent = ""; draw();
    let why: string | null = null;
    try {
      const was = host.now();
      if (was) await host.unplug();
      if (what && what !== was) why = await host.plug(what);
    } catch (e) { why = e instanceof Error ? e.message : "That didn't go in"; }
    busy = false; said.textContent = why ?? ""; draw();
    return why;
  }

  const bar = el("i"), meter = el("div", "qs-plug-meter", bar);
  meter.setAttribute("role", "meter"); meter.setAttribute("aria-label", "Level"); meter.setAttribute("aria-valuemin", "0"); meter.setAttribute("aria-valuemax", "100");

  function draw() {
    const now = host.now(), m = host.midi(), hear = host.monitor(), heard = m.heardAt > 0 && performance.now() - m.heardAt < HEARD_MS;
    button.classList.toggle("in", !!now);
    button.title = now ? `${PLUGS[now].name} is in` : "Plug in a sound or MIDI gear";
    if (!isOpen()) return;
    const level = Math.round(Math.min(1, now ? host.level() : 0) * 100);
    bar.style.width = `${level}%`; meter.setAttribute("aria-valuenow", `${level}`);
    gear.classList.toggle("heard", heard);
    // the rest only when it changed: a redraw under the pointer would lose the press
    const key = JSON.stringify([now, busy, hear, m.names, m.plays]);
    if (key === drawn) return;
    drawn = key;
    for (const [what, b] of picks) { b.setAttribute("aria-pressed", String(what === now)); b.disabled = busy || (what === "tab" && !canTap); }
    nowBox.hidden = !now;
    if (now) {
      const self = press("qs-plug-act", () => { host.monitor(!host.monitor()); draw(); }, icon("headphones", 16), "Hear myself");
      self.setAttribute("aria-pressed", String(hear));
      nowBox.replaceChildren(icon(PLUGS[now].icon, 20), el("b", "", `${PLUGS[now].name} is in`), meter, self,
        press("qs-plug-act", () => { toggle(false); host.tune(now); }, icon("sliders-horizontal", 16), now === "guitar" ? "Pedals" : "Level and EQ"),
        press("qs-plug-act out", () => void swap(null), "Unplug"));
    }
    gear.hidden = !m.names?.length;
    gear.replaceChildren(...(m.names ?? []).map((n) => el("li", "", icon("circle-dot", 16), n)));
    midiSaid.textContent = midiWords(m, canMidi);
  }

  // hidden can also be "until-found", which is shut too
  const isOpen = () => panel.hidden === false;
  function toggle(want = !isOpen()) {
    if (want === isOpen()) return;
    panel.hidden = !want;
    button.setAttribute("aria-expanded", String(want));
    clearInterval(timer);
    if (want) { said.textContent = ""; drawn = ""; draw(); timer = window.setInterval(draw, 100); close.focus({ preventScroll: true }); }
    else button.focus({ preventScroll: true });
    host.onToggle(want);
  }

  return {
    button, toggle, draw, swap,
    isOpen,
    state: () => ({ open: isOpen(), now: host.now(), said: said.textContent ?? "", midi: midiSaid.textContent ?? "", gear: [...gear.children].map((x) => x.textContent ?? "") }),
  };
}
