import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { circle, odd, row, shapeOf } from "../scripts/frames.ts";
import { body, creature, ROSTER, SLOTS, type Creature } from "../src/roster.ts";
import shape from "../src/shape.json";
import { frames, IDLE, newMatch, step, type Input, type Match } from "../src/sim.ts";
import { chromePath, launchChrome, load, openTab, startVite, waitFor } from "./chrome-kit.ts";

setDefaultTimeout(120_000); // slow: vite serves the game cold, then one fight runs in headless Chrome

const hold = (i: Partial<Input>): Input => ({ ...IDLE, ...i });
const [hare, brute] = [creature("jackalope"), creature("sasquatch")];
/** Two bodies nearly touching, facing. */
const close = (a: Creature, b: Creature): Match => {
  const m = newMatch(a, b), gap = body(a).radius + body(b).radius + 0.1;
  m.f[0].pos.x = -gap / 2; m.f[1].pos.x = gap / 2;
  return m;
};

describe("the frame lab", () => {
  test("nothing in the roster breaks its rules: no swing lands on air, no box off its body, no swing past punishing or use", () => {
    expect(ROSTER.flatMap((c) => odd(c, SLOTS.map((s) => row(c, s))).map((o) => `${c.id}: ${o}`))).toEqual([]);
  });
  test("src/shape.json is what the models measure (`bun scripts/frames.ts --shapes`)", () => {
    expect<object>(Object.fromEntries(ROSTER.flatMap((c) => { const s = shapeOf(c); return s ? [[c.id, s]] : []; }))).toEqual(shape);
  });
  test("a held strong walks through a jab, a jab stops a held big, a held big stops a held strong, for every creature", () => {
    expect(ROSTER.flatMap((c) => Object.entries(circle(c)).flatMap(([k, ok]) => (ok ? [] : [`${c.id} ${k}`])))).toEqual([]);
  });
});

describe("who you are is in the frames", () => {
  test("the light swing sooner and can't be hit for longer; the heavy plant their armour sooner", () => {
    const l = body(hare), h = body(brute);
    expect(frames(hare.moves[1]!, false, l.pace).startup).toBeLessThan(frames(brute.moves[1]!, false, h.pace).startup);
    expect([l.dodge > h.dodge, l.getup > h.getup, l.armour < h.armour]).toEqual([true, true, true]);
  });
  test("a jab doesn't stop a big body's planted strong swing, and does stop it before it is planted", () => {
    const meets = (at: number) => {
      const m = close(brute, creature("yeti")), [f] = m.f;
      for (let t = 0; t < 60; t++) { step(m, [hold({ heavy: t === 0 }), hold({ light: t === at })]); if (f.state === "stun") return "stopped"; if (m.events.some((e) => e.kind === "hit" && e.by === 0)) return "landed"; }
      return "neither";
    };
    expect([meets(0), meets(14)]).toEqual(["stopped", "landed"]);
  });
});

describe("on the beat (#6304)", () => {
  /** The brute's heavy at a foe that answers `lead` frames before it goes live. */
  const answer = (lead: number, i: Partial<Input>) => {
    const m = close(brute, hare), [f, o] = m.f, live = frames(brute.moves[1]!, false, f.b.pace).startup;
    let perfect = "", from = 0;
    for (let t = 0; t < 140; t++) {
      step(m, [hold({ heavy: t === 0 }), t >= live - lead ? hold(i) : IDLE]);
      for (const e of m.events) if (e.kind === "perfect") { perfect = e.how; from = t; }
      if (perfect && f.open === 0 && f.state === "free") return { perfect, window: t - from, hp: o.hp / o.b.hp };
    }
    return { perfect, window: 0, hp: o.hp / o.b.hp };
  };
  test("a dodge in the last frames of a swing leaves the swinger open for longer than a heavy takes", () => {
    const at = answer(4, { dash: true, mz: 1 });
    expect([at.perfect, at.hp]).toEqual(["dodge", 1]);
    expect(at.window).toBeGreaterThan(frames(hare.moves[1]!, false, body(hare).pace).startup);
  });
  test("a guard raised on the beat takes nothing and throws the swing back; raised early it is only a guard", () => {
    const at = answer(3, { guard: true }), early = answer(20, { guard: true });
    expect([at.perfect, at.hp, early.perfect, early.hp < 1]).toEqual(["guard", 1, "", true]);
    expect(at.window).toBeGreaterThan(24);
  });
  test("a strong swing held to full breaks a guard", () => {
    const m = close(brute, hare), [, o] = m.f;
    let broken = false;
    for (let t = 0; t < 200 && !broken; t++) { step(m, [hold({ heavy: true }), hold({ guard: true })]); o.stamina = Math.max(o.stamina, m.events.length ? 0 : 1); broken = o.state === "stun"; }
    expect(broken).toBe(true);
  });
});

test.skipIf(!chromePath())("in the running game: the lab pauses a fight, steps a held strong swing into its armour and out of it, and says so", async () => {
  const [chrome, vite] = await Promise.all([launchChrome(), startVite(new URL("..", import.meta.url).pathname)]);
  try {
    const tab = await openTab(chrome.cdp, { w: 1280, h: 720 });
    await load(chrome.cdp, tab, `${vite.url}?a=sasquatch&b=hodag&skin=stadium&lab=1`, 1500);
    await waitFor(tab, "the bell", "(mythicMasters.state()?.tick ?? 0) > 2");
    await tab.eval(`mythicMasters.lab({ speed: 0, gap: 12 }); mythicMasters.hold(["heavy"]); mythicMasters.lab({ step: 26 })`);
    const phase = (want: string) => waitFor(tab, want, `mythicMasters.lab().fighters[0].phase === "${want}"`, 20_000, "mythicMasters.lab()");
    await phase("armour");
    expect(await tab.eval<string>(`document.querySelector("#lab .row").innerText`)).toContain("armour");
    // the tick after `n` more drawn frames: the 26 steps play out over the first few, then paused is paused
    const tickAfter = (n: number) => tab.eval<number>(`new Promise((done) => { let n = ${n}; const next = () => (n-- > 0 ? requestAnimationFrame(next) : done(mythicMasters.lab().tick)); next(); })`);
    const still = await tickAfter(20);
    expect(await tickAfter(20)).toBe(still);
    await tab.eval("mythicMasters.hold([]); mythicMasters.lab({ step: 12 })");
    await phase("recovering");
    await tab.eval(`document.querySelector('#lab [data-speed="1"]').click()`);
    await phase("free");
    expect(tab.noise).toEqual([]);
  } finally { chrome.stop(); vite.stop(); }
});
