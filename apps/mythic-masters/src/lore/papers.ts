// A cryptid's papers on its folio (#7798 round 10): the lore corpus (corpus.ts) laid into the Book as the world wrote
// it. The tale first, as people told it, with its sources; then each group's paper in its own hand (an Office file
// typed and stamped, an Underkin song, a Deepcut memo, a believer's letter); then the credited pictures from Commons.
// Pure: a string of HTML from a Lore, so a test reads it without a page.
import { esc } from "@rustybuns/util";
import { REGIONS } from "../regions.ts";
import { CAVES } from "../world/caves.ts";
import { Lore, UNDERGROUND, type Doc, type Org, type Photo } from "./corpus.ts";

/** Who signs for each group, as the Book names them. */
export const ORG_NAME: Record<Org, string> = {
  office: "Office of Unlisted Fauna", institute: "Halloway Institute", lamplighters: "The Lamplighters",
  underkin: "The Underkin", deepcut: "The Deepcut Company",
  "salt-and-ember": "The Salt and Ember Society", "bell-founders": "The Bell-Founders", "ice-cutters": "The Ice-Cutters' Union",
  "wild-comb": "Beekeepers of the Wild Comb", "ship-graveyards": "The Ship Graveyards", "long-shadow": "The Lodge of the Long Shadow",
  "lamp-oil": "The Lamp-Oil Merchants", "unmarked-trains": "The Unmarked Trains",
  believers: "The campfire believers", gary: "Gary, on tape", folk: "As it was told",
};

/** Where it is now, in the Book's words. */
const FATE: Record<Lore["fate"], string> = {
  free: "Free. Nobody holds it.", hidden: "Hidden by the Underkin.", moved: "Moved on. Somebody walked it somewhere safer.",
  penned: "Penned by the Deepcut Company.", tested: "In a Deepcut test pen.", missing: "Missing. The papers lose it here.",
  unknown: "Nobody knows.",
};

