// A small language model given the same wing decisions, on GitHub's free runner. Nothing here ships: the library is
// installed in a folder of its own by the workflow. Plain Node, because the library's native half is made for it.
//   node lm.mjs <model> <dtype> asks.json
import { readFileSync } from "node:fs";
import { pipeline } from "@huggingface/transformers";

const [model, dtype, file] = process.argv.slice(2);
const asks = JSON.parse(readFileSync(file, "utf8"));
const mb = () => Math.round(process.memoryUsage().rss / 1e6);
const middle = (v) => [...v].sort((a, b) => a - b)[v.length >> 1] ?? 0;

const before = mb(), t0 = performance.now();
const say = await pipeline("text-generation", model, { dtype });
const loaded = (performance.now() - t0) / 1000;

async function ask(content, tokens) {
  const t = performance.now(), chat = [{ role: "user", content }];
  const [{ generated_text }] = await say(chat, { max_new_tokens: tokens, do_sample: false, tokenizer_encode_kwargs: { enable_thinking: false } });
  return { text: generated_text.at(-1).content.replace(/<think>[\s\S]*?<\/think>/g, "").trim(), ms: performance.now() - t };
}
/** The options in this order; the answer comes back as the option's own id. */
async function pick(a, can) {
  const list = can.map((o, i) => `${i + 1}. ${o.says}`).join("\n");
  const r = await ask(`You lead a wing of space fighters. ${a.see}\nYou can:\n${list}\nWhich is best? Answer with the number only.`, 4);
  return { id: can[Number(r.text.match(/\d+/)?.[0]) - 1]?.id, ms: r.ms };
}

await pick(asks[0], asks[0].can);
const first = [], turned = [], times = [];
for (const a of asks) {
  const x = await pick(a, a.can), y = await pick(a, [...a.can].reverse());
  first.push(x.id); turned.push(y.id); times.push(x.ms, y.ms);
}
const n = asks.length, share = (k) => `${Math.round((100 * k) / n)}%`;
const line = await ask(`You are the leader of a fighter wing in a space battle. ${asks[0].see} You chose to ${asks[0].hand}. Say so to your captain in one short sentence.`, 40);
const lines = [];
for (const a of asks.slice(0, 4)) lines.push((await ask(`You lead a fighter wing in a space battle. You just chose to ${a.hand}. Tell your captain in one short radio sentence.`, 30)).text);

console.log("| Model | ready after | one choice, middle / slowest | memory taken | gave a number that exists | same choice with the list turned round | chance of that by luck | agrees with the hand-written mind |\n|---|---|---|---|---|---|---|---|");
const sum = (f) => asks.reduce((s, a, i) => s + f(a, i), 0);
console.log(`| ${model} ${dtype} | ${loaded.toFixed(0)} s | ${middle(times).toFixed(0)} / ${Math.max(...times).toFixed(0)} ms | ${mb() - before} MB | ${share(first.filter(Boolean).length)} | ${share(sum((_, i) => (first[i] && first[i] === turned[i] ? 1 : 0)))} | ${share(sum((a) => 1 / a.can.length))} | ${share(sum((a, i) => (first[i] === a.pick ? 1 : 0)))} |`);
console.log(`\nA spoken line took ${line.ms.toFixed(0)} ms. What it says:\n${[line.text, ...lines].map((l) => `- ${l.replace(/\s+/g, " ")}`).join("\n")}`);
