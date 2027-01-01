// The studio screen, curated (#7512, src/studio/curate.ts), in headless Chrome at a phone's, a tablet's and a laptop's
// size: walking, only the logo menu, Plug in, the people and chat buttons and the You chip are there to press; the logo opens one panel
// with the apps as the Green Room's rows and Keep that in it; sat at the keys, the dock rises with the instrument's own button
// and Keep that; stood up, it goes, unless someone else is playing: then it has Record and Keep that (#7516). Nothing runs off the side at any size.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(240_000); // slow: the jam room is a 3D scene, drawn in software on CI's runners, three times
useBrowser();

// a return visit: the key strip and the first-time card have had theirs (help.ts)
const BEEN = `localStorage.setItem("qs-keystrip-seen", "1"); localStorage.setItem("qs-help-seen", "1")`;
/** Every button and link a person can see and press, by its name. */
const PRESSABLE = `[...document.querySelectorAll("button, a")].filter((e) => { const r = e.getBoundingClientRect(), s = getComputedStyle(e);
  return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && Number(s.opacity) > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; })
  .map((e) => e.classList.contains("qs-logo-menu") ? "logo" : e.id === "qs-you" ? "you" : e.id === "social-open" ? "people" : e.id === "chat-open" ? "chat" : e.getAttribute("aria-label") || e.textContent.trim())`;
const WIDE = `Math.max(...[".qs-panel", "#qs-dock", ".qs-shell"].map((q) => document.querySelector(q)).filter((e) => e && e.getClientRects().length).map((e) => Math.round(e.getBoundingClientRect().right))) <= innerWidth`;

