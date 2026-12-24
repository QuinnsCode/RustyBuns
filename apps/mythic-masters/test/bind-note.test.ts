// A bind through the running app (#5386): in a wild fight the Book's scrap under the bind box says when it can be tried,
// and warns of a knockout before the line; its key opens the Book at its middle over a fight that waits, and tracing the
// beast's signs there, near enough, binds it. Scribbling runs the ink dry and it tears free.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { bindBelow, bindEase } from "../src/journey.ts";
import { pointsOf, type SigilId } from "../src/sigils.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then plays wild fights in headless Chrome

type Prompt = { ease: number | null; ink: number; key: string; note: string; word: string } | null;

test.skipIf(!chromePath())("the Book says when a beast can be bound; tracing its signs binds it, a scribble does not", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    expect(await tab.eval<string>(`mythicMasters.journey.fight("wild")?.kind`)).toBe("wild");
    await waitFor(tab, "the wild fight", "!!mythicMasters.state() && !mythicMasters.state().over", 60_000, "mythicMasters.state()");
    const at = (frac: number) => tab.eval<Prompt>(`mythicMasters.journey.wear(1, 0); mythicMasters.journey.wear(${frac}); mythicMasters.journey.prompt()`);
    const word = () => tab.eval<Prompt>("mythicMasters.journey.prompt()");
    const key = async (code: string, vk: number, key = code) => { for (const type of ["keyDown", "keyUp"]) await tab.call("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: vk }); };

    // too strong: the line, the knockout warning, and its key says why instead of opening
    const full = await at(1);
    expect(full?.ease).toBeNull();
    expect(full?.word).toContain(`${Math.round(bindBelow(false) * 100)}%`);
    expect(full?.word).toContain("knock it out");
    await tab.eval("mythicMasters.journey.bind()");
    expect((await word())?.word).toContain("no sign of mine holds");

    // under the line its key opens the Book on its signs, and the fight stands still behind
    const weak = await at(0.2);
    expect(weak?.ease).toBeCloseTo(bindEase(0.2, false)!, 2);
    const ready = "!!mythicMasters.journey.signs() && document.querySelector('#cast .tome').getAnimations().every((a) => a.playState !== 'running') && !document.querySelector('#cast > .book-cover')";
    await waitFor(tab, "the fight's own hands", "!mythicMasters.director.holding && !document.querySelector('.booktalk:not([hidden])')", 30_000);
    const open = async () => { await key("KeyB", 66, "b"); await waitFor(tab, "the Book at its middle", ready, 30_000); };
    const box = () => tab.eval<{ x: number; y: number; k: number }>("(() => { const r = document.querySelector('#cast .sigil').getBoundingClientRect(); return { x: r.left, y: r.top, k: r.width / 100 }; })()");
    const draw = async (strokes: readonly (readonly (readonly [number, number])[])[]) => {
      const b = await box(), send = (type: string, [x, y]: readonly [number, number]) => tab.call("Input.dispatchMouseEvent", { type, x: b.x + x * b.k, y: b.y + y * b.k, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
      for (const s of strokes) { await send("mousePressed", s[0]!); for (const p of s) await send("mouseMoved", p); await send("mouseReleased", s.at(-1)!); }
    };
    await open();
    const tick = await tab.eval<number>("mythicMasters.state().tick");

    // a scribble across the ring spills the ink: a drop gone, nothing bound, the fight back
    const mine = "mythicMasters.journey.state().party.length + mythicMasters.journey.state().journal.length", had = await tab.eval<number>(mine);
    await draw([Array.from({ length: 14 }, (_, i) => [i % 2 ? 97 : 3, 3 + i * 7] as const)]);
    await waitFor(tab, "it tore free", "document.querySelector('#cast').hidden && mythicMasters.journey.prompt()?.ink === 2", 30_000);
    expect(await tab.eval<number>("mythicMasters.state().tick") - tick).toBeLessThan(120);
    expect((await word())?.word).toContain("tore free");

    // and its signs, drawn with an unsteady hand, bind it
    await at(0.2);
    await open();
    const signs = await tab.eval<SigilId[]>("mythicMasters.journey.signs().signs");
    for (const id of signs) {
      await waitFor(tab, `the ${id} sign`, `document.querySelector('.cast-name').textContent.toLowerCase().includes('${id}') && !document.querySelector('#cast .pad.held')`, 20_000);
      await draw(pointsOf(id).map((s) => s.filter((_, i) => i % 3 === 0 || i === s.length - 1).map(([x, y], i) => [x + 2 * Math.sin(i), y + 2 * Math.cos(i / 2)] as const)));
    }
    await waitFor(tab, "it bound", `(mythicMasters.director.skip(), ${mine} === ${had + 1})`, 40_000);

    // The second stone's keeper is region 3's boss: worn right down, no ink holds it and none is spent trying. Beaten in
    // its own lair first, the same fight binds it.
    const keeper = "mythicMasters.director.cut(); mythicMasters.journey.clearTo(1, 0); mythicMasters.journey.fight('keeper', 1)?.foe.id", owned = "mythicMasters.journey.state().party.concat(mythicMasters.journey.state().journal).some((m) => m.id === 'hidebehind')";
    expect(await tab.eval<string>(keeper)).toBe("hidebehind");
    const early = await at(0.05);
    expect(early).toMatchObject({ ease: null, ink: 3 });
    expect(early?.word).toContain("its own lair");
    await tab.eval("mythicMasters.journey.bind()");
    expect(await tab.eval<boolean>(owned)).toBe(false);
    expect((await word())?.ink).toBe(3);
    await tab.eval("mythicMasters.journey.clearTo(3, 11)");
    expect(await tab.eval<string>(keeper)).toBe("hidebehind");
    await at(0.05);
    await tab.eval("mythicMasters.journey.bind()");
    await waitFor(tab, "it bound too", `(mythicMasters.director.skip(), ${owned})`, 20_000);
  } finally {
    chrome.stop(); vite.stop();
  }
});
