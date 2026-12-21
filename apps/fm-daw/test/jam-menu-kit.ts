// The jam room's way in (#6420), in headless Chrome over CDP (scripts/chrome.ts): the room's card stands top left, its
// name, then tabs (Room, People, the owner's Setup), then Enter, Look around and Leave, which stay put on every tab. A
// pad's bumpers, a mouse drag and a wheel turn the tabs. Look around puts the card away for a lap of the room, and any
// key brings it back. A room made with no event is the desert gathering; alone in it with no live line you are its owner,
// so Setup shows it, and an edit there goes on the sesh. Your own settings are the You menu's, beside the room pill: a font picked in its Look is kept with them. (The password's door
// is world.test.ts's: the World holds it.) (A guest's view, no Setup tab, rests on the World refusing their edits:
// door.test.ts.) The way to the other rooms is one pill that drops them down, and closes once you play.
// One screen size a file (jam-menu-*.test.ts), so CI's lanes can run them side by side (#5922).
import { expect, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, useBrowser, vite } from "./browser-kit.ts";
import { PLACES } from "../src/way.ts";

/** The way in's journey on a `w` x `h` screen, as this file's one test. */
export function menuOn(screen: string, w: number, h: number) {
  useBrowser();
  test.skipIf(!hasChrome)(`the jam room's way in on ${screen}: the room's card, its tabs, then Setup`, async () => {
    const tab = await openTab(chrome.cdp, { w, h });
    try { await wayIn(tab, w, h); } finally { await tab.close(); }
  });
}

