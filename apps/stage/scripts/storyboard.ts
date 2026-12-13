// The storyboard: every scene of a game as a page of panels, drawn from the same compiled reel the game plays. Each
// take gets three frames (where each cast member sits in a 16:9 view through that take's lens) and the scene gets a
// top-down map of the camera's path over its anchors. Heights are drawn as the anchors give them; the ground is flat.
//
//   bun apps/stage/scripts/storyboard.ts fleet-commander > storyboard.html
//
// Pure: no browser, no server. A scene that doesn't compile stops the page with its path, as stage_scene_check would.
// From Druids' Curse (src/scripts/storyboard.ts).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseJson } from "@rustybuns/util/http";
import { compile, shotList, type Compiled, type SceneStage, type ShotTake } from "@rustybuns/util/lab/shotlist";
type Vec3 = { x: number; y: number; z: number };

const app = process.argv[2] ?? "fleet-commander";
if (!/^[a-z0-9-]+$/.test(app)) throw new Error(`"${app}" is not an app id`);
const APP = join(import.meta.dir, "../..", app);
const { STORY }: { STORY: SceneStage } = await import(join(APP, "src/story/anchors.ts"));
const LISTS = Object.fromEntries(readdirSync(join(APP, "scenes")).filter((f) => f.endsWith(".json")).map((f) => [f.slice(0, -5), parseJson(readFileSync(join(APP, "scenes", f), "utf8"))]));

const CSS = `/* the house look: graphite, gold for what matters, Russo One for names and Exo 2 for words; six quiet take hues */
:root{color-scheme:dark;--bg:#111315;--panel:#191c1f;--ink:#eef1f2;--dim:#99a2a7;--rule:#2a2f33;--accent:#ffb000;--sky:#1a2530;--ground:#24302a;--fig:#eef1f2;--t0:#2f9e5b;--t1:#d08a1f;--t2:#3b7fd1;--t3:#c2456b;--t4:#7c5cc4;--t5:#2aa3a3}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 "Exo 2",system-ui,sans-serif;overflow-x:clip}
main{max-width:1240px;margin:0 auto;padding:clamp(24px,4vw,56px) max(4vw,16px)}
h1,h2{font-family:"Russo One","Arial Black",sans-serif;font-weight:400;line-height:1.05;margin:0}
h1{font-size:clamp(30px,5vw,44px);text-wrap:balance}
h2{font-size:clamp(22px,3vw,30px);color:var(--accent)}
.lede{max-width:70ch;color:var(--dim);margin:12px 0 20px}
code{font-family:ui-monospace,Menlo,monospace;font-size:.82em;overflow-wrap:anywhere}
nav{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:28px}
nav a{color:var(--ink);text-decoration:none;border:1px solid var(--rule);border-radius:999px;padding:8px 14px;min-height:40px;display:inline-flex;align-items:center}
nav a:hover,nav a:focus-visible{border-color:var(--accent);color:var(--accent);outline:none}
.scene{border-top:2px solid var(--rule);padding-top:28px;margin-top:36px}
.where{margin:8px 0 4px;color:var(--dim)}
.about{margin:4px 0;max-width:80ch}
.cast{margin:4px 0 14px;color:var(--dim);font-size:15px}
.timeline{position:relative;margin:8px 0 22px}
.segs{display:flex;gap:2px;height:22px;border-radius:4px;overflow:hidden}
.seg{display:flex;align-items:center;justify-content:center;color:#fff;font:600 13px/1 system-ui,sans-serif}
.marks{position:relative;height:10px;margin-top:3px}
.mark{position:absolute;top:0;width:2px;height:10px;background:var(--dim)}
.m-line{background:var(--accent)}.m-card{background:var(--t1)}
.body{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:28px;align-items:start}
aside{position:sticky;top:16px}
.take{background:var(--panel);border:1px solid var(--rule);border-radius:8px;padding:12px 14px;margin-bottom:14px}
.take-head{display:flex;flex-wrap:wrap;align-items:baseline;gap:6px 12px;margin-bottom:8px}
.n{font:600 15px/1 system-ui,sans-serif;background:var(--ink);color:var(--bg);border-radius:4px;padding:4px 7px}
.kind{font-family:"Russo One",sans-serif;font-size:18px}
.meta{color:var(--dim);font-size:15px;white-space:nowrap}
.frames{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
figure{margin:0}
figcaption{font:13px/1.2 system-ui,sans-serif;color:var(--dim);margin-top:3px}
.frame{display:block;width:100%;height:auto;border-radius:4px;border:1px solid var(--rule)}
.sky{fill:var(--sky)}.ground{fill:var(--ground)}
.thirds line{stroke:var(--fig);stroke-opacity:.14;stroke-width:1}
.fig rect{fill:var(--fig)}
.fig text,.lens{font:600 12px system-ui,sans-serif;fill:var(--fig);text-anchor:middle;paint-order:stroke;stroke:var(--sky);stroke-width:3px}
.lens{text-anchor:end;font-weight:400}
.note{margin:8px 0 0;font-style:italic;color:var(--dim)}
.said{margin:8px 0 0;padding-left:18px}
.said li{margin:2px 0}
.at{color:var(--dim);font-size:14px;white-space:nowrap}
.cue,.card{color:var(--dim)}
.map{width:100%;height:auto;background:var(--panel);border:1px solid var(--rule);border-radius:8px}
.path{stroke-width:3;stroke-linecap:round}.aim{stroke-width:1.5;stroke-opacity:.7}
.t0{stroke:var(--t0);background:var(--t0)}.t1{stroke:var(--t1);background:var(--t1)}.t2{stroke:var(--t2);background:var(--t2)}.t3{stroke:var(--t3);background:var(--t3)}.t4{stroke:var(--t4);background:var(--t4)}.t5{stroke:var(--t5);background:var(--t5)}
.anchor{fill:var(--ink)}
.anchor-label,.scale{font:12px system-ui,sans-serif;fill:var(--ink);text-anchor:middle;paint-order:stroke;stroke:var(--panel);stroke-width:3px}
.scale{text-anchor:start;fill:var(--dim)}
.map-key{font-size:14px;color:var(--dim);margin:6px 0 0}
@media(max-width:900px){.body{grid-template-columns:minmax(0,1fr)}aside{position:static;max-width:420px}}
@media(max-width:520px){.frames{grid-template-columns:minmax(0,1fr)}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}`;

