// Renders the kit off the page's own thread, a take at a time, so no frame waits for a sound to be made.
import { KINDS, KIT, render, type Kind } from "./kit.ts";

export interface Made { kind: Kind; samples: Float32Array<ArrayBuffer> }

for (let take = 0; take < 4; take++) for (const kind of KINDS) {
  if (take >= KIT[kind].takes) continue;
  const made: Made = { kind, samples: render(kind, take) };
  postMessage(made, { transfer: [made.samples.buffer] });
}