for (const [name, w, h] of [["phone", 390, 844], ["tablet", 820, 1180], ["laptop", 1280, 800]] as const) {
  test.skipIf(!hasChrome)(`the studio at a ${name}'s size: walk, the logo menu, sit and the dock, stand and it goes`, async () => {
    const tab = await openTab(chrome.cdp, { w, h });
    const page = <T>(js: string) => tab.eval(js) as Promise<T>;
    await noDraws(tab); // nothing here reads pixels
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: BEEN }); // before the page reads them, no second load
    try {
      await load(chrome.cdp, tab, `${vite.url}jam.html?start=keys`, 0);
      // ?start=keys makes a room of your own and replaces the page with its link (main.ts): press Enter on that page, not the one going away
      await until(tab, `new URLSearchParams(location.search).has("room") && !!window.qjam && !!document.getElementById("play")`, "the room's own page", 60_000);
      await page(`document.getElementById("play").click()`);
      await until(tab, `qjam.state().you.seat === "keys"`, "sat at the keys", 60_000);

      // walking: the logo, Live or Learn (on a phone Learn alone, on or off), Plug in, the people, You, and one prompt
      await page(`qjam.stand()`);
      await until(tab, `qjam.state().you.seat === null && qjam.screen().docked === false`, "on your feet");
      expect((await page<string[]>(PRESSABLE)).sort()).toEqual([...(name === "phone" ? ["Learning mode"] : ["Learning mode", "Live mode"]), "Plug in", "chat", "logo", "people", "you"]);
      expect(await page<boolean>(`document.getElementById("keystrip").hidden`), "the key strip had its visit").toBe(true);
      expect(await page<boolean>(WIDE)).toBe(true);

      // the logo menu: this room's row and Home's plates at once, the room in sight behind; the rest is a tab away; Esc closes it
      await page(`document.querySelector(".qs-logo-menu").click()`);
      await until(tab, `qjam.screen().menu`, "the menu open");
      expect(await page<string[]>(`qjam.screen().apps`)).toEqual(["learn", "planner", "speakers", "playground", "event", "daw", "instruments", "amps", "builder", "eurorack"]);
      // the mixer's own button looks on a timer whether you're in the room yet
      await until(tab, `[...document.querySelectorAll(".qs-pm-here .qs-tile")].filter((e) => e.getClientRects().length).map((e) => e.textContent.trim()).join() === "Add,Decks,Mixer,Invite,Room setup"`, "this room's row", 10_000);
      const press = (sel: string) => page<boolean>(`(() => { const e = document.querySelector(${JSON.stringify(sel)}), r = e.getBoundingClientRect(), on = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e.contains(on); })()`);
      expect(await press('#qs-pm-apps [data-app="amps"]'), "Q Amps is there to press, with nothing else opened").toBe(true);
      expect(await page<boolean>(`(() => { const p = document.querySelector(".qs-panel").getBoundingClientRect(); return innerWidth * innerHeight > p.width * p.height && document.elementFromPoint(innerWidth - 2, innerHeight - 2) !== null && !document.querySelector(".qs-panel").contains(document.elementFromPoint(innerWidth - 2, innerHeight - 2)); })()`), "the room round it").toBe(true);
      // Invite is this room's link and friends, over the room; Room setup is the maker's
      await page(`document.querySelector('[data-tile="invite"]').click()`);
      await until(tab, `qjam.social() === true && !qjam.screen().menu`, "the people panel, with the link to share");
      await page(`qjam.social(false)`);
      await page(`document.querySelector(".qs-logo-menu").click()`);
      await page(`document.querySelector("[aria-controls=qs-pm-app]").click()`);
      expect(await page<string[]>(`qjam.screen().sections`)).toEqual(["In this room", "This jam"]);
      expect(await page<boolean>(`!!document.querySelector(".qs-pm-jam #take-bar .tb-keep") && ["#sources-open", ".rs-pause-btn"].every((q) => !!document.querySelector("#qs-pm-app " + q)?.getClientRects().length)`)).toBe(true);
      expect(await page<boolean>(WIDE)).toBe(true);
      await page(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))`);
      await until(tab, `!qjam.screen().menu`, "the menu shut");

      // sat at the keys: the dock, its label, the instrument's own button and Keep that
      await page(`qjam.sit("keys")`);
      await until(tab, `qjam.screen().docked && !document.getElementById("qs-dock").hidden`, "the dock up", 30_000);
      expect(await page<string>(`qjam.screen().label`)).not.toBe("");
      await until(tab, `!!document.querySelector("#qs-dock #source-near:not([hidden])") && !!document.querySelector("#qs-dock #take-bar .tb-keep")`, "the main button and Keep that in the dock");
      expect(await page<boolean>(WIDE)).toBe(true);

      // the seat is a QDAW track, with QDAW's own Play, M and S on it, and QDAW opens on that track
      const strip = (sel: string) => `document.getElementById("daw-strip").shadowRoot.querySelector(${JSON.stringify(sel)})`;
      const track = await page<number>(`qjam.state().you.plays`);
      await until(tab, `!!${strip(".ds-track .ms")}`, "your track in the dock");
      await page(`${strip(".play")}.click()`);
      await until(tab, `qjam.clock().transport.playing && ${strip(".play")}.classList.contains("on")`, "the groove playing");
      await page(`${strip(".ds-track .ms")}.click()`);
      await until(tab, `qjam.sources().list.find((s) => s.id === "synth").mute || ${strip(".ds-track .ms")}.getAttribute("aria-pressed") === "true"`, "your track muted");
      expect(await page<string>(`document.querySelector("#take-bar .tb-open").getAttribute("href")`)).toEndWith(`&track=${track}`);

      // Stand up: the dock goes, and Keep that is back in the menu
      await page(`document.querySelector(".dock-stand").click()`);
      await until(tab, `!qjam.screen().docked && document.getElementById("qs-dock").hidden && !!document.querySelector(".qs-pm-jam #take-bar")`, "the dock gone");

      // on your feet, someone else on the couch: nothing. At the drums, or with a guitar in: Record and Keep that alone
      const seatOf = (kind: string) => page<string>(`qjam.state().spots.find((s) => s.kind === ${JSON.stringify(kind)}).id`);
      const drums = await seatOf("drums"), couch = await seatOf("couch");
      const sits = (seat: string | null) => page(`void qjam.live(7, { t: "body", at: [1, 0, 1], yaw: 0, seat: ${JSON.stringify(seat)} })`);
      await sits(couch);
      await page(`new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(true))))`);
      expect(await page<boolean>(`qjam.screen().docked`), "someone on the couch").toBe(false);
      await sits(drums);
      await until(tab, `qjam.screen().docked`, "the dock up for the drummer");
      expect(await page<string[]>(`[...document.querySelectorAll("#qs-dock *")].flatMap((e) => [e, ...(e.shadowRoot?.querySelectorAll("button, a") ?? [])]).filter((e) => e.matches("button, a") && e.getClientRects().length).map((e) => e.className)`)).toEqual(["tb-jam", "tb-rec", "tb-keep"]);
      expect(await page<boolean>(WIDE)).toBe(true);
      await page(`document.querySelector("#qs-dock .tb-rec").click()`);
      await until(tab, `document.querySelector("#qs-dock #take-bar")?.dataset.mode === "rec"`, "recording from the dock");
      await page(`document.querySelector("#qs-dock .tb-jam").click()`);
      await sits(null);
      await until(tab, `!qjam.screen().docked && !!document.querySelector(".qs-pm-jam #take-bar")`, "the drummer up, the dock gone");
      await page(`void qjam.live(7, { t: "guitar", track: -1 })`);
      await until(tab, `qjam.screen().docked`, "the dock up for a guitar");
      await page(`void qjam.live(7, { t: "guitar", track: null })`);
      await until(tab, `!qjam.screen().docked`, "the guitar out, the dock gone");

      // Room setup from the row, back in, and Q Amps in one press from the open menu
      await page(`document.querySelector(".qs-logo-menu").click()`);
      await page(`document.querySelector('[data-tile="setup"]').click()`);
      await until(tab, `!!document.getElementById("settings").getClientRects().length`, "this room's setup");
      await page(`document.getElementById("play").click()`);
      await page(`document.querySelector(".qs-logo-menu").click()`);
      const amps = await page<string>(`document.querySelector('#qs-pm-apps [data-app="amps"]').pathname`);
      await page(`(setTimeout(() => document.querySelector('#qs-pm-apps [data-app="amps"]').click()), 1)`);
      await until(tab, `location.pathname === ${JSON.stringify(amps)}`, "Q Amps", 30_000);
    } finally { await tab.close(); }
  });
}
