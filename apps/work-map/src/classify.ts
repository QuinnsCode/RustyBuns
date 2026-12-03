// Pass 3: fixed labels for each chunk. Kind comes from the static facts when they are plain (an open checkbox is a todo),
// else from the nearest of a few example sentences per kind (zero-shot, no training). Topic is the nearest app, by
// its README's opening. A small margin between the best two kinds is "unsure": the chunks a larger model would read.
import { dot, type Embedder } from "./embed.ts";
import type { Chunk } from "./static.ts";

export const KINDS = ["todo", "question", "decision", "spec", "log"] as const;
export type Kind = (typeof KINDS)[number];

const EXAMPLES: Record<Kind, string[]> = {
  todo: ["We still need to add this, it is not done yet.", "Follow-up: fix the broken button and add a test.", "Next step: build the missing screen.", "This is planned but not built."],
  question: ["Should we use a database or a file for this?", "Which option does the owner want?", "Open question: how should this work on phones?", "Not sure yet whether this is worth doing."],
  decision: ["We decided to use Durable Objects instead of Redis.", "The owner chose the second design.", "Ruling: keep it simple, no economy in the game.", "We picked this approach because it is cheaper."],
  spec: ["The server keeps one world per account and returns it on sign-in.", "How it works: the page opens a socket and streams updates.", "Run it with bun run dev and open the page.", "Each request is capped in size and time."],
  log: ["On the night of the 24th we merged six pull requests.", "Round summary: what happened and what we learned.", "The run took 12 minutes and two tests failed.", "History of changes and earlier attempts."],
};

export type Labels = { kind: Kind; topic: string; state: "open" | "done"; confidence: number; unsure: boolean; by: "facts" | "model" };
export type Labelled = Chunk & { labels: Labels; vector: Float32Array };

export const UNSURE_MARGIN = 0.03;

type Protos = { kinds: [Kind, Float32Array[]][]; topics: [string, Float32Array][] };

export async function prototypes(embed: Embedder, topics: [string, string][]): Promise<Protos> {
  const kinds: [Kind, Float32Array[]][] = [];
  for (const k of KINDS) kinds.push([k, await embed(EXAMPLES[k])]);
  const tv = await embed(topics.map(([, blurb]) => blurb));
  return { kinds, topics: topics.map(([name], i) => [name, tv[i] ?? new Float32Array()]) };
}

// The static facts decide when they are unambiguous; null leaves it to the model.
export function kindFromFacts(c: Chunk): Kind | null {
  const f = c.facts;
  // An open issue is work by definition: a question when its title asks one, else a todo.
  if (c.source === "issue") return /\?\s*$/.test(c.heading) ? "question" : "todo";
  if (f.openBoxes > 0 || f.todos > 0) return "todo";
  if (/\b(?:decided|decision|ruling|the owner (?:chose|picked|said))\b/i.test(c.heading)) return "decision";
  return null;
}

export function label(c: Chunk, v: Float32Array, p: Protos, topicHint?: string): Labels {
  const scored = p.kinds
    .map(([k, vs]) => [k, Math.max(...vs.map(x => dot(v, x)))] as const)
    .sort((a, b) => b[1] - a[1]);
  const [best, second] = scored;
  const margin = (best?.[1] ?? 0) - (second?.[1] ?? 0);
  const fromFacts = kindFromFacts(c);
  const kind = fromFacts ?? best?.[0] ?? "spec";
  const topic = topicHint ?? p.topics.map(([n, t]) => [n, dot(v, t)] as const).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "repo";
  const done = c.source === "readme" ? fromFacts === null : c.facts.openBoxes === 0 && c.facts.doneBoxes > 0;
  return {
    kind,
    topic,
    state: c.source === "issue" ? "open" : done ? "done" : "open",
    confidence: fromFacts ? 1 : Number(margin.toFixed(3)),
    unsure: !fromFacts && margin < UNSURE_MARGIN,
    by: fromFacts ? "facts" : "model",
  };
}
