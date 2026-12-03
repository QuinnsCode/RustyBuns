// The lesson guide (src/studio/lesson-guide.ts, src/room/guide-cam.ts) in the gear room, in headless Chrome over CDP:
// lesson one's first step flies the view to the guitar, and with a cable from the pedal's Out in your hand the plug
// step flies it to an amp's In, with the dotted path from the pedal. Reduced motion is on, so the view cuts straight
// there and looks dead at the jack.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(240_000); // the gear room is a 3D scene, drawn in software on CI's runners
useBrowser();

type Mark = { id: string; part?: string; from?: { id: string; part?: string } };
type Guide = { mark: Mark | null; gear: string | null; flying: boolean; off: number | null };

test.skipIf(!hasChrome)("the lesson guide flies the gear room's view to the guitar, then to the amp's In", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 800 });
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  try {
    await tab.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await load(chrome.cdp, tab, `${vite.url}studio.html?lesson=guitar`, 0);
    await tab.eval(`localStorage.setItem("qollab-studio:quality", "low")`);
    await waitFor(tab, "the gear room in lesson one", `!!window.qstudio && !!qstudio.guide().mark`, 60_000, undefined, 100);

    const first = await page<Guide>("qstudio.guide(true)");
    expect(first.mark).toMatchObject({ id: "guitar", part: "out", from: { id: "drive", part: "in" } });
    expect(first.gear).toBe("guitar");
    expect(first.flying).toBe(true);
    expect(first.off).toBeLessThan(2);

    // step one done, the cable out of the pedal in your hand: the plug step points at an amp's In
    await page(`qstudio.lead("guitar", "out") && qstudio.plug("drive", "in") && qstudio.lead("drive", "out")`);
    await waitFor(tab, "the plug step's target", `qstudio.guide().mark?.part === "in"`, 30_000, undefined, 100);
    const plug = await page<Guide>("qstudio.guide(true)");
    expect(plug.mark).toMatchObject({ part: "in", from: { id: "drive", part: "out" } });
    expect(plug.gear).toStartWith("amp-");
    expect(plug.flying).toBe(true);
    expect(plug.off).toBeLessThan(2);
  } finally { await tab.close(); }
});
