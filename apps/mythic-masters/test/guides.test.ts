import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";
import { loadJourney, newJourney } from "../src/journey.ts";
import { due, GuideBook, GUIDES, mark, type Cue } from "../src/guides.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then the world builds in headless Chrome

test("a new game sees travel step 1 on the trail, combat step 1 at the first fight, and a reload repeats neither", () => {
  const j = newJourney(["hodag", "squonk", "jackalope"], 1000)!;
  const cues = new Set<Cue>(["world"]);

  // the world opens: walk and run, the travel track's first step; nothing for a fight yet
  const walk = due(j, cues, "world")!;
  expect(walk).toMatchObject({ key: "travel.walk", n: 1, of: GUIDES.tracks[0]!.steps.length });
  expect(due(j, cues, "fight")).toBeNull();
  mark(j, walk.key);
  expect(due(j, cues, "world")).toBeNull(); // shown once: the trail is quiet until the next thing happens

  // the first fight: move and face, the combat track's first step
  cues.add("fight");
  const face = due(j, cues, "fight")!;
  expect(face).toMatchObject({ key: "combat.face", n: 1 });
  mark(j, face.key);

  // saved and loaded back: the same cues again (a new session raises them again) show nothing already seen
  const back = loadJourney(JSON.stringify(j))!;
  expect(back.guides).toEqual(["travel.walk", "combat.face"]);
  expect(due(back, cues, "world")).toBeNull();
  expect(due(back, cues, "fight")).toBeNull();
  // the next thing on the trail still teaches, unless the guides are off
  cues.add("strode");
  expect(due(back, cues, "world")?.key).toBe("travel.map");
  expect(due(back, cues, "world", false)).toBeNull();
});

test("a guides file of the wrong shape fails at load", () => {
  expect(() => GuideBook({ tracks: [{ id: "travel", title: "Travel", steps: [{ id: "x", cue: "teleport", where: "world", title: "x", say: "x" }] }] })).toThrow();
});

// On a phone the key caps hide (#7585), so Show me rings the touch controls the step means: on the trail's first card,
// the move stick (set down where a thumb goes) and Run. The Book opens there at the top of its page however much has
// happened since, and its word on binding names the bind button's chain, not a key (#8494).
test.skipIf(!chromePath())("on a phone, the first card's Show me rings the move stick and the Run button; the Book opens at its top and names no key to bind", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true, true);
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true)");
    await waitFor(tab, "the walk card", `(mythicMasters.director.skip(), mythicMasters.guides().up === "travel.walk")`, 30_000, "mythicMasters.guides()");
    const rung = await tab.eval<{ rings: string[]; stick: boolean }>(`(() => {
      document.querySelector(".mm-guide [data-g=show]").click();
      return { rings: [...document.querySelectorAll(".guide-ring")].map((e) => e.id || e.dataset.id), stick: document.querySelector("#stick").classList.contains("on") };
    })()`);
    expect(rung.rings.sort()).toEqual(["dash", "stick"]);
    expect(rung.stick).toBe(true);
    await tab.eval("mythicMasters.journey.clearTo(1, 3); mythicMasters.journey.journal(true)");
    await waitFor(tab, "the Book to lie open", "!document.querySelector('#journal > .book-cover, #journal .turning')", 30_000);
    const page = await tab.eval<{ at: number; more: number }>("(() => { const j = document.querySelector('#journal'); return { at: j.scrollTop, more: j.scrollHeight - j.clientHeight }; })()");
    expect(page.at).toBe(0);
    expect(page.more).toBeGreaterThan(300); // there is a page below to have slid to
    await tab.eval("mythicMasters.journey.journal(false); mythicMasters.journey.fight('wild')");
    await waitFor(tab, "the wild fight", "!!mythicMasters.journey.prompt()", 30_000);
    const box = await tab.eval<{ key: string; word: string }>("mythicMasters.journey.prompt()");
    expect(box.key).toBe("chain");
    expect(box.word).toContain("press the chain");
    // the Book's scrap lies between the bind box and your beast's head, and waits while a guide card has that place (#8505)
    const measure = (noted: boolean) => `(() => {
      mythicMasters.director.skip(); document.querySelector(".mm-guide.in-fight:not([hidden]) [data-g=ok]")?.click();
      const bind = document.querySelector("#hud .bind"), scrap = document.querySelector("#gapNote");
      if (${noted} && bind && !bind.querySelector("small")) bind.append(Object.assign(document.createElement("small"), { textContent: "It had you in the dark: Hodag starts hurt." }));
      if (!bind || !scrap.checkVisibility({ visibilityProperty: true }) || scrap.getAnimations().some((a) => a.playState === "running")) return false;
      const b = bind.getBoundingClientRect(), s = scrap.getBoundingClientRect();
      window.scrapAt = { under: s.top - b.bottom, bottom: s.bottom };
      return true;
    })()`;
    await waitFor(tab, "the scrap", measure(false), 40_000);
    const plain = await tab.eval<{ under: number; bottom: number }>("window.scrapAt");
    expect(plain.under).toBeGreaterThanOrEqual(0);
    expect(plain.bottom).toBeLessThan(345); // where the hodag's horns start on this screen
    await waitFor(tab, "the scrap under a box with a note", measure(true), 20_000);
    expect((await tab.eval<{ under: number }>("window.scrapAt")).under).toBeGreaterThanOrEqual(0);
  } finally {
    chrome.stop(); vite.stop();
  }
});

