// One number for every choice made and every score behind it, in six battles where both sides think. The same on every
// machine and in every JavaScript engine, or multiplayer drifts apart. Uses nothing of Bun's, so Node can run it too:
//   bun scripts/decide/same.ts     or     bun build --target node scripts/decide/same.ts --outfile same.js && node same.js
import { existsSync, readFileSync } from "node:fs";
import { mulberry32 } from "@rustybuns/util";
import { obj, str } from "@rustybuns/util/guard";
import { network, scored, weights, type Mind } from "./decide.ts";
import { READS, RULES, byHand, fight } from "./wings.ts";

const dice = mulberry32(8639), any = Int8Array.from({ length: weights(READS) }, () => Math.floor(dice() * 255) - 127);
const minds: [string, Mind][] = [["written by hand", byHand], ["a network of random weights", network(READS, any)]];
const Trained = obj({ weights: str(100_000) });
const kept = (file: string) => (existsSync(`scripts/decide/${file}`) ? new Int8Array(Buffer.from(Trained(JSON.parse(readFileSync(`scripts/decide/${file}`, "utf8"))).weights, "base64")) : undefined);
const net = kept("net.json"), strengths = kept("rules.json");
if (net) minds.push(["the trained network", network(READS, net)]);
if (strengths) minds.push(["rules with trained strengths", scored(RULES, strengths)]);
for (const [name, mind] of minds) {
  let h = 0x811c9dc5, n = 0;
  const eat = (s: string) => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; };
  for (let i = 0; i < 6; i++) {
    const r = fight({ seed: 200_000 + i, strength: 2 + (i % 2), temper: i % 2 ? "zealot" : "cagey" }, mind, mind, (t) => { n++; eat(`${t.choice.option.id}=${t.choice.score}`); });
    eat(`${r.outcome}${r.t}`);
  }
  console.log(`SAME ${name}: ${h.toString(16).padStart(8, "0")} over ${n} choices`);
}
