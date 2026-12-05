# VoxModel

> **What it proves:** one rwsdk Worker that runs on Cloudflare and as a desktop app, with the page cut off from the
> model behind it, so voice models can be swapped or added without touching the editor. One of the
> [Rusty Buns](../../README.md#see-it-work) examples; all of them are in [EXAMPLES.md](../../EXAMPLES.md).

## Use it

**What it is:** an editor for voice scripts, made for tuning how a line is paced. Select some words, render them,
change a comma to a "...", and render again.

**How to use:** it opens with a short sample script. Select a few words and right-click (or press Cmd/Ctrl+Enter)
to render them. Each line shows its take as a waveform, then its pause as a striped block, with a playhead running
through both. Click the waveform to play from that spot. Earlier takes are the numbered chips under the line. The
toolbar is icons only: hover or tab to any of them for what it does.

**Account:** not needed.

A script is the JSON you'd edit by hand anyway: a list of segments, or `{ "segments": [...] }`:

```json
[
  { "text": "Breathe in slowly, and let it go...", "pauseAfter": 8, "tone": "cue" }
]
```

v1 keeps `text`, `pauseAfter` (seconds) and `tone`, and drops any other fields when it saves.

## Engines

| Engine | Where it runs | What you hear |
|---|---|---|
| Pacing sketch | everywhere, free, no model | a soft hum per syllable and a pause per punctuation mark: `,` 0.25 s, `.` 0.55 s, `...` 0.9 s. A ruler for the rhythm, not a voice |
| VoxCPM2 | your computer, through `scripts/voxcpm_bridge.py` | your cloned voice |

The page never talks to a model. It asks `GET /api/engines` what there is and sends `POST /api/render
{ engine, voice, text }`, which answers with the audio. On the Worker, `src/engines/index.ts` lists the engines.
Each one is a `VoxEngine` (`src/engines/types.ts`): `info()` says whether it's ready and lists its voices, and
`render()` turns text into audio.

**Adding a model:** if it can sit behind the same two HTTP calls as the VoxCPM2 bridge (`GET /voices`,
`POST /render`), add one line: `bridgeEngine("other", "Other model", "http://127.0.0.1:8809")`. If not, write a
`VoxEngine` of your own in `src/engines/`. The editor needs no change either way.

## Run

```sh
bun install                 # repo root, once
cd apps/voxmodel
bun run dev                 # the web version on localhost: Pacing sketch, plus VoxCPM2 if the bridge is up
bun run desktop:dev         # the desktop app: the same Worker on Bun, in a window
```

### VoxCPM2 on your computer

```sh
pip install voxcpm soundfile
mkdir -p voices             # put me.wav (a clean clip of you) and me.txt (exactly what it says) here
bun run bridge              # loads the model once, listens on 127.0.0.1:8808
```

Then press the refresh icon in the toolbar. Every `.wav` in `voices/` is a voice in the picker. `voices/` is
git-ignored, so your recordings never get committed. The bridge listens on 127.0.0.1 only. Settings:
`VOXCPM_PORT`, `VOXCPM_VOICES`, `VOXCPM_MODEL`. It uses VoxCPM's documented `generate()` arguments
(`reference_wav_path`, plus `prompt_wav_path` and `prompt_text` when the `.txt` is there). Check them against the
version you have installed.

If you already have your own studio server, you don't need the bridge. Give your server the two calls and point
`VOXCPM_URL` (in `rustybuns.config.ts`) at it.

## Plan and deploy

The web version goes to Cloudflare Workers. It has no secrets and no storage, so it needs no varlock and no
1Password, only a Cloudflare account.

```sh
cd apps/voxmodel
bunx rustybuns login cloudflare   # once: a browser sign-in, saved in ~/.alchemy for every app
bun run plan                      # what it would make and what it costs: one Worker, free plan is fine
bun run deploy                    # refuses without a plan for this exact config
```

`plan` prints `mode: ADOPT` because the config pins the Worker's name to `voxmodel` (so its address is
`voxmodel.<your-subdomain>.workers.dev`). The first deploy asks you to confirm and type that name. Read the list
before you say yes. Nothing else on the account is touched.

**On the web, VoxCPM2 shows as not ready.** A Worker on Cloudflare can't reach your computer, so the web version
only has Pacing sketch. That's on purpose. If you want your hosted copy to use your own GPU, run the bridge behind a
Cloudflare Tunnel, set `VOXCPM_URL` to the tunnel's address and put Cloudflare Access in front of the app.
Without Access, anyone with the link could run your model.

**The desktop file:** `bun run desktop:build` makes one binary in `dist/` that opens the app in a window and reaches
the bridge on 127.0.0.1. It's not signed yet, so macOS asks once.

## How

- `src/worker.tsx`: rwsdk routes. `/api/engines`, `/api/render` (both in `src/api.ts`), and the page.
- `src/wire.ts`: one guard per shape on the wire, imported by the Worker and the page.
- `src/engines/`: `pacing.ts` (pure TypeScript WAV), `voxcpm.ts` (any local bridge), `index.ts` (the list).
- `src/app/Studio.tsx`: the editor. The script autosaves in this browser. Takes stay in memory until the tab closes.
  The same words in the same voice play from memory with no second render.
- `rustybuns.config.ts`: `targets.edge` (Cloudflare) and `targets.desktop` (`mode: "worker"`, the same Worker on Bun).

`bun run probe voxmodel` reads `voxmodel.state()`. Cmd/Ctrl+K lists the same commands (`vm_render`,
`vm_play_all`, `vm_set_text`, ...), which agents also get as WebMCP tools.
