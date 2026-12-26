// Build's quick start (#8183) through the running app, in headless Chrome at phone and laptop size: from the front door,
// three presses stand you in the room you picked; then the same room with its bass out and decks in, saved, found again
// after a reload among Yours, and walked into with exactly that gear. Last, on the real worker and room (in-process, as in
// event-world.test.ts), a friend with nothing but the link stands in the same changed room.
import { expect, setDefaultTimeout, test } from "bun:test";
import { durableObject, serve } from "@rustybuns/shell-bun";
import { load, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite } from "./browser-kit.ts";
import World from "../packages/desktop/world.ts";
import { DOOR } from "../src/paths.ts";
import { decodeOp } from "../src/project.ts";
import { problems } from "../src/studio/builder.ts";
import { ROOM_LIST } from "../src/studio/rooms/index.ts";
import { GEAR, gearIn, outfit } from "../src/studio/setup.ts";
import worker from "../src/worker.ts";

setDefaultTimeout(120_000); // slow: two walks into the jam room (three.js, in software GL on CI's runners)
useBrowser();

test("every ready-made room takes each piece of gear, stands sound with all that fit, and says what didn't", () => {
  for (const room of ROOM_LIST) {
    for (const g of GEAR) expect([room.id, g, outfit(room, [g]).no]).toEqual([room.id, g, []]);
    const all = outfit(room, GEAR);
    expect([room.id, problems(all.def)]).toEqual([room.id, []]);
    expect([...gearIn(all.def), ...all.no].sort()).toEqual([...GEAR].sort());
    // what the sesh hands to whoever joins is the same room to the letter, or their page would reload for ever
    const heard = decodeOp({ t: "studio", id: "yours", built: all.def }), again = decodeOp(JSON.parse(JSON.stringify(heard)));
    expect(heard).toMatchObject({ t: "studio", id: "yours", built: { spots: all.def.spots } });
    expect(JSON.stringify(again)).toBe(JSON.stringify(heard));
    // as it comes is the room itself, and nothing you didn't touch moves
    expect(outfit(room, gearIn(room)).def).toBe(room);
    for (const s of room.spots) expect(all.def.spots).toContainEqual(s);
  }
});