const W = 320, H = 180;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const f1 = (n: number) => (Math.round(n * 10) / 10).toString();
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vec3, b: Vec3) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec3, b: Vec3): Vec3 => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const unit = (a: Vec3): Vec3 => { const d = Math.hypot(a.x, a.y, a.z) || 1; return { x: a.x / d, y: a.y / d, z: a.z / d }; };

/** One frame: who is where in a 16:9 view from `from` at `at` through a `lens`-degree lens, tilted `roll`. */
function frameSvg(from: Vec3, at: Vec3, lens: number, roll: number, cast: [name: string, p: Vec3][]): string {
  const f = unit(sub(at, from)), r0 = unit(cross(f, { x: 0, y: 1, z: 0 })), u0 = cross(r0, f);
  const c = Math.cos(roll), s = Math.sin(roll);
  const r = { x: r0.x * c + u0.x * s, y: r0.y * c + u0.y * s, z: r0.z * c + u0.z * s };
  const u = { x: u0.x * c - r0.x * s, y: u0.y * c - r0.y * s, z: u0.z * c - r0.z * s };
  const t = Math.tan((lens * Math.PI) / 360), aspect = W / H;
  const proj = (p: Vec3): [number, number, number] | null => {
    const d = sub(p, from), z = dot(d, f);
    if (z < 0.2) return null;
    return [(dot(d, r) / (z * t * aspect) + 1) * W / 2, (1 - dot(d, u) / (z * t)) * H / 2, z];
  };
  // The horizon: a level direction far off, at the camera's height.
  const lv = unit({ x: f.x, y: 0, z: f.z }), side = unit(cross(lv, { x: 0, y: 1, z: 0 }));
  const far = (k: number) => proj({ x: from.x + lv.x * 1e5 + side.x * k * 1e5, y: from.y, z: from.z + lv.z * 1e5 + side.z * k * 1e5 });
  const h1 = far(-3), h2 = far(3);
  let out = `<svg viewBox="0 0 ${W} ${H}" class="frame" role="img"><rect width="${W}" height="${H}" class="sky"/>`;
  if (h1 && h2) {
    const [x1, y1] = h1, [x2, y2] = h2;
    out += `<polygon points="${f1(x1)},${f1(y1)} ${f1(x2)},${f1(y2)} ${f1(x2)},${H * 4} ${f1(x1)},${H * 4}" class="ground"/>`;
  }
  out += `<g class="thirds"><line x1="${W / 3}" y1="0" x2="${W / 3}" y2="${H}"/><line x1="${(2 * W) / 3}" y1="0" x2="${(2 * W) / 3}" y2="${H}"/><line x1="0" y1="${H / 3}" x2="${W}" y2="${H / 3}"/><line x1="0" y1="${(2 * H) / 3}" x2="${W}" y2="${(2 * H) / 3}"/></g>`;
  const drawn = cast.flatMap(([name, p]) => {
    const feet = proj(p), head = proj({ ...p, y: p.y + 1.8 });
    return feet && head ? [{ name, feet, head }] : [];
  }).sort((a, b) => b.feet[2] - a.feet[2]);
  for (const { name, feet, head } of drawn) {
    const [fx, fy] = feet, [hx, hy] = head, tall = Math.max(2, fy - hy), wide = Math.max(1.5, tall * 0.28);
    if (fx < -W || fx > 2 * W || hy > 2 * H || fy < -H) continue;
    out += `<g class="fig"><rect x="${f1(hx - wide / 2)}" y="${f1(hy)}" width="${f1(wide)}" height="${f1(tall)}" rx="${f1(wide / 2)}"/>`;
    out += `<text x="${f1(Math.min(W - 4, Math.max(4, hx)))}" y="${f1(Math.max(11, Math.min(H - 4, hy - 4)))}">${esc(name)}</text></g>`;
  }
  return out + `<text x="${W - 6}" y="${H - 6}" class="lens">${Math.round(lens)}°</text></svg>`;
}

