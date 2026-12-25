// Which Qollab Studio this is: the number and the commit, stamped the same way into the web and the desktop app
// (../version.ts). The logo menu shows it, and on the desktop says whether the live site has moved on since.
import { getJson } from "@rustybuns/util/http";
import { int, obj, oneOf, str, type Of } from "@rustybuns/util/guard";
import { SIGN_IN_FROM } from "./account.ts";

/** `at` is the commit's time (seconds), so of two builds the later one is known without git. */
export const Build = obj({ version: str(40), commit: str(40), at: int(0, 1e11), on: oneOf(["web", "desktop"]) });
export type Build = Of<typeof Build>;

declare const __QOLLAB_BUILD__: Build;
/** Not built by vite (a test importing a page's module): no version. */
export const BUILD: Build = typeof __QOLLAB_BUILD__ === "undefined" ? { version: "0.0.0", commit: "none", at: 0, on: "web" } : __QOLLAB_BUILD__;

export const RELEASES = "https://github.com/QuinnsCode/RustyBuns/releases?q=fm-daw-v&expanded=true";

export const buildWords = (b: Build) => `${b.on === "desktop" ? "Desktop" : "Web"} ${b.version} (${b.commit.slice(0, 7)}${b.commit.endsWith("-edited") ? ", edited" : ""})`;

export type Beside = "same" | "behind" | "ahead";
/** Where `mine` stands beside the live site's build. */
export const beside = (mine: Build, live: Build): Beside => mine.commit === live.commit ? "same" : mine.at < live.at ? "behind" : "ahead";
export const BESIDE_WORDS: Record<Beside, string> = { same: "Same as the web", behind: "The web is newer", ahead: "Newer than the web" };

/** The live site's build, or null (offline, or a site from before it could say). */
export const liveBuild = (site = SIGN_IN_FROM[0]!) => getJson(`${site}/version.json`, Build, { cache: "no-store", signal: AbortSignal.timeout(5_000) });

/** The logo menu's last line: which build this is. The desktop app also asks the live site, when the menu first opens, whether it has moved on. */
export function buildLine(onToggle: (f: (open: boolean) => void) => void, mine = BUILD, ask: () => Promise<Build | null> = liveBuild): HTMLElement {
  const line = document.createElement("p"); line.className = "qs-pm-build"; line.textContent = buildWords(mine);
  if (mine.on !== "desktop") return line;
  let asked = false;
  onToggle((open) => {
    if (!open || asked) return;
    asked = true;
    void ask().then((live) => {
      if (!live) { asked = false; return; } // offline: ask again next time
      const at = beside(mine, live), a = Object.assign(document.createElement(at === "behind" ? "a" : "span"), { textContent: BESIDE_WORDS[at] });
      if (a instanceof HTMLAnchorElement) { a.href = RELEASES; a.target = "_blank"; a.rel = "noopener"; }
      line.replaceChildren(buildWords(mine), " · ", a);
    });
  });
  return line;
}
