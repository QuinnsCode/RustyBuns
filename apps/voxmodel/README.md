# VoxModel

> **What it proves:** one rwsdk Worker that runs on Cloudflare and as a desktop app, with the page cut off from the
> model behind it, so voice models can be swapped or added without touching the editor. One of the
> [Rusty Buns](../../README.md#see-it-work) examples; all of them are in [EXAMPLES.md](../../EXAMPLES.md).

## Use it

**What it is:** an editor for voice scripts, made for getting the pacing right. Select some words, render them,
change a comma to a "...", and render again to hear the difference.

**How to use:** it opens with a short sample script. Each line shows its take as a waveform, then its pause as a
striped block, and a playhead runs through both. Click the waveform to play from that spot. Earlier takes are the
numbered chips under the line. The toolbar is icons only: hover over any of them to see what it does.

**Account:** not needed.

## Pick how you want to use it

| I want to... | Do these parts | Time |
|---|---|---|
| Try the editor (you hear hums, not a voice) | [1](#1-install-bun-once), [2](#2-get-the-code-once), [3](#3-start-the-editor) | 5 min |
| Hear my own cloned voice | 1, 2, 3, then [4](#4-add-your-own-voice-voxcpm2) | 20 min + a big download |
| Have it as an app on my computer | 1, 2, then [5](#5-make-the-desktop-app) | 5 min |
| Put it online for other people | 1, 2, then [6](#6-put-it-online-cloudflare) | 10 min |

You type every command in a **terminal**:

- **Mac:** press <kbd>Cmd</kbd> + <kbd>Space</kbd>, type `Terminal`, press <kbd>Enter</kbd>.
- **Windows:** press the Windows key, type `PowerShell`, press <kbd>Enter</kbd>.
- **Linux:** open your Terminal app.

Copy each grey box, paste it into the terminal, and press <kbd>Enter</kbd>. Wait until it finishes before you paste
the next one.

---

### 1. Install Bun (once)

Bun is the program that runs the app. Skip this part if `bun --version` already prints a number.

**Mac or Linux:**
```
curl -fsSL https://bun.sh/install | bash
```

**Windows:**
```
powershell -c "irm bun.sh/install.ps1 | iex"
```

Then **close the terminal and open a new one**. Bun only works in a new terminal.

**Check:** `bun --version` prints a number, such as `1.3.0`.

### 2. Get the code (once)

You need [git](https://git-scm.com/downloads). Macs ask to install it the first time you use it: say yes.

```
git clone https://github.com/QuinnsCode/RustyBuns.git
cd RustyBuns
bun install
```

`bun install` downloads everything the apps need. It takes a minute or two the first time.

**Check:** it ends with a line like `Checked 2086 installs`, with no red `error`.

### 3. Start the editor

From the `RustyBuns` folder:
```
cd apps/voxmodel
bun run dev
```

**Check:** it prints `Local: http://localhost:5173/`. Open that address in your browser.

**Try it:** click the **Render** button on line 2. You hear soft hums with pauses. That's the **Pacing sketch**: it
plays each syllable as a hum and each punctuation mark as a pause (`,` short, `.` longer, `...` longest). It isn't a
voice, but it lets you hear the rhythm. Change a `,` to `...` and click **Render** again. The new take is longer, and
chip **2** appears under the line, so you can compare the two takes.

**Stop it:** click the terminal and press <kbd>Ctrl</kbd> + <kbd>C</kbd>.

### 4. Add your own voice (VoxCPM2)

VoxCPM2 is a voice model that copies a voice from a short recording. It runs in Python on your own computer, and your
voice never leaves it. This part works with `bun run dev` (part 3) and with the desktop app (part 5). It doesn't work
online (part 6).

**a. Install Python 3.10 or newer.** Check what you have:
```
python3 --version
```
If that prints nothing, or a version older than 3.10, get it from [python.org/downloads](https://www.python.org/downloads/).
On Windows, tick **Add python.exe to PATH** in the installer, and type `python` instead of `python3` below.

**b. Make a Python space for VoxModel and install the model's code.** From `RustyBuns/apps/voxmodel`:

Mac or Linux:
```
python3 -m venv .venv
source .venv/bin/activate
pip install voxcpm soundfile
```
Windows:
```
python -m venv .venv
.venv\Scripts\activate
pip install voxcpm soundfile
```

Your terminal line now starts with `(.venv)`. When you open a new terminal later, run the `activate` line again
before step d.

Does your computer suit VoxCPM2? It runs best with a strong graphics card. Read
[VoxCPM's install guide](https://voxcpm.readthedocs.io/en/latest/usage_guide.html) if `pip install` fails or
renders are very slow.

**c. Add your voice.** Make a folder named `voices` in `apps/voxmodel` and put two files in it:

- `me.wav`: you, talking for about 10 seconds. Use a quiet room, with no music and no other voices. Most phone
  voice-memo apps can export a `.wav` file.
- `me.txt`: exactly the words you say in `me.wav`, typed out.

The name before `.wav` is the voice's name in the app, so `calm.wav` + `calm.txt` gives a second voice named
"calm". The `voices` folder is never uploaded to GitHub, so your recordings stay on your computer.

**d. Start the voice bridge.** Keep it running in its own terminal:
```
bun run bridge
```
The first time, it downloads the model, which is a large download. Wait until it prints
`VoxCPM2 bridge on http://127.0.0.1:8808`.

**e. Use it.** Open a second terminal and start the editor (part 3). In the toolbar, click the refresh icon. The
microphone icon lights up. Click it, pick your voice from the list next to the person icon, then click **Render**.

### 5. Make the desktop app

From `RustyBuns/apps/voxmodel`:
```
bun run desktop:dev
```
A window opens with the editor. To make a single app file you can keep:
```
bun run desktop:build
```
The app file is in `apps/voxmodel/dist/`. Double-click to open it. It isn't signed yet, so the first time,
macOS asks: right-click it, choose **Open**, then **Open** again. The desktop app can use your voice (part 4) too.
Start the bridge first.

### 6. Put it online (Cloudflare)

This puts the editor at a web address anyone can open. Online, it has the Pacing sketch only. A website on
Cloudflare can't reach the voice model on your computer.

You need a free [Cloudflare account](https://dash.cloudflare.com/sign-up). You don't need varlock or 1Password:
this app has no secrets.

From `RustyBuns/apps/voxmodel`:
```
bun run login
```
Your browser opens. Sign in to Cloudflare and click **Allow**. You do this once per computer.
```
bun run plan
```
This shows what it will make (one Worker, free) and changes nothing yet.
```
bun run deploy
```
The first time, it asks you to type `voxmodel` to confirm. When it's done, it prints your address, such as
`https://voxmodel.<your-name>.workers.dev`.

Want your online copy to use your own voice model? You'd need a Cloudflare Tunnel to your computer and
Cloudflare Access in front of the app. Without Access, anyone with the link could use your graphics card. Ask for
help before you try it.

---

## If something goes wrong

| What you see | Do this |
|---|---|
| `bun: command not found` | Close the terminal and open a new one (part 1). Still there? Run the install line again. |
| `error: could not resolve` or `Cannot find module` | Go to the `RustyBuns` folder and run `bun install`. |
| `Port 5173 is in use` | Another copy is running. Find its terminal and press <kbd>Ctrl</kbd> + <kbd>C</kbd>, or open the address it printed instead. |
| The microphone icon stays grey | Hover over it to see why. Most often the bridge isn't running (part 4d). Start it, then click the refresh icon. |
| `externally-managed-environment` when you run `pip` | Run the `venv` and `activate` lines in part 4b first. |
| `No module named voxcpm` | You're in a new terminal: run the `activate` line from part 4b, then `bun run bridge`. |
| `no voice 'x'` | Put `x.wav` (and `x.txt`) in `apps/voxmodel/voices`, then click the refresh icon. |
| A render takes very long | The first VoxCPM2 render is the slowest. Without a strong graphics card, every render is slow. |
| My script didn't load | It must be a list of lines, each with `"text"` and `"pauseAfter"`, as below. The red note says what's wrong. |

## Your own script

Open it with the folder icon in the toolbar. A script is a JSON file: a list of lines, or `{ "segments": [...] }`:

```json
[
  { "text": "Breathe in slowly, and let it go...", "pauseAfter": 8, "tone": "cue" },
  { "text": "Easier now.", "pauseAfter": 4 }
]
```

`pauseAfter` is the silence after the line, in seconds. `tone` is an optional label. The save icon downloads the
script as `script.json`, in the same layout you opened. v1 keeps `text`, `pauseAfter` and `tone`, and drops any
other fields. The editor saves your work in this browser, so a reload keeps it. Takes are lost when you close the tab.

---

## How it works (for developers)

| Engine | Where it runs | What you hear |
|---|---|---|
| Pacing sketch | everywhere, free, no model | a hum per syllable, a pause per mark: `,` 0.25 s, `.` 0.55 s, `...` 0.9 s |
| VoxCPM2 | your computer, through `scripts/voxcpm_bridge.py` | your cloned voice |

The page never talks to a model. It asks `GET /api/engines` what exists and sends `POST /api/render
{ engine, voice, text }`, which answers with the audio. `src/engines/index.ts` lists the engines. Each one is a
`VoxEngine` (`src/engines/types.ts`): `info()` says whether it's ready and lists its voices, and `render()` turns
text into audio.

**Adding a model:** if it can sit behind the same two HTTP calls as the bridge (`GET /voices`, `POST /render
{ text, voice }` that answers `audio/wav`), add one line: `bridgeEngine("other", "Other model",
"http://127.0.0.1:8809")`. If not, write a `VoxEngine` of your own in `src/engines/`. The editor needs no change.

- `src/worker.tsx`: the rwsdk routes. The two handlers are in `src/api.ts`.
- `src/wire.ts`: one guard per shape on the wire, imported by the Worker and the page.
- `src/engines/`: `pacing.ts` (a WAV made in TypeScript), `voxcpm.ts` (any local bridge), `index.ts` (the list).
- `src/app/Studio.tsx`: the editor. `Strip.tsx`: one line's waveform and pause. `player.ts`: the playhead store.
- `scripts/voxcpm_bridge.py`: keeps VoxCPM2 loaded. It listens on 127.0.0.1 only. Settings: `VOXCPM_PORT`,
  `VOXCPM_VOICES`, `VOXCPM_MODEL`. It passes VoxCPM's documented `generate()` arguments (`reference_wav_path`, plus
  `prompt_wav_path` and `prompt_text` when the `.txt` is there). Check them against the version you have installed.
- `rustybuns.config.ts`: `targets.edge` (Cloudflare) and `targets.desktop` (`mode: "worker"`, the same Worker on
  Bun). `VOXCPM_URL` points the Worker at a bridge somewhere else. Your own studio server works too, if it answers
  the two calls.

`bun run probe voxmodel` reads `voxmodel.state()`. Cmd/Ctrl+K lists the same commands (`vm_render`,
`vm_play_all`, `vm_set_text`, ...), which agents also get as WebMCP tools.