/** The scene from above: its anchors, and the camera's path coloured by take, with where it looks every second. */
function mapSvg(c: Compiled, points: [string, Vec3][]): string {
  const samples: { t: number; from: Vec3; at: Vec3; take: number }[] = [];
  for (let t = 0; t <= c.list.seconds; t += 0.1) { const fr = c.reel.at(t); samples.push({ t, from: fr.from, at: fr.at, take: fr.take }); }
  const xs = [...samples.map((s) => s.from.x), ...points.map(([, p]) => p.x)], zs = [...samples.map((s) => s.from.z), ...points.map(([, p]) => p.z)];
  const pad = 6, x0 = Math.min(...xs) - pad, x1 = Math.max(...xs) + pad, z0 = Math.min(...zs) - pad, z1 = Math.max(...zs) + pad;
  const span = Math.max(x1 - x0, z1 - z0), S = 300, k = S / span;
  const X = (x: number) => f1((x - x0) * k + (S - (x1 - x0) * k) / 2), Z = (z: number) => f1((z - z0) * k + (S - (z1 - z0) * k) / 2);
  let out = `<svg viewBox="0 0 ${S} ${S}" class="map" role="img">`;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!, b = samples[i]!;
    out += `<line x1="${X(a.from.x)}" y1="${Z(a.from.z)}" x2="${X(b.from.x)}" y2="${Z(b.from.z)}" class="path t${b.take % 6}"/>`;
  }
  for (const s of samples.filter((_, i) => i % 10 === 0)) {
    const d = unit({ x: s.at.x - s.from.x, y: 0, z: s.at.z - s.from.z });
    out += `<line x1="${X(s.from.x)}" y1="${Z(s.from.z)}" x2="${X(s.from.x + d.x * 10 / k)}" y2="${Z(s.from.z + d.z * 10 / k)}" class="aim t${s.take % 6}"/>`;
  }
  for (const [name, p] of points) out += `<circle cx="${X(p.x)}" cy="${Z(p.z)}" r="3.5" class="anchor"/><text x="${X(p.x)}" y="${f1(Number(Z(p.z)) - 6)}" class="anchor-label">${esc(name)}</text>`;
  return out + `<text x="6" y="${S - 6}" class="scale">${Math.round(span)} m across · +z down</text></svg>`;
}

const kindWords: Record<ShotTake["shot"], string> = {
  truck: "truck (parallax slide)", orbit: "orbit", crane: "crane (rise and reveal)", dollyZoom: "dolly zoom (vertigo)", still: "still",
  dolly: "dolly", overShoulder: "over the shoulder", push: "push in", track: "track",
};
const intoWords = (t: ShotTake) => !t.into || t.into === "cut" ? "cut" : Object.entries(t.into).map(([k, v]) => `${k} ${v} s`)[0]!;

