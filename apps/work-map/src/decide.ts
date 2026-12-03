// Pass 4, by rules: open todos and questions become work items, each with who should take it, a risk and the chunks
// that overlap it. A larger model would take this pass for the "unsure" chunks; this one costs nothing.
import { dot } from "./embed.ts";
import type { Labelled } from "./classify.ts";

export type Item = {
  id: string;
  title: string;
  path: string;
  url?: string | undefined;
  kind: "todo" | "question";
  topic: string;
  needs: "agent" | "person";
  why: string;
  risk: "low" | "medium" | "high";
  score: number;
  unsure: boolean;
  overlaps: { id: string; title: string; path: string; similarity: number }[];
};

// MiniLM puts related work at about 0.6 to 0.75 (a README's "Next" and the issue for it); unrelated text sits under 0.4.
export const OVERLAP = 0.6;

const PERSON_GATES = ["secret", "money", "manual", "taste"];

export function decide(chunks: Labelled[]): Item[] {
  const open = chunks.filter(c => c.labels.state === "open" && (c.labels.kind === "todo" || c.labels.kind === "question"));
  const items: Item[] = open.map(c => {
    const gates = c.facts.gate.filter(g => PERSON_GATES.includes(g));
    const asks = c.labels.kind === "question" && (c.source === "issue" || c.facts.asks > 0);
    const person = asks || gates.length > 0;
    const risk = c.facts.gate.some(g => g === "deploy" || g === "secret" || g === "money") ? "high"
      : c.facts.paths.some(p => p.startsWith("packages/")) || c.facts.paths.length > 3 ? "medium" : "low";
    return {
      id: c.id,
      title: c.heading,
      path: c.path,
      url: c.url,
      kind: c.labels.kind === "question" ? "question" : "todo",
      topic: c.labels.topic,
      needs: person ? "person" : "agent",
      why: gates.length ? `mentions ${gates.join(", ")}` : asks ? "a question for the owner" : "plain work an agent can take",
      risk,
      score: (c.source === "issue" ? 2 : 0) + c.facts.openBoxes + c.facts.todos + Math.min(3, c.facts.issues.length),
      unsure: c.labels.unsure,
      overlaps: [],
    };
  });
  const byId = new Map(open.map(c => [c.id, c]));
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j];
      if (!a || !b || a.path === b.path) continue;
      const va = byId.get(a.id)?.vector, vb = byId.get(b.id)?.vector;
      if (!va || !vb) continue;
      const s = dot(va, vb);
      if (s < OVERLAP) continue;
      const sim = Number(s.toFixed(3));
      a.overlaps.push({ id: b.id, title: b.title, path: b.path, similarity: sim });
      b.overlaps.push({ id: a.id, title: a.title, path: a.path, similarity: sim });
    }
  }
  for (const it of items) it.overlaps.sort((x, y) => y.similarity - x.similarity).splice(5);
  return items.sort((a, b) => b.score - a.score || b.overlaps.length - a.overlaps.length);
}
