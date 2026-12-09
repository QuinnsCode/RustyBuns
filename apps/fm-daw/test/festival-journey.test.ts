// A festival's stage crew and crowd (src/studio/festival-crew.ts, #7573) in headless Chrome, by real presses on
// /rooms.html?festival at phone and laptop size: another crew already plays 14:30 to 15:30 on the grounds; ours names a
// stage, adds a set (14:00) and drags one (15:00 to 16:00, snapped from a sloppy 15:05), then the timetable shows both
// stages, and starring our 14:00 set and the other crew's puts a clash mark on each, while our 15:00 set stays clear.
// The host (#7577, /rooms.html?festival=host) names it, opens it at 16:00 instead of 14:00, keeps approve, then approves
// one crew's ask and turns one away; the timetable shows the approved stage from 16:00. A host on Invite (#7611) makes a
// crew's link: a crew without it, or with a broken one, is turned away with the model's reason; the link lets it in.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, until as pageUntil } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, openTab, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(180_000); // slow: vite serves the builder cold, in software GL on CI's runners
useBrowser();

const OTHER = {
  id: "fest", name: "Night Field", host: "host1", grounds: "yours", days: [{ open: 840, close: 1560 }], noiseDb: 100, adds: "open", invited: [],
  stages: [{ index: 0, name: "Pine Stage", crew: "crew2", on: true, slots: [{ start: 870, end: 930, act: "Ada", from: "stage" }] }],
};
// each pass loads the page once; the sizes share Chrome's storage, so the seed puts the festival back and clears stars
const SEED = `localStorage.setItem("qollab-studio:festival", ${JSON.stringify(JSON.stringify(OTHER))}); localStorage.removeItem("qollab-studio:festival-stars");`;

/** Waits on the page, the mouse, and a press where the control is, so one that is covered or off the screen fails. */
function presses(tab: Awaited<ReturnType<typeof openTab>>) {
  const until = (ready: string) => pageUntil(tab, ready, ready, 30_000, 50);
  const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
  const press = async (sel: string) => {
    await until(`!!document.querySelector(${JSON.stringify(sel)})?.getClientRects().length`);
    const [x, y] = await tab.eval<[number, number]>(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: "nearest", inline: "nearest" }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
    await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y);
  };
  return { until, mouse, press };
}

type Row ={ stage: string; index: number; start: number; end: number; starred: boolean; clash: boolean };
type State = { view: string; step: number; why: string; open: boolean; mine: { index: number; name: string; on: boolean; slots: { start: number; end: number }[] } | null; timetable: Row[] };

