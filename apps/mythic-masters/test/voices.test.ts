// Who is talking while you walk (src/world/view.ts, src/main.ts), through the running app: come near a den and the Book
// buzzes, harder the closer you are, with what it senses in its pages; read a sign by day and you say so yourself, in a
// bubble over your own head that stays on the screen.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import words from "../content/grounds.json";

setDefaultTimeout(150_000); // slow: vite serves the game cold, then the world loads in headless Chrome

test.skipIf(!chromePath())("the Book senses a den and buzzes; a sign you find is yours to say", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await waitFor(tab, "the walk", "(mythicMasters.director.cut(), document.querySelector('#cine').hidden)", 30_000);
    await tab.eval("(mythicMasters.world.peace(true), mythicMasters.book.close(), mythicMasters.world.ground('ground:1:0', 25), 1)");
    const state = "JSON.stringify([mythicMasters.book.state(), mythicMasters.world.state().land])";
    await waitFor(tab, "the Book's dread at the den", "(mythicMasters.guides?.close?.(), mythicMasters.book.state().buzzing === 'dread')", 40_000, state);
    const who = await tab.eval<string>("mythicMasters.world.state().land.den.creature");
    const lines = (words.creatures as Record<string, { lines: string[]; clue: string }>)[who]!;
    expect(await tab.eval<string[]>("mythicMasters.book.state().told")).toContain(lines.lines[3]!);

    await tab.eval("(() => { const c = mythicMasters.world.state().land.clue; mythicMasters.world.teleport(c.x, c.z); return 1; })()");
    const el = "document.querySelector('#worldHud .toast')";
    await waitFor(tab, "you saying what you found", `!${el}.hidden && ${el}.className === 'toast bubble you'`, 30_000, `${el}.outerHTML + ${state}`);
    expect(await tab.eval<string>(`${el}.textContent`)).toBe(lines.clue);
    const box = await tab.eval<{ l: number; r: number; t: number; b: number }>(`(() => { const r = ${el}.getBoundingClientRect(); return { l: r.left, r: innerWidth - r.right, t: r.top, b: innerHeight - r.bottom }; })()`);
    expect(Math.min(box.l, box.r, box.t, box.b)).toBeGreaterThanOrEqual(0);
  } finally { chrome.stop(); vite.stop(); }
});
