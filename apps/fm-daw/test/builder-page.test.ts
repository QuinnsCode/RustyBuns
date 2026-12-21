// Circuit Lab in headless Chrome on /builder.html (#6021): the fuzz's board with the scope on the net its diodes to
// ground clip (R3 · D3 · D4 · R4). Swap those diodes for germanium and the wave clips lower and flatter; click a trace
// on the schematic and the scope moves to that net; remake and retest, and the remake plays the riff as your board does.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, type Tab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";
import { PARTS_KEY } from "../src/amp/parts-store.ts";
import { PEDALS } from "../src/circuit/amps.ts";
import { riff } from "../src/circuit/riff.ts";
setDefaultTimeout(120_000); // vite serves the page cold, then the riff runs through the fuzz a few times
useBrowser("--autoplay-policy=no-user-gesture-required"); // Q Amp plays the riff in the last tests

/** Runs `write` (in any tab), then waits for `reader`'s next whole look at the parts store and returns what `write`
 *  gave. A headless tab is hidden, and Chrome holds a hidden tab's timers and `storage` events back on a busy runner,
 *  so a wait for a time can run out first (#7442, #7513, #7519). A look that came and missed the write is the bug. */
async function afterLook<T>(reader: Tab, api: "qamp" | "qbuilder", write: () => Promise<T>): Promise<T> {
  const before = await reader.eval<number>(`${api}.partsLooks()`);
  const out = await write();
  // > before + 1: a look under way as the write landed may have read the store just before it
  await waitFor(reader, `${api}'s look at the parts store after the write`, `${api}.partsLooks() > ${before + 1}`, 60_000);
  return out;
}

type Swing = { hi: number; lo: number; flat: number; top: number };
type State = {
  pedal: string; busy: boolean; why: string; probe: { key: string; label: string } | null; swing: Swing | null; retest: { same: boolean; louder: number } | null; files: string[];
  changes: string; board: { fits: boolean };
};

test.skipIf(!hasChrome)("scope the fuzz's clipper net, swap its diodes, see the clipping change, remake and retest", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 860 });
  try {
    await load(chrome.cdp, tab, `${vite.url}/builder.html`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const state = async () => { await page("qbuilder.idle()"); return page<State>("qbuilder.state()"); };
    await waitFor(tab, "Circuit Lab", "!!window.qbuilder && !!qbuilder.state().probe", 60_000);
    await page("(localStorage.clear(), qbuilder.pick('fuzz'), qbuilder.swap(null, null))");

    expect(await page<boolean>("qbuilder.probe('R3 · D3 · D4 · R4')")).toBe(true);
    const stock = await state();
    expect(stock.why).toBe("");
    expect(stock.swing!.hi).toBeGreaterThan(0.4); // silicon: about 0.5 V
    expect(stock.swing!.hi).toBeLessThan(0.6);

    expect(await page<string>("qbuilder.swap('D3', 'germanium')")).toBe("");
    const germ = await state();
    expect(germ.swing!.hi).toBeLessThan(stock.swing!.hi * 0.7); // about 0.26 V
    expect(germ.swing!.flat).toBeGreaterThan(stock.swing!.flat); // and more of the time sat on it

    // a click on a trace on the schematic moves the scope there: the output
    const out = await page<string>(`(() => {
      const t = [...document.querySelectorAll(".board-art .sch-trace")].find((g) => qbuilder.state().nets.find((n) => n.label === "OUT")?.key === g.dataset.subcircuitConnectivityMapKey);
      t?.querySelector("path")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      return qbuilder.state().probe.label;
    })()`);
    expect(out).toBe("OUT");
    expect(await page("document.querySelectorAll('.board-art .probed').length")).toBeGreaterThan(0);

    const r = await page<State["retest"]>("qbuilder.retest()");
    expect(r!.same).toBe(true);
    expect((await state()).files).toEqual(["fuzz-yours.tsx", "fuzz-yours.circuit.json"]);
  } finally { await tab.close(); }
});