interface Pick { picked: string; gear: string[]; ready: string[]; mine: string[]; loaded: boolean; said: string }
for (const size of [{ name: "phone", w: 390, h: 844, mobile: true }, { name: "laptop", w: 1440, h: 900, mobile: false }]) {
  test.skipIf(!hasChrome)(`${size.name}: three presses from the front door stand you in the barn; a saved setup walks you in with your gear`, async () => {
    const tab = await openTab(chrome.cdp, { w: size.w, h: size.h }, size.mobile);
    const press = (sel: string) => tab.eval(`(document.querySelector(${JSON.stringify(sel)}).click(), 1)`);
    const pick = () => tab.eval<Pick>("qbuild()");
    const door = async () => {
      await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}?map=1`, 0);
      await pageUntil(tab, "!!window.qdoor", "the front door", 60_000);
      await press('.lane a[data-rooms]');
      await pageUntil(tab, "!!document.querySelector('dialog.qbuild-over[open]') && qbuild().loaded", "the picker", 60_000);
    };
    /** In the room, on your feet: no card to press, the floor under you. */
    const standing = async () => {
      await pageUntil(tab, `location.pathname === "/jam.html" && !!window.qjam && qjam.state().phase === "play"`, "standing in the room", 60_000);
      return tab.eval<{ seat: string | null; search: string; spots: string[] }>("({ seat: qjam.state().you.seat, search: location.search, spots: qjam.state().spots.map((s) => s.id) })");
    };
    try {
      await noDraws(tab);
      await load(chrome.cdp, tab, `${vite.url}${DOOR.slice(1)}`, 0);
      await tab.eval(`localStorage.setItem("qollab-studio.eqosys", "http://127.0.0.1:9"); localStorage.setItem("qollab-studio:quality", "low"); 1`);
      // 1 Pick your room, 2 the barn, 3 Go
      await door();
      expect(await tab.eval<boolean>("document.documentElement.scrollWidth <= innerWidth")).toBe(true);
      expect((await pick()).ready.length).toBe(ROOM_LIST.length);
      await press('.qbuild .room[data-key="barn"]');
      await press(".qbuild .go");
      let at = await standing();
      expect([at.seat, new URLSearchParams(at.search).get("studio"), new URLSearchParams(at.search).has("in")]).toEqual([null, "barn", false]);

      // the barn again, its bass out and decks in, kept under a name
      await door();
      await press('.qbuild .room[data-key="barn"]');
      await press('.qbuild [data-gear="bass"]');
      await press('.qbuild [data-gear="dj"]');
      expect((await pick()).gear).toEqual(["drums", "keys", "booth", "dj"]);
      await press(".qbuild .save");
      await tab.eval(`(() => { document.querySelector(".qbuild .naming input").value = "Barn party"; document.querySelector(".qbuild .naming").requestSubmit(); return 1; })()`);
      await pageUntil(tab, `qbuild().mine.includes("Barn party")`, "the setup is kept");
      // a fresh visit finds it beside the ready-made ones
      await door();
      expect((await pick()).mine).toEqual(["Barn party"]);
      await press(".qbuild .yours .room");
      expect((await pick()).gear).toEqual(["drums", "keys", "booth", "dj"]);
      await press(".qbuild .go");
      at = await standing();
      expect(new URLSearchParams(at.search).get("name")).toBe("Barn party");
      expect(at.spots.sort()).toEqual(["desk", "dj", "drums", "keys", "vocal"]);
      // and a reload of that room is still your room
      await load(chrome.cdp, tab, await tab.eval<string>("location.href"), 0);
      await pageUntil(tab, "!!window.qjam && qjam.state().spots.length > 0", "the room again", 60_000);
      expect((await tab.eval<string[]>("qjam.state().spots.map((s) => s.id)")).sort()).toEqual(["desk", "dj", "drums", "keys", "vocal"]);
    } finally {
      if (tab.noise.length) console.log(`build-start noise:\n  ${tab.noise.slice(0, 20).join("\n  ")}`);
      await tab.close();
    }
  });
}

test.skipIf(!hasChrome)("a friend who opens the link stands in the room as you set it, and so do you after a reload", async () => {
  const nothing = { idFromName: (n: string) => n, get: () => ({ fetch: async () => new Response("", { status: 404 }) }) };
  const shell = serve<Parameters<typeof worker.fetch>[1]>({ headers: {} });
  const ASSETS = { fetch: (r: Request) => { const u = new URL(r.url); return fetch(`${vite.url.replace(/\/$/, "")}${u.pathname}${u.search}`, { headers: { accept: r.headers.get("accept") ?? "*/*" } }); } };
  shell.mount(worker, { ASSETS, WORLD: durableObject(World, { ROOM_SEATS: "16" }), LOBBY: nothing, PROFILE: nothing, LISTEN: nothing });
  const you = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true), friend = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
  const spots = (tab: typeof you) => tab.eval<string[]>("qjam.state().spots.map((s) => s.id).sort()");
  try {
    for (const tab of [you, friend]) await noDraws(tab);
    await load(chrome.cdp, you, `${shell.url}${DOOR}?map=1`, 0);
    await you.eval(`localStorage.setItem("qollab-studio:quality", "low"); 1`);
    await pageUntil(you, "!!window.qdoor", "the front door", 60_000);
    await you.eval(`(document.querySelector('.lane a[data-rooms]').click(), 1)`);
    await pageUntil(you, "!!window.qbuild", "the picker", 60_000);
    await you.eval(`(() => { for (const s of ['.room[data-key="barn"]', '[data-gear="bass"]', '[data-gear="guitar"]', '.go']) document.querySelector(".qbuild " + s).click(); return 1; })()`);
    await pageUntil(you, `window.qjam?.state().net === "online" && qjam.state().studio.sesh === "yours"`, "the sesh has your room", 90_000);
    const want = ["desk", "drums", "guitar", "keys", "vocal"];
    expect(await spots(you)).toEqual(want);
    const link = await you.eval<string>("location.href");
    expect(link).not.toContain("in=1");
    await load(chrome.cdp, friend, link, 0);
    await pageUntil(friend, `window.qjam?.state().net === "online" && qjam.state().spots.some((s) => s.id === "guitar")`, "the friend in the same room", 90_000);
    expect(await spots(friend)).toEqual(want);
    await load(chrome.cdp, you, link, 0);
    await pageUntil(you, `window.qjam?.state().net === "online"`, "you, back in the room", 90_000);
    expect(await spots(you)).toEqual(want);
  } finally {
    for (const tab of [you, friend]) { if (tab.noise.length) console.log(`noise:\n  ${tab.noise.slice(0, 10).join("\n  ")}`); await tab.close(); }
    await shell.stop();
  }
});
