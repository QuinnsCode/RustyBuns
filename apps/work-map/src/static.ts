// Pass 1, no model: cut documents into chunks and pull out the facts plain text already states.
import { createHash } from "node:crypto";

export type Source = "issue" | "note" | "readme";
export type Doc = { source: Source; path: string; title: string; text: string; url?: string };

export type Facts = {
  openBoxes: number;   // "- [ ]" lines
  doneBoxes: number;   // "- [x]" lines
  todos: number;       // TODO / FIXME / "not yet" / "follow-up"
  asks: number;        // sentences ending in "?"
  issues: number[];    // #123 references
  paths: string[];     // apps/x, packages/x, scripts/x.ts
  gate: string[];      // words that mean a person decides: deploy, secret, money, taste...
};

export type Chunk = {
  id: string;          // content hash: a rerun skips chunks whose text didn't change
  source: Source;
  path: string;
  heading: string;
  text: string;
  url?: string | undefined;
  facts: Facts;
};

const MAX = 900;
const GATES: [RegExp, string][] = [
  [/\bdeploy|wrangler|alchemy|release\b/i, "deploy"],
  [/\bsecrets?\b|\bapi keys?\b|\bpassword|\bcredentials?\b/i, "secret"],
  [/\bbill(?:ing|ed)?\b|\$\d|\bpaid (?:plan|tier)|\bprice (?:it )?first/i, "money"],
  [/\btaste\b|\bowner'?s? (?:call|pick|eye|ruling)/i, "taste"],
  [/\bmanual run|by hand|owner'?s hands/i, "manual"],
];

export const hash = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 16);

export function facts(text: string): Facts {
  const count = (re: RegExp) => (text.match(re) ?? []).length;
  return {
    openBoxes: count(/^\s*[-*] \[ \]/gm),
    doneBoxes: count(/^\s*[-*] \[[xX]\]/gm),
    todos: count(/\b(?:TODO|FIXME)\b|\bnot yet\b|\bfollow-?ups?\b|\bstill (?:needs|to do)\b/gi),
    asks: count(/[a-z)]\?(?:\s|$)/g),
    issues: [...new Set([...text.matchAll(/(?:^|[\s(])#(\d{2,6})\b/g)].map(m => Number(m[1])))],
    paths: [...new Set([...text.matchAll(/\b(?:apps|packages|scripts|notes)\/[\w./-]+/g)].map(m => m[0].replace(/[.)]+$/, "")))].slice(0, 12),
    gate: GATES.filter(([re]) => re.test(text)).map(([, g]) => g),
  };
}

// Markdown splits at headings (## and below), then long sections split at blank lines. An issue is one chunk.
export function chunk(doc: Doc): Chunk[] {
  const make = (heading: string, text: string): Chunk => {
    const body = text.trim();
    return { id: hash(`${doc.path}\n${heading}\n${body}`), source: doc.source, path: doc.path, heading, text: body, url: doc.url, facts: facts(body) };
  };
  if (doc.source === "issue") return [make(doc.title, `${doc.title}\n\n${doc.text}`.slice(0, MAX * 2))];
  const out: Chunk[] = [];
  let heading = doc.title, buf: string[] = [];
  const flush = () => {
    const text = buf.join("\n").replace(/```[\s\S]*?```/g, " ").trim();
    buf = [];
    if (text.length < 40) return;
    let part = "";
    for (const para of text.split(/\n\s*\n/)) {
      if (part && part.length + para.length > MAX) { out.push(make(heading, part)); part = ""; }
      part = part ? `${part}\n\n${para}` : para;
    }
    if (part) out.push(make(heading, part));
  };
  let fence = false;
  for (const line of doc.text.split("\n")) {
    if (line.startsWith("```")) fence = !fence;
    const h = !fence && /^#{1,4}\s+(.+)/.exec(line);
    if (h) { flush(); heading = h[1]?.trim() ?? heading; continue; }
    buf.push(line);
  }
  flush();
  return out;
}