// #6423: change the circuit itself. A 100nF across the fuzz's clipping diodes (from their net to ground) rounds the
// squared wave there: the scope on that net shows less top end. Remake and retest, and the remake plays as your board;
// Build it no longer offers the stock board's Gerbers. Back to the stock circuit, and they're back.
test.skipIf(!hasChrome)("add a capacitor across the fuzz's clipping diodes: less top end on that net, the remake matches, the board needs a new layout", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 860 });
  try {
    await load(chrome.cdp, tab, `${vite.url}/builder.html`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const state = async () => { await page("qbuilder.idle()"); return page<State>("qbuilder.state()"); };
    await waitFor(tab, "Circuit Lab", "!!window.qbuilder && !!qbuilder.state().probe", 60_000);
    await page("(localStorage.clear(), qbuilder.pick('fuzz'), qbuilder.swap(null, null), qbuilder.unedit(null))");
    expect(await page<boolean>("qbuilder.probe('R3 · D3 · D4 · R4')")).toBe(true);
    const stock = await state();
    expect(stock.board.fits).toBe(true);

    // the card's own controls: a capacitor, 100n, from the scope's net (where From starts) to GND
    expect(await page<string>(`(() => {
      const card = [...document.querySelectorAll(".qb-card")].find((c) => c.textContent?.includes("Change the circuit"));
      const [kind, from, to] = card.querySelectorAll(".qb-add select"), val = card.querySelector(".qb-add input");
      kind.value = "cap"; val.value = "100n";
      to.value = [...to.options].find((o) => o.textContent === "GND").value;
      const start = from.selectedOptions[0].textContent;
      card.querySelector(".qb-add .icon-btn").click();
      return start + " → " + qbuilder.state().changes;
    })()`)).toBe("R3 · D3 · D4 · R4 → added C5 100nF from R3 · D3 · D4 · R4 to GND");
    const capped = await state();
    expect(capped.why).toBe("");
    expect(capped.probe!.label).toBe("R3 · D3 · D4 · R4 · C5"); // the scope stays on the net, now with C5 on it
    expect(capped.swing!.top).toBeLessThan(stock.swing!.top * 0.5); // the edges rounded off
    expect(capped.board.fits).toBe(false);
    expect(await page<boolean>("[...document.querySelectorAll('.qb-act')].find((b) => b.textContent === 'Gerbers').disabled")).toBe(true);

    // #6445: the schematic shows C5, and a click on its wire (the last drawn) scopes the net it is on
    await waitFor(tab, "C5 on the schematic", "!!document.querySelector('.board-art [data-part=C5]')", 10_000);
    expect(await page<boolean>("qbuilder.probe('OUT')")).toBe(true);
    await page("[...document.querySelectorAll('.board-art .sch-trace')].at(-1).querySelector('path').dispatchEvent(new MouseEvent('click', { bubbles: true }))");
    expect((await state()).probe!.label).toBe("R3 · D3 · D4 · R4 · C5");

    const r = await page<State["retest"]>("qbuilder.retest()");
    expect(r!.same).toBe(true);
    expect((await state()).files).toEqual(["fuzz-yours.tsx", "fuzz-yours.circuit.json"]);

    // a value that isn't one is turned away; back to the stock circuit, and the stock board fits again
    expect(await page<string>("qbuilder.add('res', 'lots', 'OUT', 'GND')")).toContain("isn't a value");
    expect(await page<string>("qbuilder.unedit(null)")).toBe("");
    expect((await state()).board.fits).toBe(true);
    await waitFor(tab, "the stock schematic back", "!document.querySelector('.board-art [data-part=C5]') && !!document.querySelector('.board-art [data-part=D4]')", 10_000);
  } finally { await tab.eval("window.qbuilder?.unedit(null)"); await tab.close(); }
});

