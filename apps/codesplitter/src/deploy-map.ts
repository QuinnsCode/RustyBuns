// The deploy and health map (map.html): a stack's `rustybuns infra --json` graphs drawn on a
// world that wraps sideways. This file is the map's logic with no DOM, so tests read it; the
// build ships it to the page as deploy-map.js.
//
// A node sits where its `location` says: a Cloudflare colo (IATA code), a provider region
// ("aws:eu-west-1", "hetzner:fsn1") or "lat,lon". Nodes with none are listed, not drawn.

import type { LaneStep } from "./mervin-replay.ts";
import { arr, check, obj, opt, str, type Of } from "@rustybuns/util/guard";

export interface MapNode {
  id: string; kind: string; label: string; name?: string; note?: string;
  /** colo, region or "lat,lon" */
  location?: string;
  /** a storage jurisdiction ("eu", "fedramp"), placed like a location hint */
  jurisdiction?: string;
  /** cloudflare by default; "aws", "hetzner", "railway" ... for a box */
  provider?: string;
  health?: { status: "up" | "degraded" | "down"; errors?: number; p50?: number; p95?: number; url?: string };
}
export interface MapGraph { app: string; stage?: string; nodes: MapNode[] }
export type Mode = "locale" | "app" | "provider";
export const MODES: Mode[] = ["locale", "app", "provider"];

/** Land, 5-degree bands: [top latitude, [from lon, to lon][]]. Coarse on purpose, drawn as a grid of dots. */
export const LAND: [number, [number, number][]][] = [
  [80, [[-70, -20], [-120, -75], [10, 30], [95, 115]]],
  [75, [[-125, -80], [-72, -20], [80, 115], [130, 150]]],
  [70, [[-165, -95], [-90, -60], [-55, -20], [5, 30], [30, 180]]],
  [65, [[-170, -55], [-52, -25], [-24, -14], [5, 30], [30, 175]]],
  [60, [[-170, -55], [-45, -42], [5, 30], [30, 165]]],
  [55, [[-165, -55], [-10, 0], [5, 30], [30, 160]]],
  [50, [[-128, -55], [-10, 2], [0, 160]]],
  [45, [[-125, -60], [-5, 40], [50, 145], [135, 143]]],
  [40, [[-125, -70], [-10, 45], [45, 125], [130, 142]]],
  [35, [[-120, -75], [-10, 125], [126, 140]]],
  [30, [[-118, -80], [-17, 122]]],
  [25, [[-112, -80], [-17, 60], [65, 122]]],
  [20, [[-105, -85], [-85, -75], [-17, 55], [72, 80], [98, 110]]],
  [15, [[-100, -60], [-17, 50], [75, 82], [100, 110]]],
  [10, [[-85, -60], [-17, 50], [78, 80], [100, 110]]],
  [5, [[-80, -50], [-15, 50], [98, 105], [110, 118]]],
  [0, [[-80, -50], [10, 42], [95, 105], [110, 118], [120, 135]]],
  [-5, [[-80, -35], [12, 40], [105, 150]]],
  [-10, [[-78, -35], [14, 40], [130, 150]]],
  [-15, [[-75, -40], [14, 48], [130, 150]]],
  [-20, [[-70, -40], [14, 35], [43, 50], [115, 152]]],
  [-25, [[-70, -45], [15, 35], [115, 152]]],
  [-30, [[-72, -50], [17, 33], [115, 152]]],
  [-35, [[-72, -58], [18, 30], [135, 150]]],
  [-40, [[-72, -62], [145, 148], [172, 178]]],
  [-45, [[-74, -66], [168, 174]]],
  [-50, [[-74, -68]]],
  [-70, [[-180, 180]]],
];
export const LAT_TOP = 80, LAT_BOTTOM = -75, STEP = 5;

/** Land cells as [lon, lat] centres. */
export function landCells(): [number, number][] {
  const out: [number, number][] = [];
  for (const [top, ranges] of LAND) for (const [a, b] of ranges)
    for (let lon = Math.ceil((a + 2.5) / STEP) * STEP - 2.5; lon <= b; lon += STEP) if (lon >= a) out.push([lon, top - STEP / 2]);
  return out;
}

