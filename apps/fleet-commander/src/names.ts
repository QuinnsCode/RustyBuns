// Every word a player reads for a faction, a hull or a wing lives here, so a naming pass (DESIGN.md "Taste calls",
// T3) is one file. The sim uses the ids on the left (side, kind, role); the page shows the words on the right.
// Our own setting: a navy of wedge destroyers against a ragged frontier rising. No borrowed names.

export type Side = "navy" | "rim";
export type ShipKind = "dreadnought" | "destroyer" | "frigate" | "sensor" | "corvette" | "cruiser" | "carrier" | "station" | "bulwark" | "minelayer" | "tender";
export type Role = "interceptor" | "bomber" | "escort" | "scout";

export const SIDE_NAME: Record<Side, string> = { navy: "The Duskwing Fleet", rim: "The Lumidian Liberation" };

export const SHIP_NAME: Record<ShipKind, string> = {
  dreadnought: "Sovereign-class dreadnought",
  destroyer: "Lance-class destroyer",
  frigate: "Anchor interdictor",
  sensor: "Argus sensor ship",
  corvette: "Lumidian corvette",
  cruiser: "Bastion cruiser",
  carrier: "Hive carrier",
  station: "Orbital bastion",
  bulwark: "Tidewall bulwark",
  minelayer: "Sower minelayer",
  tender: "Provender tender",
};

/** The navy's tenders, named as they are called in (`callTender`). The Liberation's take its ship names. */
export const TENDER_NAMES = ["Patience", "Long Haul", "Larder", "Quiet Hand", "Wellspring", "Ballast"] as const;

/** The Liberation captain holding each system of the chase (CHAIN, src/chase/campaign.ts), who hails you before its
 *  anchorage. Invented names, one a system. */
export const RIVAL_CAPTAIN = ["Captain Isra Venn", "Captain Tobiah Marsh", "Captain Odile Carro", "Captain Rook Haldane", "Commodore Sabine Achterberg"] as const;

/** A wing's craft by side: what the navy flies, and what the Liberation flies in the same job. */
export const CRAFT_NAME: Record<Side, Record<Role, string>> = {
  navy: { interceptor: "Dart", bomber: "Maul", escort: "Warden", scout: "Scob" },
  rim: { interceptor: "Hornet", bomber: "Lancer", escort: "Shrike", scout: "Moth" },
};

/** Call signs, handed out in order to the wings a ship launches. */
export const WING_CALLS: Record<Side, string[]> = {
  navy: ["Ash", "Iron", "Onyx", "Cinder", "Slate", "Ember", "Basalt", "Flint", "Jet"],
  rim: ["Gold", "Rust", "Moss", "Sable", "Tallow", "Copper", "Fern", "Amber"],
};

/** The commander's three gifts, read from the focus meter: seeing their next move, the trance over your pilots, and
 *  the voice every wing hears at once. */
export const POWER_NAME = { foresight: "Foresight", trance: "Fleet Trance", voice: "Command Voice" };

/** Your rank at each system of the chain (src/chase/campaign.ts CHAIN), one a system. */
export const RANKS = ["Recruit", "Strategist", "Officer", "Leader", "Commander"] as const;

/** Your career through the chase, one step per stretch of the chain: its first system and your rank there, who you are in the
 *  story scenes then (src/story/wardrobe.json, so their uniform is one `wears` line), and the scene that plays at its
 *  first battle. */
export const CAREER = [
  { id: "recruit", rank: RANKS[0], from: 0, person: "cast.recruit", scene: "drill-lesson" },
  { id: "engineer", rank: RANKS[2], from: 2, person: "cast.engineer", scene: "leapfrog" },
  { id: "strategist", rank: RANKS[4], from: 4, person: "cast.strategist", scene: "blackwing" },
] as const;
export type CareerStep = (typeof CAREER)[number];

/** Each system's film, before its first battle. The Core's is `the-long-run`, as the Vox's ship goes. */
export const SYSTEM_FILM: readonly (string | undefined)[] = ["alkatra", "byrne", "corvanth", "datrino"];

/** Where you stand in your career at `system` of the chain. */
export const careerAt = (system: number): CareerStep => CAREER.filter((s) => system >= s.from).at(-1) ?? CAREER[0];