function scenePage(name: string): string {
  const json = LISTS[name], l = shotList(json), c = compile(json, STORY.resolve);
  const cast = Object.keys(l.cast).map((k) => [k, c.where(l.cast[k]!, 0)] as [string, Vec3]);
  let start = 0;
  const takes = l.takes.map((t, i) => {
    const s0 = start; start += t.seconds;
    const frames = [0.12, 0.5, 0.88].map((u) => {
      const tt = s0 + u * t.seconds, fr = c.reel.at(tt);
      const now = Object.keys(l.cast).map((k) => [k, c.where(l.cast[k]!, tt)] as [string, Vec3]);
      return `<figure>${frameSvg(fr.from, fr.at, fr.fov ?? 50, fr.roll, now)}<figcaption>${f1(tt)} s</figcaption></figure>`;
    }).join("");
    const said = (l.events ?? []).filter((e) => e.at >= s0 && e.at < start).map((e) =>
      "line" in e ? `<li class="line">${e.line.who ? `<b>${esc(e.line.who)}</b> ` : "<i>narration</i> "}${esc(e.line.text)} <span class="at">${f1(e.at)} s</span></li>`
      : "card" in e ? `<li class="card">Card: ${esc(e.card.text)}${e.card.sub ? ` / ${esc(e.card.sub)}` : ""} <span class="at">${f1(e.at)} s</span></li>`
      : "cue" in e ? `<li class="cue">Cue: ${esc(e.cue)} <span class="at">${f1(e.at)} s</span></li>`
      : "look" in e ? `<li class="cue">Look: ${esc(e.look)} <span class="at">${f1(e.at)} s</span></li>` : "").join("");
    return `<div class="take"><div class="take-head"><span class="n">${i + 1}</span><span class="kind">${esc(kindWords[t.shot])}</span><span class="meta">${f1(t.seconds)} s · in by ${esc(intoWords(t))}${t.slow ? ` · slow ${t.slow}` : ""}</span></div>
      <div class="frames">${frames}</div>${t.note ? `<p class="note">${esc(t.note)}</p>` : ""}${said ? `<ul class="said">${said}</ul>` : ""}</div>`;
  }).join("");
  const bar = l.takes.map((t, i) => `<span class="seg t${i % 6}" style="flex:${t.seconds}">${i + 1}</span>`).join("");
  const marks = (l.events ?? []).map((e) => `<span class="mark ${"line" in e ? "m-line" : "card" in e ? "m-card" : "m-cue"}" style="left:${(e.at / l.seconds) * 100}%"></span>`).join("");
  return `<section class="scene" id="${esc(name)}">
    <header><h2>${esc(name)}</h2><p class="where"><code>apps/${esc(app)}/scenes/${esc(name)}.json</code> · ${f1(l.seconds)} s · ${l.takes.length} takes</p>
    <p class="about">${esc(l.about ?? "")}</p><p class="cast">Cast: ${Object.entries(l.cast).map(([k, a]) => `<code>${esc(k)}</code> = ${esc(a)}`).join(", ")}</p></header>
    <div class="timeline"><div class="segs">${bar}</div><div class="marks">${marks}</div></div>
    <div class="body"><div class="takes">${takes}</div><aside>${mapSvg(c, cast)}<p class="map-key">Camera path by take; ticks show where it looks each second.</p></aside></div></section>`;
}

const names = Object.keys(LISTS).sort((a, b) => (shotList(LISTS[a]).order ?? 0) - (shotList(LISTS[b]).order ?? 0) || a.localeCompare(b));
const body = names.map(scenePage).join("\n");
const toc = names.map((n) => `<a href="#${esc(n)}">${esc(n)}</a>`).join("");
process.stdout.write(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(app)} storyboards</title><link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Russo+One&family=Exo+2:wght@400;600&display=swap" rel="stylesheet"><style>${CSS}</style></head><body><main>
<h1>${esc(app)}: storyboards</h1><p class="lede">One storyboard per scene, drawn from the shot lists the game plays (<code>apps/${esc(app)}/scenes/</code>). Each take shows three frames: who sits where in a 16:9 view through that take's lens, on rule-of-thirds lines. Edit a scene in Stage (<code>apps/stage</code>) and run this again.</p>
<nav>${toc}</nav>${body}</main></body></html>`);
