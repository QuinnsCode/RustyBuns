// The mythics' films (#8258). The table every film is cut to, then one journey through the running app: on the last
// stretch of a trail the mythic's set is built, its fight opens on the whole film, a key skips it, and the next time
// it is the two-second one. The page plays with `?draw=0` (isle-lair.test.ts says why).
import { expect, setDefaultTimeout, test } from "bun:test";
import { CUTS, cutsOf, film, FILMED, LAIR_IDS, LEGENDS, PARTS, secondsOf, SHORT, seenFilms } from "../src/films/script.ts";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(180_000); // slow: vite serves the game cold, then a film's set is built in headless Chrome

test("every mythic has an entrance of 8 to 14 s and two finishes of 4 to 7 s, and one line of the Book's in each", () => {
  for (const id of FILMED) for (const part of PARTS) {
    const [lo, hi] = part === "entrance" ? [8, 14] : [4, 7], long = secondsOf(id, part), { short } = CUTS[id][part], s = film(id, part);
    expect({ id, part, fits: long >= lo! && long <= hi!, shortInside: short >= 0 && short + SHORT <= long }).toEqual({ id, part, fits: true, shortInside: true });
    expect((s.lines ?? []).flatMap(([, line]) => line ? [line] : [])).toHaveLength(1);
    expect(film(id, part, true)).toMatchObject({ seconds: SHORT, lines: [] });
  }
});

test("a boundary legend's film, or a lair's, is one long entrance, with one line, and every sound in it before it ends", () => {
  for (const id of [...LEGENDS, ...LAIR_IDS]) {
    const long = secondsOf(id, "entrance"), { short, sounds } = cutsOf(id, "entrance");
    expect({ id, fits: long >= 25 && long <= 45, shortInside: short + SHORT <= long, heard: sounds.every(([at]) => at < long) }).toEqual({ id, fits: true, shortInside: true, heard: true });
    expect((film(id, "entrance").lines ?? []).flatMap(([, line]) => line ? [line] : [])).toHaveLength(1);
  }
});

test("a private window that refuses to remember still plays the film", () => {
  const seen = seenFilms({ getItem: () => { throw new Error("no storage"); }, setItem: () => { throw new Error("no storage"); } });
  seen.add("champ", "entrance");
  expect(seen.has("champ", "entrance")).toBe(false);
});

type Now = { id: string; part: string; t: number } | null;

test.skipIf(!chromePath())("walk to the lair, see its film, skip it, and see the short one the next time", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true), now = () => tab.eval<Now>("mythicMasters.films.state().playing");
    // The trail cleared up to the lair: its set goes up by itself, while you walk.
    const enter = async () => {
      await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&draw=0&quality=low", vite.url).href, 3000);
      await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
      await tab.eval("mythicMasters.journey.clearTo(1, 99)");
      await waitFor(tab, "the Jersey Devil's set", "mythicMasters.films.state().ready === 'jersey-devil'", 90_000);
    };
    await enter();

    // Into the fight: the whole film, and the fight waits for it.
    expect(await tab.eval<string>("mythicMasters.journey.fight('mythic')?.foe.id")).toBe("jersey-devil");
    await waitFor(tab, "the entrance", "mythicMasters.films.state().playing?.t > 0.5", 30_000);
    const best = CUTS["jersey-devil"].entrance.short, first = await now();
    expect(first).toMatchObject({ id: "jersey-devil", part: "entrance" });
    expect(first!.t).toBeLessThan(best); // from the top

    // Any key, and you are out of it.
    await tab.eval("dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', key: 'j', bubbles: true }))");
    await waitFor(tab, "the film to end", "mythicMasters.films.state().playing === null", 10_000);

    // The next time round, its best two seconds.
    await tab.eval("mythicMasters.director.cut(); mythicMasters.journey.fight('mythic')");
    await waitFor(tab, "the short one", "mythicMasters.films.state().playing !== null", 30_000);
    expect((await now())!.t).toBeGreaterThanOrEqual(best);

    // Bind it, and it goes into the Book its own way, before the Book says what it was.
    const fightTo = (what: string, each: string) => waitFor(tab, what, `(() => { const at = mythicMasters.films.state().playing; if (at?.part === "${what}") return true; if (mythicMasters.director.state().beat?.id === "film") return false; mythicMasters.director.cut(); ${each}; return false; })()`, 60_000);
    // The ink holds about half the time on a mythic: the dice are fixed for the press.
    await fightTo("bind", "mythicMasters.journey.wear(1, 0); mythicMasters.journey.wear(0.02); const dice = Math.random; Math.random = () => 0; mythicMasters.journey.bind(); Math.random = dice");
    await tab.eval("mythicMasters.director.skip()");
    await waitFor(tab, "its name", "mythicMasters.director.state().beat?.id === 'freeze'", 10_000);

    // Lose with your whole line-up (cut to one here), and it does its own thing with you.
    await enter();
    await tab.eval("mythicMasters.journey.state().party.length = 1; mythicMasters.journey.fight('mythic')");
    await fightTo("loss", "mythicMasters.journey.wear(0.01, 0)");
  } finally {
    chrome.stop(); vite.stop();
  }
});
