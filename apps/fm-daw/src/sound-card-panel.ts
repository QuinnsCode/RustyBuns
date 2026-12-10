// The sound card picker (sound-card.ts), the same on every page: a button in the shared bar's sound slot (or a page's
// own header) and a Cmd+K command open it. Device in, a live meter per input channel (press the one that moves: that's
// the jack your guitar is in), mono or a stereo pair; device out and its output pair, with a test beep. The choice is
// kept in this browser and every input and speakers on the page follow it at once.
import { addCommands } from "@rustybuns/util/commands";
import { bool, int, obj, opt } from "@rustybuns/util/guard";
import { canPickOutput, card, devices, openInput, pairsOf, setCard, sinkTo, speakers, type CardInput } from "./sound-card.ts";

// lucide (ISC): audio-lines
const ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 10v3"/><path d="M6 6v11"/><path d="M10 3v18"/><path d="M14 8v7"/><path d="M18 5v13"/><path d="M22 10v3"/></svg>';

const CSS = `
.qs-card { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center; background: rgb(0 0 0 / .45); font: 14px/1.4 system-ui, sans-serif; }
.qs-card[hidden] { display: none; }
.qs-card-sheet { width: min(460px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: auto; box-sizing: border-box; padding: 20px; border-radius: 16px; background: var(--qs-panel, #1d1d1f); color: var(--qs-text, #eee); border: 1px solid var(--qs-line, #333); display: grid; gap: 12px; }
.qs-card-sheet h2 { margin: 0; font-size: 18px; display: flex; justify-content: space-between; align-items: center; }
.qs-card-sheet label { display: grid; gap: 4px; font-weight: 600; }
.qs-card-sheet select, .qs-card-sheet button { font: inherit; min-height: 36px; border-radius: 10px; border: 1px solid var(--qs-line, #444); background: var(--qs-bg, #111); color: inherit; padding: 0 10px; }
.qs-card-sheet button[aria-pressed="true"] { background: var(--qs-main, #ffb000); color: var(--qs-on-main, #111315); }
.qs-card-chs { display: flex; flex-wrap: wrap; gap: 6px; }
.qs-card-chs button { width: 44px; height: 64px; padding: 4px; display: grid; grid-template-rows: 1fr auto; gap: 4px; justify-items: center; }
.qs-card-bar { width: 8px; height: 100%; border-radius: 4px; background: var(--qs-line, #333); position: relative; overflow: hidden; }
.qs-card-bar i { position: absolute; inset: auto 0 0 0; height: 0; background: var(--qs-accent, #3f8f84); }
.qs-card-row { display: flex; gap: 8px; align-items: end; }
.qs-card-row label { flex: 1; }
.qs-card-note { margin: 0; opacity: .75; font-size: 13px; }
`;

let sheet: HTMLElement | null = null;
/** The picker's own audio while it's open; `sink` the output it plays to ("" the system's, where a new one starts). */
let live: { ctx: AudioContext; inp: CardInput | null; raf: number; sink: string } | null = null;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: (Node | string)[]) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids);
  return e;
};
const options = (sel: HTMLSelectElement, list: { value: string; label: string }[], now: string) =>
  sel.replaceChildren(...list.map((o) => el("option", { value: o.value, textContent: o.label, selected: o.value === now })));

