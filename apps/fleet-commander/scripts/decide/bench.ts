// Compares ways of flying the wings on battles nobody trained or tuned on. Writes a table to the screen.
//   bun scripts/decide/bench.ts --seeds 60 [--net net.json]   who wins, what each choice costs, how settled it is
//   bun scripts/decide/bench.ts --same [--net net.json]       one number for every choice made: the same on every machine
//   bun scripts/decide/bench.ts --show 7 [--net net.json]     one battle told, choice by choice, with the reasons
import { obj, str } from "@rustybuns/util/guard";
import { network, weights, type Facts, type Mind, type Option } from "./decide.ts";
import { READS, byHand, fight, type Fight, type Thought } from "./wings.ts";
import { hands, pool, type Bout, type Who } from "./pool.ts";

const arg = (name: string, d: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] ?? d : d; };
const has = (name: string) => process.argv.includes(`--${name}`);
const TEMPERS = ["zealot", "pragmatist", "cagey"] as const;
/** Far from the trainer's seeds. */
const FROM = 100_000;
const Net = obj({ weights: str(100_000) });

const file = arg("net", "");
const net = file ? new Int8Array(Buffer.from(Net(await Bun.file(file).json()).weights, "base64")) : undefined;
const minds: { name: string; who: Who; mind: Mind }[] = [{ name: "written by hand", who: "hand", mind: byHand }];
if (net) minds.push({ name: "tiny network", who: net, mind: network(READS, net) });

const at = (i: number, strength: number): Fight => ({ seed: FROM + i, strength, temper: TEMPERS[i % 3] ?? "zealot" });
const label = (o: Option) => o.id;

if (has("same")) {
  for (const { name, mind } of minds) {
    let h = 0x811c9dc5, n = 0;
    const eat = (s: string) => { for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0; };
    for (let i = 0; i < 6; i++) { const r = fight(at(i, 2 + (i % 2)), mind, mind, (t) => { n++; eat(`${t.choice.option.id}=${t.choice.score}`); }); eat(`${r.outcome}${r.t}`); }
    console.log(`SAME ${name}: ${h.toString(16).padStart(8, "0")} over ${n} choices`);
  }
} else if (has("show")) {
  for (const { name, mind } of minds) {
    console.log(`\n### ${name}`);
    const say = (t: Thought) => {
      if (!t.changed || t.wing.side !== "navy") return;
      const why = t.choice.why().slice(0, 3).map((r) => `${r.why} ${r.by > 0 ? "+" : ""}${Math.abs(r.by) > 50 ? Math.round(r.by / 1000) : r.by.toFixed(2)}`).join(", ");
      console.log(`${t.t.toFixed(0).padStart(4)}s ${t.wing.name} (${t.wing.role}): ${label(t.choice.option)} of ${t.can.length} | ${why}`);
    };
    const r = fight(at(Number(arg("show", "0")), 2), mind, "book", say);
    console.log(`${r.outcome} at ${r.t.toFixed(0)}s`);
  }
} else {
  const seeds = Number(arg("seeds", "60")), p = pool(), t0 = performance.now();
  const all: { name: string; who: Who }[] = [{ name: "nobody (decks hold)", who: "none" }, { name: "today, by the book", who: "book" }, { name: "today, sharp hands", who: "sharp" }, ...minds];
  const tally = async (navy: Who, rim: Who, strength: number) => {
    const got = await p.run(Array.from({ length: seeds }, (_, i): Bout => ({ fight: at(i, strength), navy, rim })));
    const mean = (f: (r: (typeof got)[number]) => number) => got.reduce((a, r) => a + f(r), 0) / got.length;
    return { wins: got.filter((r) => r.outcome === "win").length, lost: mean((r) => r.lost), downed: mean((r) => r.downed), t: mean((r) => r.t) };
  };
  console.log(`\n${seeds} battles a cell, seeds from ${FROM}.\n\n| Your wings flown by | wins, base (2) | wins, fortress (3) | craft lost | craft downed | length |\n|---|---|---|---|---|---|`);
  for (const a of all) { const two = await tally(a.who, "book", 2), three = await tally(a.who, "book", 3); console.log(`| ${a.name} | ${two.wins} | ${three.wins} | ${two.lost.toFixed(1)} | ${two.downed.toFixed(1)} | ${two.t.toFixed(0)} s |`); }
  console.log(`\n| Their wings flown by | your book wins, base (2) | your sharp hands win, base (2) |\n|---|---|---|`);
  for (const a of all.filter((x) => x.who !== "sharp")) { const book = await tally("book", a.who, 2), sharp = await tally("sharp", a.who, 2); console.log(`| ${a.name} | ${book.wins} | ${sharp.wins} |`); }
  const [hand, tiny] = minds;
  if (hand && tiny) { const x = await tally(tiny.who, hand.who, 2), y = await tally(hand.who, tiny.who, 2); console.log(`\nHead to head: the network wins ${x.wins} of ${seeds} flying yours and ${seeds - y.wins} of ${seeds} flying theirs.`); }
  p.end();
  console.log(`\nAll battles took ${((performance.now() - t0) / 1000).toFixed(0)} s.`);

  console.log(`\n| Mind | one choice | choices a battle | mind changed, a wing a minute | size |\n|---|---|---|---|---|`);
  for (const { name, who, mind } of minds) {
    const asked: { see: Facts; can: Option[] }[] = [];
    let changed = 0, minutes = 0;
    for (let i = 0; i < 6; i++) { fight(at(i, 2), hands(who), "book", (t) => { asked.push({ see: t.see, can: t.can }); if (t.changed) changed++; minutes += 3 / 60; }); }
    const rounds = Array.from({ length: 15 }, () => { const s = performance.now(); for (const a of asked) mind(a.see, a.can); return (performance.now() - s) / asked.length; }).sort((a, b) => a - b);
    const mean = asked.reduce((a, x) => a + x.can.length, 0) / asked.length;
    console.log(`| ${name} | ${((rounds[7] ?? 0) * 1000).toFixed(1)} µs (${mean.toFixed(1)} options) | ${(asked.length / 6).toFixed(0)} | ${(changed / minutes).toFixed(1)} | ${name === "tiny network" ? `${weights(READS)} bytes` : "its rules"} |`);
  }
}
