// A face is bone under the skin. Auto-rig shared the hodag's muzzle out between the head, the neck and the chest, one side
// not like the other, so it bent as the head turned and each tooth and eye went off with its own patch of lip.
import type { Beast } from "./beasts.ts";

/** Whose face is held firm, and over how much of its height the neck's skin turns into the head's, going forward from the head joint. */
const FIRM: Record<string, { from: number; to: number }> = { hodag: { from: 0.02, to: 0.11 } };

/** Gives the head what the bones behind it pull of its own face. The front feet's share of a vertex stays theirs. The same beast back when its face isn't in FIRM. */
export function firmFace(beast: Beast): Beast {
  const { model, rig, sheet } = beast, firm = FIRM[model.name], head = sheet.names?.indexOf("head") ?? -1;
  if (!firm || head < 0) return beast;
  const behind = new Set<number>();
  for (let j = rig.parents[head]!; j >= 0; j = rig.parents[j]!) behind.add(j);
  // a shoulder hangs from the same bones, and pulls the cheek along when the leg swings
  for (const n of ["l_shoulder", "r_shoulder"]) { const j = sheet.names!.indexOf(n); if (j >= 0) behind.add(j); }
  const skinIndex = rig.skinIndex.slice(), skinWeight = rig.skinWeight.slice(), x0 = rig.joints[head * 3]!;
  const weigh = (v: number, x: number) => {
    const t = Math.max(0, Math.min(1, ((x - x0) / sheet.height - firm.from) / (firm.to - firm.from))), k = t * t * (3 - 2 * t);
    if (k <= 0) return;
    const own = [0, 1, 2, 3].find((n) => skinIndex[v * 4 + n] === head && skinWeight[v * 4 + n]! > 0);
    if (own === undefined) return;
    for (let n = 0; n < 4; n++) if (behind.has(skinIndex[v * 4 + n]!)) { const w = skinWeight[v * 4 + n]! * k; skinWeight[v * 4 + n]! -= w; skinWeight[v * 4 + own]! += w; }
  };
  for (const { geometry, start, count } of model.parts) { const at = geometry.getAttribute("position"); for (let i = 0; i < count; i++) weigh(start + i, at.getX(i)); }
  return { ...beast, rig: { ...rig, skinIndex, skinWeight } };
}
