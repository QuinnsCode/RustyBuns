// Chrome for Mythic Masters' browser tests: scripts/chrome.ts, but every launch adds TEST_FLAGS (#8081). On CI's software
// GL (SwiftShader) the GPU process both composites the page and runs its WebGL, and the two slow each other down;
// compositing in software took a 3D page's load from ~20 s to ~2 s in fm-daw (#8075). WebGL still runs on SwiftShader,
// so readPixels and screenshots see the same frame.
import { launchChrome as launch, type Chrome } from "../../../scripts/chrome.ts";

export * from "../../../scripts/chrome.ts";
export const TEST_FLAGS = ["--disable-gpu-compositing"];
/** `launchChrome` from scripts/chrome.ts with `TEST_FLAGS` and any `flags`. */
export const launchChrome = (flags: string[] = []): Promise<Chrome> => launch([...TEST_FLAGS, ...flags]);
