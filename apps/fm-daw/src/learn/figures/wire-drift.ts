// A copper wire from a battery's − end to its + end: the free electrons jitter fast at random and drift slowly toward
// +, while the push (the signal) sweeps the whole wire at once. The current arrow points the other way. Canvas 2D.
import type { MountFigure } from "./index.ts";

const CLAY = "#b5774a", PINE = "#2fb79c", INK = "#f4f1ea", DIM = "#8b9096", WIRE = "#3a2a1f";

export const mount: MountFigure = (el, { still }) => {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Electrons in a wire drift slowly toward the + end while the push sweeps the wire at once; the current arrow points the other way.");
  canvas.style.cssText = "display:block;width:100%;height:100%";
  el.append(canvas);
  const g = canvas.getContext("2d")!;
  // seeded dots, so a still frame is the same each time
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const dots = Array.from({ length: 70 }, () => ({ x: rnd(), y: rnd(), a: rnd() * 6.28 }));
  let w = 0, h = 0, raf = 0, t0 = performance.now();
  const size = () => {
    const r = el.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2);
    w = Math.max(1, r.width); h = Math.max(1, r.height);
    canvas.width = Math.round(w * k); canvas.height = Math.round(h * k);
    g.setTransform(k, 0, 0, k, 0, 0);
  };
  const arrow = (x0: number, x1: number, y: number, color: string, text: string) => {
    const dir = Math.sign(x1 - x0);
    g.strokeStyle = color; g.fillStyle = color; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x0, y); g.lineTo(x1 - dir * 10, y); g.stroke();
    g.beginPath(); g.moveTo(x1, y); g.lineTo(x1 - dir * 12, y - 7); g.lineTo(x1 - dir * 12, y + 7); g.closePath(); g.fill();
    g.font = "600 13px system-ui, sans-serif"; g.textAlign = "center";
    g.fillText(text, (x0 + x1) / 2, y - 10);
  };
  const draw = (sec: number) => {
    g.clearRect(0, 0, w, h);
    const pad = 44, top = h * 0.34, bot = h * 0.7, len = w - pad * 2;
    g.fillStyle = WIRE; g.fillRect(pad, top, len, bot - top);
    g.strokeStyle = CLAY; g.lineWidth = 2; g.strokeRect(pad, top, len, bot - top);
    // the push: a band that crosses the wire in a moment, again and again
    const front = ((sec * 0.9) % 1.6) / 1.6;
    if (!still) {
      const fx = pad + front * len, grad = g.createLinearGradient(fx - 60, 0, fx, 0);
      grad.addColorStop(0, "rgba(181,119,74,0)"); grad.addColorStop(1, "rgba(181,119,74,.55)");
      g.fillStyle = grad; g.fillRect(Math.max(pad, fx - 60), top, Math.min(60, fx - pad), bot - top);
    }
    // electrons: fast jitter, slow drift from − (left) to + (right)
    for (const d of dots) {
      const jx = Math.cos(d.a + sec * 9) * 5, jy = Math.sin(d.a * 1.7 + sec * 11) * 4;
      const x = pad + 8 + (((d.x + sec * 0.025) % 1) * (len - 16)) + jx, y = top + 8 + d.y * (bot - top - 16) + jy;
      g.fillStyle = PINE; g.beginPath(); g.arc(x, y, 4, 0, 6.283); g.fill();
    }
    g.fillStyle = INK; g.font = "700 22px system-ui, sans-serif"; g.textAlign = "center";
    g.fillText("−", pad / 2, (top + bot) / 2 + 7); g.fillText("+", w - pad / 2, (top + bot) / 2 + 7);
    arrow(pad + len * 0.3, pad + len * 0.7, top - 14, PINE, "electrons drift (slow)");
    arrow(pad + len * 0.7, pad + len * 0.3, bot + 34, CLAY, "conventional current");
    g.fillStyle = DIM; g.font = "12px system-ui, sans-serif";
    g.fillText(still ? "The push crosses the wire at a large part of the speed of light" : "The glow is the push: it crosses the wire at once", w / 2, h - 8);
  };
  const tick = (now: number) => { draw((now - t0) / 1000); raf = requestAnimationFrame(tick); };
  const ro = new ResizeObserver(() => { size(); if (still) draw(0); });
  ro.observe(el);
  size();
  if (still) draw(0); else raf = requestAnimationFrame(tick);
  return () => { cancelAnimationFrame(raf); ro.disconnect(); canvas.remove(); t0 = 0; };
};