/** Cloudflare colos by IATA code, and provider regions, as [lat, lon]. */
export const PLACES: Record<string, [number, number]> = {
  SJC: [37.4, -121.9], LAX: [34.1, -118.4], SEA: [47.4, -122.3], DEN: [39.9, -104.7], DFW: [32.9, -97], ORD: [41.9, -87.9],
  IAD: [38.9, -77.5], EWR: [40.7, -74.2], ATL: [33.6, -84.4], MIA: [25.8, -80.3], YYZ: [43.7, -79.6], GRU: [-23.4, -46.5],
  SCL: [-33.4, -70.8], LHR: [51.5, -0.5], CDG: [49, 2.5], AMS: [52.3, 4.8], FRA: [50, 8.6], MAD: [40.5, -3.6], MXP: [45.6, 8.7],
  ARN: [59.7, 17.9], WAW: [52.2, 21], JNB: [-26.1, 28.2], CPT: [-34, 18.6], DXB: [25.3, 55.4], BOM: [19.1, 72.9], DEL: [28.6, 77.1],
  SIN: [1.4, 104], HKG: [22.3, 113.9], NRT: [35.8, 140.4], KIX: [34.4, 135.2], ICN: [37.5, 126.4], SYD: [-33.9, 151.2], MEL: [-37.7, 144.8], AKL: [-37, 174.8],
  "aws:us-east-1": [38.9, -77.5], "aws:us-west-2": [45.8, -119.7], "aws:eu-west-1": [53.3, -6.3], "aws:eu-central-1": [50.1, 8.7],
  "aws:ap-southeast-1": [1.3, 103.8], "aws:ap-northeast-1": [35.7, 139.7], "aws:sa-east-1": [-23.5, -46.6],
  "hetzner:fsn1": [50.5, 12.4], "hetzner:nbg1": [49.5, 11.1], "hetzner:hel1": [60.2, 24.9], "hetzner:ash": [39, -77.5], "hetzner:hil": [45.5, -122.9],
  "railway:us-west2": [37.4, -121.9], "railway:us-east4": [39, -77.5], "railway:europe-west4": [53.4, 6.8], "railway:asia-southeast1": [1.3, 103.8],
};

/** Where a node is: a known colo or region (any case), or "lat,lon". */
export function locate(n: MapNode): [number, number] | null {
  const loc = n.location?.trim();
  if (!loc) return null;
  const hit = PLACES[loc] ?? PLACES[loc.toUpperCase()] ?? PLACES[loc.toLowerCase()];
  if (hit) return hit;
  const m = /^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/.exec(loc);
  if (!m) return null;
  const lat = +m[1]!, lon = +m[2]!;
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
}

export const providerOf = (n: MapNode) => (n.provider ?? "cloudflare").toLowerCase();

/** Equirectangular: lon/lat to x/y in a w-wide map. */
export function project(lat: number, lon: number, w: number): [number, number] {
  const h = w * (LAT_TOP - LAT_BOTTOM) / 360;
  return [(lon + 180) / 360 * w, (LAT_TOP - lat) / (LAT_TOP - LAT_BOTTOM) * h];
}

/** x after the map is dragged by `offset` pixels: always inside [0, w), so the world loops. */
export const wrapX = (x: number, offset: number, w: number) => ((x + offset) % w + w) % w;

