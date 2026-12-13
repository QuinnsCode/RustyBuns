// The lore corpus (docs/UNDERGROUND.md, docs/LORE.md): for each cryptid, the papers the world has written about it.
// One file per cryptid, content/lore/<id>.json: documents in the voices of the people who chase it (an Office file, an
// Institute note, a Lamplighter log, an Underkin song, a Deepcut memo, a believer's letter, the real folklore), the
// pictures that go with them (Wikimedia Commons, free licences only, credited) and the threads that tie it to each
// group. `bun scripts/lore.ts` checks every file and writes docs/LORE.md with the climb's score.
// No DOM, no three.js: the Compendium can read it later without pulling the world in.
import { arr, obj, oneOf, opt, str, type Of } from "@rustybuns/util/guard";

/** Everyone who can write or hold a paper about a cryptid. The three factions (docs/FACTIONS.md), the two groups under
 *  the ground (docs/UNDERGROUND.md), the eight societies (content/society-*.json), the believers at the campfires, Gary,
 *  and `folk`: the real tellers, for the tale as it was told before the game. */
export const ORGS = [
  "office", "institute", "lamplighters",
  "underkin", "deepcut",
  "salt-and-ember", "bell-founders", "ice-cutters", "wild-comb", "ship-graveyards", "long-shadow", "lamp-oil", "unmarked-trains",
  "believers", "gary", "folk",
] as const;
export type Org = (typeof ORGS)[number];
/** The two groups this corpus is growing: the friendly cave folk and the company taking their caves. */
export const UNDERGROUND: readonly Org[] = ["underkin", "deepcut"];

/** What a paper is. Each group writes its own kinds; `tale` is the real folklore, with its sources. */
export const KINDS = [
  "tale",          // folk: the legend as people told it, with where it was written down
  "file",          // office: a case file, a form, a seizure order
  "note",          // institute: a field note, a protocol, a specimen sheet
  "log",           // lamplighters: a radio log, a night-boat manifest
  "song",          // underkin: a road song, a house-name, a count of who is safe
  "memo",          // deepcut: a site memo, a clearance order, an assay sheet
  "letter",        // a society or a believer camp writing to someone
  "clipping",      // a newspaper cutting, in-world or real
  "tape",          // Gary's narration
] as const;
export type Kind = (typeof KINDS)[number];

/** Where in the world a paper says the cryptid is now, as far as the writer knows. */
export const FATES = ["free", "hidden", "moved", "penned", "tested", "missing", "unknown"] as const;

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const Doc = obj({
  id: str(48, { re: ID }),
  kind: oneOf(KINDS),
  from: oneOf(ORGS),
  /** Who wrote it, as the paper signs it ("Agent Quist", "Granny Tallow", "Site office, Seam 4"). */
  by: str(80, { min: 1 }),
  title: str(100, { min: 1 }),
  /** When, in the world's own words: "October 1966", "the third winter of the lease". */
  when: str(60, { min: 1 }),
  text: str(1400, { min: 40 }),
  /** A `tale`'s real sources, by author and title. Any paper may cite one. */
  sources: opt(arr(str(200, { min: 3 }), 6)),
});
export type Doc = Of<typeof Doc>;

/** A picture to show with the papers: a file on Wikimedia Commons, under a free licence. `bun scripts/lore.ts --photos`
 *  fills in the credit from Commons and refuses a licence we may not show; the picture itself is fetched, not committed. */
export const Photo = obj({
  /** The Commons file title, "File:..." */
  file: str(300, { re: /^File:.+\.(jpe?g|png|tiff?|gif|webp)$/i }),
  /** What it shows, as a caption under it. */
  what: str(240, { min: 3 }),
  /** place: where it was seen; art: an old drawing or print of it; kin: a real animal it is mistaken for. */
  kind: oneOf(["place", "art", "kin"] as const),
  page: opt(str(1000)),
  artist: opt(str(300)),
  license: opt(str(100)),
});
export type Photo = Of<typeof Photo>;

/** How the cryptid is tied to one group, in a sentence: what the group wants with it, has done, or owes it. */
export const Tie = obj({ org: oneOf(ORGS), how: str(300, { min: 10 }) });

export const Lore = obj({
  id: str(48, { re: ID }),
  /** Where it stands under the ground: free, hidden by the Underkin, penned by Deepcut, and so on. */
  fate: oneOf(FATES),
  /** The playable region's cave (src/world/caves.ts, 1-8) or an under-road in the south it is tied to, if any. */
  cave: opt(obj({ region: str(64, { re: ID }), how: str(300, { min: 10 }) })),
  docs: arr(Doc, 16, { min: 1 }),
  photos: arr(Photo, 8),
  ties: arr(Tie, 10, { min: 1 }),
});
export type Lore = Of<typeof Lore>;

/** One cryptid's marks on the climb, two points each, ten in all:
 *  papers (3 or more documents), voices (3 or more different writers' groups), folk (a real tale with a source),
 *  under (a tie or a paper from the Underkin or Deepcut), photos (2 or more pictures with a free licence credited). */
export function score(l: Lore): { papers: boolean; voices: boolean; folk: boolean; under: boolean; photos: boolean; total: number } {
  const papers = l.docs.length >= 3;
  const voices = new Set(l.docs.map((d) => d.from)).size >= 3;
  const folk = l.docs.some((d) => d.from === "folk" && d.kind === "tale" && (d.sources?.length ?? 0) > 0);
  const under = l.ties.some((t) => UNDERGROUND.includes(t.org)) || l.docs.some((d) => UNDERGROUND.includes(d.from));
  const photos = l.photos.filter((p) => p.license && p.artist).length >= 2;
  const total = [papers, voices, folk, under, photos].filter(Boolean).length * 2;
  return { papers, voices, folk, under, photos, total };
}
