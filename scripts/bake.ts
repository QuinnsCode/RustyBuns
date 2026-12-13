// Bake: shrink an app's GLBs and make lower-detail copies of each, keeping the originals as they are.
//
//   bun run bake <app>          dry run: each GLB under apps/<app>/public and its size before and after
//   bun run bake <app> --go     write them, beside the originals' tree under apps/<app>/public/baked/
//
// For public/models/afanc.glb it writes
//   baked/models/afanc.glb        meshopt-compressed and quantised, same shape, textures as KTX2 (load it with
//                                 GLTFLoader.setMeshoptDecoder and .setKTX2Loader: `gltfLoader` from @rustybuns/models/glb)
//   baked/models/afanc.lod1.glb   about half the triangles
//   baked/models/afanc.lod2.glb   about a fifth
//   baked/credits.json            every baked file's credit, read by `creditsCommand` from @rustybuns/util/credits
//
// A credit comes from the GLB's own metadata (glTF asset.copyright, asset.extras title/author/license/source, or an
// XMP packet's dc:title/dc:creator/dc:rights/dc:source). apps/<app>/credits.json fills in or overrides by file:
//   { "models/afanc.glb": { "author": "Jane Doe", "license": "CC-BY 4.0", "source": "https://..." } }
// The baked GLB carries its credit in asset.copyright, so it travels with the file. The run lists files with no credit.
// Textures become KTX2 (Basis Universal, through ktx2-encoder's wasm build, so no toktx to install), all ETC1S, colour
// maps in sRGB, normal maps in Basis's normal-map mode at a higher quality. A GPU keeps them compressed, an eighth to a quarter
// of a JPEG's decoded size, and the page skips decoding JPEGs. UASTC normal maps were tried and dropped: on Mythic's 512 px
// maps one came to 224-305 KB against the JPEG's 66 KB and ETC1S's 81 KB, even with RDO at its strongest.
// Nothing here runs Blender. Files under public/baked/ and files that already end in .lodN.glb are skipped.
import { Document, Logger, NodeIO, type Root, type Texture, type Transform } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRTextureBasisu, KHRXMP, type Packet } from "@gltf-transform/extensions";
import { dedup, meshopt, prune, simplify, weld } from "@gltf-transform/functions";
import { ktx2 } from "ktx2-encoder/gltf-transform";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { check, field, isRecord, rec } from "../packages/util/src/guard.ts";
import { type Credit, type Credits, isCredit } from "../packages/util/src/credits.ts";
import { decodePng } from "../packages/terrain/scripts/terrarium.ts";
import { appDir } from "./app-dirs.ts";
import { help } from "./help.ts";

/** The lower-detail copies: how much of the triangles each keeps. */
export const LODS = [0.5, 0.2] as const;

const io = async () => {
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  return new NodeIO().setLogger(new Logger(Logger.Verbosity.WARN)).registerExtensions(ALL_EXTENSIONS).registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });
};

const text = (v: unknown): string | undefined => {
  if (typeof v === "string" && v.trim()) return v.trim();
  // XMP keeps lists as { "@list": [...] } or arrays, and language strings as { "@value": ... }
  if (Array.isArray(v)) return v.map(text).filter(Boolean).join(", ") || undefined;
  if (isRecord(v)) for (const k of ["@value", "@list", "rdf:value"]) if (k in v) return text(field(v, k));
  return undefined;
};

/** Any image Bun reads (JPEG, PNG, WebP), as RGBA pixels, rows top down: what the Basis encoder takes in. */
export async function rgba(bytes: Uint8Array): Promise<{ width: number; height: number; data: Uint8Array }> {
  const { w, h, ch, px } = decodePng(await new Bun.Image(bytes).png({ compressionLevel: 1 }).bytes());
  if (ch === 4) return { width: w, height: h, data: px };
  const data = new Uint8Array(w * h * 4);
  for (let i = 0, j = 0; i < px.length; i += ch, j += 4) {
    const grey = ch < 3, a = ch === 2 || ch === 4;
    data[j] = px[i]!; data[j + 1] = px[i + (grey ? 0 : 1)]!; data[j + 2] = px[i + (grey ? 0 : 2)]!;
    data[j + 3] = a ? px[i + ch - 1]! : 255;
  }
  return { width: w, height: h, data };
}

/** Which slots hold colour (sRGB); every other map is data (linear). */
const COLOUR = /baseColor|emissive|sheenColor|specularColor|diffuse/;
/** The KTX2 passes, in order; each skips what an earlier one already made KTX2. */
export const textures = () => [
  ktx2({ slots: /normal/, isUASTC: false, qualityLevel: 200, isNormalMap: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, generateMipmap: true, imageDecoder: rgba }),
  ktx2({ slots: COLOUR, isUASTC: false, qualityLevel: 128, isPerceptual: true, isSetKTX2SRGBTransferFunc: true, generateMipmap: true, imageDecoder: rgba }),
  ktx2({ isUASTC: false, qualityLevel: 128, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, generateMipmap: true, imageDecoder: rgba }),
];

/** The KTX2 passes as one transform, with the wasm encoder's per-slice log (it writes through console.log) held back. */
const quiet = (passes: Transform[]): Transform => async (doc, ctx) => {
  const log = console.log;
  console.log = () => {};
  try { for (const p of passes) await p(doc, ctx); } finally { console.log = log; }
};

