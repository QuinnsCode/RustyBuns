// The games Stage can open: any app with apps/<app>/scenes/*.json and a story stage of its own, found by the same
// convention `bun run scene` uses. src/story/anchors.ts says where things are (`STORY`, and `ANCHORS` for the names),
// src/story/stage.ts draws them (`Stage`: the game's own renderer for its scenes). Nothing loads until a game is opened.
import type { SceneShot } from "@rustybuns/util/director";
import type { Compiled, Place, SceneStage } from "@rustybuns/util/lab/shotlist";

/** A game's renderer for its scenes: builds what a scene lists, then draws any second of it. */
export interface GameStage {
  load(c: Compiled): Promise<void>;
  draw(c: Compiled, t: number, shot: SceneShot | null): void;
}
interface StoryModule { STORY: SceneStage; ANCHORS?: { [name: string]: Place } }
interface StageModule { Stage: new (canvas: HTMLCanvasElement, base: string) => GameStage }

const stories = import.meta.glob<StoryModule>("../../*/src/story/anchors.ts");
const stages = import.meta.glob<StageModule>("../../*/src/story/stage.ts");
const key = (app: string, file: string) => `../../${app}/src/story/${file}`;

export interface Game {
  app: string;
  story: SceneStage;
  /** Every anchor name a scene's cast may use. */
  anchors: string[];
  /** The game's renderer on `canvas`, its GLBs served from /game/<app>/ (vite.config.ts). */
  stage(canvas: HTMLCanvasElement): GameStage;
}

/** `app`'s story side, or null when it has none. */
export async function game(app: string): Promise<Game | null> {
  const s = stories[key(app, "anchors.ts")], d = stages[key(app, "stage.ts")];
  if (!s || !d) return null;
  const [{ STORY, ANCHORS = {} }, { Stage }] = await Promise.all([s(), d()]);
  return { app, story: STORY, anchors: Object.keys(ANCHORS).sort(), stage: (canvas) => new Stage(canvas, `/game/${app}/`) };
}
