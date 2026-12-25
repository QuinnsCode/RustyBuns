// Renders the mixing lessons' song off the page's thread (about a second), once, as it starts.
import { bakeSong } from "./mix-song.ts";

const s = bakeSong();
self.postMessage(s, { transfer: [s.drums.buffer, s.bass.buffer, s.keys.buffer, s.pad.buffer] });