/** What a GLB's own metadata says about who made it. */
export function creditOf(root: Root): Partial<Credit> {
  const asset = root.getAsset();
  const said = [check(isCredit, asset.extras ?? {}), check(isCredit, root.getExtras())];
  const xmp = root.getExtension<Packet>(KHRXMP.EXTENSION_NAME);
  const pick = (k: keyof Credit, dc: string) => said.map((s) => s?.[k]).find(Boolean) || text(xmp?.getProperty(`dc:${dc}`));
  return {
    title: pick("title", "title"),
    author: pick("author", "creator") || "",
    license: pick("license", "rights") || asset.copyright || "",
    source: pick("source", "source"),
  };
}

const merge = (a: Partial<Credit>, b: Partial<Credit> | undefined): Credit => ({
  title: b?.title || a.title, author: b?.author || a.author || "", license: b?.license || a.license || "", source: b?.source || a.source,
});

const stamp = (doc: Document, c: Credit) => {
  const words = [c.title, c.author && `by ${c.author}`, c.license && `(${c.license})`].filter(Boolean).join(" ");
  if (words) doc.getRoot().getAsset().copyright = words;
  doc.getRoot().getAsset().extras = { ...c };
};

/** One GLB baked: the compressed full copy and each lower-detail copy, all carrying `credit`. */
export async function bakeGlb(bytes: Uint8Array, extra?: Partial<Credit>): Promise<{ full: Uint8Array; lods: Uint8Array[]; credit: Credit }> {
  const nio = await io();
  const read = () => nio.readBinary(bytes);
  const base = await read();
  const credit = merge(creditOf(base.getRoot()), extra);
  // the textures are encoded once, on the full copy; each lower-detail copy takes those same KTX2 bytes
  const ktx = new Map<string, Uint8Array>();
  const key = (img: Uint8Array) => Bun.hash(img).toString(36);
  const finish = async (doc: Document, ratio?: number) => {
    const reuse = ratio !== undefined;
    if (reuse) for (const t of doc.getRoot().listTextures()) {
      const done = t.getImage() && ktx.get(key(t.getImage()!));
      if (done) t.setImage(done).setMimeType("image/ktx2");
    }
    const before = new Map<Texture, Uint8Array | null>(reuse ? [] : doc.getRoot().listTextures().map((t): [Texture, Uint8Array | null] => [t, t.getImage()]));
    await doc.transform(
      // a material's name says what it is (a game shades a horn unlike a hide): two alike but named apart stay two
      dedup({ keepUniqueNames: true }), weld(),
      ...(ratio ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.01 })] : []),
      prune(), quiet(textures()), meshopt({ encoder: MeshoptEncoder, level: "medium" }),
    );
    for (const [t, was] of before) { const now = t.getImage(); if (was && now && t.getMimeType() === "image/ktx2") ktx.set(key(was), now); }
    if (doc.getRoot().listTextures().some((t) => t.getMimeType() === "image/ktx2")) doc.createExtension(KHRTextureBasisu).setRequired(true);
    doc.createExtension(EXTMeshoptCompression).setRequired(true);
    stamp(doc, credit);
    return nio.writeBinary(doc);
  };
  const full = await finish(base);
  const lods: Uint8Array[] = [];
  for (const r of LODS) lods.push(await finish(await read(), r));
  return { full, lods, credit };
}

const glbsUnder = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true }).map(String)
      .filter((f) => f.endsWith(".glb") && !f.startsWith("baked/") && !/\.lod\d+\.glb$/.test(f)).sort()
    : [];

const kb = (n: number) => `${(n / 1024).toFixed(0)} KB`;

async function main() {
  help(import.meta.path);
  const args = process.argv.slice(2), go = args.includes("--go"), app = args.find((a) => !a.startsWith("-"));
  if (!app) { console.error("which app? bun run bake <app> [--go]"); process.exit(1); }
  const root = resolve(import.meta.dir, ".."), dir = join(root, appDir(app)), pub = join(dir, "public"), out = join(pub, "baked");
  const files = glbsUnder(pub);
  if (!files.length) { console.log(`no GLBs under ${relative(root, pub)}`); return; }
  const sidecar = join(dir, "credits.json");
  const given = existsSync(sidecar) ? check(rec(isCredit), JSON.parse(readFileSync(sidecar, "utf8"))) : {};
  if (given === null) { console.error(`${relative(root, sidecar)} isn't a map of file to { author, license, title?, source? }`); process.exit(1); }
  const credits: Credits = { files: [] };
  let before = 0, after = 0, lodBytes = 0;
  const bare: string[] = [];
  for (const f of files) {
    const src = readFileSync(join(pub, f));
    const b = await bakeGlb(src, given[f]);
    before += src.byteLength; after += b.full.byteLength;
    lodBytes += b.lods.reduce((n, l) => n + l.byteLength, 0);
    console.log(`${f}  ${kb(src.byteLength)} -> ${kb(b.full.byteLength)}  (lods ${b.lods.map((l) => kb(l.byteLength)).join(", ")})`);
    credits.files.push({ file: f, ...b.credit });
    if (!b.credit.author && !b.credit.license) bare.push(f);
    if (!go) continue;
    const to = join(out, f);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, b.full);
    b.lods.forEach((l, i) => writeFileSync(to.replace(/\.glb$/, `.lod${i + 1}.glb`), l));
  }
  console.log(`\n${files.length} GLBs: ${kb(before)} -> ${kb(after)} (${((1 - after / before) * 100).toFixed(0)}% smaller), plus ${kb(lodBytes)} of lower-detail copies`);
  if (bare.length) console.log(`${bare.length} with no credit: add them to ${relative(root, sidecar)}`);
  if (go) {
    writeFileSync(join(out, "credits.json"), JSON.stringify(credits, null, 1) + "\n");
    console.log(`wrote ${relative(root, out)}/ (originals untouched)`);
  } else console.log("dry run: nothing written. --go writes them.");
}

if (import.meta.main) await main();
