// The Book says the bind rules itself (#5973 round 6): what ink is, how far to wear a foe down, and how a try went, in
// its own hand on the scrap of paper under the bind box, not as plain words in the HUD. The first fight with ink on a
// journey it says what ink is. No DOM here; main.ts draws it.
//
// Binding is a sign traced close enough (src/sigils.ts), so there are no odds to say: it says when it can be tried, that
// a weaker foe forgives a worse hand, and that a knockout can't be bound, before you are at the line as well as after.
//
// Three takes on the wording (`?ink=a|b|c`), the same rules and numbers in each: a, the accountant; b, the gleeful
// one; c, the terse one.
export const INK_TAKES = ["a", "b", "c"] as const;
export type InkTake = (typeof INK_TAKES)[number];
export const DEFAULT_INK: InkTake = "a";

/** What the Book has to say about binding right now: a try just went one way, or what to do next. "elusive": a region's
 *  boss met away from its lair, which no ink holds yet (journey.ts `elusive`). */
export type InkSay = "wear" | "now" | "early" | "tore" | "spent" | "full" | "elusive";
export interface InkCtx {
  /** The press that opens the Book at its middle ("B"). */
  key: string;
  /** Health under which it can be tried, in percent (45, or 30 for a boss). */
  pct: number;
  /** Drops left this fight, and the drops a fight starts with. */
  left: number;
  drops: number;
  /** How many the Book holds in all. */
  max: number;
  /** How many signs this one takes. */
  signs: number;
}
const drops = (n: number) => `${n} drop${n === 1 ? "" : "s"}`, signs = (n: number) => (n === 1 ? "its sign" : `its ${["", "", "two", "three", "four"][n] ?? n} signs`);

/** What ink is, said once a journey: the Book's first word on binding. */
export function inkFirst(take: InkTake, c: InkCtx): string {
  if (take === "b") return `My ink! ${drops(c.drops)} a fight to draw with, and I count every one. Press ${c.key} too early and I won't open.`;
  if (take === "c") return `Ink draws the sign. The sign binds. ${drops(c.drops)} a fight.`;
  return `This is my ink: ${drops(c.drops)} a fight to draw a sign with, and none on one still too strong.`;
}

/** The Book's line on binding for `say`. */
export function inkLine(take: InkTake, say: InkSay, c: InkCtx): string {
  const { key, pct, left, max } = c, its = signs(c.signs);
  if (take === "b") {
    return say === "elusive" ? `Ooh, that one! But not here. My ink only takes it once you have beaten it in its own lair.`
      : say === "wear" ? `Not yet. Bleed it under ${pct}%, then draw me ${its}. Knock it out and I get nothing!`
      : say === "now" ? `Now! ${key}, and draw ${its}. The weaker it is, the worse you may scribble. Not a corpse!`
      : say === "early" ? `Too much fight in it: over ${pct}% no sign holds. Ha!`
      : say === "tore" ? `It tore free! Messy. ${drops(left)} left. Weaken it and I'll forgive more.`
      : say === "spent" ? `Dry. You spent my ink. Win it or lose it.`
      : `I'm full: ${max}. Let one go on the line-up page first.`;
  }
  if (take === "c") {
    return say === "elusive" ? `Not here. Beat it in its own lair first.`
      : say === "wear" ? `Under ${pct}%, then ${key}. Draw ${its}. Not out cold.`
      : say === "now" ? `${key}. Draw ${its}. Not out cold.`
      : say === "early" ? `Never over ${pct}%.`
      : say === "tore" ? `Tore free. ${drops(left)} left.`
      : say === "spent" ? `Ink spent.`
      : `Full at ${max}. Release one.`;
  }
  return say === "elusive" ? `It is only passing through. My ink won't hold it until you have beaten it in its own lair. Drive it off.`
    : say === "wear" ? `Under ${pct}%, press ${key} and draw ${its}. Don't knock it out: that I can't bind.`
    : say === "now" ? `Press ${key} and draw ${its}. The weaker it is, the less I mind your hand. It can't be bound knocked out.`
    : say === "early" ? `It has too much fight in it: over ${pct}% no sign of mine holds. Don't knock it out.`
    : say === "tore" ? `It tore free. ${drops(left)} left. Wear it lower, not out, and I will forgive a worse hand.`
    : say === "spent" ? `The ink is spent. Beat it now, or lose it.`
    : `I hold ${max}. Release one from the line-up page first.`;
}