for (const size of [{ name: "phone", w: 390, h: 844, mobile: true }, { name: "laptop", w: 1280, h: 800, mobile: false }]) {
  test.skipIf(!hasChrome)(`${size.name}: a crew sets two sets and the crowd's timetable shows them, with a clash mark on two starred`, async () => {
    const tab = await openTab(chrome.cdp, { w: size.w, h: size.h }, size.mobile);
    const state = () => tab.eval<State>("qfest.state()");
    const { until, mouse, press } = presses(tab);
    await noDraws(tab);
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: SEED });
    await load(chrome.cdp, tab, `${vite.url}rooms.html?festival`, 0);
    await until("!!window.qfest && qfest.state().open");

    // 1 Your stage: a name, and it takes the next free place
    await press("#qfest input");
    await tab.call("Input.insertText", { text: "Clay Tent" });
    await press("#qfest .next");
    expect((await state()).mine).toMatchObject({ index: 1, name: "Clay Tent", on: true });

    // 2 Set times: Add a set (14:00, an hour), then a drag from 15:05 to 16:00 on the host's 14:00 to 02:00
    await press("#qfest .add");
    const [left, width, y] = await tab.eval<[number, number, number]>(`(() => { const r = document.querySelector("#qfest .track").getBoundingClientRect(); return [r.left, r.width, r.top + r.height / 2]; })()`);
    const x = (m: number) => left + ((m - 840) / 720) * width;
    await mouse("mousePressed", x(905), y);
    await mouse("mouseMoved", x(935), y);
    await mouse("mouseMoved", x(960), y);
    await mouse("mouseReleased", x(960), y);
    expect((await state()).mine?.slots.map((s) => [s.start, s.end])).toEqual([[840, 900], [900, 960]]);

    // 3 Invite acts: a link a set, then Done opens the timetable
    await press("#qfest .next");
    expect(await tab.eval<number>(`document.querySelectorAll("#qfest .list li").length`)).toBe(2);
    await press("#qfest .done");
    expect((await state()).view).toBe("crowd");
    expect(await tab.eval<string[]>(`[...document.querySelectorAll("#qfest .tt .head[data-stage]")].map((e) => e.textContent)`)).toEqual(["Pine Stage", "Clay Tent"]);

    // the crowd stars the other crew's 14:30 and our 14:00: both clash, our 15:00 doesn't
    await press('#qfest .set[data-set="0-870"]');
    await press('#qfest .set[data-set="1-840"]');
    const sets = (await state()).timetable.map((s) => [s.index, s.start, s.starred, s.clash]);
    expect(sets).toEqual([[0, 870, true, true], [1, 840, true, true], [1, 900, false, false]]);
    expect(await tab.eval<string[]>(`[...document.querySelectorAll("#qfest .set.clash")].map((e) => e.dataset.set + (e.querySelector(".mark") ? " marked" : ""))`)).toEqual(["0-870 marked", "1-840 marked"]);
    // nothing spills sideways off the page at this size
    expect(await tab.eval<boolean>("document.documentElement.scrollWidth <= innerWidth")).toBe(true);
  });

  test.skipIf(!hasChrome)(`${size.name}: a host names the festival, opens it at 16:00, approves one crew's ask and turns one away`, async () => {
    const tab = await openTab(chrome.cdp, { w: size.w, h: size.h }, size.mobile);
    const { until, press } = presses(tab);
    type Host = { view: string; step: number; festival: { name: string; days: { open: number; close: number }[]; adds: string; stages: { index: number; name: string; on: boolean }[] } };
    const state = () => tab.eval<Host>("qfest.state()");
    await noDraws(tab);
    // no festival kept: this browser's festival is a fresh one, and this browser hosts it
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `localStorage.removeItem("qollab-studio:festival");` });
    await load(chrome.cdp, tab, `${vite.url}rooms.html?festival=host`, 0);
    await until("!!window.qfest && qfest.state().open");

    // 1 The grounds: a name over the one it starts with
    await press("#qfest input");
    await tab.eval(`document.querySelector("#qfest input").select()`);
    await tab.call("Input.insertText", { text: "Night Field" });
    await press("#qfest .next");
    // 2 Days and hours: opens two hours later, 16:00 to 02:00
    await press('#qfest [data-hour="0-open+"]');
    await press('#qfest [data-hour="0-open+"]');
    expect((await state()).festival).toMatchObject({ name: "Night Field", days: [{ open: 960, close: 1560 }] });
    await press("#qfest .next");
    // 3 The noise limit as it stands, 4 crews ask and the host approves
    await press("#qfest .next");
    await press('#qfest .opt[data-adds="approve"]');
    await press("#qfest .next");
    expect((await state()).step).toBe(5);

    // two crews' asks come in (on another device in life; here, into this browser's festival)
    await tab.eval(`qfest.load({ ...qfest.state().festival, stages: [{ index: 0, name: "Pine Stage", crew: "crew2", on: false, slots: [] }, { index: 1, name: "Moss Stage", crew: "crew3", on: false, slots: [] }] })`);
    expect(await tab.eval<number>(`document.querySelectorAll("#qfest .asks li").length`)).toBe(2);
    await press('#qfest .asks li[data-stage="0"] .approve');
    await press('#qfest .asks li[data-stage="1"] .refuse');
    expect((await state()).festival.stages).toMatchObject([{ index: 0, name: "Pine Stage", on: true }]);

    // the timetable shows the approved stage from the host's 16:00
    await press("#qfest .done");
    expect((await state()).view).toBe("crowd");
    expect(await tab.eval<string[]>(`[...document.querySelectorAll("#qfest .tt .head[data-stage]")].map((e) => e.textContent)`)).toEqual(["Pine Stage"]);
    expect(await tab.eval<string>(`document.querySelector("#qfest .tt .times span")?.textContent`)).toBe("16:00");
    expect(await tab.eval<boolean>("document.documentElement.scrollWidth <= innerWidth")).toBe(true);
  });

  test.skipIf(!hasChrome)(`${size.name}: a host on Invite makes a crew's link; a crew without it is turned away, a broken one too, and the link lets it in`, async () => {
    const tab = await openTab(chrome.cdp, { w: size.w, h: size.h }, size.mobile);
    const { until, press } = presses(tab);
    const state = () => tab.eval<State & { festival: { adds: string; invited: string[] } }>("qfest.state()");
    const why = () => tab.eval<string>(`document.querySelector("#qfest .why").textContent`);
    await noDraws(tab);
    // a fresh festival once per tab (this browser hosts it), kept across the loads that follow
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `if (!sessionStorage.getItem("seeded")) { localStorage.removeItem("qollab-studio:festival"); sessionStorage.setItem("seeded", "1"); }` });
    const open = async (path: string) => { await load(chrome.cdp, tab, path, 0); await until("!!window.qfest && qfest.state().open"); };
    await open(`${vite.url}rooms.html?festival=host`);

    // the host's step 4: Invite, then a link for one crew
    for (let i = 0; i < 3; i++) await press("#qfest .next");
    await press('#qfest .opt[data-adds="invite"]');
    await press("#qfest .make-invite");
    const [code, link] = await tab.eval<[string, string]>(`(() => { const li = document.querySelector("#qfest li[data-invite]"); return [li.dataset.invite, li.dataset.link]; })()`);
    expect((await state()).festival).toMatchObject({ adds: "invite", invited: [code] });
    expect(link).toContain(`?festival&invite=${code}`);
    expect(await tab.eval<string>(`document.querySelector("#qfest .note").textContent`)).toContain("forge");
    expect(await tab.eval<boolean>("document.documentElement.scrollWidth <= innerWidth")).toBe(true);

    // now someone else hosts it, so this browser is a crew without a link: asking is turned away with the model's reason
    await tab.eval(`qfest.load({ ...qfest.state().festival, host: "host1" })`);
    await open(`${vite.url}rooms.html?festival`);
    await press("#qfest input");
    await tab.call("Input.insertText", { text: "Clay Tent" });
    await press("#qfest .next");
    expect(await why()).toBe("this festival is invite only");
    expect((await state()).mine).toBeNull();

    // a broken link (the wrong shape) is read, refused, and lets no one in
    await open(`${vite.url}rooms.html?festival&invite=%3Cscript%3E`);
    expect(await why()).toBe("that invite link is broken");
    expect((await state()).festival.invited).toEqual([code]);

    // the host's link opens the crew steps with this crew on the list, and the stage goes up
    await open(link.replace(/^https?:\/\/[^/]+\//, vite.url));
    expect((await state())).toMatchObject({ view: "crew", step: 1, why: "" });
    expect((await state()).festival.invited).not.toContain(code);
    await press("#qfest input");
    await tab.call("Input.insertText", { text: "Clay Tent" });
    await press("#qfest .next");
    expect((await state()).mine).toMatchObject({ name: "Clay Tent", on: true });
    expect(await tab.eval<boolean>("document.documentElement.scrollWidth <= innerWidth")).toBe(true);
  });
}
