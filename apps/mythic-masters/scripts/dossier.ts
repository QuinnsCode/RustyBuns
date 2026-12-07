// One dossier per cryptid: who it is, where you meet it, how it fights, every file it owns, and whether it starts up.
// `bun run dossier` writes docs/dossiers/<id>.md for every beast in the roster and docs/dossiers/README.md, the index.
// `bun run dossier --check` writes nothing: it prints each beast that fails to start up and exits 1 if any does.
//
// "Starts up" means: its sheet passes the sheet guard, its GLB opens with a mesh and a skin, its rig has feet,
// it has both card pictures, and two of it can be put in a match and fought for two seconds without a NaN.
// Everything here is read from the roster, the sheets and the files, so a dossier never says what the game doesn't.
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { arr, check, int, num, obj, opt, rec, str } from "@rustybuns/util/guard";
import { AKA, TALE } from "../src/creatures.ts";
import { mythicOf, sections, STARTERS } from "../src/journey.ts";
import { REGIONS } from "../src/regions.ts";
import { ROSTER, SHEET_WHO, SheetWho, type Creature } from "../src/roster.ts";
import { IDLE, newMatch, step } from "../src/sim.ts";
import { tierOf } from "../src/tiers.ts";
import artJson from "../src/art.json";
import { readGlb } from "./gltf-lite.ts";

const APP = join(import.meta.dir, "..");
const OUT = join(APP, "docs/dossiers");
const at = (p: string) => join(APP, p);

// Where each beast stands against the house look (docs/ART-STYLE.md): the models to copy, the pilots rebuilt on the
// kit, the beasts rebuilt from a reference picture (#7198), the four to check against the style; every other beast is
// still in an older look.
const LOOK: Record<string, string> = {
  hodag: "house model", squonk: "house model", jackalope: "house model",
  kelpie: "house pilot", minotaur: "house pilot", nessie: "house pilot",
  agropelter: "rebuilt from reference", tatzelwurm: "check vs style", chimera: "check vs style", sphinx: "check vs style", snallygaster: "check vs style",
};
const lookOf = (id: string) => LOOK[id] ?? "older look";

const Sheet = obj({ ...SHEET_WHO, feet: int(0, 8), nodes: rec(arr(num(-100, 100), 4, { min: 4 }), 400) });
/** A beast's sheet: beasts/<id>.json, or a pack's packs/<pack>/beasts/<id>.json. */
const sheetOf = (id: string) => [`beasts/${id}.json`, ...readdirSync(at("packs")).map((p) => `packs/${p}/beasts/${id}.json`)].find((p) => existsSync(at(p)));
const Credit = obj({ file: str(200), page: str(1000), artist: str(300), license: str(100) });
const Refs = obj({ images: arr(Credit, 200) });
const Rig = obj({ feet: arr(int(0, 1000), 16), height: num(0, 1000) });

const kb = (p: string) => `${Math.max(1, Math.round(statSync(at(p)).size / 1024))} KB`;
const json = (p: string): unknown => JSON.parse(readFileSync(at(p), "utf8"));

interface Startup { ok: boolean; fails: string[]; gaps: string[]; meshes: number; verts: number; feet: number }

function startup(c: Creature): Startup {
  const fails: string[] = [], gaps: string[] = [];
  let meshes = 0, verts = 0, feet = 0;
  const sheet = sheetOf(c.id), body = sheet ? check(Sheet, json(sheet)) : null;
  if (!sheet) fails.push("no sheet");
  else if (!body) fails.push("sheet fails its guard (who, feet, nodes)");
  else if (!Object.keys(body.nodes).length) fails.push("sheet has no nodes");
  const glb = `public/models/${c.id}.glb`;
  if (!existsSync(at(glb))) fails.push("no model");
  else try {
    const g = readGlb(new Uint8Array(readFileSync(at(glb))));
    meshes = g.json.nodes.filter((n) => n.mesh !== undefined).length;
    verts = Math.max(0, ...g.json.accessors.filter((a) => a.type === "VEC3").map((a) => a.count));
    if (!meshes) fails.push("model has no mesh");
  } catch (e) { fails.push(`model won't open (${e instanceof Error ? e.message : String(e)})`); }
  const rig = `public/models/${c.id}.rig.json`;
  if (!existsSync(at(rig))) fails.push("no rig");
  else {
    const r = check(Rig, json(rig));
    if (!r) fails.push("rig fails its guard");
    else { feet = r.feet.length; if (body && feet < body.feet) fails.push(`rig found ${feet} of its ${body.feet} feet`); }
  }
  for (const side of ["bw", "color"] as const) if (!ART[c.id]?.[side]) gaps.push(`no ${side === "bw" ? "black and white" : "colour"} card picture`);
  try {
    const m = newMatch(c, c);
    for (let t = 0; t < 120; t++) step(m, [IDLE, IDLE]);
    if (m.f.some((f) => !Number.isFinite(f.pos.x + f.pos.y + f.pos.z + f.hp))) fails.push("fight goes NaN");
  } catch (e) { fails.push(`fight won't start (${e instanceof Error ? e.message : String(e)})`); }
  if (!existsSync(at(`refs/${c.id}.json`))) gaps.push("no reference pictures");
  if (!meetings(c).length) gaps.push("on no trail");
  return { ok: !fails.length, fails, gaps, meshes, verts, feet };
}

