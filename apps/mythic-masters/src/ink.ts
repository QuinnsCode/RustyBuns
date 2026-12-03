// The Book says the bind rules itself (#5973 round 6): what ink is, how far to wear a foe down, and how a try went, in
// its own hand on the scrap of paper under the bind box, not as plain words in the HUD. The first fight with ink on a
// journey it says what ink is. No DOM here; main.ts draws it.
//
// Three takes on the wording (`?ink=a|b|c`), the same rules and numbers in each: a, the accountant; b, the gleeful
// one; c, the terse one.

export const INK_TAKES = ["a", "b", "c"] as const;
export type InkTake = (typeof INK_TAKES)[number];
export const DEFAULT_INK: InkTake = "a";

/** What the Book has to say about binding right now: a try just went one way, or what to do next. */
export type InkSay = "wear" | "now" | "early" | "tore" | "spent" | "full";
export interface InkCtx {
  /** The press that binds ("B"). */
  key: string;
  /** Health under which a try can hold, in percent (45, or 30 for a boss). */
  pct: number;
  /** Drops left this fight, and the drops a fight starts with. */
  left: number;
  drops: number;
  /** How many the Book holds in all. */
  max: number;
}

const drops = (n: number) => `${n} drop${n === 1 ? "" : "s"}`;

/** What ink is, said once a journey: the Book's first word on binding. */
export function inkFirst(take: InkTake, c: InkCtx): string {
  if (take === "b") return `My ink! ${drops(c.drops)} a fight to bind with, and I count every one. Press ${c.key} too early and I won't waste a drop.`;
  if (take === "c") return `Ink binds. ${drops(c.drops)} a fight. ${c.key} on a weak one spends one.`;
  return `This is my ink: ${drops(c.drops)} a fight to bind what you fight, and none on one still too strong.`;
}

/** The Book's line on binding for `say`. */
export function inkLine(take: InkTake, say: InkSay, c: InkCtx): string {
  const { key, pct, left, max } = c;
  if (take === "b") {
    return say === "wear" ? `Not yet. Bleed it under ${pct}%, then ${key}, and I'll drink it in.`
      : say === "now" ? `Now! ${key}, before it drops. I don't bind corpses.`
      : say === "early" ? `Too much fight in it. Under ${pct}%, I said. Ha!`
      : say === "tore" ? `It tore free! ${drops(left)} left. Again.`
      : say === "spent" ? `Dry. You spent my ink. Win it or lose it.`
      : `I'm full: ${max}. Let one go on the line-up page first.`;
  }
  if (take === "c") {
    return say === "wear" ? `Under ${pct}%, then ${key}.`
      : say === "now" ? `Now. ${key}.`
      : say === "early" ? `Not yet. Under ${pct}%.`
      : say === "tore" ? `Tore free. ${drops(left)} left.`
      : say === "spent" ? `Ink spent.`
      : `Full at ${max}. Release one.`;
  }
  return say === "wear" ? `Wear it under ${pct}% and I'll spend a drop on it. Press ${key} then.`
    : say === "now" ? `It's weak enough. ${key} now, before it drops: I can't bind one knocked out.`
    : say === "early" ? `It has too much fight in it for my ink. Under ${pct}%, I said.`
    : say === "tore" ? `It tore free. ${drops(left)} left.`
    : say === "spent" ? `The ink is spent. Beat it now, or lose it.`
    : `I hold ${max}. Release one from the line-up page first.`;
}
