// Stage's side of the dev server: the games that have scenes, one scene's file, and saving it back. Every edit in the
// studio is a change to apps/<app>/scenes/<id>.json, so it lands in a PR like any other file.
//
//   GET /api/games                  [{ app, scenes: [{ id, about, seconds, order }] }]
//   GET /api/scene?app=&id=         the file as JSON
//   PUT /api/scene?app=&id=         body: the scene. Saved only when it reads as a shot list, plays in that game
//                                   (its anchors, assets and cues) and its id is the file's name; else 422 + problems.
//
// A game with scenes keeps them in apps/<app>/scenes/*.json and its side in apps/<app>/src/story/anchors.ts
// (`export const STORY: SceneStage`), as `bun run scene` expects.
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { json, parseJson } from "@rustybuns/util/http";
import { problems, shotList, type SceneStage } from "@rustybuns/util/lab/shotlist";
import { asJson, formatScene } from "./format.ts";

const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;
/** Biggest scene file a save takes. */
const MAX_BYTES = 256 * 1024;

export interface Disk {
  /** The repo's apps/ folder. */
  apps: string;
  /** A game's STORY (src/story/anchors.ts), or null when it has none. */
  story(app: string): Promise<SceneStage | null>;
}

const sceneDir = (d: Disk, app: string) => join(d.apps, app, "scenes");
const games = (d: Disk): string[] =>
  existsSync(d.apps) ? readdirSync(d.apps).filter((a) => NAME.test(a) && existsSync(sceneDir(d, a))).sort() : [];
const ids = (d: Disk, app: string): string[] =>
  readdirSync(sceneDir(d, app)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).filter((id) => NAME.test(id)).sort();

/** One scene's listing line; a file that doesn't read is listed with its problem. */
function line(d: Disk, app: string, id: string): { id: string; about: string; seconds: number; order: number; broken?: string } {
  try {
    const l = shotList(parseJson(readFileSync(join(sceneDir(d, app), `${id}.json`), "utf8")));
    return { id, about: l.about ?? "", seconds: l.seconds, order: l.order ?? 0 };
  } catch (e) {
    return { id, about: "", seconds: 0, order: 1e9, broken: e instanceof Error ? e.message : String(e) };
  }
}

/** The answer to `req` if it is Stage's, else null (the dev server carries on). */
export async function api(req: Request, d: Disk): Promise<Response | null> {
  const url = new URL(req.url);
  if (url.pathname === "/api/games" && req.method === "GET") {
    return json(games(d).map((app) => ({ app, scenes: ids(d, app).map((id) => line(d, app, id)).sort((a, b) => a.order - b.order || a.id.localeCompare(b.id)) })));
  }
  if (url.pathname !== "/api/scene") return null;
  const app = url.searchParams.get("app") ?? "", id = url.searchParams.get("id") ?? "";
  if (!games(d).includes(app)) return json({ problems: [`no game "${app}" with scenes`] }, 404);
  if (!NAME.test(id)) return json({ problems: [`"${id}" is not a scene name (a-z, 0-9 and -)`] }, 400);
  const file = join(sceneDir(d, app), `${id}.json`);

  if (req.method === "GET") {
    if (!existsSync(file)) return json({ problems: [`${app} has no scene "${id}"`] }, 404);
    return json(parseJson(readFileSync(file, "utf8")));
  }
  if (req.method !== "PUT") return json({ problems: ["GET or PUT"] }, 405);

  const text = await req.text();
  if (text.length > MAX_BYTES) return json({ problems: [`over ${MAX_BYTES} bytes`] }, 413);
  const body = parseJson(text);
  const story = await d.story(app);
  if (!story) return json({ problems: [`${app} has no src/story/anchors.ts: nothing resolves its cast`] }, 422);
  const found = problems(body, story);
  if (!found.length && shotList(body).id !== id) found.push(`id: "${shotList(body).id}" is not the file's name (${id})`);
  if (found.length) return json({ problems: found }, 422);
  const out = formatScene(asJson(body));
  writeFileSync(file, out);
  return json({ saved: `apps/${app}/scenes/${id}.json`, bytes: out.length });
}
