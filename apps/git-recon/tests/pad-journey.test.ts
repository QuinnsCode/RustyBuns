// One journey on a gamepad and nothing else: title, kit page and back, into Boot camp in one press, pause, settings and
// back, a restart, a miss that buzzes, the last guard shot down, the debrief, and out to the levels. The pad is a
// pretend one (fakePad in @rustybuns/game-controls); the only help is that all but one guard is already down.
import { expect, test } from "bun:test";
import { fakePad } from "@rustybuns/game-controls";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";

const A = 0, B = 1, RT = 7, START = 9, UP = 12, DOWN = 13;

const hasChrome = !!chromePath();
test.skipIf(!hasChrome)("a level is played from the title to the debrief on a pad alone", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    // Small and plain: CI draws this with no graphics card, and nothing here is about the picture.
    const tab = await openTab(chrome.cdp, { w: 400, h: 300 }, false, true);
    await tab.call("Page.addScriptToEvaluateOnNewDocument", { source: `window.__pad = (${fakePad.toString()})();` });
    await load(chrome.cdp, tab, `${vite.url}?quality=low`, 1500);
    // One frame in ten is drawn: without a graphics card the drawing is nearly all the time, and the game steps on every frame either way.
    await tab.eval(`(() => { const r = __recon.renderer, draw = r.render.bind(r); let n = 0; r.render = (...a) => { if (n++ % 10 === 0) draw(...a); }; return 1; })()`);
    const tap = (b: number) => tab.eval(`__pad.tap(${b}).then(() => 1)`);
    const on = () => tab.eval<string>(`(document.activeElement.id || document.activeElement.textContent.trim())`);
    const shown = (id: string) => tab.eval<boolean>(`!document.getElementById(${JSON.stringify(id)}).hidden`);
    const until = (what: string, ok: string, ms = 30_000) => waitFor(tab, what, ok, ms);

    // The title starts on the chapter to play next. Down is More, A opens the kit page, B is back.
    expect(await on()).toContain("Boot camp");
    await tap(DOWN);
    expect(await on()).toBe("More");
    await tap(A);
    expect(await tab.eval<boolean>(`document.querySelector(".more").open`)).toBe(true);
    await tap(B);
    expect(await tab.eval<boolean>(`document.querySelector(".more").open`)).toBe(false);
    expect(await on()).toContain("Boot camp");

    // One press plays it, behind a skeleton of the HUD.
    await tap(A);
    await until("the level", `!!__recon.current && document.getElementById("loading").hidden`);
    expect(await shown("menu")).toBe(false);

    // Start pauses: the level's clock stands still. Up and down walk the list; Settings opens over it and B is one step back.
    await tap(START);
    expect(await on()).toBe("resume");
    const at = await tab.eval<number>(`__recon.current.game.time`);
    await tap(DOWN); await tap(DOWN);
    expect(await on()).toBe("settings");
    await tap(A);
    expect(await tab.eval<boolean>(`!document.querySelector(".gc-dialog").hidden && document.querySelector(".gc-dialog").contains(document.activeElement)`)).toBe(true);
    // Down goes on into the list, not to the Close button pinned over its foot.
    for (let i = 0; i < 4; i++) await tap(DOWN);
    expect(await tab.eval<boolean>(`!!document.activeElement.closest(".gc-sec")`)).toBe(true);
    await tap(B);
    expect(await on()).toBe("settings");
    expect(await tab.eval<number>(`__recon.current.game.time`)).toBe(at);
    await tap(UP);
    expect(await on()).toBe("restart");
    await tap(A);
    await until("the level again", `!!__recon.current && !__recon.paused && document.getElementById("loading").hidden && __recon.current.game.time < ${at + 5}`);

    // The ride in ends when the prompt's button is pressed; a shot at the sky buzzes the light motor once it has had time to land.
    await until("feet on the ground", `(async () => { const c = __recon.current; if (c.director.stage.prompt) await __pad.tap(${A}); return !c.director.beat && c.game.you().grounded; })()`);
    await tab.eval(`(__recon.look.pitch = 0.9, 1)`);
    await tap(RT);
    await until("the miss", `__pad.rumbles.some((r) => r.strong === 0 && r.weak > 0)`);

    // One guard left, one hit from down and held in front of you as you turn (where you
    // land differs, and it can be beside a wall): the pad's trigger does the rest.
    await tab.eval(`(() => { const g = __recon.current.game, you = g.you(), left = g.soldiers.filter((s) => s.brain && s.alive).sort((a, b) => +!!a.heavy - +!!b.heavy);
      for (const s of left.slice(1)) g.hurt(s, 9999, you.id);
      const s = window.__last = left[0], look = __recon.look;
      const hold = () => { if (!s.alive) return; s.hp = 1, s.shield = 0, you.hp = you.maxHp, look.pitch = -0.1, look.yaw += 0.02;
        s.x = you.x - Math.sin(look.yaw) * 3, s.z = you.z - Math.cos(look.yaw) * 3, s.y = g.ground(s.x, s.z, Infinity); requestAnimationFrame(hold); };
      hold(); return 1; })()`);
    await tab.eval(`__pad.hold(${RT}), 1`);
    await waitFor(tab, "the debrief", `!document.getElementById("results").hidden`, 20_000,
      `(() => { const g = __recon.current.game, y = g.you(), l = window.__last; return { time: g.time, trigger: __pad.pad.buttons[${RT}].pressed, you: [y.x, y.y, y.z], gun: y.weapon, loaded: y.loaded[y.weapon], last: [l.x, l.y, l.z, l.alive], cleared: g.cleared, status: g.status, paused: __recon.paused }; })()`);
    await tab.eval(`__pad.release(${RT}), 1`);
    expect(await tab.eval<string>(`document.getElementById("results-title").textContent`)).toBe("Merged.");
    expect(await tab.eval<boolean>(`__pad.rumbles.some((r) => r.strong > 0.5)`)).toBe(true);

    // The debrief starts on the way on, and B goes back to the levels, where the next chapter is open and in focus.
    expect(await on()).toBe("next");
    await tap(B);
    expect(await shown("menu")).toBe(true);
    expect(await on()).toContain("Hold the yard");
    expect(tab.noise).toEqual([]);
  } finally {
    chrome.stop(); vite.stop();
  }
}, 120_000); // slow: boots vite cold, then rides in, lands and plays a level; 24 s in software GL on the builder, and CI is slower
