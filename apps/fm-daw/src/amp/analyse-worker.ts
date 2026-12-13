// Q Amp's Analyse thread (#7570): a pedal's four plots (../circuit/analyse.ts, about a fifth of a second to a second
// of solving), off the page's thread and nowhere near the audio thread. Each ask is answered once.
import { check } from "@rustybuns/util/guard";
import { analyse } from "../circuit/analyse.ts";
import { AnalyseAsk, askedMods, askedNet, type AnalyseReply } from "./analyse-ask.ts";

self.onmessage = (e: MessageEvent<unknown>) => {
  const a = check(AnalyseAsk, e.data);
  if (!a) return;
  let reply: AnalyseReply;
  try { reply = { id: a.id, result: analyse(askedNet(a), a.level, askedMods(a)) }; }
  catch (err) { reply = { id: a.id, why: (err instanceof Error ? err.message : String(err)).slice(0, 400) }; }
  postMessage(reply);
};
