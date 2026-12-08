# VoxModel

> **What it proves:** one app can run on a website and on your computer, and you can change the voice model behind it
> without changing the editor. One of the [Rusty Buns](../../README.md#see-it-work) examples. All of them are in
> [EXAMPLES.md](../../EXAMPLES.md).

## What is this?

VoxModel is an editor for scripts that a computer voice reads out loud.

You type a line. You click **Render**. The computer reads the line to you. Then you change the line and listen again.

Small marks change how a voice sounds. A comma (`,`) makes a short pause. Three dots (`...`) make a long pause.
VoxModel lets you hear that difference fast, one line at a time.

## Why do we want this?

Some people write scripts for a voice to read: for example, relaxation or sleep recordings. The timing of each line is
important. Before VoxModel, the work was slow:

1. Change a comma in a text file.
2. Make the audio for the full script.
3. Listen to all of it to find that one line.

With VoxModel, you change one line and hear only that line. Each try stays below the line, so you can compare your
tries.

## Why is it a fun example to show?

- **You can see the sound.** Each line shows its audio as a wave. A line moves across the wave while it plays.
- **It can use your own voice.** A voice model can copy your voice from a 10-second recording. The model stays on
  your computer.
- **It shows how Rusty Buns works.** The same code runs as a website and as a desktop app.
- **You can change the voice model.** The editor does not know which model makes the sound. A new model needs one
  new file. The editor stays the same.

## Use it

**What it is:** an editor that reads your script out loud, one line at a time, so you can get the timing right.

**How to use:** click **Render** on a line to hear it. Change a comma to `...` and click **Render** again. Click a
number under the line to hear an older try. Put the mouse on an icon to see what it does.

**Account:** not needed.

## Which parts do you need?

| I want to... | Do these parts | Time |
|---|---|---|
| Try the editor (you hear hums, not a voice) | [1](#1-install-bun), [2](#2-get-the-code), [3](#3-start-the-editor) | 5 minutes |
| Hear my own voice | 1, 2, 3, then [4](#4-add-your-own-voice) | 20 minutes, plus a big download |
| Have it as an app on my computer | 1, 2, then [5](#5-make-the-desktop-app) | 5 minutes |
| Put it on the internet | 1, 2, then [6](#6-put-it-on-the-internet) | 10 minutes |

### How to type the commands

You type all commands in a **terminal**. A terminal is a window where you type instructions for your computer.

- **Mac:** Push <kbd>Cmd</kbd> + <kbd>Space</kbd>. Type `Terminal`. Push <kbd>Enter</kbd>.
- **Windows:** Push the Windows key. Type `PowerShell`. Push <kbd>Enter</kbd>.
- **Linux:** Open the Terminal app.

For each grey box:

1. Copy the text in the box.
2. Paste it into the terminal.
3. Push <kbd>Enter</kbd>.
4. Wait until it stops before you do the next box.

---

### 1. Install Bun

Bun is the program that runs this app. You do this part one time only.

If you are not sure, type `bun --version`. If you see a number, skip to part 2.

**Mac or Linux:**
```
curl -fsSL https://bun.sh/install | bash
```

**Windows:**
```
powershell -c "irm bun.sh/install.ps1 | iex"
```

Close the terminal. Open a new terminal. Bun does not work until you do this.

**Check:** Type `bun --version`. You see a number, for example `1.3.0`.

### 2. Get the code

You do this part one time only. You need **git**, a program that downloads code. Get it from
[git-scm.com/downloads](https://git-scm.com/downloads). On a Mac, the computer asks to install it the first time.
Say yes.

The Rusty Buns project has more than 50 apps. These commands download VoxModel only, not all of them.

```
git clone --depth 1 --filter=blob:none --sparse https://github.com/QuinnsCode/RustyBuns.git
```
```
cd RustyBuns
```
```
git sparse-checkout add scripts
```
```
bun run get voxmodel
```

The last command downloads VoxModel and the parts it needs. It can take 2 minutes.

**Check:** At the end, you see `Done. Now type:`. You see no red `error`.

### 3. Start the editor

Type these from the `RustyBuns` folder:
```
cd apps/voxmodel
```
```
bun run dev
```

**Check:** You see `Local: http://localhost:5173/`. Open that address in your web browser.

**Try it:**

1. Click **Render** on line 2.
2. Listen. You hear soft hums and silences.
3. Change one `,` in line 2 to `...`.
4. Click **Render** again.
5. Click the numbers **1** and **2** under the line to compare.

The hums are not a mistake. With no voice model, the app plays one hum for each part of a word. It plays a
silence for each comma, full stop or `...`. This lets you hear the timing before you add a voice.

**To stop the editor:** Click the terminal. Push <kbd>Ctrl</kbd> + <kbd>C</kbd>.

### 4. Add your own voice

This part adds **VoxCPM2**. VoxCPM2 is a voice model: a program that learns a voice from a short recording and
then reads any text in that voice. It runs on your computer. Your voice does not go to the internet.

This part works with the editor (part 3) and the desktop app (part 5). It does not work on the internet (part 6).

**Step a. Install Python.** VoxCPM2 is written in Python, a programming language. You need version 3.10 or newer.
Type this to see your version:
```
python3 --version
```
If you see no number, or a number below 3.10, get Python from
[python.org/downloads](https://www.python.org/downloads/).
On Windows, select **Add python.exe to PATH** in the installer. On Windows, type `python` where this guide says
`python3`.

**Step b. Install VoxCPM2.** Type these in the `apps/voxmodel` folder. The first command makes a private folder for
Python parts, so they do not mix with other programs.

Mac or Linux:
```
python3 -m venv .venv
```
```
source .venv/bin/activate
```
```
pip install voxcpm soundfile
```

Windows:
```
python -m venv .venv
```
```
.venv\Scripts\activate
```
```
pip install voxcpm soundfile
```

**Check:** The start of your terminal line shows `(.venv)`.

Each time you open a new terminal for the voice, type the `activate` line again.

VoxCPM2 works best on a computer with a strong graphics card. If `pip install` fails, read
[VoxCPM's install guide](https://voxcpm.readthedocs.io/en/latest/usage_guide.html).

**Step c. Record your voice.**

1. In the `apps/voxmodel` folder, make a new folder. Give it the name `voices`.
2. Record yourself as you talk for about 10 seconds. Use a quiet room. Make sure there is no music and no other
   voice.
3. Save the recording as `me.wav` in the `voices` folder. Most voice memo apps on phones can save a `.wav` file.
4. Make a text file with the name `me.txt` in the same folder. Type exactly the words you said in the recording.

The name of the file is the name of the voice. For example, `calm.wav` and `calm.txt` give a second voice with the
name "calm". The `voices` folder never goes to GitHub. Your recordings stay on your computer.

**Step d. Start the voice helper.** The voice helper keeps VoxCPM2 ready. Type this, and keep this terminal open:
```
bun run bridge
```
The first time, it downloads the voice model. This is a big download, so it can take a long time.

**Check:** You see `VoxCPM2 bridge on http://127.0.0.1:8808`.

**Step e. Use your voice.**

1. Open a second terminal.
2. Start the editor (part 3).
3. In the bar at the top, click the arrows icon to check again for voice models.
4. Click the microphone icon.
5. Select your voice in the list next to the person icon.
6. Click **Render**.

### 5. Make the desktop app

Type this in the `apps/voxmodel` folder:
```
bun run desktop:dev
```
**Check:** A window opens with the editor in it.

To make one app file that you can keep, type:
```
bun run desktop:build
```
The app file goes into the `apps/voxmodel/dist` folder. Double-click it to open it.

The first time on a Mac, the computer stops the app, because the app is not signed yet. Right-click the app. Click
**Open**. Click **Open** again.

The desktop app can use your own voice. Start the voice helper (part 4, step d) first.

### 6. Put it on the internet

This part puts the editor on a web address. Anyone with the address can use it.

On the internet, the app has the hums only. A website cannot connect to the voice model on your computer.

You need a free [Cloudflare account](https://dash.cloudflare.com/sign-up). Cloudflare is a company that runs
websites. You do not need any passwords or secret keys for this app.

Type these in the `apps/voxmodel` folder.

**Step a. Sign in.** You do this one time only on each computer.
```
bun run login
```
Your web browser opens. Sign in to Cloudflare. Click **Allow**.

**Step b. Look before you change anything.**
```
bun run plan
```
This shows what it will make. It does not change anything yet.

**Step c. Put it on the internet.**
```
bun run deploy
```
The first time, it asks you to type `voxmodel`. This makes sure you want to continue.

**Check:** At the end, you see your web address, for example `https://voxmodel.<your-name>.workers.dev`.

---

## If something goes wrong

| What you see | What to do |
|---|---|
| `bun: command not found` | Close the terminal. Open a new terminal. If you still see it, do part 1 again. |
| `Cannot find module` or `could not resolve` | Go to the `RustyBuns` folder. Type `bun run get voxmodel`. |
| `Port 5173 is in use` | The editor is already open in a different terminal. Use that one, or stop it with <kbd>Ctrl</kbd> + <kbd>C</kbd>. |
| The microphone icon is grey | Put the mouse on it to see why. Usually the voice helper is not on. Do part 4, step d. Then click the arrows icon. |
| `externally-managed-environment` | Do the first two commands of part 4, step b. Then do `pip install` again. |
| `No module named voxcpm` | You are in a new terminal. Type the `activate` line from part 4, step b. Then type `bun run bridge` again. |
| `no voice` | Put the `.wav` file and the `.txt` file in the `voices` folder. Click the arrows icon. |
| The voice takes a long time | The first try is the slowest. Without a strong graphics card, all tries are slow. |
| My script does not open | Look at the red message. Make sure your file looks like the example below. |

## Use your own script

Click the folder icon at the top to open your script. A script is a JSON file: a list of lines like this one.

```json
[
  { "text": "Breathe in slowly, and let it go...", "pauseAfter": 8, "tone": "cue" },
  { "text": "Easier now.", "pauseAfter": 4 }
]
```

- `text` is the words.
- `pauseAfter` is the silence after the line, in seconds.
- `tone` is a label for you. You do not have to use it.

Click the download icon to save your script. The app also keeps your script in this web browser, so it is still there
after you reload the page. Your tries are lost when you close the tab.

---

## For developers: how it works

| Engine | Where it runs | What you hear |
|---|---|---|
| Pacing sketch | everywhere, free, no model | a hum per syllable, a pause per mark: `,` 0.25 s, `.` 0.55 s, `...` 0.9 s |
| VoxCPM2 | your computer, through `scripts/voxcpm_bridge.py` | your cloned voice |

It is one rwsdk Worker. `rustybuns.config.ts` has `targets.edge` (Cloudflare) and `targets.desktop`
(`mode: "worker"`, the same Worker on Bun). There are no secrets and no storage, so varlock and 1Password are not used.

The page never talks to a model. It asks `GET /api/engines` what exists and sends `POST /api/render
{ engine, voice, text }`, which answers with the audio. `src/engines/index.ts` lists the engines. Each one is a
`VoxEngine` (`src/engines/types.ts`): `info()` says if it is ready and lists its voices, and `render()` turns text into
audio.

**Add a model:** if it can answer the same two HTTP calls as the bridge (`GET /voices`, and `POST /render
{ text, voice }` that answers `audio/wav`), add one line: `bridgeEngine("other", "Other model",
"http://127.0.0.1:8809")`. If not, write a `VoxEngine` of your own in `src/engines/`. The editor does not change.

- `src/worker.tsx`: the rwsdk routes. The two handlers are in `src/api.ts`.
- `src/wire.ts`: one guard for each shape on the wire, used by the Worker and the page.
- `src/engines/`: `pacing.ts` (a WAV made in TypeScript), `voxcpm.ts` (any local bridge), `index.ts` (the list).
- `src/app/Studio.tsx`: the editor. `Strip.tsx`: one line's waveform and pause. `player.ts`: the playhead store.
- `scripts/voxcpm_bridge.py`: keeps VoxCPM2 loaded. It listens on 127.0.0.1 only. Settings: `VOXCPM_PORT`,
  `VOXCPM_VOICES`, `VOXCPM_MODEL`. It passes VoxCPM's documented `generate()` arguments (`reference_wav_path`, plus
  `prompt_wav_path` and `prompt_text` when the `.txt` exists). Check them against the version you installed.
- `VOXCPM_URL` in the config points the Worker at a bridge on a different address. Your own studio server also works,
  if it answers the two calls. To let a copy on the internet use your model, you need a Cloudflare Tunnel and
  Cloudflare Access in front of the app. Without Access, anyone with the link can use your graphics card.

`bun run probe voxmodel` reads `voxmodel.state()`. Cmd/Ctrl+K lists the same commands (`vm_render`,
`vm_play_all`, `vm_set_text`, ...). Agents get them as WebMCP tools too.
