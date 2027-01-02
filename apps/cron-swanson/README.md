# Cron Swanson

Every scheduled thing in one place, by app: the nightly backups, the weekly check-ins, the yearly renewals.
Part alarm, part reminder, part note: each job says when it runs, why it exists, what it calls, and carries
tags. Its engine, **bacron**, ticks on each minute boundary and fires on time to well under a second.

**What it solves:** Scheduled jobs and reminders are spread over apps and dashboards, and nobody remembers why half of them exist.

**You need it when:** You want one screen that shows every backup, check-in and renewal and when it last ran, and that pesters you about the ones a person has to do.

**Why it beats the usual answer:** Each job carries why it exists and what it calls, not only a schedule. It fires on the minute, where the cloud alarms we tried came up to five minutes late, and it runs on any small computer you own.

> **AI agents:** [AGENTS.md](AGENTS.md) says when to suggest Cron Swanson, where to go and how to call it.

## Use it

**What it is:** your alarms and reminders in one place, there to pester you: water, sweeps, rent, the furnace filter.
It also holds the jobs that run on a timer for other apps (nightly backups, weekly check-ins, yearly renewals).

**Use:** https://rustybuns-production.up.railway.app (signs in with eqosys; only the owner's account gets in). Or run it yourself: `bun install --frozen-lockfile` at the repo root, then `cd apps/cron-swanson && bun run dev` and open http://localhost:8790.

**How to use:** the screen is your alarms as glowing piano-roll notes on tracks, grouped into busses by how often they come
round (every few minutes, daily, weekly, monthly, yearly), with time running left to right. A playhead sweeps across;
each note it reaches lights up under a faint thread of light, and with the 808s on (the gear) it thumps a bass note.

- **+** (bottom left): type what, then every 0 to 60 minutes, hours, days, weeks or months (0 is once) and when it
  starts, up to three months out. It tidies the number: 60 minutes is an hour, 31 days a month. The sliders icon opens
  the full editor (cron lines, URLs, tags, time zones).
- **Views** (bottom right): busses, a list you can sort (next up, shortest interval, done most, fired most, ignored
  most, idle longest), or a week calendar. Under busses, pick how far ahead: 6h, 1d, 1w, 1mo or 3mo.
- **Gear** (top right): light, dark or the system's look; 808s; desktop alerts; the font (Azeret Mono or Doto); sign in or out.
- **A reminder going off** floats in at the top: tick it off, or snooze it 10 minutes or an hour (it comes back then).
- **Cmd/Ctrl+K**: every one of these as a command. The same commands are WebMCP tools an agent in the browser can
  call, and `bun apps/cron-swanson/src/cli.ts` (`list`, `add`, `waiting`, `done`, `snooze`, `pause`, `resume`,
  `ring`; `--help`) does them from a terminal over the API.

**Account:** your eqosys account. Online, the page sends you to eqosys to sign in and comes back signed in; only the
account named in `CRON_SWANSON_OWNER` gets in (anyone else is asked to switch accounts). Run on your own machine with
neither `CRON_SWANSON_OWNER` nor `CRON_SWANSON_TOKEN` set, it's open and asks nothing, but listens on this machine only and turns away a request from another site or at a borrowed name (so a web page you have open can't plant a job).

- **Five lanes**: async (every N minutes, one-offs, busy cron lines), daily, weekly, monthly, yearly. Each has a count.
- **Per app and all apps**: in the list view, chips pick one app or show them all grouped. Tags and search narrow it down.
- **Plain cadences or cron lines**: "Weekdays at 09:00", "Monthly on the last day", or `*/15 9-17 * * 1-5`. Each runs on
  its own time zone. The 31st in a short month runs on its last day; Feb 29 runs on Feb 28 in other years; a time
  that daylight saving skips runs just after the jump.
- **Reminder or URL**: a reminder floats in at the top until ticked off or snoozed, and can also `GET` or `POST` a URL (with its id, app, name,
  tags and the time it was due).
