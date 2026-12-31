// Plain word search (BM25) over a list of texts, held in memory: no server, no model, no packages, so it runs in a page
// offline as well as in a script. `bun run steer` looks up past tasks with it, and a game's compendium its entries
// (compendium.ts). For a long list that changes, SQLite's FTS5 does the same sum.

const STOP = new Set(("the and for with that this from into not are was were but has have had its it's you your our they them then " +
  "than when what which who will would can could should does did done just also only one two all any each more most some such " +
  "there their here out off one use used using make made way get got new now see may per via run runs how why where").split(" "));

/** A text's search words: lower case, no stop words, a plural's trailing s dropped. */
export function tokens(text: string): string[] {
  const out: string[] = [];
  for (const w of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (w.length < 3 || STOP.has(w) || /^\d+$/.test(w)) continue;
    out.push(w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);
  }
  return out;
}

/** An inverted index: each word's postings (the texts it is in, how often), each text's length in words. */
export interface Bm25 { words: Map<string, { doc: number[]; tf: number[] }>; len: number[]; avg: number }

/** The index over a list of texts; `doc` in what comes back is a text's place in it. */
export function bm25Index(texts: string[]): Bm25 {
  const words: Bm25["words"] = new Map(), len: number[] = [];
  texts.forEach((t, d) => {
    const ws = tokens(t), m = new Map<string, number>();
    for (const w of ws) m.set(w, (m.get(w) ?? 0) + 1);
    for (const [w, n] of m) { const p = words.get(w); if (p) { p.doc.push(d); p.tf.push(n); } else words.set(w, { doc: [d], tf: [n] }); }
    len.push(ws.length);
  });
  return { words, len, avg: len.reduce((x, y) => x + y, 0) / Math.max(1, len.length) };
}

/** The texts nearest a query, best first (Okapi BM25, k1 1.2, b 0.75); texts sharing no word are left out. */
export function bm25(ix: Bm25, query: string, top = 10): { doc: number; score: number }[] {
  const n = ix.len.length, score = new Map<number, number>();
  for (const w of new Set(tokens(query))) {
    const p = ix.words.get(w);
    if (!p) continue;
    const idf = Math.log(1 + (n - p.doc.length + 0.5) / (p.doc.length + 0.5));
    p.doc.forEach((d, i) => {
      const f = p.tf[i]!;
      score.set(d, (score.get(d) ?? 0) + (idf * f * 2.2) / (f + 1.2 * (0.25 + (0.75 * ix.len[d]!) / ix.avg)));
    });
  }
  return [...score].map(([doc, s]) => ({ doc, score: s })).sort((x, y) => y.score - x.score || x.doc - y.doc).slice(0, top);
}
