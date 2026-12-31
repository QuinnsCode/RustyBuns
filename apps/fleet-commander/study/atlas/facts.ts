// What every model file costs: triangles, draws, materials, texture sizes, and texture memory once on the GPU.
// `bun study/atlas/facts.ts` writes facts.json beside itself.
import { Glob } from "bun";
type Acc = { count: number };
type Image = { type: string; bytes: number; size: [number, number] | null };
type Row = { file: string; kb: number; tris: number; draws: number; mats: number; uv: boolean; images: Image[]; px: number; ext: string[] | undefined };
const rows: Row[] = [];
const sizeOf = (b: Uint8Array): [number, number] | null => {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (b[0] === 0x89) return [v.getUint32(16), v.getUint32(20)];
  if (b[0] === 0xab) return [v.getUint32(20, true), v.getUint32(24, true)];
  if (b[0] === 0xff) for (let i = 2; i < b.length - 9; ) { const m = b[i + 1]!, n = v.getUint16(i + 2); if (m >= 0xc0 && m <= 0xc3) return [v.getUint16(i + 7), v.getUint16(i + 5)]; i += n + 2; }
  if (b[0] === 0x52 && b[8] === 0x57) { const k = String.fromCharCode(b[12]!, b[13]!, b[14]!, b[15]!); if (k === "VP8X") return [1 + (b[24]! | b[25]! << 8 | b[26]! << 16), 1 + (b[27]! | b[28]! << 8 | b[29]! << 16)]; if (k === "VP8 ") return [v.getUint16(26, true) & 0x3fff, v.getUint16(28, true) & 0x3fff]; if (k === "VP8L") { const n = v.getUint32(21, true); return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; } }
  return null;
};
const APPS = `${import.meta.dir}/../../..`;
for (const root of [`${APPS}/mythic-masters/public`, `${APPS}/fleet-commander/public`]) for await (const f of new Glob("**/*.glb").scan(root)) {
  const bytes = new Uint8Array(await Bun.file(`${root}/${f}`).arrayBuffer()), v = new DataView(bytes.buffer);
  const jl = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jl))), bin = 20 + jl + 8;
  let tris = 0, draws = 0;
  for (const m of j.meshes ?? []) for (const p of m.primitives) { draws++; const a: Acc = j.accessors[p.indices ?? p.attributes.POSITION]; tris += a.count / 3; }
  const images = (j.images ?? []).map((i: { bufferView?: number; mimeType?: string }) => { const b = j.bufferViews[i.bufferView ?? 0]; const at = bin + (b.byteOffset ?? 0); return { type: i.mimeType, bytes: b.byteLength, size: sizeOf(bytes.subarray(at, at + b.byteLength)) }; });
  const px = images.reduce((s: number, i: { size: [number, number] | null }) => s + (i.size ? i.size[0] * i.size[1] : 0), 0);
  rows.push({ file: `${root.split("/").at(-2)}/${f}`, kb: Math.round(bytes.length / 1024), tris: Math.round(tris), draws, mats: (j.materials ?? []).length, uv: JSON.stringify(j.meshes ?? []).includes("TEXCOORD_0"), images, px, ext: j.extensionsUsed });
}
rows.sort((a, b) => a.file.localeCompare(b.file));
await Bun.write(new URL("facts.json", import.meta.url).pathname, JSON.stringify(rows, null, 1));
const by: Record<string, { n: number; kb: number; tris: number; draws: number; px: number; imgs: number; sizes: Record<string, number> }> = {};
for (const r of rows) { const d = r.file.replace(/\/[^/]*$/, "") + (/\.lod\d/.exec(r.file)?.[0] ?? ""), b = by[d] ??= { n: 0, kb: 0, tris: 0, draws: 0, px: 0, imgs: 0, sizes: {} }; b.n++; b.kb += r.kb; b.tris += r.tris; b.draws += r.draws; b.px += r.px; b.imgs += r.images.length; for (const i of r.images) { const k = `${i.type?.split("/")[1]} ${i.size?.join("x")}`; b.sizes[k] = (b.sizes[k] ?? 0) + 1; } }
for (const [k, b] of Object.entries(by)) console.log(k, JSON.stringify(b));
