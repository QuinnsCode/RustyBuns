// bot-jam's worker: renders a groove's two loops (bot-band.ts) off the page's thread, as the desk's engine takes a few
// hundred milliseconds a groove. Only the newest ask is rendered; older ones still waiting are dropped.
import { check } from "@rustybuns/util/guard";
import { BotAsk, bakeBand } from "./bot-band.ts";

let waiting: BotAsk | null = null, busy = false;

const next = () => {
  const ask = waiting;
  if (!ask || busy) return;
  waiting = null;
  busy = true;
  const r = bakeBand(ask);
  busy = false;
  self.postMessage(r, { transfer: [r.robot.buffer, r.friend.buffer] });
  setTimeout(next, 0);
};

self.onmessage = (e: MessageEvent) => {
  const ask = check(BotAsk, e.data);
  if (!ask) return;
  waiting = ask;
  setTimeout(next, 0);
};