const paras = (t: string) => t.split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, "<br/>")}</p>`).join("");

/** A Commons picture at a small width, straight from Commons (nothing is committed). */
export const thumb = (p: Photo, width = 360) =>
  `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(p.file.replace(/^File:/, "").replace(/ /g, "_"))}?width=${width}`;

/** The cave whose papers are still sealed for this cryptid (#7700): its region's cave, by name, until the bearer has been
 *  down it (`been`: the journey's sights, where a cave mouth is marked on the way in). Undefined once it is open, or when
 *  its region has no cave to go down yet, so nothing is sealed for good. */
export function sealedBy(l: Lore, been: readonly string[]): string | undefined {
  const n = REGIONS.find((g) => g.id === l.cave?.region)?.n;
  const c = n === undefined ? undefined : [...CAVES.values()].find((k) => k.n === n);
  return c && !been.includes(c.id) ? c.name : undefined;
}

function paper(d: Doc, i: number, sealed?: string): string {
  if (sealed && UNDERGROUND.includes(d.from)) return `<article class="doc k-${d.kind} o-${d.from} sealed" style="--tilt:${((i * 37) % 7) - 3}" data-doc="${esc(d.id)}" data-sealed><header><span class="org">${esc(ORG_NAME[d.from])}</span><span class="when">${esc(d.when)}</span></header><h4>${esc(d.title)}</h4><p class="lock">Sealed. It opens once you have been down ${esc(sealed.replace(/^The /, "the "))}.</p></article>`;
  const head = d.kind === "tale"
    ? `<h4>${esc(d.title)}</h4><p class="by">${esc(d.by)}. ${esc(d.when)}.</p>`
    : `<header><span class="org">${esc(ORG_NAME[d.from])}</span><span class="when">${esc(d.when)}</span></header><h4>${esc(d.title)}</h4><p class="by">${esc(d.by)}</p>`;
  const src = d.sources?.length ? `<p class="sources">Written down in: ${d.sources.map(esc).join("; ")}.</p>` : "";
  return `<article class="doc k-${d.kind} o-${d.from}" style="--tilt:${((i * 37) % 7) - 3}" data-doc="${esc(d.id)}">${head}<div class="text">${paras(d.text)}</div>${src}</article>`;
}

function picture(p: Photo): string {
  const credit = p.artist && p.license ? `${esc(p.artist)}, ${esc(p.license)}` : "credit not filled in";
  const link = p.page ? `<a href="${esc(p.page)}" target="_blank" rel="noopener">Wikimedia Commons</a>` : "Wikimedia Commons";
  return `<figure class="pin k-${p.kind}"><img src="${esc(thumb(p))}" alt="${esc(p.what)}" loading="lazy" decoding="async" referrerpolicy="no-referrer"/><figcaption>${esc(p.what)}<small>${credit}, ${link}</small></figcaption></figure>`;
}

/** About how tall a paper stands on a leaf, in px: its head and margins, then a line for each ~62 characters. */
const tall = (d: Doc) => 110 + d.text.split("\n").reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 62)), 0) * 22;
/** About how tall the pictures stand: two pins a row on one leaf, under their heading. */
const pinsTall = (n: number) => (n ? 50 + Math.ceil(n / 2) * 290 : 0);

/** How the slips go over the two leaves (#7815 round 11): in reading order, the Underkin's songs last, cut where the
 *  left leaf and the right (with the pictures under it) come out nearest the same height, so neither half-page sits
 *  empty. Returns the slips for each leaf. */
export function leaves(rest: Doc[], photos: number): [Doc[], Doc[]] {
  const order = [...rest.filter((d) => d.kind !== "song"), ...rest.filter((d) => d.kind === "song")];
  const h = order.map(tall), total = h.reduce((a, b) => a + b, 0) + pinsTall(photos);
  let best = 0, gap = Infinity, left = 0;
  for (let k = 0; k <= order.length; k++) {
    const g = Math.abs(left - (total - left));
    if (g < gap) { gap = g; best = k; }
    left += h[k] ?? 0;
  }
  return [order.slice(0, best), order.slice(best)];
}

/** The Papers section of a folio. A beast only seen shows its tale and that more is on file; a bound one shows all,
 *  but the Underkin's and Deepcut's stay sealed while `sealed` names the cave not yet gone down (sealedBy). */
export function papersOf(l: Lore, seen: boolean, sealed?: string): string {
  const tale = l.docs.filter((d) => d.kind === "tale"), rest = l.docs.filter((d) => d.kind !== "tale");
  const groups = [...new Set(rest.map((d) => d.from))];
  const fate = `<p class="fate"><b>Where it is now:</b> ${esc(FATE[l.fate])}${l.cave ? ` <span class="cave">${esc(l.cave.how)}</span>` : ""}</p>`;
  const ties = `<ul class="ties">${l.ties.map((t) => `<li><b>${esc(ORG_NAME[t.org])}</b> ${esc(t.how)}</li>`).join("")}</ul>`;
  const told = tale.map((d, i) => paper(d, i)).join("");
  if (seen) return `<section class="papers inks"><h3>Papers</h3><div class="told">${told}</div><p class="dim where">${rest.length} more papers from ${groups.length} hands are on file. Bind it and the Book reads them.</p></section>`;
  const [l1, r1] = leaves(rest, l.photos.length);
  const pins = l.photos.length ? `<h3>Pictures</h3><div class="pins">${l.photos.map(picture).join("")}</div>` : "";
  return `<section class="papers inks"><h3>Papers</h3><div class="told">${told}</div><div class="where">${fate}<h4>Who wants it</h4>${ties}</div>`
    + `<p class="filed">On file from ${groups.map((g) => esc(ORG_NAME[g])).join(", ")}:</p>`
    + `<div class="docs"><div class="stack l">${l1.map((d, i) => paper(d, i + 1, sealed)).join("")}</div><div class="stack r">${r1.map((d, i) => paper(d, l1.length + i + 1, sealed)).join("")}${pins}</div></div>`
    + `</section>`;
}
