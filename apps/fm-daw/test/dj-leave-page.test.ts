// The way out of the decks in headless Chrome on /decks.html (#7384): Leave the decks asks in the page first, Stay
// keeps them open, Leave closes them; Esc asks the same, and a second Esc leaves. The standalone page opens the decks
// again a moment after they close, so each close is read in the same turn as the press.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, openTab, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // slow: vite serves the decks page cold, then five round trips of leave and stay
useBrowser();

type Look = { open: boolean; asking: boolean; leave: boolean; words: string };

test.skipIf(!hasChrome)("Leave the decks: asks first, Stay stays, Leave leaves, Esc asks the same", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 900 });
  await load(chrome.cdp, tab, `${vite.url}/decks.html`, 0);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  await waitFor(tab, "the page", "!!window.qdecks");
  await page("qdecks.start()"); // the page waits for a press before it mounts the decks
  await waitFor(tab, "the decks", "!!document.getElementById('dj') && !document.getElementById('dj').hidden");
  const look = `({ open: !document.getElementById("dj").hidden, asking: !document.querySelector(".dj-ask").hidden,
    leave: !document.querySelector(".dj-leave").hidden, words: document.querySelector(".dj-ask").textContent })`;
  const click = (sel: string) => `(document.querySelector("${sel}").click(), ${look})`;
  const esc = `(window.dispatchEvent(new KeyboardEvent("keydown", { code: "Escape", key: "Escape" })), ${look})`;

  expect(await page<Look>(look)).toMatchObject({ open: true, asking: false, leave: true });
  // Leave the decks: the question, in the page, saying what happens to the music
  const asked = await page<Look>(click(".dj-leave"));
  expect(asked).toMatchObject({ open: true, asking: true, leave: false });
  expect(asked.words).toContain("Your music keeps playing");
  // Stay: still at the decks, the button back
  expect(await page<Look>(click(".dj-ask-stay"))).toMatchObject({ open: true, asking: false, leave: true });
  // Leave, then Leave: closed
  await page(click(".dj-leave"));
  expect(await page<Look>(click(".dj-ask-leave"))).toMatchObject({ open: false, asking: false });

  // Esc asks the same question; a second Esc leaves
  await waitFor(tab, "the decks open again", "!document.getElementById('dj').hidden");
  expect(await page<Look>(esc)).toMatchObject({ open: true, asking: true });
  expect(await page<Look>(esc)).toMatchObject({ open: false, asking: false });
});
