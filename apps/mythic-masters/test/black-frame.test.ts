// The open world never goes black (#8250). One pixel that is not a number is all it takes: the glow spreads it over most of
// the screen. So stand where it was seen, look all round, and count both the bad pixels and the black in the drawn frame.
import { expect, setDefaultTimeout, test } from "bun:test";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(240_000); // slow: vite serves the game cold, then a CI runner draws the open world in software

const FROM = [24704, 6656] as const, SPOTS = [[-60, 60], [-33, 33], [-600, 300], [300, -400]] as const, WAYS = 8;

test.skipIf(!chromePath())("at the four spots that went black, no way you turn has a bad pixel or a black frame", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 720, h: 405 }, false); // small, a CI runner draws in software; but under 700 is a phone, which has no glow
    await load(chrome.cdp, tab, new URL("/?world=1&a=hodag&quality=mid", vite.url).href, 1500); // mid: low has no glow to spread it
    await waitFor(tab, "the world", "!!mythicMasters.world.state()", 60_000);
    expect(await tab.eval<boolean>(`mythicMasters.journey.begin(["hodag", "squonk", "agropelter"])`)).toBe(true);
    await tab.eval("mythicMasters.director.skip(); mythicMasters.world.peace(true); mythicMasters.world.setHour(11); mythicMasters.world.setWeather({ rain: 0, snow: 0, mist: 0 })");
    expect(await tab.eval<boolean>("mythicMasters.quality().bloom")).toBe(true);
    const seen: { spot: string; way: number; bad: number; black: number }[] = [];
    for (const [dx, dz] of SPOTS) {
      const [x, z] = [FROM[0] + dx, FROM[1] + dz];
      expect(await tab.eval<boolean>(`mythicMasters.world.teleport(${x}, ${z})`)).toBe(true);
      // your line-up walks beside you once its models are in: a beast's hide is what wrote the bad pixels
      await waitFor(tab, "the drawn world and the line-up", "(() => { mythicMasters.director.cut(); const s = mythicMasters.world.state(); return !s.rising.length && s.far > 0 && mythicMasters.world.walkers().length > 0 && mythicMasters.perf().calls > 20; })()", 90_000, "({ perf: mythicMasters.perf(), walkers: mythicMasters.world.walkers().length })");
      for (let k = 0; k < WAYS; k++) {
        const a = (k / WAYS) * Math.PI * 2;
        // black: cells of a 32 x 18 copy of the canvas, read in the frame that drew it
        const look = await tab.eval<{ bad: number; black: number }>(`(async () => {
          mythicMasters.director.cut(); mythicMasters.world.face(${x + Math.sin(a) * 50}, ${z - Math.cos(a) * 50});
          for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
          const c = document.createElement("canvas"); c.width = 32; c.height = 18; const g = c.getContext("2d");
          g.drawImage([...document.querySelectorAll("canvas")].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0], 0, 0, 32, 18);
          const d = g.getImageData(0, 0, 32, 18).data; let black = 0;
          for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 12) black++;
          return { bad: mythicMasters.badPixels(), black };
        })()`);
        seen.push({ spot: `${dx}, ${dz}`, way: k, ...look });
      }
    }
    expect(seen.filter((s) => s.bad > 0 || s.black > 576 / 4)).toEqual([]);
  } finally {
    chrome.stop(); vite.stop();
  }
});
