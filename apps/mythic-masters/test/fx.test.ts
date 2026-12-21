import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { MAX_LIVE_PHONE, MoveFx } from "../src/fx.ts";
import { creature } from "../src/roster.ts";
import { frames, head, held, IDLE, newMatch, step, type Input, type Match, type State } from "../src/sim.ts";

// The effects are judged by eye in a fight; what a test can hold is that the right moments make particles, that
// they die, and that a long fight reuses them instead of filling the scene.
const hold = (i: Partial<Input>): Input => ({ ...IDLE, ...i });
const dragon = creature("red-dragon"), devil = creature("jersey-devil");
function rig(a = dragon, b = devil) {
  const scene = new THREE.Scene(), fx = new MoveFx(scene, mulberry32(7)), m = newMatch(a, b);
  const live = () => scene.children.filter((o) => o.visible).length;
  const tick = (inputs: [Input, Input] = [IDLE, IDLE]) => { step(m, inputs); fx.events(m, m.events); fx.draw(m); fx.update(1 / 60); };
  return { scene, fx, m, live, tick };
}
/** Run `m` until fighter 0 is in `state`, then `more` ticks further. */
function until(r: ReturnType<typeof rig>, inputs: [Input, Input], state: State, more = 0) {
  for (let t = 0; t < 120 && r.m.f[0].state !== state; t++) r.tick(inputs);
  expect(r.m.f[0].state).toBe(state);
  for (let t = 0; t < more; t++) r.tick(inputs);
}

describe("move effects", () => {
  test("a beast standing still sheds its element, a held charge gathers more, and it all dies away", () => {
    const r = rig();
    for (let t = 0; t < 30; t++) r.tick();
    const idle = r.live();
    expect(idle).toBeGreaterThan(2); // the auras, plus ember motes
    until(r, [hold({ heavy: true }), IDLE], "attack", frames(r.m.f[0].moves.heavy).startup + 20);
    expect(held(r.m.f[0])).toBeGreaterThan(0);
    expect(r.live()).toBeGreaterThan(idle);
    for (let t = 0; t < 120; t++) r.tick(); // let go: the slam lands and the beast recovers
    for (let t = 0; t < 200; t++) r.fx.update(1 / 60);
    expect(r.live()).toBeLessThanOrEqual(2); // only the two auras stay
  });

  test("a fight where only the foe swung, or only the foe guarded, is cleared for the next one (#8259: Rematch and Run back did nothing)", () => {
    const r = rig(creature("squonk"), creature("hodag"));
    for (let t = 0; t < 10; t++) r.tick([IDLE, hold({ heavy: true })]);
    expect(r.m.f[1].act?.move.slot).toBe("heavy");
    expect(() => r.fx.clear()).not.toThrow();
    const g = rig(creature("squonk"), creature("hodag"));
    for (let t = 0; t < 10; t++) g.tick([IDLE, hold({ guard: true })]);
    expect(g.m.f[1].state).toBe("guard");
    expect(() => g.fx.clear()).not.toThrow();
  });

  test("a long fight pools its particles: the scene stops growing", () => {
    const r = rig();
    const bots = (m: Match): [Input, Input] => [hold({ light: m.tick % 20 < 10, heavy: m.tick % 50 === 0, special: m.tick % 70 === 0 }), hold({ light: m.tick % 15 < 8 })];
    for (let t = 0; t < 400; t++) r.tick(bots(r.m));
    const grown = r.scene.children.length;
    for (let t = 0; t < 400; t++) r.tick(bots(r.m));
    expect(r.scene.children.length).toBeLessThanOrEqual(grown + 20);
    expect(r.scene.children.length).toBeLessThan(900);
  });

  test("a column is drawn at its tip as it reaches out, and clear() hides everything", () => {
    const r = rig();
    r.m.f[0].energy = 100;
    until(r, [hold({ special: true }), IDLE], "attack", frames(r.m.f[0].moves.special).startup + 2);
    expect(r.m.areas.map((a) => a.d.shape)).toEqual(["column"]);
    const tip = head(r.m.areas[0]!);
    const near = r.scene.children.filter((o) => o.visible && o.position.distanceTo(new THREE.Vector3(tip.x, tip.y, tip.z)) < 0.01);
    expect(near.length).toBeGreaterThanOrEqual(2); // the core and its glow
    r.fx.clear();
    expect(r.live()).toBe(0);
  });

  test("holding guard wears a shell of the beast's own field, and it goes when the guard drops", () => {
    const r = rig();
    // the shell is the one visible sphere wrapped round the body at its height; ember motes are far smaller
    const shell = () => r.scene.children.find((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.visible && o.geometry.type === "SphereGeometry" && o.scale.y > 0.5);
    for (let t = 0; t < 5; t++) r.tick();
    expect(shell()).toBeUndefined();
    until(r, [hold({ guard: true }), IDLE], "guard", 3);
    const g = shell()!;
    expect(g).toBeDefined();
    for (let t = 0; t < 4; t++) r.tick();
    expect(shell()).toBeUndefined();
  });

  test("a phone's smaller cap holds the live particles down in a busy fight", () => {
    const scene = new THREE.Scene(), fx = new MoveFx(scene, mulberry32(7), MAX_LIVE_PHONE), m = newMatch(dragon, devil);
    for (let t = 0; t < 600; t++) {
      step(m, [hold({ light: t % 20 < 10, heavy: t % 50 === 0, special: t % 70 === 0 }), hold({ light: t % 15 < 8 })]);
      fx.events(m, m.events); fx.draw(m); fx.update(1 / 600);
    }
    expect(scene.children.filter((o) => o.visible).length).toBeLessThanOrEqual(MAX_LIVE_PHONE + 12);
  });

});
