// The Book weighs a fight before it starts (#5973 round 5): the foe's level against the level of the one you send in,
// in its own hand, and a warning when the foe stands far over you. The same words hang on the world's tag over a wild
// one, so a den far down the road says so before you walk into it. No DOM here; main.ts and world/view.ts draw it.
//
// Three takes on the wording (`?gap=a|b|c`), the same bands and numbers in each: a, the accountant; b, the gleeful
// one; c, the terse one.

/** A foe this many levels over you or more is "over": the fight will cost you. */
export const GAP_OVER = 3;
/** A foe this many levels over you or more is "far over": walk away (a region's trail climbs 8 levels). */
export const GAP_FAR = 8;

export const GAP_TAKES = ["a", "b", "c"] as const;
export type GapTake = (typeof GAP_TAKES)[number];
export const DEFAULT_GAP: GapTake = "a";

export type GapBand = "under" | "even" | "over" | "far";
/** How the foe's level sits against yours: under you by GAP_OVER or more, even, over, or far over. */
export const bandOf = (foe: number, you: number): GapBand => {
  const d = foe - you;
  return d >= GAP_FAR ? "far" : d >= GAP_OVER ? "over" : d <= -GAP_OVER ? "under" : "even";
};

const WORDS = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const levels = (n: number) => `${WORDS[n] ?? n} level${n === 1 ? "" : "s"}`;
/** The Book's line on a fight: foe `foe` at level `foeLv` against your `you` at `youLv`, with `behind` more of its team
 *  to come. It only weighs levels, and a level is a small thing, so it never says who will win. */
export function gapLine(take: GapTake, foe: string, foeLv: number, you: string, youLv: number, behind = 0): string {
  const line = weigh(take, foe, foeLv, you, youLv);
  return behind > 0 ? `${line} ${behind === 1 ? "One more waits" : `${(WORDS[behind] ?? `${behind}`).replace(/^./, (c) => c.toUpperCase())} more wait`} behind it.` : line;
}
function weigh(take: GapTake, foe: string, foeLv: number, you: string, youLv: number): string {
  const them = foe.includes(", ") ? foe : `The ${foe}`; // one with a title ("Brill's best, Jackalope") goes by it
  const band = bandOf(foeLv, youLv), d = levels(Math.abs(foeLv - youLv));
  if (take === "b") {
    return band === "far" ? `${them} is ${foeLv}. Your ${you} is ${youLv}. It stands ${d} over you! Oh, this will be short. Run, and I'll pretend I didn't see.`
      : band === "over" ? `${them} is ${foeLv}, your ${you} ${youLv}. It stands ${d} over you. It will hurt. I'll watch.`
      : band === "under" ? `${them} is ${foeLv}, your ${you} ${youLv}. It stands ${d} under you. Don't play with your food.`
      : `${them} is ${foeLv}, your ${you} ${youLv}. Even, on paper. How dull. Win anyway.`;
  }
  if (take === "c") {
    const vs = `Level ${foeLv} against your ${you}'s ${youLv}.`;
    return band === "far" ? `${vs} Too far. Turn back.` : band === "over" ? `${vs} It hits harder.` : band === "under" ? `${vs} Easy.` : `${vs} Even, on paper.`;
  }
  const vs = `${them}: level ${foeLv}. Your ${you}: level ${youLv}.`;
  return band === "far" ? `${vs} It stands ${d} over you. I don't bind corpses. Walk away and come back stronger.`
    : band === "over" ? `${vs} It stands ${d} over you. It will cost you.`
    : band === "under" ? `${vs} It stands ${d} under you. Don't dawdle.`
    : `${vs} Even, on paper. Paper doesn't bite.`;
}

/** The short warning on the world's tag over a wild one: only when it stands over your lead, else nothing. */
export function gapTag(take: GapTake, foeLv: number, youLv: number): string {
  const band = bandOf(foeLv, youLv), d = foeLv - youLv;
  if (band !== "far" && band !== "over") return "";
  if (take === "b") return band === "far" ? `${d} over you. Ha!` : `${d} over you. Ouch.`;
  if (take === "c") return band === "far" ? `+${d}: turn back` : `+${d}`;
  return band === "far" ? `${d} levels over you. Walk away.` : `${d} levels over you`;
}
