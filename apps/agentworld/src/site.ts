// The construction site's numbers (ProfilePage.ts draws it): what a change did to each file, how big it is in words,
// how tall its tower stands, and how the MCP pill reads. Pure.
import { listing, type Page } from "./page.ts";
import { HEARD_MS } from "./tools.ts";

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
/** Never heard, heard within the window, or silent since. */
export const mcpState = (at: number | null, now: number): Mcp => (at === null ? "off" : now - at < HEARD_MS ? "on" : "quiet");
