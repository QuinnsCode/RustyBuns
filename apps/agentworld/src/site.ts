// The construction site's numbers (ProfilePage.ts draws it): what a change did to each file, how big it is in words,
// how tall its tower stands, and how the MCP pill reads. Pure.
import { listing, type Page } from "./page.ts";
import { ACTIVE_MS, GONE_MS, STALE_MS } from "./tools.ts";

export interface Wrote { readonly path: string; readonly bytes: number; readonly how: "new" | "changed" | "gone" }

/** Each file a change added, changed or took away. */
export function wrote(before: Page, after: Page): Wrote[] {
  const sizes = new Map(listing(after).map((f) => [f.path, f.bytes]));
  const out: Wrote[] = [];
  for (const [path, bytes] of sizes) if (before.files[path] !== after.files[path]) out.push({ path, bytes, how: path in before.files ? "changed" : "new" });
  for (const path of Object.keys(before.files)) if (!sizes.has(path)) out.push({ path, bytes: 0, how: "gone" });
  return out;
}

export const sizeWords = (bytes: number) => (bytes < 1000 ? `${bytes} B` : bytes < 1_000_000 ? `${(bytes / 1000).toFixed(1)} KB` : `${(bytes / 1_000_000).toFixed(2)} MB`);

/** A tower's height, 25 to 100 percent: by the order of magnitude, so a 300 byte page and a 1 MB world both show. */
export const towerHeight = (bytes: number) => Math.round(Math.min(100, Math.max(25, ((Math.log10(Math.max(1, bytes)) - 2) / 4) * 75 + 25)));

export type Mcp = "off" | "on" | "quiet";
/** The one answer to "is the agent there?": on while it holds a stream (`held`, which checks in) or was just heard, quiet when last
 *  seen a while ago, off after that or never. */
export const mcpState = (at: number | null, now: number, held = false): Mcp =>
  (at !== null && now - at < (held ? STALE_MS : ACTIVE_MS)) ? "on" : at !== null && now - at < GONE_MS ? "quiet" : "off";

/** A block's width on screen in the isometric view; its top is a 2:1 diamond. */
const ISO_W = 34;
/** The floor a block stands on: wider than the block, so they stand apart. */
const CELL = 68;

/** The world's files as blocks seen from the isometric angle, laid out on a square floor in `listing` order: `left`
 *  is from the middle of the picture, `tall` the block's height (by its size), `z` which is in front. */
export function isoBlocks(files: readonly { path: string; bytes: number }[]) {
  const cols = Math.max(1, Math.ceil(Math.sqrt(files.length)));
  const placed = files.map((f, i) => {
    const gx = i % cols, gy = Math.floor(i / cols);
    return { ...f, x: gx - gy, y: gx + gy, tall: Math.round(towerHeight(f.bytes) * 0.7) };
  });
  const mid = (Math.min(0, ...placed.map((p) => p.x)) + Math.max(0, ...placed.map((p) => p.x))) / 2;
  const rise = Math.max(0, ...placed.map((p) => p.tall - (p.y * CELL) / 4));
  const blocks = placed.map((p) => ({ path: p.path, bytes: p.bytes, tall: p.tall, z: p.y,
    left: Math.round(((p.x - mid) * CELL) / 2 - ISO_W / 2), top: Math.round(rise + (p.y * CELL) / 4 - p.tall) }));
  return { height: Math.max(0, ...blocks.map((b) => b.top + b.tall + ISO_W / 2)), blocks };
}
