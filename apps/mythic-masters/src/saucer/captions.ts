// Where a grey's line sits in Tape 1: over the head that is saying it, its inner edge at that head, so the window, the
// saucer and the other one stay clear. A phone is too narrow for that: there it goes over both heads, and over the
// window if that is behind it. Heads come from src/saucer.ts (`heads`), as shares of the view.
import type { Seat } from "../director.ts";

/** A head in the picture, in pixels: its middle, and half its height. */
export interface Head { x: number; y: number; r: number }
/** The two greys' heads, and in the saucer the round window behind them. */
export interface Heads { grey: Head; other: Head; window: Head | null }
interface Box { w: number; h: number }
/** A phone held upright, by its width. */
const PHONE = 700;
/** The buttons in the top right corner: how far in and down they reach. */
const BUTTONS = { w: 70, h: 112 };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The caption's corner and its tail's place along it, for `who` talking in a `view`; `size` lays the words out in a width. */
export function placeCaption(view: Box, who: "grey" | "other", heads: Heads, size: (width: number) => Box) {
  const me = heads[who], left = who === "grey", phone = view.w < PHONE;
  const crown = (o: Head) => o.y - o.r * 1.2, room = phone ? view.w - 24 : Math.min(420, view.w * 0.3);
  const over = (width: number) => {
    const box = size(width); let top = (phone ? Math.min(crown(heads.grey), crown(heads.other)) : crown(me)) - 14 - box.h;
    const w = heads.window; if (phone && w && top < w.y + w.r) top = Math.min(top, w.y - w.r - 8 - box.h);
    return { ...box, top: Math.max(10, top) };
  };
  let box = over(room), x = phone ? (left ? 12 : view.w - 12 - box.w) : left ? me.x + me.r - box.w : me.x - me.r;
  if (box.top < BUTTONS.h && x + box.w > view.w - BUTTONS.w) { if (phone) { box = over(view.w - BUTTONS.w - 12); x = 12; } else x = view.w - BUTTONS.w - box.w; }
  x = clamp(x, 12, view.w - 12 - box.w);
  return { left: Math.round(x), top: Math.round(box.top), width: box.w, tail: Math.round(clamp(me.x - x, 16, box.w - 16)) };
}

/** How far (px) either head drifts before the caption follows: words that never sit still can't be read. */
const DRIFT = 18;
const NOBODY: Head = { x: 0, y: 0, r: 0 };
/** Past this the picture was cut, not moved: the caption goes there at once. */
const CUT = 90;
let sat = { said: "", grey: NOBODY, other: NOBODY, w: 0, h: 0 };
const apart = (a: Head, b: Head) => Math.hypot(a.x - b.x, a.y - b.y);
/** Seats the caption `cap` for this frame. Only a grey's line is placed here; the rest stay where the stylesheet has them. */
export function sitCaption(cap: HTMLElement, seat: Seat, heads: Heads | null) {
  cap.dataset.seat = seat;
  if (cap.hidden || !heads || (seat !== "grey" && seat !== "other")) { if (sat.said) { sat.said = ""; cap.classList.remove("drift"); cap.removeAttribute("style"); } return; }
  const w = innerWidth, h = innerHeight, px = (o: Head): Head => ({ x: o.x * w, y: o.y * h, r: o.r * h }), all = { grey: px(heads.grey), other: px(heads.other), window: heads.window && px(heads.window) }, said = cap.dataset.said ?? "", same = said === sat.said && w === sat.w && h === sat.h;
  if (same && apart(all.grey, sat.grey) < DRIFT && apart(all.other, sat.other) < DRIFT) return;
  const drifts = same && apart(all.grey, sat.grey) < CUT && apart(all.other, sat.other) < CUT;
  sat = { said, ...all, w, h };
  const at = placeCaption({ w, h }, seat, all, (width) => { cap.style.maxWidth = `${Math.floor(width)}px`; return { w: cap.offsetWidth, h: cap.offsetHeight }; });
  cap.classList.toggle("drift", drifts); cap.style.left = `${at.left}px`; cap.style.top = `${at.top}px`; cap.style.setProperty("--tail", `${at.tail}px`);
}
