// Every sound source is a thing and an app (#6664, src/studio/sources.ts), in headless Chrome over CDP: walk to the
// keys and press Tab, change the patch in their app, close it, open the master console and find the keys' channel
// there; then every one of the eight in the source list opens its own app.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(240_000); // a jam room in software GL on CI's runners
useBrowser();

test.skipIf(!hasChrome)("the keys' app changes the patch, the console has its channel, and all eight sources open", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
  try {
    await load(chrome.cdp, tab, `${vite.url}jam.html?room=sources&quality=low`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const press = (code: string) => page(`void document.dispatchEvent(new KeyboardEvent("keydown", { code: "${code}" }))`);
    const root = `document.getElementById("jl-host").shadowRoot`;
    const voice = (name: string) => `[...${root}.querySelectorAll('[aria-label="Voice"] button')].find((b) => b.textContent === "${name}")`;
    await until(tab, "!!window.qjam", "the room", 60_000);
    await page("(qjam.start(), qjam.help(false))");

    expect(await page<unknown>(`(() => { const s = qjam.state().spots.find((x) => x.id === "keys"); qjam.walkTo(s.at[0], s.at[1]); return qjam.sit("keys"); })()`)).toEqual({ ok: true });
    await press("Tab");
    await until(tab, `qjam.lane().open && !!${voice("FM")}`, "the keys' app", 30_000);
    expect(await page<string>("qjam.lane().name")).toBe("Keys");
    await page(`${voice("FM")}.click()`);
    await until(tab, `${voice("FM")}.getAttribute("aria-checked") === "true"`, "the new patch", 30_000);
    await press("Tab");
    await until(tab, "!qjam.lane().open", "the app shut", 30_000);

    await page(`qjam.sources("console")`);
    const strips = `[...document.querySelectorAll("#desk-strips .desk-strip")].map((s) => [s.querySelector("h3")?.textContent, s.querySelector(".desk-source")?.textContent])`;
    await until(tab, `qjam.desk().open && ${strips}.some(([name, source]) => name === "Keys" && source?.includes("Synth"))`, "the keys' channel on the console", 30_000);
    await page(`qjam.sources("close")`);

    const ids = await page<string[]>("qjam.sources().list.map((s) => s.id)");
    expect(ids).toEqual(["vocal", "synth", "piano", "guitar", "drums", "aux", "plugins", "console"]);
    for (const id of ids) {
      expect(await page<unknown>(`(() => { const r = qjam.sources("${id}"); return [r.ok, r.open]; })()`)).toEqual([true, id]);
      await page(`qjam.sources("close")`);
    }
  } finally { await tab.close(); }
});