// #6446: the circuit changed on Circuit Lab is the pedal Q Amp plays, in a tab already open: a 1 µF across the fuzz's
// clipping diodes squashes what its audio thread reads on that net, and its build sheet says the stock board doesn't fit.
test.skipIf(!hasChrome)("a capacitor added on Circuit Lab is on Q Amp's fuzz as it plays, and on its build sheet", async () => {
  const builder = await openTab(chrome.cdp, { w: 1280, h: 860 }), amp = await openTab(chrome.cdp, { w: 1280, h: 860 });
  try {
    await load(chrome.cdp, builder, `${vite.url}/builder.html`, 0);
    const page = <T>(expr: string) => builder.eval<T>(`(async () => (${expr}))()`);
    const onAmp = <T>(expr: string) => amp.eval<T>(`(async () => (${expr}))()`);
    await waitFor(builder, "Circuit Lab", "!!window.qbuilder && !!qbuilder.state().probe", 60_000);
    await page("(localStorage.clear(), qbuilder.pick('fuzz'), qbuilder.swap(null, null), qbuilder.unedit(null))");

    await load(chrome.cdp, amp, `${vite.url}/amp.html`, 0);
    await waitFor(amp, "Q Amp", "!!window.qamp && !!qamp.state().amp", 60_000);
    await onAmp("(qamp.start())");
    await onAmp("(qamp.pedal('fuzz'), qamp.board(true))");

    const clipper = PEDALS.find((p) => p.id === "fuzz")?.net(5, {}).parts.find((p) => p.kind === "D" && p.k === "gnd");
    if (!clipper || clipper.kind !== "D") throw new Error("no diode to ground on Q Fuzz");
    /** The scope put on the clipper's net afresh, a whole pass of the riff, and how far it swung. */
    const swing = async () => {
      expect(await onAmp<boolean>(`qamp.scope('fuzz', ${JSON.stringify(clipper.a)})`)).toBe(true);
      await waitFor(amp, "a pass of the riff on the scope", `(qamp.state().scope?.samples ?? 0) > ${riff(48000).length + 48000}`, 60_000);
      return onAmp<number>("qamp.state().scope.hi - qamp.state().scope.lo");
    };
    const stock = await swing();

    expect(await page<boolean>("qbuilder.probe('R3 · D3 · D4 · R4')")).toBe(true);
    expect(await afterLook(amp, "qamp", () => page<string>("qbuilder.add('cap', '1u', 'R3 · D3 · D4 · R4', 'GND')"))).toBe("");
    expect(await onAmp<number>("qamp.state().edits.length")).toBe(1);
    expect(await swing()).toBeLessThan(stock * 0.7);
    expect(await onAmp<string>("document.body.textContent")).toContain("rewired in Circuit Lab");
    await waitFor(amp, "C5 on Q Amp's board view", "!!document.querySelector('.board-view [data-part=C5]')", 10_000);

    const sheet = await onAmp<{ made: boolean; fits: boolean; note: string }>("qamp.sheet()");
    expect(sheet.fits).toBe(false);
    expect(sheet.note).toContain("the stock board doesn't fit");
    await waitFor(amp, "C5 on the build sheet's schematic", "!!document.querySelector('.build-sheet [data-part=C5]')", 10_000);
    expect(await onAmp<unknown>("qamp.sheetDownload()")).toBeNull();
    expect(await onAmp<string>(`(document.querySelector('.build-sheet [aria-label="Circuit board"]').click(), document.querySelector('.build-sheet .sheet-files:not([hidden])')?.textContent)`)).toContain("needs a new layout");

    // a knob saved on Q Amp keeps Circuit Lab's edit; back to stock there, and Q Amp's board fits again
    await onAmp("qamp.footswitch('drive', true)");
    expect(await page<number>("qbuilder.state().edits.length")).toBe(1);
    expect(await afterLook(amp, "qamp", () => page<string>("qbuilder.unedit(null)"))).toBe("");
    expect(await onAmp<number>("qamp.state().edits.length")).toBe(0);
    expect((await onAmp<{ fits: boolean }>("qamp.sheet()")).fits).toBe(true);

    // #7172: a change in Q Amp's copy of the store that no `storage` event brought (Chrome drops one now and then on a
    // busy machine; a page's own write never fires one, so this tab writes it) is on its fuzz all the same
    const key = JSON.stringify(PARTS_KEY);
    await onAmp("qamp.pedal('fuzz')"); // the footswitch above put Q Drive on: state() shows the playing pedal's swaps
    await afterLook(amp, "qamp", () => onAmp(`localStorage.setItem(${key}, JSON.stringify({ ...JSON.parse(localStorage.getItem(${key})), swaps: { fuzz: { D3: "germanium" } } }))`));
    expect(await onAmp<string | undefined>("qamp.state().swaps.D3")).toBe("germanium");
  } finally { await builder.eval("window.qbuilder?.unedit(null)"); await builder.close(); await amp.close(); }
});

