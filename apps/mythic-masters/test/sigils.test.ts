// The signs you trace to bind a beast, at the edges a hand meets: how unsteady is too unsteady, and that covering the
// page in ink is not tracing.
import { expect, test } from "bun:test";
import { pointsOf, SIGILS, trace, type P, type SigilId } from "../src/sigils.ts";

/** A hand that follows the sign, off it by a wave `off` units high, over `secs` a sign. */
function hand(id: SigilId, off: number, ease: number, boss = false, secs = 4) {
  const t = trace(id, ease, boss), strokes = pointsOf(id), n = strokes.flat().length;
  for (const s of strokes) { s.forEach(([x, y], i) => { const at: P = [x + off * Math.sin(i / 3), y + off * Math.cos(i / 3)]; if (i) t.move(...at); else t.down(...at); t.tick(secs / n); }); t.up(); }
  return t.state.done;
}

test("every sign can be drawn: a steady hand holds it at the line and on a boss, an unsteady one only once the beast is weak", () => {
  for (const id of SIGILS) expect({ id, line: hand(id, 2, 0), boss: hand(id, 2, 0, true), weak: hand(id, 9, 1), tooStrong: hand(id, 9, 0) === "held" }).toEqual({ id, line: "held", boss: "held", weak: "held", tooStrong: false });
});

test("a scribble over the whole ring runs dry before it holds, and a hand that waits too long does too", () => {
  for (const id of SIGILS) {
    const t = trace(id, 1, false);
    t.down(2, 2);
    for (let y = 2; y <= 98; y += 4) { t.move(98, y); t.move(2, y + 2); }
    expect([id, t.state.done]).toEqual([id, "dry"]);
  }
  const slow = trace("stone", 0, false);
  for (let i = 0; i < 100; i++) slow.tick(0.1);
  expect(slow.state.done).toBe("dry");
});
