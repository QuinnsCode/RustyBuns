// The opening film's journey through the running game (src/sim/opening.ts): played by name, the owner's words come up on
// the radio over the set, a key skips it, and it leaves you standing in Boot camp with the HUD up and nobody flying you in again.
import { expect, setDefaultTimeout, test } from "bun:test";
import WORDS from "../content/opening.json";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

setDefaultTimeout(120_000); // vite serves the game cold, then the film builds its set in headless Chrome

test.skipIf(!chromePath())("the opening film says its lines, a key skips it, and you are in Boot camp on your feet", async () => {
  const vite = await startVite(new URL("..", import.meta.url).pathname);
  const chrome = await launchChrome();
  try {
    const tab = await openTab(chrome.cdp, { w: 960, h: 600 });
    await load(chrome.cdp, tab, vite.url, 1500);
    expect(await tab.eval<boolean>(`__scenes.list().includes("opening") && __scenes.play("opening")`)).toBe(true);
    await waitFor(tab, "the first line", `!document.querySelector("#opening .said").hidden`, 20_000, "__scenes.state()", 250);
    const said = await tab.eval<{ who: string; text: string; hud: boolean; menu: boolean }>(`({ who: document.querySelector("#opening .said b").textContent,
      text: document.querySelector("#opening .said span").textContent, hud: !document.getElementById("hud").hidden, menu: !document.getElementById("menu").hidden })`);
    expect(`${said.who}: ${said.text}`).toBe(WORDS.blink);
    expect(said).toMatchObject({ hud: false, menu: false });

    await tab.eval(`dispatchEvent(new KeyboardEvent("keydown", { code: "Space" }))`);
    await waitFor(tab, "the film over", "!__scenes.state().beat", 10_000, "__scenes.state()", 250);
    const you = await tab.eval<{ film: boolean; hud: boolean; menu: boolean; grounded: boolean; chute: boolean; off: number }>(`(() => { const g = __recon.current.game, y = g.you(), sp = g.map.spawn;
      return { film: !document.getElementById("opening").hidden, hud: !document.getElementById("hud").hidden, menu: !document.getElementById("menu").hidden, grounded: y.grounded, chute: y.chute, off: Math.hypot(y.x - sp.x, y.z - sp.z) }; })()`);
    expect(you).toMatchObject({ film: false, hud: true, menu: false, grounded: true, chute: false });
    expect(you.off).toBeLessThan(2);
    await tab.close();
  } finally { chrome.stop(); vite.stop(); }
});
