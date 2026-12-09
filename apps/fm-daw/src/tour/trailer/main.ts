// /trailer.html?cut=out|in (dev only, not in the build): the Quantum to stage trailer on a page of its own, for
// scripts/zoom-trailer.ts to step frame by frame. `?play=1` plays it in real time (silent) to look at it by eye.
// window.__trailer = { ready, seconds, frame(t) }.
import "../../brand.css";
import "./trailer.css";
import { CUTS } from "./scenes.ts";
import { mountTrailer, type Trailer } from "./zoom.ts";

declare global { interface Window { __trailer?: Trailer & { ready: true } } }

const q = new URLSearchParams(location.search), id = q.get("cut") === "in" ? "in" : "out";
const host = document.createElement("div");
host.className = "qt-page";
document.body.append(host);
const t = mountTrailer(host, CUTS[id]);
window.__trailer = { ...t, ready: true };
if (q.get("play") === "1") {
  const t0 = performance.now();
  const tick = () => { const s = (performance.now() - t0) / 1000; t.frame(s % t.seconds); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