// The first night on a new save: Gary talks while the walk card is up. Look all the way round him, so he passes behind the
// card's place, and his bubble is never over or under the card (#8520).
test.skipIf(!chromePath())("what someone says keeps clear of the guide card, on a desk and on a phone", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    for (const [w, h] of [[1280, 720], [390, 844]] as const) {
      const tab = await openTab(chrome.cdp, { w, h }, w < 600, true);
      await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
      await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
      expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
      await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true)");
      await waitFor(tab, "the walk card", `(mythicMasters.director.skip(), mythicMasters.guides().up === "travel.walk")`, 30_000, "mythicMasters.guides()");
      // one look a frame, sixteen to the circle, each measured on the frame after it is drawn
      await tab.eval(`(() => {
        const world = mythicMasters.world, looks = window.looks = [];
        world.setHour(22);
        const look = () => {
          mythicMasters.director.skip();
          const card = document.querySelector(".mm-guide:not([hidden])"), says = document.querySelector("#worldHud .toast.bubble.them:not([hidden])");
          if (card && says) {
            const c = card.getBoundingClientRect(), s = says.getBoundingClientRect();
            looks.push({ apart: Math.max(s.left - c.right, c.left - s.right, s.top - c.bottom, c.top - s.bottom), wide: says.offsetWidth, inside: Math.min(s.left, s.top, innerWidth - s.right, innerHeight - s.bottom) });
            const me = world.state(), a = looks.length / 16 * Math.PI * 2;
            world.face(me.x + Math.cos(a) * 20, me.z + Math.sin(a) * 20);
          }
          if (looks.length < 17) requestAnimationFrame(look);
        };
        look();
      })()`);
      await waitFor(tab, "a look all the way round", "window.looks.length === 17", 40_000, "[window.looks.length, mythicMasters.guides(), document.querySelector('#worldHud .toast').outerHTML]");
      const looks = await tab.eval<{ apart: number; wide: number; inside: number }[]>("window.looks");
      expect({ w, apart: Math.min(...looks.map((l) => l.apart)) >= 0, wide: Math.max(...looks.map((l) => l.wide)) <= 320, inside: Math.min(...looks.map((l) => l.inside)) >= 0 }).toEqual({ w, apart: true, wide: true, inside: true });
      await tab.close();
    }
  } finally {
    chrome.stop(); vite.stop();
  }
});