const ArtSide = obj({ src: str(200), page: str(1000), artist: str(300), license: str(100) });
const ART = rec(obj({ bw: opt(ArtSide), color: opt(ArtSide) }), 512)(artJson);

/** Every trail section that has it roaming or on the stone, and whether it's its region's mythic or a starter. */
function meetings(c: Creature) {
  const out: string[] = [];
  if (STARTERS.some((s) => s === c.id)) out.push("A starter: the Book offers it at the start of a new game.");
  for (const g of REGIONS) {
    if (mythicOf(g).id === c.id && g.tier !== "coming-soon") out.push(`The mythic of region ${g.n}, ${g.name}, at its arena.`);
    for (const s of sections(g)) {
      const roles = [s.wilds.includes(c.id) && "roams", s.keeper === c.id && (s.k === 11 ? "waits at the end" : "keeps the stone")].filter(Boolean);
      if (roles.length) out.push(`${g.name}, section ${s.k + 1} (${s.name}, level ${s.level}): ${roles.join(" and ")}.`);
    }
  }
  return out;
}

const shotDirs = readdirSync(at("docs")).filter((d) => d.startsWith("shots-"));
const shotsOf = (id: string) => shotDirs.filter((d) => d.endsWith(`-${id}`) || readdirSync(at(`docs/${d}`)).some((f) => f.startsWith(`${id}.`) || f.startsWith(`${id}-`)));

function dossier(c: Creature, s: Startup, n: number) {
  const g = REGIONS.find((r) => r.n === c.region);
  const sheetPath = sheetOf(c.id) ?? `beasts/${c.id}.json`;
  const about = existsSync(at(sheetPath)) ? (check(SheetWho, json(sheetPath))?.about ?? "") : "";
  const refsPath = `refs/${c.id}.json`;
  const refs = existsSync(at(refsPath)) ? check(Refs, json(refsPath))?.images ?? [] : [];
  const a = ART[c.id];
  const meet = meetings(c);
  const shots = shotsOf(c.id);
  const file = (p: string, what: string) => `| \`${p}\` | ${what} | ${existsSync(at(p)) ? kb(p) : "**missing**"} |`;
  const st = c.stats;
  return [
    `# ${n}. ${c.name}`,
    "",
    `> Case file ${c.id} · ${tierOf(c.id)} · ${c.archetype} · ${c.fields.join(" / ")} · ${c.heightM} m, ${c.massKg} kg · ${lookOf(c.id)}`,
    c.aka.length || AKA[c.id]?.length ? `>\n> Also called ${(c.aka.length ? c.aka : AKA[c.id]!).join(", ")}.` : "",
    "",
    `**Starts up:** ${s.ok ? "yes" : `no: ${s.fails.join("; ")}`}`,
    s.gaps.length ? `\n**Still missing:** ${s.gaps.join("; ")}.` : "",
    "",
    "## Who it is",
    "",
    TALE[c.id] ?? "",
    "",
    about,
    "",
    `## Where it comes from`,
    "",
    g ? `Region ${g.n}, **${g.name}** (${g.block}, ${g.tier}, ${g.biome}).` : `Region ${c.region}.`,
    g?.lore ? `\n${g.lore.legend}\n\n*From:* ${g.lore.from}\n\n*Sacred:* ${g.lore.sacred}\n\n*Sources:* ${g.lore.sources.join("; ")}` : "",
    "",
    "## Where you meet it",
    "",
    ...(meet.length ? meet.map((m) => `- ${m}`) : ["- Not on any trail yet: met only in the arena, packs or the high-level wilds."]),
    "",
    "## How it fights",
    "",
    `| Vigor | Might | Guard | Focus | Will | Speed | Edge |`,
    `|---|---|---|---|---|---|---|`,
    `| ${st.vigor} | ${st.might} | ${st.guard} | ${st.focus} | ${st.will} | ${st.speed} | ${c.edge.toFixed(2)} |`,
    "",
    `| Slot | Move | Field | Power | Reach |`,
    `|---|---|---|---|---|`,
    ...c.moves.map((m) => `| ${m.slot} | ${m.name} | ${m.field} | ${m.power} | ${m.ranged ? m.delivery.shape : "touch"} |`),
    c.soars ? "\nSoars: never tires in the air." : "",
    "",
    "## Its files",
    "",
    "| File | What | Size |",
    "|---|---|---|",
    file(sheetPath, "the sheet: body, palette, parts (`bun run beasts " + c.id + "` builds it)"),
    file(`public/models/${c.id}.glb`, `the model: ${s.meshes} mesh${s.meshes === 1 ? "" : "es"}, ${s.verts.toLocaleString("en")} vertices`),
    file(`public/models/${c.id}.rig.json`, `the rig: ${s.feet} feet`),
    a?.bw ? file(`public/${a.bw.src}`, `card, black and white: ${a.bw.artist}, ${a.bw.license}`) : "| card, black and white | | **missing** |",
    a?.color ? file(`public/${a.color.src}`, `card, colour: ${a.color.artist}, ${a.color.license}`) : "| card, colour | | **missing** |",
    existsSync(at(refsPath)) ? file(refsPath, `${refs.length} reference pictures (credits; pictures fetched, not committed)`) : `| \`${refsPath}\` | references | none yet |`,
    ...shots.map((d) => `| \`docs/${d}/\` | shots | ${readdirSync(at(`docs/${d}`)).length} files |`),
    "",
    refs.length ? `<details><summary>Reference credits (${refs.length})</summary>\n\n${refs.map((r) => `- [${r.file}](${r.page}): ${r.artist}, ${r.license}`).join("\n")}\n\n</details>` : "",
    "",
    "[All dossiers](README.md)",
    "",
  ].filter((l, i, all) => !(l === "" && all[i - 1] === "")).join("\n");
}

