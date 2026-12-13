// The Eurorack builder (/eurorack.html, WALL.md "Planning a rack") in headless Chrome at a phone's, a tablet's and a
// laptop's size: the voice lesson sets its skiff up, the first cable goes in by clicking two jacks, the rest of the
// voice by the lesson's own checks, Hear plays it on the sound wall's thread (the oscillator following the sequencer),
// and a demo from the demo wall loads. The rack scrolls inside its own box: the page never runs off the side.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, warmPage, vite } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: boots vite and headless Chrome, plays the voice on the wall's audio thread at three sizes
useBrowser("--autoplay-policy=no-user-gesture-required");
warmPage("eurorack.html", "!!window.qrack");

type Lesson = { steps: { done: boolean }[]; next: number; done: boolean } | null;

for (const [name, w, h] of [["phone", 390, 844], ["tablet", 820, 1180], ["laptop", 1280, 800]] as const) {
  test.skipIf(!hasChrome)(`at a ${name}'s size: the voice lesson, a cable by clicking, Hear, a demo`, async () => {
    const tab = await openTab(chrome.cdp, { w, h });
    const page = <T>(js: string) => tab.eval(js) as Promise<T>;
    const press = async (x: number, y: number) => { for (const type of ["mousePressed", "mouseReleased"]) await tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 }); };
    await load(chrome.cdp, tab, `${vite.url}eurorack.html?lesson=rack-voice`, 0);
    await until(tab, `!!window.qrack && qrack.state().lesson?.id === "rack-voice"`, "the voice lesson on");
    expect(await page<string>(`qrack.state().rack.case`)).toBe("skiff-84");
    expect(await page<boolean>(`document.documentElement.scrollWidth <= innerWidth`), "nothing runs off the side").toBe(true);

    // Q Steps' CV, then Q Saw's V/Oct, pressed where they are drawn
    for (const [id, jack] of [["seq", "cv"], ["vco", "voct"]]) {
      await page(`document.querySelector('[data-jack="${id}:${jack}"]').scrollIntoView({ block: "center", inline: "center" })`);
      const at = await page<[number, number] | null>(`qrack.where("${id}", "${jack}")`);
      if (!at) throw new Error(`no ${id} ${jack} on the page`);
      await press(at[0], at[1]);
    }
    expect(await page<unknown>(`qrack.state().rack.cables`)).toEqual([{ from: ["seq", "cv"], to: ["vco", "voct"] }]);
    expect((await page<Lesson>(`qrack.state().lesson`))?.steps[0].done).toBe(true);

    for (const c of [["vco", "saw", "vcf", "in"], ["vcf", "lp", "vca", "in"], ["seq", "gate", "env", "gate"], ["env", "out", "vca", "cv"], ["vca", "out", "out", "in-l"]]) {
      expect(await page<string | null>(`qrack.cable(${c.map((x) => JSON.stringify(x)).join(", ")})`)).toBeNull();
    }
    expect(await page<boolean>(`qrack.state().check.playing`)).toBe(true);
    await page(`document.getElementById("rk-hear").click()`);
    await until(tab, `qrack.state().hearing && qrack.state().lesson?.done === true`, "the lesson done on Hear");
    // the wall's thread plays it: the oscillator sits on the sequencer's volts, an octave a volt
    await until(tab, `(async () => { const w = await qrack.wall(); const vco = w?.modules?.find((m) => m.id === "vco"); return !!vco && vco.read.hz > 20; })()`, "the oscillator running on the thread", 30_000);

    // the demo wall: a click loads a patched case
    await page(`document.querySelector('[data-demo="acid-line"]').click()`);
    await until(tab, `qrack.state().rack.modules.some((m) => m.kind === "ladder") && qrack.state().check.problems.length === 0`, "the acid line in");
  });
}