type Box = { x: number; y: number; w: number; h: number };
async function wayIn(tab: Awaited<ReturnType<typeof openTab>>, w: number, h: number) {
  await load(chrome.cdp, tab, `${vite.url}jam.html?room=way-in&studio=desert-gathering&quality=low`, 0);
  const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
  await until(tab, `!!window.qjam && !document.getElementById("door-room").hidden`, "the room's entry panel", 60_000);
  // the wait (door-wait.ts) is over once the panel lands: live, not inert
  expect(await page<boolean>(`document.getElementById("menu").hasAttribute("data-wait") || document.getElementById("menu").inert`)).toBe(false);
  const box = (id: string) => page<Box>(`(() => { const r = document.getElementById(${JSON.stringify(id)}).getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);

  // the Room tab: what you can press is its own, the tabs and the three under them
  const live = () => page<string[]>(`[...document.querySelectorAll("#menu button, #menu a")].filter((e) => e.getClientRects().length && !e.closest("[inert]")).map((e) => e.id)`);
  const FOOT = ["play", "sweep", "lobby"], TABS = ["tab-room", "tab-people", "tab-setup"];
  expect(await live()).toEqual([...TABS, "show-open", ...FOOT]);
  expect(await page<string>(`document.getElementById("room-title").textContent`)).toBe("way-in");
  expect(await page<number>(`document.querySelectorAll("#menu input, #menu select").length - document.querySelectorAll("#menu [hidden] input, #menu [hidden] select, #menu input[hidden]").length`)).toBe(0);
  expect(await page<string>(`document.getElementById("here-line").textContent`)).toContain("1 here");
  const panel = await box("menu");
  expect(panel.x).toBeGreaterThanOrEqual(0);
  expect(panel.x + panel.w).toBeLessThanOrEqual(w);
  expect(panel.y + panel.h).toBeLessThanOrEqual(h);
  // top left, with the room showing beside it (under it on a phone held upright)
  expect(panel.x).toBeLessThan(20);
  expect(panel.y).toBeLessThan(100);
  expect(w > 600 ? panel.w / w : panel.h / h).toBeLessThan(0.76);
  expect(await page<number>("document.documentElement.scrollWidth")).toBe(w);

  // the pane showing lies inside the card, and Enter, Look around and Leave are there and on screen on every tab
  const at = () => page<string>(`document.querySelector("#entry-tabs [aria-selected=true]").id`);
  const settled = async (id: string) => {
    await until(tab, `(() => { const a = document.getElementById(document.getElementById("${id}").getAttribute("aria-controls")).getBoundingClientRect(), m = document.getElementById("menu").getBoundingClientRect(); return document.getElementById("${id}").ariaSelected === "true" && a.left >= m.left - 1 && a.right <= m.right + 1; })()`, `${id}'s pane in the card`, 10_000);
    for (const b of FOOT) { const r = await box(b); expect(r.h).toBeGreaterThanOrEqual(44); expect(r.y + r.h).toBeLessThanOrEqual(h); }
  };
  await settled("tab-room");
  // a pad's bumpers: right to People, right to Setup, no further, left again
  const bump = async (i: number) => {
    await page(`(async () => {
      const wait = () => new Promise((r) => setTimeout(r, 250));
      const pad = (on) => ({ id: "test pad", index: 0, connected: true, mapping: "standard", timestamp: performance.now(), axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, b) => ({ pressed: on && b === ${i}, touched: false, value: on && b === ${i} ? 1 : 0 })) });
      navigator.getGamepads = () => [pad(true)]; await wait();
      navigator.getGamepads = () => [pad(false)]; await wait();
    })()`);
    return at();
  };
  expect([await bump(5), await bump(5), await bump(5), await bump(4)]).toEqual(["tab-people", "tab-setup", "tab-setup", "tab-people"]);
  await page(`(navigator.getGamepads = () => [], 1)`);
  await settled("tab-people");
  expect((await live()).filter((id) => id !== "share" && id !== "friends-sign-in")).toEqual([...TABS, "invite", ...FOOT]);
  expect(await page<string[]>(`[...document.querySelectorAll("#here-names li")].map((l) => l.textContent)`)).toHaveLength(1);
  // a mouse drag to the right, begun on a button, turns back to Room and presses nothing
  const from = await box("invite"), y = from.y + from.h / 2, x = from.x + 10;
  const mouse = (type: string, mx: number, buttons: number) => tab.call("Input.dispatchMouseEvent", { type, x: mx, y, button: "left", buttons, clickCount: 1 });
  await mouse("mousePressed", x, 1);
  for (const dx of [20, 60, 110]) await mouse("mouseMoved", x + dx, 1);
  await mouse("mouseReleased", x + 110, 0);
  expect(await at()).toBe("tab-room");
  await settled("tab-room");
  // a wheel over the tabs turns one
  const row = await box("entry-tabs");
  await tab.call("Input.dispatchMouseEvent", { type: "mouseWheel", x: row.x + 30, y: row.y + 20, deltaX: 0, deltaY: 120 });
  await until(tab, `document.getElementById("tab-people").ariaSelected === "true"`, "the wheel turning to People", 10_000);

  // Look around: the card gives the room the screen; a key brings it back, and doesn't walk you in
  await page(`(document.getElementById("sweep").click(), 1)`);
  expect(await page<number>(`document.getElementById("menu").getClientRects().length`)).toBe(0);
  expect((await box("sweep-back")).h).toBeGreaterThanOrEqual(44);
  await tab.call("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  expect(await page<[number, boolean, string]>(`[document.getElementById("menu").getClientRects().length, document.getElementById("sweep-back").hidden, qjam.state().phase]`)).toEqual([1, true, "menu"]);

  // Setup, the owner's: Desert Gathering picked
  await page(`(document.getElementById("tab-setup").click(), 1)`);
  await settled("tab-setup");
  const opened = await page<{ owner: boolean; setup: { studio: string; tops: string } }>(`qjam.settings()`);
  expect(opened).toMatchObject({ owner: true, setup: { studio: "desert-gathering" } });
  expect(await page<string[]>(`[...document.querySelectorAll("#set-studios [aria-pressed=true] b")].map((b) => b.textContent)`)).toEqual(["Desert Gathering"]);
  // the tops go on their own stands: on the sesh, for everyone. Read in the press's own call: 300 ms later the room
  // reloads onto ?tops=stands to move the rig (main.ts rigOver), which a slow page used to finish this journey before
  expect(await page<{ tops: string | undefined; pressed: string[] }>(`(() => {
    [...document.querySelectorAll("#set-tops button")].find((b) => b.textContent === "Their own stands").click();
    return { tops: qjam.settings().setup.tops, pressed: [...document.querySelectorAll("#set-tops [aria-pressed=true]")].map((b) => b.textContent) };
  })()`)).toEqual({ tops: "stands", pressed: ["Their own stands"] });
  await until(tab, `new URLSearchParams(location.search).get("tops") === "stands" && !!window.qjam && !document.getElementById("door-room").hidden`, "the room on its tops' stands", 60_000);
  await page(`(document.getElementById("tab-setup").click(), 1)`);
  // the reloaded room's Settings says what stands there (#8080)
  expect(await page<{ tops: string; pressed: string[] }>(`({ tops: qjam.settings().setup.tops, pressed: [...document.querySelectorAll("#set-tops [aria-pressed=true]")].map((b) => b.textContent) })`)).toEqual({ tops: "stands", pressed: ["Their own stands"] });
  // who can come in: anyone with the link, until the owner sets a password
  expect(await page<string | null>(`document.getElementById("set-open").getAttribute("aria-pressed")`)).toBe("true");

  // You, beside the room pill: five sections, each by its own name, and the panel inside the screen
  // the You chip mounts on its own after the entry panel: a page that loads fast gets here before it does
  await until(tab, `!!document.getElementById("qs-you")`, "the You chip", 30_000);
  await page(`(document.getElementById("qs-you").click(), 1)`);
  expect(await page<string[]>(`[...document.querySelectorAll("#qs-you-panel .tab")].map((t) => t.title)`)).toEqual(["Sound", "Controls", "Look", "Character", "Interests", "Plug in"]);
  const you = await box("qs-you-panel");
  expect(you.x).toBeGreaterThanOrEqual(0);
  expect(you.x + you.w).toBeLessThanOrEqual(w);
  // Look: the 20 fonts, each in its own face; a pick changes this page's headings and is kept with your settings
  await page(`(document.getElementById("qs-you-look").click(), 1)`);
  const fonts = await page<{ name: string; font: string }[]>(`[...document.querySelectorAll("#qs-you-panel .fonts button")].map((b) => ({ name: b.textContent, font: b.style.fontFamily }))`);
  expect(fonts).toHaveLength(21); // Qollab's own face, then the board's 20
  expect(fonts[0]?.name).toBe("Russo One");
  for (const f of fonts) expect(f.font).toContain(f.name);
  await page(`([...document.querySelectorAll("#qs-you-panel .fonts button")].find((b) => b.textContent === "Oswald").click(), 1)`);
  expect(await page<string>(`getComputedStyle(document.getElementById("room-title")).fontFamily`)).toContain("Oswald");
  expect(await page<string>(`qjam.you().font`)).toBe("Oswald");
  await page(`qjam.you("close")`);

  // the way to the other rooms is one pill naming this one; pressing it drops a door to each of the others (Paths
  // first, #5880), and playing closes it again
  const doors = () => page<string[]>(`[...document.querySelectorAll("#qs-way a")].filter((e) => e.getClientRects().length).map((a) => a.dataset.to)`);
  expect(await doors()).toEqual([]);
  // the studio keeps the pill in its logo menu (shell.ts, #7512): open that first
  await page(`(document.querySelector(".qs-logo-menu[aria-expanded=false]")?.click(), 1)`);
  await page(`(document.querySelector("#qs-way [aria-current]").click(), 1)`);
  const open = await doors();
  expect(open.length).toBe(Object.keys(PLACES).length - 1);
  expect(open[0]).toBe("paths");
  await page(`window.qjam.start()`);
  expect(await doors()).toEqual([]);
}