// #6118: an effect pedal on the bench. Q Phase's LFO is off its board, on GATE: the scope there sweeps the full
// 0 to 4.5 V at a fast Rate and only part of the way at the slowest. A part swapped here is on Q Amp's pedal too, in
// a Q Amp tab already open, and back.
test.skipIf(!hasChrome)("Q Phase: the scope on GATE moves with the Rate knob, and a swap here is on Q Amp's phaser", async () => {
  const builder = await openTab(chrome.cdp, { w: 1280, h: 860 }), amp = await openTab(chrome.cdp, { w: 1280, h: 860 });
  try {
    await load(chrome.cdp, builder, `${vite.url}/builder.html`, 0);
    const page = <T>(expr: string) => builder.eval<T>(`(async () => (${expr}))()`);
    const state = async () => { await page("qbuilder.idle()"); return page<State>("qbuilder.state()"); };
    await waitFor(builder, "Circuit Lab", "!!window.qbuilder && !!qbuilder.state().probe", 60_000);
    await page("(localStorage.clear(), qbuilder.pick('phase'), qbuilder.swap(null, null))");
    expect(await page<boolean>("qbuilder.probe('GATE')")).toBe(true);

    await page("qbuilder.drive(10)");
    const fast = await state();
    expect(fast.why).toBe("");
    expect(fast.swing!.hi).toBeGreaterThan(4.4);
    expect(fast.swing!.lo).toBeLessThan(0.1);
    await page("qbuilder.drive(0)");
    expect((await state()).swing!.hi).toBeLessThan(3); // 0.05 Hz: under half a sweep in the riff's 4.7 s

    await load(chrome.cdp, amp, `${vite.url}/amp.html`, 0);
    await waitFor(amp, "Q Amp", "!!window.qamp", 60_000);
    await amp.eval("qamp.pedal('phase')");
    expect(await afterLook(amp, "qamp", () => page<string>("qbuilder.swap('R1', '2.2')"))).toBe("");
    expect(await amp.eval<string | undefined>("qamp.state().swaps.R1")).toBe("2.2");
    expect(await page<string | undefined>("qbuilder.state().swaps.R1")).toBe("2.2");

    // another tab's swap kept, but not yet heard of here, when Q Amp saves its own store (a footswitch): Q Amp's
    // older copy doesn't undo it (#6459)
    const kept = await afterLook(builder, "qbuilder", () => amp.eval<string>(`(() => {
      const k = ${JSON.stringify(PARTS_KEY)}, p = JSON.parse(localStorage.getItem(k));
      localStorage.setItem(k, JSON.stringify({ ...p, swaps: { ...p.swaps, phase: { R1: "4.7" } } }));
      qamp.pedal("phase");
      return JSON.parse(localStorage.getItem(k)).swaps.phase.R1;
    })()`));
    expect(kept).toBe("4.7");
    expect(await page<string | undefined>("qbuilder.state().swaps.R1")).toBe("4.7");
    expect(await amp.eval<number>("qamp.state().drive")).toBe(0);

    expect(await afterLook(builder, "qbuilder", () => amp.eval<string[]>("qamp.swap('R1', null)"))).toEqual([]);
    // a look can take the clear and a late `storage` event from the save above put R1 back until the next look, so
    // wait for the builder's own state, not just its look (#8016)
    await waitFor(builder, "the builder's R1 swap cleared", "!('R1' in qbuilder.state().swaps)", 60_000);
    expect((await state()).retest).toBeNull();
  } finally { await builder.close(); await amp.close(); }
});