/** The point on Earth the sun is over at `d`: [lat, lon]. */
export function sunPoint(d: Date): [number, number] {
  const day = (d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
  const lat = -23.44 * Math.cos(2 * Math.PI * (day + 10) / 365);
  const hours = d.getUTCHours() + d.getUTCMinutes() / 60;
  let lon = (12 - hours) * 15;
  lon = ((lon + 540) % 360) - 180;
  return [lat, lon];
}

/** Whether the sun is below the horizon at lat/lon. */
export function isNight(lat: number, lon: number, d: Date): boolean {
  const [slat, slon] = sunPoint(d), r = Math.PI / 180;
  return Math.sin(lat * r) * Math.sin(slat * r) + Math.cos(lat * r) * Math.cos(slat * r) * Math.cos((lon - slon) * r) < 0;
}

export const ORANGE = "#e8590c";
const PALETTE = ["#e8590c", "#1c7ed6", "#2f9e44", "#ae3ec9", "#f08c00", "#0c8599", "#d6336c", "#5c7cfa"];
const PROVIDERS: Record<string, string> = { cloudflare: "#e8590c", aws: "#f08c00", hetzner: "#c92a2a", railway: "#7048e8" };

/** What colours each node, by mode: locale is one orange, app one hue per app, provider one per host. */
export function colourFor(mode: Mode, app: string, n: MapNode, apps: string[]): string {
  if (mode === "locale") return ORANGE;
  if (mode === "app") return PALETTE[Math.max(0, apps.indexOf(app)) % PALETTE.length]!;
  const p = providerOf(n);
  return PROVIDERS[p] ?? PALETTE[(Object.keys(PROVIDERS).length + [...p].reduce((a, c) => a + c.charCodeAt(0), 0)) % PALETTE.length]!;
}

export const STATUS_COLOUR = { up: "#2f9e44", degraded: "#f08c00", down: "#e03131" } as const;

/** The graphs a page was given: one, or a list. Throws on anything that isn't a stack. */
export function readGraphs(raw: unknown): MapGraph[] {
  const list = Array.isArray(raw) ? raw : [raw];
  return list.map((g) => {
    const o = g as MapGraph;
    if (!o || typeof o.app !== "string" || !Array.isArray(o.nodes)) throw new Error("not an infra graph: needs app and nodes");
    return o;
  });
}

/** A node that runs everywhere: a Worker with no pinned colo. Drawn as a marker on the map's edge, not at a point. */
export const GLOBAL = "global";

/** Cloudflare's location hints and jurisdictions, as the colo to draw them at. */
const HINTS: Record<string, string> = { wnam: "SJC", enam: "IAD", weur: "LHR", eeur: "WAW", apac: "SIN", oc: "SYD", eu: "FRA", fedramp: "IAD" };

/**
 * Where a stack node sits: its own location, else its storage hint or jurisdiction, else "global" for a Worker
 * (Cloudflare runs it in every colo). Anything else stays without a place.
 */
export function placeOf(n: { kind: string; location?: string; jurisdiction?: string }): string | undefined {
  const own = n.location?.trim() || (n.jurisdiction ? n.jurisdiction.trim() : "");
  if (own) return HINTS[own.toLowerCase()] ?? own;
  return n.kind === "worker" ? GLOBAL : undefined;
}

/** A dot to draw: the node, its app, where, and its colour. Nodes with no place come back in `unplaced`; `everywhere` are global ones. */
export function layout(graphs: MapGraph[], mode: Mode) {
  const apps = graphs.map((g) => g.app), dots: { app: string; node: MapNode; lat: number; lon: number; colour: string }[] = [], unplaced: { app: string; node: MapNode }[] = [];
  const everywhere: { app: string; node: MapNode; colour: string }[] = [];
  for (const g of graphs) for (const node of g.nodes) {
    const at = locate(node);
    if (at) dots.push({ app: g.app, node, lat: at[0], lon: at[1], colour: colourFor(mode, g.app, node, apps) });
    else if (node.location === GLOBAL) everywhere.push({ app: g.app, node, colour: colourFor(mode, g.app, node, apps) });
    else unplaced.push({ app: g.app, node });
  }
  return { dots, unplaced, everywhere };
}

/** The watch page's deploy lane (#1760): one step per node that reports health. Up is ok; degraded and down fail, named so the lane says which. */
export function deploySteps(graphs: MapGraph[]): LaneStep[] {
  return graphs.flatMap((g) => g.nodes.flatMap((n) => n.health
    ? [{ lane: "deploy" as const, name: `${g.app}/${n.label}${n.health.status === "up" ? "" : ` ${n.health.status}`}`, state: n.health.status === "up" ? "ok" as const : "fail" as const }]
    : []));
}

// ---- the infra page (#6803): each deployed stage as an app card, from the deploy log -------------

/** The stack graph a deploy logged (`rustybuns infra --json`): read back from D1 through this, never cast. */
const InfraNode = obj({ id: str(200), kind: str(60), label: str(200), name: opt(str(200)), note: opt(str(500)), app: opt(str(200)), location: opt(str(60)), jurisdiction: opt(str(20)) });
export const InfraGraph = obj({ app: str(200), stage: opt(str(200, { min: 0 })), nodes: arr(InfraNode, 500, { drop: true }), edges: opt(arr(obj({ from: str(200), to: str(200), label: opt(str(200)) }), 1000, { drop: true })) });
export type InfraGraph = Of<typeof InfraGraph>;

/** One logged deploy, as the infra page reads it (deploys table). */
export interface DeployRow { id: string; stage: string; by: string; trigger: string; status: string; commit_hash: string | null; url: string | null; at: number; infra: string | null }
/** A deploy on a card: who shipped what, when. */
export interface Shipped { id: string; by: string; at: number; commit: string | null; trigger: string; status: string }
export type Health = NonNullable<MapNode["health"]>;
/** A deployed app at one stage: its resources, its bindings to other apps, what is live and what was before. */
export interface AppCard {
  stage: string; app: string; url: string | null;
  /** The deploy now serving: the newest one that finished. */
  live: Shipped;
  /** The deploy before it, of another commit: what Roll back ships. */
  previous: Shipped | null;
  /** The newest attempt, when it isn't the live one (failed, or running now). */
  latest: Shipped | null;
  nodes: MapNode[];
  /** Service bindings: this app's binding name and the app it reaches. */
  bindings: { binding: string; app: string }[];
  health?: Health;
  /** The stage Deploy ships to now: only its card can Redeploy or Roll back. */
  current: boolean;
}

const shipped = (r: DeployRow): Shipped => ({ id: r.id, by: r.by, at: r.at, commit: r.commit_hash, trigger: r.trigger, status: r.status });
const graphOf = (s: string | null): InfraGraph | null => { if (!s) return null; try { return check(InfraGraph, JSON.parse(s)); } catch { return null; } };

/**
 * The cards, from a repo's deploy log (previews left out), newest first. A stage whose newest finished
 * run is a teardown is gone, so it has no card. `stage` is the one the deploy settings ship to.
 */
export function appCards(rows: DeployRow[], stage: string): AppCard[] {
  const sorted = [...rows].filter((r) => r.trigger !== "preview").sort((a, b) => b.at - a.at), cards: AppCard[] = [];
  for (const s of [...new Set(sorted.map((r) => r.stage))]) {
    const mine = sorted.filter((r) => r.stage === s), done = mine.filter((r) => r.status === "done");
    const live = done[0];
    if (!live || live.trigger === "destroy") continue;
    const before = done.slice(1).find((r) => r.trigger !== "destroy" && r.commit_hash && r.commit_hash !== live.commit_hash);
    // A teardown between the two means the earlier one isn't what was live before.
    const torn = before && done.slice(1, done.indexOf(before)).some((r) => r.trigger === "destroy");
    const latest = mine[0] && mine[0].id !== live.id && mine[0].trigger !== "destroy" ? mine[0] : null;
    const g = graphOf(live.infra);
    cards.push({
      stage: s, app: g?.app ?? s, url: live.url, live: shipped(live), previous: before && !torn ? shipped(before) : null, latest: latest ? shipped(latest) : null,
      nodes: (g?.nodes ?? []).map(({ id, kind, label, name, note, location, jurisdiction }) => ({ id, kind, label, ...(name && { name }), ...(note && { note }), ...(location && { location }), ...(jurisdiction && { jurisdiction }) })),
      bindings: (g?.nodes ?? []).flatMap((n) => n.kind === "service" && n.app ? [{ binding: n.label, app: n.app }] : []),
      current: s === stage,
    });
  }
  return cards;
}

/** A health check's samples (ms, or null for one that failed or answered 5xx) as up, degraded or down, with p50/p95. */
export function healthOf(samples: (number | null)[], url?: string): Health {
  const ok = samples.filter((x): x is number => x !== null).sort((a, b) => a - b), errors = samples.length - ok.length;
  const pct = (p: number) => ok[Math.min(ok.length - 1, Math.floor(p * ok.length))]!;
  const status = !ok.length ? "down" : errors || pct(0.95) > 2000 ? "degraded" : "up";
  return { status, errors, ...(ok.length && { p50: pct(0.5), p95: pct(0.95) }), ...(url && { url }) };
}

/** The cards as map graphs: the app's health rides on its Worker (or its first node). */
export const cardGraphs = (cards: AppCard[]): MapGraph[] => cards.map((c) => ({ app: c.app, stage: c.stage,
  nodes: c.nodes.map((n, i) => {
    const { jurisdiction: _, ...rest } = n, location = placeOf(n);
    return { ...rest, ...(location && { location }), ...(c.health && (n.kind === "worker" || (i === 0 && !c.nodes.some((m) => m.kind === "worker"))) && { health: c.health }) };
  }) }));
