import { expect, test } from "bun:test";
import { DIMS, unit, type Embedder } from "../src/embed.ts";
import { mapWork } from "../src/map.ts";
import type { Doc } from "../src/static.ts";

// A stand-in for the model: words hashed into the same 384 slots, so shared words mean nearby vectors. CI downloads nothing.
const words: Embedder = async texts => texts.map(t => {
  const v = new Float32Array(DIMS);
  for (const w of t.toLowerCase().match(/[a-z]{3,}/g) ?? []) {
    let h = 0;
    for (const ch of w) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    v[h % DIMS] = (v[h % DIMS] ?? 0) + 1;
  }
  return unit(v);
});

const docs: Doc[] = [
  { source: "readme", path: "apps/kite/README.md", title: "Kite", text: "# Kite\n\nA kite flying game in the wind.\n\n## Next\n\n- [ ] gusty wind that tugs the kite line in storms\n- [x] the kite flies\n\n## How it runs\n\nThe page opens a socket and streams the wind each second from the server to every player." },
  { source: "issue", path: "#12", title: "Kite: gusty wind that tugs the kite line in storms", text: "The kite line should tug when the storm wind gusts.", url: "https://example.invalid/12" },
  { source: "issue", path: "#13", title: "Should the kite deploy to the edge or stay local?", text: "Which one does the owner want? It changes the bill.", url: "https://example.invalid/13" },
  { source: "note", path: "notes/WIND.md", title: "Wind", text: "# Wind\n\n## Decided\n\nWe decided the wind comes from a fixed table, not live weather, because it is cheaper and works offline." },
];

test("a pass over a README, two issues and a note finds the work, who takes it, and the overlap", async () => {
  const map = await mapWork(docs, words, [["kite", "A kite flying game in the wind."], ["boat", "A sailing boat race on the sea."]]);

  // The README's open box and issue #12 say the same thing in two places: one work item each, linked as overlapping.
  const box = map.items.find(i => i.path === "apps/kite/README.md");
  const twelve = map.items.find(i => i.path === "#12");
  expect(box?.kind).toBe("todo");
  expect(box?.needs).toBe("agent");
  expect(twelve?.overlaps.map(o => o.path)).toContain("apps/kite/README.md");
  expect(twelve?.topic).toBe("kite");

  // A question that names a deploy and the bill goes to a person, at high risk.
  const thirteen = map.items.find(i => i.path === "#13");
  expect(thirteen).toMatchObject({ kind: "question", needs: "person", risk: "high" });

  // The decision note and the "How it runs" section are context, not work.
  expect(map.items.some(i => i.path === "notes/WIND.md")).toBe(false);
  expect(map.items.some(i => i.title === "How it runs")).toBe(false);

  // Every chunk gets a 48-byte address and a point on the flat map.
  expect(Object.values(map.addresses).every(h => h.length === 96)).toBe(true);
  expect(map.points.every(p => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)).toBe(true);
  expect(map.counts.chunks).toBe(map.points.length);
});
