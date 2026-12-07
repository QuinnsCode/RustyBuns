// A drawing as a .excalidraw file: the skeleton elements fighters (and the pen) draw with, filled out to the
// full elements Excalidraw saves, so the file opens there as it is. Pure, no I/O.

import { isLinear, type SkeletonEl } from "./types.ts";

const FONT_W = 0.6, LINE_H = 1.25;
// Excalidraw's hand-drawn wobble comes from each element's seed: the same id always wobbles the same way (FNV-1a).
const seedOf = (id: string) => { let h = 2166136261; for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) || 1; };

function full(el: SkeletonEl, id: string) {
  const seed = seedOf(id);
  const base = {
    id, x: el.x, y: el.y, angle: 0,
    strokeColor: el.strokeColor ?? "#1e1e1e", backgroundColor: el.backgroundColor ?? "transparent",
    fillStyle: el.fillStyle ?? "solid", strokeWidth: el.strokeWidth ?? 2, strokeStyle: "solid", roughness: el.roughness ?? 1, opacity: 100,
    groupIds: [], frameId: null, roundness: null, seed, version: 1, versionNonce: (seed * 31) >>> 0, isDeleted: false,
    boundElements: null, updated: 1, link: null, locked: false,
  };
  if (isLinear(el)) {
    const xs = el.points.map((p) => p[0]), ys = el.points.map((p) => p[1]);
    return {
      ...base, type: el.type, points: el.points,
      width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys),
      lastCommittedPoint: null, startBinding: null, endBinding: null, startArrowhead: null, endArrowhead: el.type === "arrow" ? "arrow" : null,
    };
  }
  if (el.type === "text") {
    const fontSize = el.fontSize ?? 20, lines = el.text.split("\n");
    return {
      ...base, type: "text", text: el.text, originalText: el.text, fontSize, fontFamily: 1, textAlign: "left", verticalAlign: "top",
      containerId: null, lineHeight: LINE_H, autoResize: true,
      width: Math.max(...lines.map((l) => l.length)) * fontSize * FONT_W, height: lines.length * fontSize * LINE_H,
    };
  }
  return { ...base, type: el.type, width: el.width, height: el.height };
}

/** Every side's shapes in one file, side by side as they were drawn. Ids get the side so two sides never clash. */
export function toExcalidraw(scenes: readonly (readonly SkeletonEl[])[], source: string) {
  return {
    type: "excalidraw", version: 2, source,
    elements: scenes.flatMap((scene, side) => scene.map((el) => full(el, `${side}-${el.id}`))),
    appState: { viewBackgroundColor: "#ffffff", gridSize: null },
    files: {},
  };
}
