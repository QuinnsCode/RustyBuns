// Q Amp's Board panel in headless Chrome on /amp.html: five pedals put on the board from the case, Auto route cables
// them in a sensible order and says why for each, a 9 V brick can't power them and says why, and a fuzz run round the
// Feedback loop box at full Feedback howls without passing the loop limiter's ceiling or going NaN.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab } from "../../../scripts/chrome.ts";
import { LOOP_CEILING } from "../src/amp/ring.ts";
import { chrome, hasChrome, useBrowser, vite, waitFor } from "./browser-kit.ts";

setDefaultTimeout(120_000); // vite serves the page cold, then the riff plays in real time
useBrowser("--autoplay-policy=no-user-gesture-required");

type Limit = { kind: string; reading: string; ok: boolean; why: string[] };
type Plan = { on: string[]; limits: Limit[]; routed: string[]; loop: { loop: { pedal: string }[]; gain: number } | null; loopNote: string };

test.skipIf(!hasChrome)("build a five-pedal board, Auto route it, overload its power, and feed a fuzz back safely", async () => {
  const tab = await openTab(chrome.cdp, { w: 1280, h: 900 });
  try {
    await load(chrome.cdp, tab, `${vite.url}/amp.html`, 0);
    await waitFor(tab, "Q Amp", "!!window.qamp && !!document.querySelector('.board-plan')", 60_000);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const plan = () => page<Plan>("qamp.boardPlan()");
    await page("qamp.start()");

    // A fresh board with nothing on it takes no patch leads, though the case's pedals are still cabled (#7489).
    const empty = (await plan()).limits.find((l) => l.kind === "leads");
    expect(empty?.reading).toStartWith("0 of");
    expect(empty?.ok).toBe(true);

    // From the case onto the board, by the panel's own buttons, in a jumbled order.
    for (const name of ["Q Tape", "Q Phase", "Q Drive", "Q Fuzz", "Q Squeeze"]) {
      expect(await page<boolean>(`(() => { const b = [...document.querySelectorAll(".plan-case .chip")].find((x) => x.textContent === ${JSON.stringify(name)}); b?.click(); return !!b; })()`)).toBe(true);
    }
    expect((await plan()).on.sort()).toEqual(["comp", "drive", "fuzz", "phase", "tape"]);

    // Auto route: compressor, fuzz, drive, phaser into the amp, the tape echo in its loop; a line on each.
    await page(`document.querySelector(".plan-head .auto").click()`);
    const routed = await plan();
    expect(routed.routed).toHaveLength(5);
    expect(routed.routed[0]).toStartWith("Q Squeeze first");
    expect(await page<string[][]>("qamp.state().patch.chains")).toContainEqual(["guitar", "comp", "fuzz", "drive", "phase", "head", "tape", "head", "cab"]);
    expect(await page<number>("document.querySelectorAll('.plan-routed li').length")).toBe(5);
    expect(routed.limits.every((l) => l.ok)).toBe(true);

    // A 5-out 9 V brick: Q Tape wants 12 V. The Power limit says so on the panel.
    await page(`[...document.querySelectorAll(".plan-pills .pill")].find((x) => x.textContent.startsWith("9 V brick")).click()`);
    const power = (await plan()).limits.find((l) => l.kind === "power");
    expect(power?.ok).toBe(false);
    expect(power?.why.join(" ")).toContain("Q Tape needs 12 V");
    expect(await page<string>(`document.querySelector('.plan-limits .bad[data-kind="power"] .why')?.textContent ?? ""`)).toContain("12 V");
    await page(`[...document.querySelectorAll(".plan-pills .pill")].find((x) => x.textContent.startsWith("Isolated, 8")).click()`);

    // The fuzz round the Feedback loop box (comp -> loop in, send -> fuzz -> return, loop out -> drive), Feedback full up.
    await page(`(() => {
      qamp.footswitch("fuzz", true);
      qamp.unplug("comp", "out"); qamp.unplug("fuzz", "out");
      for (const [a, b] of [["comp.out", "fbloop.in"], ["fbloop.send", "fuzz.in"], ["fuzz.out", "fbloop.return"], ["fbloop.out", "drive.in"]]) qamp.plug(a.split("."), b.split("."), "instrument");
      return qamp.boardPlan({ feedback: 10 });
    })()`);
    const looped = await plan();
    expect(looped.loop).toEqual({ loop: [expect.objectContaining({ pedal: "fuzz" })], gain: 1 });
    expect(looped.loopNote).toContain("limiter");
    // It howls, and the speakers stay under the ceiling the whole time.
    let loudest = 0;
    for (let i = 0; i < 20; i++) {
      await Bun.sleep(150);
      const s = await page<{ out: number; levels: number[] }>("(({ out, levels }) => ({ out, levels }))(qamp.state())");
      expect(s.levels.every(Number.isFinite)).toBe(true);
      loudest = Math.max(loudest, s.out);
    }
    console.log(`  fuzz in a feedback loop at full Feedback: loudest ${loudest.toFixed(3)} (ceiling ${LOOP_CEILING})`);
    expect(loudest).toBeGreaterThan(0.05);
    expect(loudest).toBeLessThanOrEqual(LOOP_CEILING + 1e-3);
  } finally { await tab.close(); }
});
