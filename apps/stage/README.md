# Stage

A game's scene in one window. Open a scene in the game's own renderer, scrub it on the timeline, drag a camera key or a light, give someone a clip, and save it: the edit is a change to the scene's JSON file, so it lands in a PR like any other.

Fleet Commander is the first game in it. Any app with `scenes/*.json`, `src/story/anchors.ts` (`STORY`, and `ANCHORS` for the names) and `src/story/stage.ts` (a `Stage` class that draws a compiled scene) opens here too.

## Run it

```sh
cd apps/stage && bun run dev
```

Open the address it prints. `?app=fleet-commander&scene=launch-reveal&t=6` opens that scene and holds second 6. Stage writes files on your disk, so it runs on the dev server only. It serves each game's `public/` at `/game/<app>/` for its GLBs, and the house fonts from fm-daw.

## Use it

- **Outliner** (left): the takes, the scene's look and its lights, and the cast. A dot marks what plays at the playhead. Pick a take to jump to it.
- **Inspector** (right): the picked item. A take shows its keys (every point written as `[x, y, z]`) and its lens. A light shows where it stands, its colour and its strength. "Sky, sun and fog" edits the look block.
- **Handles** (in the view, while it is paused): a dot on each point of the take that has numbers, on each light, and on the end of a picked move. Drag the dot to move it across the view, or one of its arms to move it along x, y or z. One drag is one undo. A point or a light that is an offset from a cast member stays one.
- **Free view** (F) stands back from the scene's camera and draws its path. Drag to turn, Shift-drag to slide, scroll to zoom.
- **Clip** lists who can play what at the playhead: an animation by name, or a move. The inspector sets when it starts, how long it takes, its curve and fades, and whether it holds its last pose. Adding one to a set with no cast name gives it one.
- **Timeline** (bottom): a track for the camera, each cast member (with its clips; click one to pick it), the lights, the lines and cards, and the cues. Drag to scrub. The playhead lands on 30 Hz ticks.
- **Light** adds a point light at the first cast name. It follows that actor. "Pin here as [x, y, z]" fixes it where it is now.
- **Save** (Cmd+S) writes `apps/<app>/scenes/<id>.json`. **Undo** (Cmd+Z), **Play** (Space).
- **Cmd+K** lists every command.

An edit that would break the scene (the takes no longer add up, a cast name with no anchor) is refused with its path, and nothing changes. The server checks the scene again before it writes. A save of a scene you didn't touch writes the same bytes.

## For agents

The scene tools are commands (WebMCP, `window.__commands`, Cmd+K): `stage_scenes_list`, `stage_scene_play {name, t}`, `stage_scene_state`, `stage_scene_anchors`, `stage_scene_schema`, `stage_scene_check {list}`, `stage_scene_try {list, t}` and `stage_scene_cut`. There are also `stage_open`, `stage_move_key {take, field, at}`, `stage_clips_list`, `stage_add_clip {on, clip, t}`, `stage_free_view`, `stage_add_light`, `stage_save`, `stage_undo`, `stage_play` and `stage_frame_report`. That last one gives the studio's own frame times by part (`@rustybuns/util/lab/profiler`): the step, the game's renderer and the panels. `stage_scene_state` says what the camera frames in words: the take ("dollying from [-11, 9.5, -39] to [-6, 9, -33], on mouth (hangar.mouth)"), the camera in numbers, the line, the cues fired, the clips playing and the lights.

The probe handle is `window.stage`: `bun run probe stage "/?app=fleet-commander&scene=launch-reveal&t=6"`. `bun run probe --list stage` lists what it does.

## Storyboards

```sh
bun apps/stage/scripts/storyboard.ts fleet-commander > storyboard.html
```

Every scene of a game as a page of panels: three frames per take through that take's lens, and a top-down map of the camera's path over the anchors.

## Clips

A scene's optional `clips` block is what its cast does (`@rustybuns/util/lab/shotlist` has every field):

```json
"clips": [
  { "on": "hangar", "clip": "doors.open", "at": 1, "seconds": 4, "hold": true },
  { "on": "chief", "clip": "salute", "at": 4, "seconds": 3, "mask": "upper", "fadeIn": 0.3, "fadeOut": 0.3 },
  { "on": "ship", "move": [0, 3, 40], "at": 6, "seconds": 5, "curve": "heavy" }
]
```

`on` is a cast name that an asset stands at. Where two clips overlap, the one that starts later wins. A move carries the asset, and the camera and lights on it follow. Clips run on the world's clock, so a slow take slows them. A game says which clips each asset has in `STORY.clips`, and its stage plays `compiled.playing(anchor, t)` with `ClipPlayer` (`@rustybuns/rig/player`).

## Files

- `src/edit.ts`: the open scene. It holds the file's JSON in its own order, the edits with undo, and the timeline tracks (`@rustybuns/util/lab/timeline`). It has no DOM.
- `src/handles.ts`: where a handle is on the canvas, what a press takes hold of and where a drag takes it, and the free camera. It has no DOM.
- `src/cinema.ts`: plays the scene through the shared Director and says what is on screen.
- `src/agent.ts`: the eight scene tools.
- `src/server.ts`: the dev server's `/api/games` and `/api/scene`. `vite.config.ts` mounts it.
- `src/format.ts`: writes a scene in the layout the scene files are written in by hand.
- `src/games.ts`: finds each game's story side.
- `test/journey.test.ts`: open, scrub, add a clip, drag a key, add a light, save, and the file on disk changes by exactly that.

## Where it came from

The cinema, the agent tools, the storyboard, the timeline model (`lab/timeline.ts`), the profiler (`lab/profiler.ts`) and the lighting profile (now the `look` block in `lab/shotlist.ts`) came from Druids' Curse. There, they play cutscenes over the live world and tune its animation lab.