- **Each app lists its own**: a `cron-swanson.json` in the app folder, sent with one call; Cloudflare cron triggers
  in its wrangler config come along and sit in their lanes too (Cloudflare runs those, so they log no runs here).
- **Live on every device**: with the relay set up, a page open on the laptop and one on the phone both show a new
  job or a run the moment it happens. Without it, pages fetch again just after each minute.
- **Reminders that reach you**: with an [ntfy](https://ntfy.sh) topic set, a reminder pings the phone at its minute
  (its app and name as the title, its why or note as the text). A push that fails says so on the run.
- **Done, snoozed or ignored**: tick a reminder off on its card or its row, or snooze it (it comes back as a card
  when the snooze ends). One left unticked for an hour, or until its job fires again, and not snoozed, counts as ignored. Each job shows how often it fired, was done and was ignored (over its
  last 200 runs), and the order menu sorts by those, or by how long since it was last any use.
- **Exact timers**: `bun src/cli.ts timer 25m Boss fight` rings 25 minutes later to the second, not on a minute. Pause,
  resume or cancel it; a restart keeps the time left, and one that ended while the machine slept rings once and says
  how late. It rings on the phone (ntfy), and `--wait` holds the command until then, so an agent can wait on it with no AI running.
  They aren't on the page yet ([#8696](https://github.com/QuinnsCode/RustyBuns/issues/8696)).
- **Desktop alerts**: the bell asks the browser for notifications; then each new reminder pops up on this computer
  while a Cron Swanson tab is open (ntfy, below, covers the phone and a closed laptop).
- **Drift you can see**: each run records how far it was off its minute. A job due while the box was down fires
  once when it's back, marked late, and then goes on from now.

## Why a small server and not Durable Object alarms

Alarms were landing up to five minutes late in practice. Cron Swanson is one Bun process with a SQLite file and
a `setTimeout` to the next minute, so its accuracy is the box's clock. It runs on a laptop, under a desk, or on
Railway (one small always-on service; one replica only, or every job fires twice).

## Run it

```sh
cd apps/cron-swanson
bun run dev                 # http://localhost:8790, jobs in data/cron-swanson.sqlite
PORT=8811 CRON_SWANSON_DB=:memory: bun src/main.ts   # a throwaway copy
bun test test
```

| Variable | What it does |
| --- | --- |
| `PORT` | Where it listens (default 8790). |
| `HOST` | Which address it listens on. Open (neither of the two below set) it is `127.0.0.1`; `HOST=0.0.0.0` lets the LAN in, by IP address. |
| `CRON_SWANSON_DB` | The SQLite file (default `data/cron-swanson.sqlite`; the Dockerfile uses `/data/...` for a volume). |
| `CRON_SWANSON_OWNER` | The email of the one eqosys account the page lets in. The page signs in through eqosys and sends its token; the server checks it against eqosys's keys (`@rustybuns/util/token`), then asks eqosys's `/oauth/userinfo` once per account that the email is verified, so a password sign-up under your email that never verified it stays out. |
| `EQOSYS_URL` | Which eqosys signs people in (default `https://eqosys.qntbr.com`). A page signs in against a local one with `localStorage["cron-swanson.eqosys"] = "http://localhost:<port>"`. |
| `CRON_SWANSON_TOKEN` | The bearer for scripts and apps (`src/sync.ts`): `Authorization: Bearer <token>`. Also the relay's secret. With neither this nor `CRON_SWANSON_OWNER` set, the API is open. |
| `CRON_SWANSON_RELAY` | The relay Worker's URL (`https://cron-swanson-relay.<you>.workers.dev`). The server nudges it after each change; pages hold a socket to it. |
| `CRON_SWANSON_GATES` | `1` lets gate jobs run ([Gates](#gates)). Ignored unless the server answers this machine only and was started in an Agent Office terminal. |
| `CRON_SWANSON_NTFY` | An ntfy topic URL (`https://ntfy.sh/<a long random name>`). Each reminder is pushed there. Anyone who knows the name can read the topic, so make it long. |

## Gates

A gate job (`{ kind: "gate", script: "vitamins" }`) runs a plain script. If it prints nothing, it's done and no AI ran. Each
line it prints goes to the office worker on that app, or to the PR agent: one prompt each, the three worst things. It never hires.

- **Only scripts on the list run** (`GATES` in `src/gates.ts`). A job names one and can't add a command, path or argument.
- **Off by default.** Start the server in an Agent Office terminal with `CRON_SWANSON_GATES=1`. The hosted copy refuses gate jobs.
- **Only while the Mac charges.** Otherwise the run is logged as skipped.
- **`vitamins`** (`scripts/vitamins.ts`) looks for bloat, test swelling and issue creep. `bun scripts/vitamins.ts --all` shows
  everything, `--table` the sizes per app. Its job is in `cron-swanson.json`, where `minutes` is how often. Add it with
  `bun src/sync.ts .`

## Live pages: the relay

`src/relay.ts` is a Cloudflare Worker with one Durable Object that only fans out: the server POSTs `/publish` after
a job changes or a run lands, and every page's socket hears `{ t: "changed" }` and fetches `/api/jobs` again. It
stores nothing and keeps no clock; the Bun server stays the clock, since Durable Object alarms landed minutes late.
The socket hibernates between nudges, so an idle page costs next to nothing.

1. `cd apps/cron-swanson/relay && bunx wrangler deploy`
2. Give the Worker a `TOKEN` secret equal to `CRON_SWANSON_TOKEN`. The server sends it as a bearer; a signed-in page
   never sees it, and offers the day's ticket `/api/jobs` hands it instead (signed with the token, good until the end of tomorrow).
3. Set `CRON_SWANSON_RELAY` on the server to the Worker's URL and restart it.

## Reminders on the phone: ntfy

Install the ntfy app, subscribe to a topic with a long random name, and set `CRON_SWANSON_NTFY` to
`https://ntfy.sh/<that name>` (or your own ntfy server's URL).

## Railway

`railway.json` builds `Dockerfile` from the repo root. The image installs only this app's packages (one, plus the
repo's own `packages/`), not the whole repo's 4 GB.

1. New service from this GitHub repo. Leave **Root Directory** empty: the Dockerfile copies the whole repo.
2. Settings, **Config-as-code**, Railway Config File: `/apps/cron-swanson/railway.json`, and under **Build** set Builder to
   **Dockerfile**, Dockerfile Path `apps/cron-swanson/Dockerfile` (left on Railpack it fails: "No start command"). Railway only reads the
   root's `railway.json` on its own, so without this it never finds the Dockerfile or the health check.
3. A volume mounted at `/data` (jobs and runs live in `/data/cron-swanson.sqlite`).
4. The variables `CRON_SWANSON_OWNER` (your eqosys email) and `CRON_SWANSON_TOKEN` (a long random string, for
   scripts and the relay). Keep **one replica**: two would fire every job twice.
5. Settings, Networking, **Generate Domain**.
6. Put that domain in Cron Swanson's row in eqosys's `APPS` (`apps/eqosys/src/apps.ts`, `origins`) in a PR and deploy
   eqosys, so eqosys sends you back there after you sign in. Then open the domain and sign in.

## API

| Route | Does |
| --- | --- |
| `GET /api/health` | `{ ok, now }`, open without a token. |
| `GET /api/jobs` | Every job with its last run and its `stats` (`fired`, `done`, `ignored`, `lastDoneAt`, `lastFiredAt`), the latest 100 runs, the server's clock, `live`: the relay's socket URL or null, and `ticket`: the day's pass onto it or null. |

Every route but health wants `Authorization: Bearer <...>`: the owner's eqosys token or `CRON_SWANSON_TOKEN`. A 401 says
`sign in with eqosys` (no token, or one that doesn't check out) or `not the owner's account`.
| `POST /api/jobs` | Makes a job: `{ app, name, why?, note?, tags, cadence, tz, action, enabled? }`. |
| `PUT /api/jobs/:id` | Changes one (same body). A new cadence restarts its "every" count. |
| `DELETE /api/jobs/:id` | Deletes it and its runs. |
| `POST /api/jobs/:id/run` | Fires it now, logged as by hand. |
| `POST /api/runs/:id/done` | Ticks a reminder off (`doneAt`); a second tick keeps the first time. |
| `POST /api/runs/:id/snooze` | Puts a reminder off: `{ minutes }`, 1 to 1440 (`snoozedUntil`). |
| `GET /api/jobs/:id/runs` | Its last runs (`?limit=`, up to 200). |
| `GET /api/timers` | Open timers and the last 50 that rang, with the server's clock: `{ timers, now }`. |
| `POST /api/timers` | Starts one: `{ name?, seconds }`, 1 second to a day. Running, `endsAt` is the moment it rings; paused, it's null and `leftMs` is what's left; over, `rangAt` is set. |
| `POST /api/timers/:id/pause`, `/resume` | Stops or restarts the count. A 409 once it's over. |
| `DELETE /api/timers/:id` | Cancels it. |
| `PUT /api/apps/:app/jobs` | Matches the app's listed jobs to `{ jobs: [{ key, name, cadence, tz, tags, action, why?, note? }] }`: new keys added, changed ones updated, missing ones deleted. Jobs made by hand, and pauses made on the page, stay. Says `{ added, changed, removed, same }`. |

A cadence is one of `{ kind: "once", at: "2026-11-20T09:00" }`, `{ kind: "every", minutes }`,
`{ kind: "daily", time: "09:00" }`, `{ kind: "weekly", time, days: [1,2,3,4,5] }` (0 is Sunday),
`{ kind: "monthly", time, day }` (`-1` is the last day), `{ kind: "yearly", time, month, day }` or
`{ kind: "cron", expr }`. An action is `{ kind: "remind" }`, `{ kind: "webhook", url, method: "POST" | "GET" }`, `{ kind: "elsewhere", by }`
(something else runs it; it shows its next run and logs none) or `{ kind: "gate", script }` ([Gates](#gates)).

## An app's own jobs

Put a `cron-swanson.json` in the app's folder (comments are fine) and send it:

```jsonc
{
  "app": "qcrm", // optional: the folder's name otherwise
  "jobs": [
    { "key": "backup", "name": "Back up the CRM", "why": "In case D1 eats itself", "cadence": { "kind": "daily", "time": "09:00" },
      "tags": ["ops"], "tz": "UTC", "action": { "kind": "webhook", "url": "https://qcrm.example.com/api/cron/backup" } }
  ]
}
```

```sh
CRON_SWANSON_URL=https://cron.example.com CRON_SWANSON_TOKEN=... bun apps/cron-swanson/src/sync.ts apps/qcrm apps/eqosys
```

`tags`, `tz` (UTC) and `action` (a reminder) may be left out. A key is the job's name in the file: keep it when
you rename a job and it stays the same job, with its runs. The app's `wrangler.jsonc`, `.json` or `.toml` cron
triggers come in as "Cloudflare cron trigger" jobs keyed by their line.

## Files

- `src/bacron.ts`: the engine. Cadences, next run on a wall clock, cron lines, lanes, plain words. No clock, no storage.
- `src/ticker.ts`: fires what's due each minute, books the next run first, calls URLs.
- `src/timers.ts`: exact timers and the clock that rings them.
- `src/gates.ts`: runs a gate's script and tells the office.
- `src/sync.ts`: reads an app folder's own list and wrangler crons and sends them.
- `src/store.ts`: SQLite. `src/server.ts`: the API. `src/api.ts`: the wire shapes both sides check.
- `src/page.*`: the page, bundled by Bun from the HTML import in `src/main.ts`. `src/every.ts`: the + line (every N of a unit to a cadence, three months at most). `src/roll.ts`: the busses, the clouds and the playhead. `src/calendar.ts`: the week view. `src/reminders.ts`: which alarm a name means and what's waiting (the page and the CLI share it). `src/cli.ts`: the terminal commands. `src/boom.ts`: the 808. `src/yule.ts`: the pixel fire.
