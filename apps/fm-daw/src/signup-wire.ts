// The sign-up lists, read by both ends: the Lobby (src/lobby.ts) and the pages that post to /signup (the full card,
// src/ui/Full.tsx, the free-limit card, src/dj/waitlist.ts, and the lessons' card, src/ask-lessons.ts). No Bun or DOM in here.
import { arr, check, int, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";

/** "full": every room was taken. "paid": someone who hit a free limit and wants the paid plan when it comes.
 *  "learn": someone who wants the locked lessons, with what they want to learn. */
export const LISTS = ["full", "paid", "learn"] as const;
export type List = (typeof LISTS)[number];
/** What someone can ask to learn: the Learn paths (src/paths.ts ids), then what has no lessons yet. */
export const WANTS = [
  ["setup", "Setting up real gear"], ["ee", "Electronics"], ["physics", "Physics"], ["boards", "Making circuit boards"],
  ["mixing", "Sound and mixing"], ["events", "Running an event"], ["kids", "Lessons for kids"],
] as const;
export type Want = (typeof WANTS)[number][0];
/** What an ask for lessons says besides the email: the ticks, and a line in their own words. */
export const Ask = obj({ wants: arr(oneOf(WANTS.map(([w]) => w)), WANTS.length, { drop: true }), note: str(500, { min: 0, dflt: "" }) });
export type Ask = Of<typeof Ask>;

/** What POST /signup answers: your place on that list, or why not. */
export const SignupReply = obj({ place: opt(int(1, 1_000_000)), error: opt(str(200)) });
export type SignupReply = Of<typeof SignupReply>;

/** Put `email` on `list` (once: a second try answers the same place). */
export async function signUp(email: string, room: string, list: List = "full", ask?: Ask): Promise<{ place: number } | { error: string }> {
  try {
    const r = await fetch("/signup", { method: "POST", body: JSON.stringify({ email, room, list, ask }) });
    let v: unknown = null;
    try { v = await r.json(); } catch { /* not JSON */ }
    const got = check(SignupReply, v) ?? {};
    if (got.place) return { place: got.place };
    return { error: got.error ?? (r.status === 429 ? "Too many tries, wait a minute" : "That didn't go through") };
  } catch { return { error: "That didn't go through" }; }
}
