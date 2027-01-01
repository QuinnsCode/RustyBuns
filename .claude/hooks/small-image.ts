// The image valve's own small copy (#8686): a Read of an image past the cap used to be turned away with the `sips`
// command to run, which cost a second command and a second Read, 195 times in a week. guard.ts now makes the copy and
// points the Read at it.
//
// Claude Code's docs don't say whether its permission rules look at the path the agent asked for or at the one a hook
// put in its place. So a copy only sits where the same rules cover both: in the same checkout, or beside the original
// in a temp folder. An image anywhere else (Downloads, a photo library) is still turned away, and nothing is written there.
import { existsSync, mkdirSync, readFileSync, realpathSync, renameSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative } from "node:path";

const NAME = "rb-small-images";
const real = (p: string) => { try { return realpathSync(p); } catch { return p; } };
const TEMP = [...new Set([tmpdir(), "/tmp"].map(real))];

/** Where a small copy of the image at `abs` (a real path) goes, or null when there is no fitting place. */
export function copyPath(abs: string, temp = TEMP): string | null {
  let top = dirname(abs);
  while (!existsSync(join(top, ".git")) && dirname(top) !== top) top = dirname(top);
  if (existsSync(join(top, ".git"))) {
    // git ignores node_modules; one that is a link leads out of the checkout
    const packages = join(top, "node_modules");
    return existsSync(packages) && real(packages) === packages ? join(packages, ".cache", NAME, relative(top, abs)) : null;
  }
  return temp.some((t) => abs.startsWith(`${t}/`)) ? join(dirname(abs), `.${NAME}`, basename(abs)) : null;
}

/** Makes the copy, its long edge `cap` px, fresh each time (the original may have changed); null when it can't. */
export async function smallCopy(abs: string, cap: number): Promise<string | null> {
  try {
    const to = copyPath(abs);
    if (!to) return null;
    const small = new Bun.Image(readFileSync(abs)).resize(cap, cap, { fit: "inside", withoutEnlargement: true });
    const bytes = await (/\.png$/i.test(abs) ? small.png() : small.jpeg({ quality: 90 })).bytes();
    mkdirSync(dirname(to), { recursive: true });
    if (real(dirname(to)) !== dirname(to)) return null;
    // two Reads of one image at once: neither sees half a file
    const part = `${to}.${process.pid}`;
    writeFileSync(part, bytes);
    renameSync(part, to);
    return to;
  } catch { return null; }
}
