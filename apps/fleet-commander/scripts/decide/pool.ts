// Battles on every core. Run as a worker, it fights what it is sent; imported, it shares fights out among workers.
import { availableParallelism } from "node:os";
import { network, scored } from "./decide.ts";
import { READS, RULES, byHand, fight, type Fight, type Hands, type Result } from "./wings.ts";

/** Who flies the wings, as plain data: today's code, nobody, the hand-written mind, that mind with trained strengths, or a network's weights. */
export type Trained = { net: Int8Array } | { rules: Int8Array };
export type Who = "book" | "sharp" | "none" | "hand" | Trained;
export interface Bout { fight: Fight; navy: Who; rim: Who }
interface Ask { id: number; bout: Bout }
interface Answer { id: number; result: Result }

export const hands = (who: Who): Hands => (who === "hand" ? byHand : typeof who === "string" ? who : "net" in who ? network(READS, who.net) : scored(RULES, who.rules));

if (!Bun.isMainThread) {
  self.onmessage = (e: MessageEvent<Ask>) => {
    const { id, bout } = e.data, answer: Answer = { id, result: fight(bout.fight, hands(bout.navy), hands(bout.rim)) };
    self.postMessage(answer);
  };
}

/** Workers, and `run`: every bout's result, in the order asked. */
export function pool(size = availableParallelism()) {
  const waiting: Ask[] = [], done = new Map<number, (r: Result) => void>();
  let next = 0;
  const workers = Array.from({ length: size }, () => {
    const w = new Worker(new URL("./pool.ts", import.meta.url).href), one = { w, busy: false };
    w.onmessage = (e: MessageEvent<Answer>) => { one.busy = false; done.get(e.data.id)?.(e.data.result); done.delete(e.data.id); feed(); };
    w.onerror = (e) => { console.error(e.message); process.exit(1); };
    return one;
  });
  const feed = () => { for (const one of workers) if (!one.busy) { const ask = waiting.shift(); if (!ask) return; one.busy = true; one.w.postMessage(ask); } };
  return {
    run: (bouts: readonly Bout[]) => {
      const all = bouts.map((bout) => new Promise<Result>((ok) => { const id = next++; done.set(id, ok); waiting.push({ id, bout }); }));
      feed();
      return Promise.all(all);
    },
    end: () => { for (const { w } of workers) w.terminate(); },
  };
}
