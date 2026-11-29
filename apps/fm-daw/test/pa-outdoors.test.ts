// The PA out of doors: the night's air and ground, a bank in front of a stack, and a captured venue's ridge.
import { expect, setDefaultTimeout } from "bun:test";
import { paJourney } from "./pa-kit.ts";

setDefaultTimeout(240_000); // vite serves cold, then redraws a room's coverage map in software GL

paJourney("out of doors: set the night's air and ground in the outdoor panel, stand a bank in front of a stack and hear the floor behind it go dull, read the delay move with the cold", async (tab) => {
  type Field = { tempC: number; humidity: number; ground: string; speed: number; banks: unknown[]; captured: boolean } | null;
  // one stack at the back of the Desert Gathering's floor, facing down it; then the panel's air, humidity and ground
  const set = await tab.eval<{ field: Field; ok: boolean[] }>(`(() => {
    qrooms.load("desert-gathering");
    const ok = [];
    while (qrooms.pa().stacks.length) ok.push(qrooms.edit({ t: "unstack", index: 0 }).ok);
    ok.push(qrooms.edit({ t: "stack", at: [0, -8], yaw: 0 }).ok);
    const pick = (sel, v) => { const i = document.querySelector(sel); i.value = String(v); i.dispatchEvent(new Event("change")); };
    pick('[data-field="tempC"]', 30); pick('[data-field="humidity"]', 80); pick("#ground", "grass");
    return { field: qrooms.pa().field, ok };
  })()`);
  expect(set.ok.every(Boolean)).toBe(true);
  expect(set.field).toEqual({ tempC: 30, humidity: 80, ground: "grass", speed: 349, banks: [], captured: false });

  // the panel's bank, 6 m out across the stack's throw: 6 m past it the floor loses its highs over the crest
  const bank = await tab.eval<{ before: number; after: number; banks: number }>(`(() => {
    qrooms.pickStack(0);
    const before = qrooms.level(0, 6);
    document.getElementById("bank").click();
    return { before, after: qrooms.level(0, 6), banks: qrooms.pa().field.banks.length };
  })()`);
  expect(bank.banks).toBe(1);
  expect(bank.before - bank.after).toBeGreaterThan(6);

  // on the blueprint, Move drags the bank 12 m off the stack's line and the floor behind where it stood comes back up;
  // Turn turns it a twelfth
  const moved = await tab.eval<{ after: number; bank: { at: number[]; yaw: number } }>(`(() => {
    qrooms.view("plan");
    const plan = document.getElementById("plan"), m = plan.getScreenCTM();
    const at = (x, z) => { const p = new DOMPoint(x, z).matrixTransform(m); return { clientX: p.x, clientY: p.y, button: 0, pointerId: 1, bubbles: true }; };
    const rect = () => plan.querySelector('[data-bank="0"] rect');
    rect().dispatchEvent(new PointerEvent("pointerdown", at(0, -2)));
    plan.dispatchEvent(new PointerEvent("pointermove", at(12, -2)));
    plan.dispatchEvent(new PointerEvent("pointerup", at(12, -2)));
    const after = qrooms.level(0, 6);
    document.querySelector('[data-tool="turn"]').click();
    rect().dispatchEvent(new PointerEvent("pointerdown", at(12, -2)));
    plan.dispatchEvent(new PointerEvent("pointerup", at(12, -2)));
    return { after, bank: qrooms.pa().field.banks[0] };
  })()`);
  expect(moved.bank.at).toEqual([12, -2]);
  expect(moved.bank.yaw).toBeCloseTo(Math.PI / 12, 5);
  expect(Math.abs(moved.after - bank.before)).toBeLessThan(1);

  // a second stack: at the back left, its sound lands 4.3 m later, and later still on a freezing night than a hot one
  const late = await tab.eval<{ hot: number; cold: number }>(`(() => {
    qrooms.edit({ t: "stack", at: [8, -8], yaw: 0 });
    const hot = qrooms.delay(-10, 14)[1].ms;
    qrooms.edit({ t: "field", tempC: -10 });
    return { hot, cold: qrooms.delay(-10, 14)[1].ms };
  })()`);
  expect(late.hot).toBeCloseTo(((Math.hypot(18, 22) - Math.hypot(10, 22)) / 349) * 1000, 0);
  expect(late.cold - late.hot).toBeGreaterThan(0.5);

  // a captured venue whose ground rises 4 m in a ridge across the field 7 m out (its heights as groundMap reads them
  // off the splat): with the drawn bank gone and one stack again, the floor behind the ridge loses its highs the same way
  const ridge = { x0: -12, z0: -4, cell: 3, cols: 8, h: [...Array(8).fill(0), ...Array(8).fill(4), ...Array(8).fill(0)] };
  const lie = await tab.eval<{ before: number; after: number; ok: boolean; captured: boolean }>(`(() => {
    qrooms.edit({ t: "unbank", index: 0 }); qrooms.edit({ t: "unstack", index: 1 });
    const before = qrooms.level(0, 6);
    const ok = qrooms.edit({ t: "venue", venue: { src: "https://sharesplat.notryanquinn.workers.dev/s/0123456789abcdef0123.spz", scale: 1, at: [0, 0, 0], yaw: 0, land: ${JSON.stringify(ridge)} } }).ok;
    return { before, after: qrooms.level(0, 6), ok, captured: qrooms.pa().field.captured };
  })()`);
  expect([lie.ok, lie.captured]).toEqual([true, true]);
  expect(lie.before - lie.after).toBeGreaterThan(6);
});
