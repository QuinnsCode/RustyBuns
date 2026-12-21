// Tape 1 through the running game, at a desk's size and a phone's (#8221): New game plays it, the two greys are in the
// picture with the window behind them, they are in it again over you in the pines with the saucer above, the Book ends up
// on your chest at the front of the view, a key skips the rest, and the Book opens with the sets gone from the GPU.
import { expect, setDefaultTimeout, test } from "bun:test";
import { arr, bool, num, obj, str } from "@rustybuns/util/guard";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(240_000); // slow: vite serves the game cold, then both sets and the world build in headless Chrome

const Mark = obj({ name: str(20), x: num(-1e6, 1e6), y: num(-1e6, 1e6), far: num(0, 1e6), ahead: bool() });
const Seen = obj({ set: str(10), marks: arr(Mark, 8) });
const Said = obj({ seat: str(10), left: num(-1e4, 1e4), top: num(-1e4, 1e4), right: num(-1e4, 1e4), bottom: num(-1e4, 1e4) });

test.skipIf(!chromePath())("Tape 1 keeps the greys, the saucer and the Book in view at both sizes, and a key skips it", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 }, false, true);
    await load(chrome.cdp, tab, `${vite.url}?quality=low`, 1500);
    await tab.eval(`document.querySelector("#newGame").click()`);
    await waitFor(tab, "the saucer's room", `mythicMasters.saucer.state()?.set === "ship"`, 60_000);
    /** The set held at second `t` of the scene, once a frame of it has been laid out at this size. */
    const at = async (t: number, set: string) => {
      await tab.eval(`mythicMasters.saucer.at(${t})`);
      await tab.eval(`new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok))))`);
      await waitFor(tab, `${set} at ${t}`, `mythicMasters.saucer.state()?.set === ${JSON.stringify(set)}`, 60_000);
      const s = Seen(await tab.eval(`(() => { const s = mythicMasters.saucer.state(); return { set: s.set, marks: Object.entries(s.at).map(([name, m]) => ({ name, ...m })) }; })()`));
      return (name: string) => { const m = s.marks.find((x) => x.name === name); if (!m) throw new Error(`no ${name} in ${set}`); return m; };
    };
    /** The caption's box on the page, and whose line it is. */
    const caption = async () => Said(await tab.eval(`(() => { const c = document.querySelector("#cine .caption"), r = c.getBoundingClientRect(); return { seat: c.dataset.seat, left: r.left, top: r.top, right: r.right, bottom: r.bottom }; })()`));
    const inView = (m: { x: number; y: number; ahead: boolean }) => m.ahead && m.x > 0.02 && m.x < 0.98 && m.y > 0.02 && m.y < 0.98;
    for (const [w, h] of [[1280, 720], [390, 844]] as const) {
      await tab.call("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      const ship = await at(3, "ship"), grey = ship("grey"), other = ship("other"), port = ship("window");
      expect([w, inView(grey), inView(other), inView(port)]).toEqual([w, true, true, true]);
      expect(ship("wrist").far).toBeLessThan(grey.far); // your own strapped hands, then them, then the window
      expect(Math.max(grey.far, other.far)).toBeLessThan(port.far);
      const pines = await at(30, "pines");
      expect([w, inView(pines("grey")), inView(pines("other")), inView(pines("saucer"))]).toEqual([w, true, true, true]);
      // the second one's line is over its own head, near it, and off the first one's face
      const line = await caption(), it = pines("other"), first = pines("grey");
      expect([w, line.seat]).toEqual([w, "other"]);
      expect(it.y * h - line.bottom).toBeGreaterThan(0);
      expect(it.y * h - line.bottom).toBeLessThan(h * 0.25);
      expect(line.right).toBeGreaterThan(it.x * w);
      expect([w, line.left > first.x * w + 20 || line.bottom < first.y * h - 30]).toEqual([w, true]);
      // and the narrator's, as you come to, is clear of the Book held out to you
      const book = (await at(18, "pines"))("book"), told = await caption();
      expect([w, told.bottom < book.y * h || told.left > book.x * w]).toEqual([w, true]);
      const dawn = await at(65, "pines");
      expect([w, inView(dawn("book"))]).toEqual([w, true]);
      expect(dawn("book").far).toBeLessThan(1);
    }
    // Played on from there, any key ends it and the Book opens; what the sets held is let go.
    await tab.eval(`mythicMasters.director.scene("abduction")`);
    await waitFor(tab, "the tape again", `mythicMasters.director.state().beat?.id === "abduction"`);
    for (let i = 0; i < 20 && (await tab.eval<boolean>(`mythicMasters.director.state().beat?.id === "abduction"`)); i++) {
      await tab.call("Input.dispatchKeyEvent", { type: "keyDown", key: "x", code: "KeyX", windowsVirtualKeyCode: 88 });
      await tab.call("Input.dispatchKeyEvent", { type: "keyUp", key: "x", code: "KeyX", windowsVirtualKeyCode: 88 });
      await Bun.sleep(400); // sleep: a key is heard only once the tape listens, so press again until one is
    }
    await waitFor(tab, "the Book open and the sets gone", `!!document.querySelector("#bookTalk .demand") && mythicMasters.saucer.state() === null`, 30_000);
    expect(tab.noise.filter((n) => n.startsWith("uncaught"))).toEqual([]);
  } finally { chrome.stop(); vite.stop(); }
});