function build(): HTMLElement {
  if (!document.getElementById("qs-card-css")) document.head.append(el("style", { id: "qs-card-css", textContent: CSS }));
  const root = el("div", { className: "qs-card", hidden: true });
  root.setAttribute("role", "dialog");
  root.setAttribute("aria-modal", "true");
  root.setAttribute("aria-label", "Sound card");
  root.innerHTML = `<div class="qs-card-sheet">
  <h2>Sound card <button type="button" class="qs-card-close" aria-label="Close">Done</button></h2>
  <label>Input <select class="qs-card-in"></select></label>
  <div class="qs-card-chs" role="group" aria-label="Input channel"></div>
  <label style="display:flex;gap:8px;align-items:center;font-weight:400"><input type="checkbox" class="qs-card-stereo"> Stereo pair (this channel and the next)</label>
  <p class="qs-card-note qs-card-in-note">Press the channel whose meter moves when you play.</p>
  <label>Output <select class="qs-card-out"></select></label>
  <div class="qs-card-row"><label>Output pair <select class="qs-card-pair"></select></label><button type="button" class="qs-card-test">Test</button></div>
  <p class="qs-card-note qs-card-out-note"></p>
</div>`;
  root.addEventListener("click", (e) => { if (e.target === root) closeSoundCard(); });
  root.querySelector(".qs-card-close")!.addEventListener("click", closeSoundCard);
  root.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSoundCard(); });
  const q = <T extends Element>(s: string) => root.querySelector<T>(s)!;
  q<HTMLSelectElement>(".qs-card-in").addEventListener("change", (e) => { if (e.target instanceof HTMLSelectElement) { setCard({ in: e.target.value, ch: 0 }); void refresh(); } });
  q<HTMLInputElement>(".qs-card-stereo").addEventListener("change", (e) => { if (e.target instanceof HTMLInputElement) { setCard({ stereo: e.target.checked }); drawChannels(); } });
  q<HTMLSelectElement>(".qs-card-out").addEventListener("change", (e) => { if (e.target instanceof HTMLSelectElement) { setCard({ out: e.target.value, pair: 0 }); void refresh(); } });
  q<HTMLSelectElement>(".qs-card-pair").addEventListener("change", (e) => { if (e.target instanceof HTMLSelectElement) setCard({ pair: Number(e.target.value) }); });
  q<HTMLButtonElement>(".qs-card-test").addEventListener("click", beep);
  document.body.append(root);
  return root;
}

/** The channel buttons, one per channel the device gave, the picked one (two for a pair) pressed. */
function drawChannels() {
  if (!sheet) return;
  const c = card(), n = live?.inp?.channels() ?? 0, box = sheet.querySelector<HTMLElement>(".qs-card-chs")!;
  box.replaceChildren(...Array.from({ length: n }, (_, i) => {
    const b = el("button", { type: "button", title: `Input ${i + 1}` }, el("span", { className: "qs-card-bar" }, el("i")), String(i + 1));
    b.dataset.ch = String(i);
    b.setAttribute("aria-pressed", String(i === c.ch || (c.stereo && i === c.ch + 1)));
    b.addEventListener("click", () => { setCard({ ch: c.stereo ? Math.min(i, n - 2) : i }); drawChannels(); });
    return b;
  }));
  sheet.querySelector<HTMLInputElement>(".qs-card-stereo")!.checked = c.stereo;
}

/** The lists and the meters' own input, after a device changes. */
async function refresh() {
  if (!sheet || !live) return;
  const c = card(), { inputs, outputs } = await devices(true).catch(() => ({ inputs: [], outputs: [] }));
  options(sheet.querySelector(".qs-card-in")!, [{ value: "", label: "System default" }, ...inputs.map((d) => ({ value: d.id, label: d.label }))], c.in);
  const outSel = sheet.querySelector<HTMLSelectElement>(".qs-card-out")!, can = canPickOutput();
  options(outSel, [{ value: "", label: "System default" }, ...outputs.map((d) => ({ value: d.id, label: d.label }))], can ? c.out : "");
  outSel.disabled = !can;
  sheet.querySelector(".qs-card-out-note")!.textContent = can ? "" : "This browser plays to your system's output. Chrome or Edge can pick another output and pair.";
  const l = live, ctx = l.ctx;
  // setSinkId only on a change: on a context still starting it can leave it stopped, every meter flat (#7661)
  if (can && c.out !== l.sink && await sinkTo(ctx, c.out)) l.sink = c.out;
  await ctx.resume().catch(() => {});
  const pairs = pairsOf(ctx);
  options(sheet.querySelector(".qs-card-pair")!, Array.from({ length: pairs }, (_, i) => ({ value: String(i), label: `Outputs ${2 * i + 1}-${2 * i + 2}` })), String(Math.min(c.pair, pairs - 1)));
  sheet.querySelector<HTMLSelectElement>(".qs-card-pair")!.disabled = pairs < 2;
  if (!live.inp) {
    try { live.inp = await openInput(ctx); } catch (e) {
      sheet.querySelector(".qs-card-in-note")!.textContent = `The input won't open: ${e instanceof Error ? e.message : String(e)}`;
    }
  } else await new Promise((r) => setTimeout(r, 300)); // its own reopen follows the choice
  drawChannels();
}

