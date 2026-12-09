// A festival's stage crew and crowd (src/studio/festival-crew.ts, #7573) in headless Chrome, by real presses on
// /rooms.html?festival at phone and laptop size: another crew already plays 14:30 to 15:30 on the grounds; ours names a
// stage, adds a set (14:00) and drags one (15:00 to 16:00, snapped from a sloppy 15:05), then the timetable shows both
// stages, and starring our 14:00 set and the other crew's puts a clash mark on each, while our 15:00 set stays clear.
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

type Row = { stage: string; index: number; start: number; end: number; starred: boolean; clash: boolean };
type State = { view: string; step: number; why: string; open: boolean; mine: { index: number; name: string; on: boolean; slots: { start: number; end: number }[] } | null; timetable: Row[] };

for (const size of [{ name: "phone", w: 390, h: 844, mobile: true }, { name: "laptop", w: 1280, h: 800, mobile: false }]) {
  test.skipIf(!hasChrome)(`${size.name}: a crew sets two sets and the crowd's timetable shows them, with a clash mark on two starred`, async () => {
    const tab = await openTab(chrome.cdp, { w: size.w, h: size.h }, size.mobile);
    const state = () => tab.eval<State>("qfest.state()");
    const until = (ready: string) => pageUntil(tab, ready, ready, 30_000, 50);
    const mouse = (type: string, x: number, y: number) => tab.call("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 });
    // a press where the control is, so one that is covered or off the screen fails
    const press = async (sel: string) => {
      await until(`!!document.querySelector(${JSON.stringify(sel)})?.getClientRects().length`);
      const [x, y] = await tab.eval<[number, number]>(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.scrollIntoView({ block: "nearest", inline: "nearest" }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
      await mouse("mousePressed", x, y); await mouse("mouseReleased", x, y);
    };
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
}
