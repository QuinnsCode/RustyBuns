// The Book writes to you (src/told.ts), through the running app: a titan stirring only buzzes, and what it says and what
// you say back are on the page and in the save; leave its small talk and it minds; a story beat opens the Book itself,
// turns its pages, and will not shut until you answer.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { living } from "../src/told.ts";

setDefaultTimeout(150_000); // slow: vite serves the game cold, then the Book writes at its own pace in headless Chrome

test("what was said goes between what happened, in order, and undated pages come first", () => {
  const log = [{ at: 30, kind: "keeper", line: "c" }, { at: 10, kind: "bound", line: "a" }, { at: null, kind: "begun", line: "0" }] as const;
  expect(living(log, [{ at: 40, by: "you", line: "d" }, { at: 20, by: "book", line: "b" }]).map((e) => e.line)).toEqual(["0", "a", "b", "c", "d"]);
});

test.skipIf(!chromePath())("the Book buzzes, writes, minds being shut, and holds on when the story needs an answer", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    await waitFor(tab, "the walk", "(mythicMasters.director.cut(), document.querySelector('#cine').hidden)", 30_000);
    await tab.eval("(mythicMasters.world.peace(true), mythicMasters.book.close(), 1)");
    const sees = (what: string, js: string) => waitFor(tab, what, js, 30_000, "mythicMasters.book.state()");
    const press = (sel: string) => tab.eval(`document.querySelector("${sel}").click()`), shut = "document.querySelector('#journal').hidden";
    const page = "document.querySelector('#journalBody .living').innerText";

    // the ox: it buzzes and waits, and the walk goes on
    await tab.eval("mythicMasters.book.feel('stir', { n: 3, regionId: 'great-north-woods' })");
    await sees("the buzz", "document.querySelector('#openJournal').dataset.buzz === 'dread'");
    expect(await tab.eval<boolean>(shut)).toBe(true);
    await press("#openJournal");
    await sees("its warning, then what you can say", `${page}.includes("The ox is getting to his feet") && !!document.querySelector("#journalBody .speak:not(.later) [data-reply=fight]")`);
    await press("#journalBody [data-reply=fight]");
    await sees("your words and its answer", `${page}.includes("Can I fight it?") && ${page}.includes("its ankle")`);
    expect(await tab.eval<string[]>("mythicMasters.journey.state().told.map((t) => t.by)")).toEqual(["book", "you", "book"]);
    await press("#closeJournal");
    await sees("the Book shut", shut);

    // small talk: you may shut it on the question, once
    await tab.eval("mythicMasters.book.feel('campfire', { n: 1 })");
    await press("#openJournal");
    await sees("its question", "mythicMasters.book.state().open !== null");
    await press("#closeJournal");
    await sees("shut on it", shut);
    expect(await tab.eval<string[]>("[mythicMasters.book.state().open, mythicMasters.book.state().waiting]")).toEqual([null, null] as never);
    expect(await tab.eval<number>("mythicMasters.journey.state().told.length")).toBe(5); // what it asked, and what it thinks of you

    // the story: it opens by itself, a page at a time, and stays open
    await tab.eval("mythicMasters.book.feel('leader', { n: 3, regionId: 'great-north-woods', mythic: 'The Hidebehind' })");
    await sees("the Book open on its story", "!!document.querySelector('#journalBody .story')");
    for (let i = 0; i < 2; i++) { await press("#journalBody [data-turn]"); await sees("the leaf down", "!document.querySelector('#journal .turning')"); }
    await press("#closeJournal");
    await sees("it holds on", `${page}.includes("Answer me first")`);
    expect(await tab.eval<boolean>(shut)).toBe(false);
    await sees("what you can say", "!!document.querySelector('#journalBody .speak:not(.later) [data-reply]')");
    await press("#journalBody [data-reply]");
    await press("#closeJournal");
    await sees("the Book shut", shut);
  } finally { chrome.stop(); vite.stop(); }
});
