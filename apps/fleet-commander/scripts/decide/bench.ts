// Compares ways of flying the wings on battles nobody trained or tuned on. Writes a table to the screen.
//   bun scripts/decide/bench.ts --seeds 60 [--net net.json]   who wins, what each choice costs, how settled it is
//   bun scripts/decide/bench.ts --asks asks.json              forty moments in words, for a language model (lm.mjs)
//   bun scripts/decide/bench.ts --show 7 [--net net.json]     one battle told, choice by choice, with the reasons
import { obj, oneOf, str } from "@rustybuns/util/guard";
import { network, scored, type Facts, type Mind, type Option } from "./decide.ts";
import { READS, RULES, byHand, fight, type Fight, type Thought } from "./wings.ts";
import { hands, pool, type Bout, type Who } from "./pool.ts";

const arg = (name: string, d: string) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] ?? d : d; };
const has = (name: string) => process.argv.includes(`--${name}`);
const TEMPERS = ["zealot", "pragmatist", "cagey"] as const;
/** Far from the trainer's seeds. Rules are tuned with `--from 300000`; nobody looks at these until the end. */
const FROM = Number(arg("from", "700000"));
const Net = obj({ what: oneOf(["net", "rules"]), weights: str(100_000) });

const files = arg("net", "").split(",").filter(Boolean);
const minds: { name: string; who: Who; mind: Mind }[] = [{ name: "written by hand", who: "hand", mind: byHand }];
for (const file of files) {
  const { what, weights } = Net(await Bun.file(file).json()), w = new Int8Array(Buffer.from(weights, "base64"));
  minds.push(what === "net" ? { name: `tiny network, ${w.length} bytes`, who: { net: w }, mind: network(READS, w) } : { name: `rules, strengths trained, ${w.length} bytes`, who: { rules: w }, mind: scored(RULES, w) });
}

const at = (i: number, strength: number): Fight => ({ seed: FROM + i, strength, temper: TEMPERS[i % 3] ?? "zealot" });

/** The same facts in words, for a language model. */
const WORDS: Record<string, string> = { strike: "attack an enemy ship head on with torpedoes", stern: "attack an enemy ship from behind with torpedoes", hunt: "attack an enemy wing", guard: "guard your own ship", band: "hold a line round your own ship", ride: "escort your own bombers", home: "go home to repair and rearm", wait: "wait on deck" };
const much = (v: number) => (v > 0.66 ? "high" : v > 0.33 ? "medium" : v > 0 ? "low" : "none");
const inWords = (f: Facts) => Object.entries(f).map(([k, v]) => `${k} ${much(v)}`).join(", ");
const says = (o: Option) => `${WORDS[o.kind] ?? o.kind} (${inWords(o.facts)})`;

if (has("asks")) {
  // One moment in twenty-five, so they come from all through a battle, and only where there is something to choose.
  const asks: { see: string; can: { id: string; says: string }[]; pick: string; hand: string }[] = [];
  let n = 0;
  for (let i = 0; asks.length < 40 && i < 12; i++) fight(at(i, 2), byHand, "book", (t) => {
    if (t.can.length < 3 || n++ % 25 || asks.length >= 40) return;
    asks.push({ see: `You fly ${t.wing.role}s. About you: ${inWords(t.see)}.`, can: t.can.map((o) => ({ id: o.id, says: says(o) })), pick: t.choice.option.id, hand: WORDS[t.choice.option.kind] ?? t.choice.option.kind });
  });
  await Bun.write(arg("asks", "asks.json"), JSON.stringify(asks));
  console.log(`${asks.length} moments, ${(asks.reduce((a, x) => a + x.can.length, 0) / Math.max(1, asks.length)).toFixed(1)} options each`);
} else if (has("show")) {
  for (const { name, mind } of minds) {
    console.log(`\n### ${name}`);
    const say = (t: Thought) => {
      if (!t.changed || t.wing.side !== "navy") return;
      const why = t.choice.why().slice(0, 3).map((r) => `${r.why} ${r.by > 0 ? "+" : ""}${Math.abs(r.by) > 50 ? Math.round(r.by / 1000) : r.by.toFixed(2)}`).join(", ");
      console.log(`${t.t.toFixed(0).padStart(4)}s ${t.wing.name} (${t.wing.role}): ${t.choice.option.id} of ${t.can.length} | ${why}`);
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
  if (hand && tiny) { const x = await tally(tiny.who, hand.who, 2), y = await tally(hand.who, tiny.who, 2); console.log(`\nHead to head with the hand-written one, ${tiny.name}: wins ${x.wins} of ${seeds} flying yours and ${seeds - y.wins} of ${seeds} flying theirs.`); }
  p.end();
  console.log(`\nAll battles took ${((performance.now() - t0) / 1000).toFixed(0)} s.`);

  console.log(`\n| Mind | one choice | choices a battle | mind changed, a wing a minute |\n|---|---|---|---|`);
  for (const { name, who, mind } of minds) {
    const asked: { see: Facts; can: Option[] }[] = [];
    let changed = 0, minutes = 0;
    for (let i = 0; i < 6; i++) { fight(at(i, 2), hands(who), "book", (t) => { asked.push({ see: t.see, can: t.can }); if (t.changed) changed++; minutes += 3 / 60; }); }
    const rounds = Array.from({ length: 15 }, () => { const s = performance.now(); for (const a of asked) mind(a.see, a.can); return (performance.now() - s) / asked.length; }).sort((a, b) => a - b);
    const mean = asked.reduce((a, x) => a + x.can.length, 0) / asked.length;
    console.log(`| ${name} | ${((rounds[7] ?? 0) * 1000).toFixed(1)} µs (${mean.toFixed(1)} options) | ${(asked.length / 6).toFixed(0)} | ${(changed / minutes).toFixed(1)} |`);
  }
}
