// The control room's console is the room's mixer (#6878, src/studio/console-desk.ts), in headless Chrome over CDP:
// walk into the live room's control room, sit at the console (the real mixer opens), play the groove, and the strip
// of a channel that's sounding has a moving meter; pull that channel's fader down and its meter falls, while strips
// past the real channels stay dark.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(240_000); // a jam room in software GL on CI's runners
useBrowser("--autoplay-policy=no-user-gesture-required");

interface Strip { id: string; fader: number; meter: number }
interface Console { strips: number; lit: number; channels: Strip[]; booth: { glass: number } | null }

test.skipIf(!hasChrome)("sitting at the console opens the mixer, and a channel's fader takes its meter down", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  try {
    // the meters fall a little each frame (dt capped at 50 ms), so a room drawn in software at seconds a frame
    // took longer than any budget to bring one down: nothing here reads pixels, so the frames skip the drawing
    await noDraws(tab);
    await load(chrome.cdp, tab, `${vite.url}jam.html?room=console-journey&studio=live-room&quality=low`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    await until(tab, "!!window.qjam", "the room", 60_000);
    await page("(qjam.start(), qjam.help(false))");
    await until(tab, "qjam.state().audio", "the speakers", 60_000);
    // through the control room's door at the right end of the window wall, to the engineer's stool
    expect(await page<unknown>("(qjam.walkTo(3.85, 0), qjam.walkTo(3.85, -2.4), qjam.walkTo(0, -3.15), qjam.sit('desk'))")).toEqual({ ok: true });
    await until(tab, "qjam.desk().open", "the mixer open at the console", 30_000);
    const c = await page<Console>("qjam.console()");
    expect(c.booth?.glass).toBe(-1.5);
    expect(c.lit).toBe(c.channels.length);
    expect(c.strips).toBeGreaterThan(c.lit); // the rest are dark

    await page("qjam.groove(true)");
    await until(tab, "qjam.console().channels.some((s) => s.meter > 0.3)", "a strip's meter moving with the groove", 60_000);
    const loud = await page<Strip>("qjam.console().channels.reduce((a, b) => (b.meter > a.meter ? b : a))");
    await page(`qjam.channel(${JSON.stringify(loud.id)}, { fader: 0 })`);
    const strip = `qjam.console().channels.find((x) => x.id === ${JSON.stringify(loud.id)})`;
    await waitFor(tab, "that channel's meter down with its fader", `(() => { const s = ${strip}; return s.fader === 0 && s.meter < 0.05; })()`, 30_000, strip);
    expect(await page<boolean>(`qjam.console().channels.some((s) => s.id !== ${JSON.stringify(loud.id)} && s.meter > 0.1)`)).toBe(true);
  } finally { await tab.close(); }
});