// Build it: the fuzz's board drawn from its kit's Gerbers, top and bottom; Print fills a sheet with the schematic, the
// board and your parts; the Gerbers zip holds the layers. Q Phase, a pedal whose LFO the sim runs off its board, has a
// board too, with the LFO on it.
test.skipIf(!hasChrome)("Build it: the fuzz's board from its Gerbers, the print sheet with your parts, and the phaser's board", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 860 });
  try {
    await load(chrome.cdp, tab, `${vite.url}/builder.html`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    type Board = { kit: string; side: string; made: boolean; size: number[] | null; holes: number };
    const board = async () => { await page("qbuilder.idle()"); return page<Board>("qbuilder.state().board"); };
    await waitFor(tab, "Circuit Lab", "!!window.qbuilder && !!qbuilder.state().probe", 60_000);
    await page("(localStorage.clear(), qbuilder.pick('fuzz'), qbuilder.swap(null, null))");

    const top = await board();
    expect(top).toMatchObject({ kit: "q-fuzz", side: "top", made: true, size: [58, 68] });
    expect(await page<number>("document.querySelectorAll('.qb-mock .pcb-holes circle').length")).toBe(top.holes);
    expect(await page<string | null>("qbuilder.side('bottom')")).toBe("bottom");

    expect(await page<string>("qbuilder.swap('D3', 'germanium')")).toBe("");
    expect(await page<string[]>("qbuilder.printSheet()")).toEqual(["Q Fuzz", "Schematic", "Circuit board", "Parts"]);
    expect(await page<string>("document.querySelector('.qb-print .yours')?.textContent ?? ''")).toContain("1N34A");
    const z = await page<{ name: string; files: string[] }>("qbuilder.gerbers()");
    expect(z.name).toBe("q-fuzz-gerbers.zip");
    expect(z.files).toEqual(expect.arrayContaining(["F_Cu.gbr", "B_Cu.gbr", "Edge_Cuts.gbr", "drill-L1-L2.drl"]));

    await page("qbuilder.pick('phase')");
    expect(await board()).toMatchObject({ kit: "q-phase", made: true, size: [58, 68] });
    expect(await page<string[]>("qbuilder.printSheet()")).toEqual(["Q Phase", "Schematic", "Circuit board", "Parts"]);
  } finally { await tab.close(); }
});

// The modes (Signal, Circuit, Edit, PCB) in a rail on the left: a click shows only that one, across the width beside
// the rail, and the page opens on it again next time. The arrow keys walk the rail. Edit shows the schematic under its card.
test.skipIf(!hasChrome)("the mode rail: PCB alone fills the page, it is kept over a reload, and the arrows move", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 860 });
  try {
    await load(chrome.cdp, tab, `${vite.url}/builder.html`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const shown = () => page<string[]>("[...document.querySelectorAll('.qb-panel')].filter((p) => p.checkVisibility()).map((p) => p.id)");
    await waitFor(tab, "Circuit Lab", "!!window.qbuilder && !!qbuilder.state().probe", 60_000);
    await page("(localStorage.clear(), qbuilder.pick('fuzz'))");

    await page("document.querySelector('.qb-mode[data-mode=pcb]').click()");
    expect(await shown()).toEqual(["qb-panel-pcb"]);
    // The old side column was at most 400 px wide; beside the rail the board has the room.
    expect(await page<number>("document.querySelector('#qb-panel-pcb .qb-card').getBoundingClientRect().width")).toBeGreaterThan(900);

    await load(chrome.cdp, tab, `${vite.url}/builder.html`, 0);
    await waitFor(tab, "Circuit Lab again", "!!window.qbuilder && !!qbuilder.state().probe", 60_000);
    expect(await page<string>("qbuilder.state().mode")).toBe("pcb");
    expect(await shown()).toEqual(["qb-panel-pcb"]);

    await page("(document.querySelector('.qb-mode[data-mode=pcb]').focus(), document.querySelector('.qb-rail').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true })))");
    expect(await shown()).toEqual(["qb-panel-edit"]);
    expect(await page<string>("document.activeElement.dataset.mode")).toBe("edit");
    // Edit floats its card over the schematic, so what is being changed stays in view.
    expect(await page<boolean>("document.querySelector('#qb-panel-edit .board-art svg')?.checkVisibility() ?? false")).toBe(true);
  } finally { await tab.close(); }
});
