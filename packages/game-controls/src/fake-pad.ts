// A pretend gamepad for tests. In a page test, put it there before the game loads and drive it from outside:
//   await tab.eval(`window.__pad = (${fakePad.toString()})(), 1`)
//   await tab.eval(`__pad.tap(0)`)
// So this function must stand alone: nothing from outside its own body.

/** Standard-layout numbers: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 Back, 9 Start, 10 L3, 11 R3, 12-15 d-pad up, down, left, right. */
export function fakePad() {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
  const axes = [0, 0, 0, 0];
  const rumbles: { strong: number; weak: number; ms: number }[] = [];
  const pad = {
    connected: true, id: "Fake pad", index: 0, mapping: "standard", timestamp: 0, axes, buttons,
    vibrationActuator: {
      playEffect(_type: string, p: { duration: number; strongMagnitude: number; weakMagnitude: number }) {
        rumbles.push({ strong: p.strongMagnitude, weak: p.weakMagnitude, ms: p.duration });
        return Promise.resolve("complete");
      },
      reset: () => Promise.resolve("complete"),
    },
  };
  if (typeof navigator !== "undefined") Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [pad] });
  const set = (i: number, on: boolean) => { const b = buttons[i]; if (b) b.pressed = b.touched = on, b.value = on ? 1 : 0; };
  // Two frames each way, so a game that polls once a frame sees the press and the letting go.
  const frames = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
  return {
    pad, rumbles,
    hold: (i: number) => set(i, true),
    release: (i: number) => set(i, false),
    async tap(i: number) { set(i, true); await frames(); set(i, false); await frames(); },
    /** Sticks from -1 to 1; y is positive pushed down. */
    left(x: number, y: number) { axes[0] = x, axes[1] = y; },
    right(x: number, y: number) { axes[2] = x, axes[3] = y; },
  };
}
