// The gear room by touch on a phone (src/studio/touch.ts, as the jam room has it): the left stick walks, a drag on the
// room looks about, a tap picks up what is in the middle of the view, and the chalkboard says so instead of naming Esc.
// In headless Chrome over CDP with touch emulated.
import { expect, setDefaultTimeout, test } from "bun:test";
import { load, openTab, until } from "../../../scripts/chrome.ts";
import { chrome, hasChrome, noDraws, useBrowser, vite } from "./browser-kit.ts";

setDefaultTimeout(240_000); // slow: the gear room is a 3D scene, drawn in software on CI's runners
useBrowser();

type Box = { x: number; y: number };
type You = { x: number; z: number; yaw: number };

test.skipIf(!hasChrome)("on a phone the gear room walks with the stick, looks with a drag and picks up with a tap", async () => {
  const tab = await openTab(chrome.cdp, { w: 390, h: 844 }, true);
  await noDraws(tab); // nothing here reads pixels
  try {
    await load(chrome.cdp, tab, `${vite.url}studio.html?quality=low`, 0);
    const page = <T>(expr: string) => tab.eval<T>(`(async () => (${expr}))()`);
    const you = () => page<You>("qstudio.state().you");
    const touch = (type: string, ...at: Box[]) => tab.call("Input.dispatchTouchEvent", { type, touchPoints: at.map((p, i) => ({ ...p, id: i + 1 })) });

    await until(tab, "!!window.qstudio", "the gear room", 60_000);
    await page("qstudio.start()");
    await until(tab, "qstudio.touch()?.shown", "the touch controls", 30_000);
    expect(await page<unknown>("qstudio.touch()")).toMatchObject({ stick: { x: 0, y: 0 }, keys: [] });
    expect((await page<{ foot: string }>("qstudio.board()")).foot).toContain("Stick to walk");

    // the stick pushed up walks you forward
    const before = await you();
    const stick = await page<Box>(`(() => { const r = document.querySelector(".qt-stick").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await touch("touchStart", stick);
    await touch("touchMove", { x: stick.x, y: stick.y - 40 });
    await until(tab, `Math.hypot(qstudio.state().you.x - ${before.x}, qstudio.state().you.z - ${before.z}) > 0.3`, "a walk", 30_000);
    await touch("touchEnd");

    // a drag across the room turns you
    const turned = (await you()).yaw;
    await touch("touchStart", { x: 300, y: 380 });
    for (const x of [282, 264, 246, 228, 210, 192]) await touch("touchMove", { x, y: 380 });
    await touch("touchEnd");
    await until(tab, `Math.abs(qstudio.state().you.yaw - ${turned}) > 10`, "a look", 20_000);

    // up at the pedal wall looking at Q Drive, a tap picks it up (stamped 80 ms apart: a tap on a slow runner)
    await page(`(qstudio.walkTo(-0.7, -2), qstudio.lookAt("drive"))`);
    await until(tab, `qstudio.state().aimed?.id === "drive"`, "aimed at the pedal", 10_000);
    const timestamp = Date.now() / 1000;
    await tab.call("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 195, y: 500, id: 1 }], timestamp });
    await tab.call("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], timestamp: timestamp + 0.08 });
    await until(tab, `qstudio.state().holding?.item === "drive"`, "the pedal in hand", 10_000);
  } finally { await tab.close(); }
});
