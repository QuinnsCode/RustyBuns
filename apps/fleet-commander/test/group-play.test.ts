// The wing is the unit (#6866), through the running page in headless Chrome with a real mouse and keys: pick two
// wings, say how hard, pick a play, pick their ship. Both wings run that play on that ship, as hard as you said, and
// the wings you didn't pick carry on as they were.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

setDefaultTimeout(120_000);

let chrome: Awaited<ReturnType<typeof launchChrome>>;
let vite: Awaited<ReturnType<typeof startVite>>;
beforeAll(async () => {
  [chrome, vite] = await Promise.all([launchChrome(), startVite(join(import.meta.dir, ".."))]);
});
afterAll(() => { chrome?.stop(); vite?.stop(); });

type Wing = { id: number; side: string; state: string; x: number; z: number; push: string; attacks: number; approach: string };
type Ship = { id: number; side: string; kind: string; name: string; x: number; z: number; dead: boolean };
type Battle = { wings: Wing[]; ships: Ship[]; selected: number[]; aim: string | null; huddle: unknown };

test("pick two wings, all in, a pincer, their carrier: both wings run the pincer on it", async () => {
  const tab = await openTab(chrome.cdp, { w: 1100, h: 760 });
  await load(chrome.cdp, tab, vite.url, 0);
  await waitFor(tab, "the game", "!!window.fleetCommander?.state().battle", 60_000);
  const battle = () => tab.eval<Battle>("fleetCommander.state().battle");
  const key = async (k: string, shift = false) => {
    const code = /\d/.test(k) ? `Digit${k}` : `Key${k.toUpperCase()}`;
    await tab.call("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, modifiers: shift ? 8 : 0 });
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, modifiers: shift ? 8 : 0 });
  };
  const click = async (p: { x: number; y: number }) => {
    await tab.call("Input.dispatchMouseEvent", { type: "mousePressed", x: p.x, y: p.y, button: "left", buttons: 1, clickCount: 1 });
    await tab.call("Input.dispatchMouseEvent", { type: "mouseReleased", x: p.x, y: p.y, button: "left", buttons: 0, clickCount: 1 });
  };

  // A quick battle with every play open, the wings out of the hangar, held still.
  await tab.eval("(fleetCommander.unlockAll(true), fleetCommander.quick(1), fleetCommander.pause(true), fleetCommander.launch(), fleetCommander.run(15), 0)");
  // Their first wave off the deck opens the huddle (#7707) on the next drawn frame, and while it is up it takes 1 2 3
  // as its calls: wave it off with Esc first, so the keys below pick wings.
  const up = await tab.eval<boolean>(`new Promise((done) => { const t0 = performance.now(); const look = () => { const open = !document.getElementById("huddle").hidden; if (open || performance.now() - t0 > 3000) done(open); else setTimeout(look, 50); }; look(); })`);
  if (up) {
    await tab.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
    await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
  }
  let b = await battle();
  expect(b.huddle).toBe(null);
  const carrier = b.ships.find((s) => s.side === "rim" && s.kind === "carrier" && !s.dead)!;

  // Two wings: 1, then Shift+2 adds the second.
  await key("1"); await key("2", true);
  b = await battle();
  const picked = b.selected;
  expect(picked.length).toBe(2);
  const others = b.wings.filter((g) => g.side === "navy" && !picked.includes(g.id)).map((g) => [g.id, g.attacks, g.push]);

  // How hard: all in (Shift+D, #6890). Then the play's button, then a click on their carrier.
  await key("D", true);
  const button = await tab.eval<{ x: number; y: number }>(`(() => { const r = document.querySelector('[data-play="pincer"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
  await click(button);
  expect((await battle()).aim).toBe("Pincer");
  await tab.eval(`fleetCommander.camera(${carrier.x}, ${carrier.z}, 2500)`);
  // The camera moves on the next drawn frame, and a slow runner may draw none for a while: wait until the carrier is
  // really in the middle of the stage, not just still (an undrawn camera holds still off the page too).
  const spot = `fleetCommander.screen(${carrier.x}, ${carrier.z})`;
  await waitFor(tab, "the camera on their carrier", `(() => { const p = ${spot}, r = document.getElementById("stage").getBoundingClientRect(); return Math.abs(p.x - (r.left + r.width / 2)) < 30 && Math.abs(p.y - (r.top + r.height / 2)) < 30; })()`, 30_000);
  await click(await tab.eval<{ x: number; y: number }>(spot));
  expect((await battle()).aim).toBe(null);

  // Over the radio, then both picked wings are on the carrier, one arm each side, all in; the rest are as they were.
  b = await tab.eval<Battle>("fleetCommander.run(1.2)");
  const mine = b.wings.filter((g) => picked.includes(g.id));
  expect(mine.map((g) => [g.attacks, g.push])).toEqual([[carrier.id, "allin"], [carrier.id, "allin"]]);
  expect(mine.map((g) => g.approach).sort()).toEqual(["left", "right"]);
  expect(b.wings.filter((g) => g.side === "navy" && !picked.includes(g.id)).map((g) => [g.id, g.attacks, g.push])).toEqual(others);

  expect(tab.noise.filter((n) => !n.startsWith("HTTP "))).toEqual([]);
  await tab.close();
});