/** A short beep out of the picked output pair. */
function beep() {
  if (!live) return;
  const { ctx } = live, o = new OscillatorNode(ctx, { frequency: 660 }), g = new GainNode(ctx, { gain: 0.2 });
  o.connect(g).connect(speakers(ctx));
  o.start(); o.stop(ctx.currentTime + 0.4);
}

export function openSoundCard() {
  sheet ??= build();
  if (!live) {
    const ctx = new AudioContext();
    live = { ctx, inp: null, raf: 0, sink: "" };
    void ctx.resume(); // opened by a press: allowed to play, and the meters read nothing until it does
    const tick = () => {
      if (!live || !sheet) return;
      const lv = live.inp?.levels() ?? [];
      sheet.querySelectorAll<HTMLElement>(".qs-card-chs button").forEach((b, i) => {
        const bar = b.querySelector<HTMLElement>("i");
        if (bar) bar.style.height = `${Math.min(100, Math.round(Math.sqrt(lv[i] ?? 0) * 100))}%`;
      });
      live.raf = requestAnimationFrame(tick);
    };
    live.raf = requestAnimationFrame(tick);
  }
  sheet.hidden = false;
  sheet.querySelector<HTMLButtonElement>(".qs-card-close")!.focus();
  void refresh();
}

export function closeSoundCard() {
  if (sheet) sheet.hidden = true;
  if (live) { cancelAnimationFrame(live.raf); live.inp?.close(); void live.ctx.close(); live = null; }
}

const Pick = obj({ ch: opt(int(1, 64)), stereo: opt(bool()), pair: opt(int(1, 32)) });

/** The picker's button for `into` (the shared bar's sound slot), its Cmd+K command, and `window.qsound` for agents and tests. */
export function mountSoundCard(into: HTMLElement): HTMLButtonElement {
  const b = el("button", { type: "button", className: "qs-ctl qs-card-btn", title: "Sound card", innerHTML: ICON });
  b.setAttribute("aria-label", "Sound card");
  b.addEventListener("click", openSoundCard);
  into.append(b);
  if (!("qsound" in window)) {
    addCommands([
      { name: "qs_sound_card", title: "Sound card…", group: "Sound", icon: "audio-lines", description: "Opens the sound card picker: input device and channel, output device and pair.", agent: false, execute: () => openSoundCard() },
      {
        name: "qs_sound_card_pick", title: "Pick the sound card's channels", group: "Sound", palette: false,
        description: "Sets the input channel (1-based), whether it is a stereo pair, and the output pair (1 is outputs 1-2). Answers the choice as kept.",
        inputSchema: { type: "object", properties: { ch: { type: "number" }, stereo: { type: "boolean" }, pair: { type: "number" } } },
        execute: (args) => {
          const p = Pick(args);
          return setCard({ ...(p.ch ? { ch: p.ch - 1 } : {}), ...(p.stereo === undefined ? {} : { stereo: p.stereo }), ...(p.pair ? { pair: p.pair - 1 } : {}) });
        },
      },
    ]);
    Object.assign(window, { qsound: { open: openSoundCard, close: closeSoundCard, card, state: () => ({ open: !!sheet && !sheet.hidden, card: card(), channels: live?.inp?.channels() ?? 0, levels: live?.inp?.levels() ?? [], ctx: live?.ctx.state ?? "none" }) } });
  }
  return b;
}
