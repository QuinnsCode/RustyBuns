// amp-hear's worker: bakes the riff through the head off the page's thread (amp-bake.ts). Only the newest ask is
// baked; one that arrives while a bake runs waits for it, and any older one still waiting is dropped.
import { check } from "@rustybuns/util/guard";
import { AmpAsk, type AmpReply, bake, dryRiff } from "./amp-bake.ts";

const di = dryRiff();
let waiting: AmpAsk | null = null, busy = false;

const next = () => {
  const ask = waiting;
  if (!ask || busy) return;
  waiting = null;
  busy = true;
  const { out, peak } = bake(ask, di);
  busy = false;
  self.postMessage({ id: ask.id, out, peak } satisfies AmpReply, { transfer: [out.buffer] });
  setTimeout(next, 0);
};

self.onmessage = (e: MessageEvent) => {
  const ask = check(AmpAsk, e.data);
  if (!ask) return;
  waiting = ask;
  setTimeout(next, 0);
};
