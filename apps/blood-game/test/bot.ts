// A player for the tests: heads for the nearest dark buoy and leans away from rocks in its way. It sees through the fog.
import type { Input, Night } from "../src/sim.ts";

export function bot(n: Night): Input {
  const dark = n.buoys.filter((b) => b.glow < 1).sort((a, b) => Math.hypot(a.x - n.x, a.y - n.y) - Math.hypot(b.x - n.x, b.y - n.y))[0];
  if (!dark) return { how: "none" };
  const far = Math.hypot(dark.x - n.x, dark.y - n.y);
  if (far < 3) return { how: "none" };
  let x = (dark.x - n.x) / far, y = (dark.y - n.y) / far;
  for (const r of n.rocks) {
    const dx = r.x - n.x, dy = r.y - n.y, d = Math.hypot(dx, dy), gap = d - r.r;
    const ahead = dx * x + dy * y;
    if (gap > 9 || ahead < 0 || d > far + r.r) continue;
    // Pass on the side the way already leans to.
    const side = Math.sign(x * dy - y * dx) || 1, k = (9 - gap) / 6;
    x += (side * dy / d) * k - (dx / d) * k * 0.5;
    y += (-side * dx / d) * k - (dy / d) * k * 0.5;
  }
  const len = Math.hypot(x, y) || 1;
  return { how: "way", x: x / len, y: y / len };
}
