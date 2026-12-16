// /trailer.html?cut=out|in (dev only, not in the build): the Quantum to stage trailer on a page of its own, for
// scripts/zoom-trailer.ts to step frame by frame. `?play=1` plays it in real time (silent) to look at it by eye.
// window.__trailer = { ready, seconds, frame(t) }, set once the parks' ground (@rustybuns/terrain) has loaded.
// `?show=canopy` or `?show=tent` shows a piece of the Lakeside Gathering on its own instead (place-view.ts): window.__place.
import "../../brand.css";
import "./trailer.css";
import { loadZone, type ZoneData } from "@rustybuns/terrain";
import { showPlace, type PlaceView } from "./place-view.ts";
import { CUTS, LOCALES } from "./scenes.ts";
import { mountTrailer, type Trailer } from "./zoom.ts";

declare global { interface Window { __trailer?: Trailer & { ready: true }; __place?: PlaceView & { ready: true } } }

const q = new URLSearchParams(location.search), id = q.get("cut") === "in" ? "in" : "out";
const host = document.createElement("div");
host.className = "qt-page";
document.body.append(host);
/** Run `frame` on the page's own clock, round and round `seconds`. */
const play = (frame: (t: number) => void, seconds: number) => {
  const t0 = performance.now();
  const tick = () => { frame(((performance.now() - t0) / 1000) % seconds); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
};
const show = q.get("show");
if (show === "canopy" || show === "tent") {
  const c = await showPlace(host, show, q.get("view"));
  window.__place = { ...c, ready: true };
  if (q.get("play") === "1") play(c.frame, 3600);
} else {
  // the Event's places stand on real park ground: load it before the first frame, so every frame has it
  const zones: Record<string, ZoneData> = {};
  await Promise.all(LOCALES.map((l) => loadZone(l.zone).then((z) => { zones[l.zone] = z; }, () => {})));
  const t = mountTrailer(host, CUTS[id], zones);
  window.__trailer = { ...t, ready: true };
  if (q.get("play") === "1") play(t.frame, t.seconds);
}
