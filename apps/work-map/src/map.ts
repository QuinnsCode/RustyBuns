// The four passes over a set of documents, with the embedder passed in (the real model, or a stand-in in tests).
import { bits, type Embedder } from "./embed.ts";
import { label, prototypes, type Labelled } from "./classify.ts";
import { decide, type Item } from "./decide.ts";
import { chunk, type Chunk, type Doc } from "./static.ts";

export type Point = { id: string; x: number; y: number; topic: string; kind: string; source: string; open: boolean };
export type WorkMap = {
  counts: { docs: number; chunks: number; byFacts: number; byModel: number; unsure: number; items: number; forPeople: number; overlapping: number };
  items: Item[];
  points: Point[];
  addresses: Record<string, string>; // chunk id → 48-byte sign-bit address, hex
};

// The plain facts name the topic before the model guesses one: a chunk of apps/x/README.md is x; otherwise the app its
// title names ("Splat Rooms: ..." is splat-rooms), then the app its paths and text name most. Undefined leaves it to the model.
// App names that are also everyday words: only their own folder or a path names them.
const GENERIC = new Set(["example", "playground", "frameworks", "hello-world"]);

export function topicHint(c: Pick<Chunk, "path" | "heading" | "text" | "facts">, apps: string[]): string | undefined {
  const own = /^apps\/([^/]+)\//.exec(c.path)?.[1];
  if (own && apps.includes(own)) return own;
  const spoken = (a: string) => new RegExp(`\\b${a.replace(/-/g, "[ -]?")}s?\\b`, "gi");
  const named = apps.filter(a => !GENERIC.has(a) && spoken(a).test(c.heading)).sort((a, b) => b.length - a.length)[0];
  if (named) return named;
  const score = new Map<string, number>();
  for (const p of c.facts.paths) {
    const a = /^apps\/([^/]+)/.exec(p)?.[1];
    if (a && apps.includes(a)) score.set(a, (score.get(a) ?? 0) + 2);
  }
  for (const a of apps.filter(a => !GENERIC.has(a))) {
    const n = (c.text.match(spoken(a)) ?? []).length;
    if (n) score.set(a, (score.get(a) ?? 0) + n);
  }
  const [best] = [...score].sort((x, y) => y[1] - x[1]);
  return best && best[1] >= 2 ? best[0] : undefined;
}

export async function mapWork(docs: Doc[], embed: Embedder, topics: [string, string][]): Promise<WorkMap> {
  const chunks = docs.flatMap(chunk);
  const vectors = await embed(chunks.map(c => `${c.heading}\n${c.text}`));
  const protos = await prototypes(embed, topics);
  const apps = topics.map(([n]) => n);
  const labelled: Labelled[] = chunks.map((c, i) => {
    const vector = vectors[i] ?? new Float32Array();
    return { ...c, vector, labels: label(c, vector, protos, topicHint(c, apps)) };
  });
  const items = decide(labelled);
  const xy = project(labelled.map(c => c.vector));
  return {
    counts: {
      docs: docs.length,
      chunks: labelled.length,
      byFacts: labelled.filter(c => c.labels.by === "facts").length,
      byModel: labelled.filter(c => c.labels.by === "model").length,
      unsure: labelled.filter(c => c.labels.unsure).length,
      items: items.length,
      forPeople: items.filter(i => i.needs === "person").length,
      overlapping: items.filter(i => i.overlaps.length > 0).length,
    },
    items,
    points: labelled.map((c, i) => ({ id: c.id, x: xy[i]?.[0] ?? 0, y: xy[i]?.[1] ?? 0, topic: c.labels.topic, kind: c.labels.kind, source: c.source, open: c.labels.state === "open" })),
    addresses: Object.fromEntries(labelled.map(c => [c.id, Buffer.from(bits(c.vector)).toString("hex")])),
  };
}

// Two principal axes by power iteration, so the map can be drawn flat. Rounded to 3 places, scaled to 0..1.
export function project(vs: Float32Array[]): [number, number][] {
  const n = vs.length, d = vs[0]?.length ?? 0;
  if (!n || !d) return [];
  const mean = new Float64Array(d);
  for (const v of vs) for (let k = 0; k < d; k++) mean[k] = (mean[k] ?? 0) + (v[k] ?? 0) / n;
  const centred = vs.map(v => Float64Array.from(v, (x, k) => x - (mean[k] ?? 0)));
  const axes: Float64Array[] = [];
  for (let a = 0; a < 2; a++) {
    let w = Float64Array.from({ length: d }, (_, k) => Math.sin(k * 12.9898 + a * 78.233));
    for (let it = 0; it < 40; it++) {
      const next = new Float64Array(d);
      for (const c of centred) {
        let s = 0;
        for (let k = 0; k < d; k++) s += (c[k] ?? 0) * (w[k] ?? 0);
        for (let k = 0; k < d; k++) next[k] = (next[k] ?? 0) + s * (c[k] ?? 0);
      }
      for (const prev of axes) {
        let s = 0;
        for (let k = 0; k < d; k++) s += (next[k] ?? 0) * (prev[k] ?? 0);
        for (let k = 0; k < d; k++) next[k] = (next[k] ?? 0) - s * (prev[k] ?? 0);
      }
      const len = Math.hypot(...next) || 1;
      w = next.map(x => x / len);
    }
    axes.push(w);
  }
  const raw = centred.map(c => axes.map(w => c.reduce((s, x, k) => s + x * (w[k] ?? 0), 0)));
  const scale = (i: number) => {
    const xs = raw.map(r => r[i] ?? 0), lo = Math.min(...xs), hi = Math.max(...xs);
    return (x: number) => Number(((x - lo) / (hi - lo || 1)).toFixed(3));
  };
  const sx = scale(0), sy = scale(1);
  return raw.map(r => [sx(r[0] ?? 0), sy(r[1] ?? 0)]);
}