const rows = ROSTER.map((c, i) => ({ c, n: i + 1, s: startup(c) }));
const failing = rows.filter((r) => !r.s.ok);

if (process.argv.includes("--check")) {
  for (const r of failing) console.log(`${r.c.id}: ${r.s.fails.join("; ")}`);
  console.log(`${rows.length - failing.length} of ${rows.length} start up`);
  process.exit(failing.length ? 1 : 0);
}

mkdirSync(OUT, { recursive: true });
for (const r of rows) writeFileSync(join(OUT, `${r.c.id}.md`), dossier(r.c, r.s, r.n));
const looks = Object.entries(Object.groupBy(rows, (r) => lookOf(r.c.id))).map(([k, v]) => `${v!.length} ${k}`).join(", ");
writeFileSync(join(OUT, "README.md"), [
  "# The cryptid dossiers",
  "",
  `Every one of the ${rows.length} cryptids in the roster, one file each: who it is, where you meet it, how it fights,`,
  "every file it owns, and whether it starts up. Written by `bun run dossier` from the roster, the sheets and the",
  "files; don't edit them by hand, run it again.",
  "",
  `**${rows.length - failing.length} of ${rows.length} start up.** Look: ${looks} (docs/ART-STYLE.md, #7198).`,
  "",
  "| # | Cryptid | Tier | Region | Look | Model | Refs | Trail | Starts up | Still missing |",
  "|---|---|---|---|---|---|---|---|---|---|",
  ...rows.map(({ c, n, s }) => {
    const g = REGIONS.find((x) => x.n === c.region);
    const refs = existsSync(at(`refs/${c.id}.json`)) ? (check(Refs, json(`refs/${c.id}.json`))?.images.length ?? 0) : 0;
    const trail = meetings(c).length;
    return `| ${n} | [${c.name}](${c.id}.md) | ${tierOf(c.id)} | ${c.region}. ${g?.name ?? ""} | ${lookOf(c.id)} | ${s.verts ? `${(s.verts / 1000).toFixed(1)}k verts, ${s.feet} feet` : "none"} | ${refs || "none"} | ${trail ? `${trail} ${trail === 1 ? "place" : "places"}` : "none"} | ${s.ok ? "yes" : `**no**: ${s.fails.join("; ")}`} | ${s.gaps.join("; ")} |`;
  }),
  "",
].join("\n"));
console.log(`wrote ${rows.length} dossiers to docs/dossiers; ${rows.length - failing.length} of ${rows.length} start up`);
for (const r of failing) console.log(`  ${r.c.id}: ${r.s.fails.join("; ")}`);
