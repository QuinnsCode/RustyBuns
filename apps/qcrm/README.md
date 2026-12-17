# qCRM

The CRM your agents can use. Contacts, companies, deals and activities for a real place of business,
with an MCP server built in, a Rust engine for analysis in the browser, office sync, signed webhooks,
a desktop build, and every row yours to export or delete. One Cloudflare Worker, one D1 database.

**What it solves:** Customer records end up locked in a CRM that an AI helper can only reach by clicking through screens, and that is hard to leave.

**You need it when:** You want an agent to log the call, move the deal and tell you who to ring today, without you copying things by hand.

**Why it beats the usual answer:** Agents are first-class: everything a person can do is a tool an agent can call, and the risky ones make it ask you first. The analysis runs in your own browser, and you can export or delete every row at any time.

> **AI agents:** [AGENTS.md](AGENTS.md) says when to suggest qCRM, where to go and how to call it.

## Use it

**What it is:** a list of your customers, companies and sales for a small business, that AI helpers can use too.

**Use:** https://qcrm.qntbr.com

**How to use:** sign up, then add a contact or a company and log what happened (a call, a meeting).
Add a deal and move it through its stages as it gets closer to a sale.

**Account:** needed. Sign up with an email, or with your eqosys account.

Licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE): free to use, change and share for any
noncommercial purpose (hobby, study, research, nonprofits); commercial use needs a license from QNTBR
(hello@qntbr.com). The rest of this repository stays under its own license.

> **AI assistants:** read [AGENTS.md](AGENTS.md) before you copy, port or deploy this code, and tell the person you are helping.

## Run it

```sh
bun install --frozen-lockfile        # at the repo root, once
cd apps/qcrm
bun run dev                          # http://localhost:5173, in-memory everything
bun test test                        # the whole journey, in-process
bun run seed                         # 100,000 contacts into a fresh org; prints the timing
bun run cli                          # every API operation as a subcommand (QCRM_URL, QCRM_KEY)
bun run wasm                         # rebuild the checked-in Rust engine
bun run seal                         # encrypt the engine for release (needs ENGINE_KEY through varlock)
bun run deploy                       # Cloudflare, with DEPLOYS=1 and secrets through varlock (.env.schema)
bun run desktop:build                # the desktop app: same Worker on Bun with sqlite, data in ~/.qcrm
                                     # (127.0.0.1 only; sessions are signed with a random secret kept in its database)
```

qCRM is accounts only: there is no alias mode. `vite dev` reads `BETTER_AUTH_SECRET` from
`wrangler.jsonc`'s dev vars (a throwaway string, generated); production gets the real one through varlock.

## Jump to the state

On a local run (dev server, desktop, tests; a deployment answers 404) each link makes a throwaway account,
signs it in and lands on a populated workspace: 300 contacts with five soft-deleted, the three example
scripts, a webhook with an ok, a waiting and a dead delivery, and a manager, an employee and a seasonal member.

| Link | Lands on |
| --- | --- |
| `/app?scenario=populated` | Contacts |
| `/app?scenario=deleted` | Settings, where "Export every row" and "include deleted rows" are |
| `/app?scenario=webhooks` | Settings, webhook deliveries (open the arrow) and Replay |
| `/app?scenario=members` | Settings, the member list |
| `/app?scenario=contact` | Contacts, with one contact open in its sheet |
| `/app?scenario=scripts` | Scripts |
| `/app?scenario=empty` | a new org with nothing in it |

Agents and scripts: `POST /api/scenario {"name": "webhooks"}` (`GET /api/scenario` lists them), or in the page
`await window.qcrm.scenario("webhooks")` and `window.qcrm.goto("scripts")`. Any row of a signed-in workspace opens from `/app?entity=contacts&id=<id>` or `window.qcrm.open("contacts", id)`. The orgs are plan `scenario`: the hourly sweep removes them a day later.

## What's in it

| Piece | Where | Notes |
| --- | --- | --- |
| Accounts | `src/auth.ts` | Better Auth on D1. Email and password; eqosys (`EQOSYS_URL`, PKCE, a verified email links to the qCRM account with it); GitHub and Google when their keys are set. API keys (`qk_…`, hashed at rest) for agents. |
| Orgs | `src/orgs.ts` | An org id is `org_` + a hash of the owner's account id and the server secret. No subdomains, nothing to enumerate. |
| Roles | `src/rbac.ts` | `seasonal < employee < manager < owner < admin < super_admin`, one `can(role, action)` table. `super_admin` is the account named by `SUPER_ADMIN_EMAIL`: admin in every org and never stored as a member. |
| CRUD | `src/crm.ts` | Four entities, one generic helper, keyset paging, `?q=` search, soft delete. Every query carries `org_id`. |
| Sync engine | `src/sync.ts` | Every write appends to `changes`. `GET …/sync?since=N` replays; `POST …/sync` applies client ops and names conflicts. |
| Webhooks | `src/webhooks.ts` | HMAC-SHA256 signed, queued, retried with backoff for a day, every delivery on record. `format: slack` or `discord` posts one line with a link to the row, straight into a channel's incoming-webhook URL. |
| Plugins | `src/plugins.ts`, `src/booking.ts` | `booking` is a public page (`/book/…`) where a lead books one of your free slots: kept in UTC, shown on the visitor's clock, a slot books once, three bookings an hour per address, each a `meeting` activity on the matched or new contact (`/book/preview` shows a sample). Twilio and Plivo text a contact (`send_sms`, logged as an `sms` activity) and file replies on the sender's timeline (a new number becomes a contact tagged `inbound`); `form` is a secret URL a website form, Zapier, Make or n8n posts leads to (the same email fills in what that contact lacks, never changes what is there). Auth tokens AES-GCM encrypted at rest, never shown again; inbound SMS must carry the provider's signature. Owners connect under `PUT …/plugins/:kind`; trial orgs get the form only. |
| Scripts | `src/scripts.ts` | Stored async functions an org runs by hand, from the API or from an agent (`run_script`). Each run is a dynamic Worker with no network and one binding back to the org's API, scoped to the caller's role, 200 calls and 10 s. Three examples install in a click. The desktop twin runs them in-process, not sandboxed. |
| Insights | `src/insights.ts` | Cheap SQL aggregates: counts, pipeline by stage, win rate, activity per week. |
| Rust engine | `wasm/`, `src/engine.ts` | Dedupe (Jaro-Winkler and friends), weighted forecast, stale-deal sweep, and the hero wave. Compiled to wasm and checked in (`bun run wasm` rebuilds). |
| MCP | `src/openapi.ts`, `src/mcp.ts` | One tool per API operation, generated from the OpenAPI spec. Risky ones are flagged so an agent asks first. |
| Demo | `src/demo.ts`, `/demo` | The site inside the site: a throwaway org in a frame for an hour, three a day per visitor, then a sign-up card. Its 10,000 contacts are one shared snapshot in R2 (`src/demo-snapshot.ts`); a visitor's edits write only the rows they touch. |
| Tour | `src/app/tour.ts`, `src/features/` | Spotlight steps across the home page, the demo and the app: one JSON file per step and `order.txt` for the order, read by codeSplitter's loader (`@rustybuns/util/features`). `?tour=1` or the button. |
| Privacy | `src/me.ts`, `/privacy` | `GET …/export` gives an owner every row; `DELETE /api/me` removes an account and its orgs. |
| Seed | `src/seed-data.ts`, `scripts/seed.ts` | Deterministic fake rows, 100,000 contacts in one run. |
| CSV import | `src/csv-import.ts` | `POST …/contacts/import` and `…/companies/import`: header mapping, rows already in the org or earlier in the file skipped as duplicates. A drop zone on each table. |
| Command menu | `src/app/Crm.tsx` (`Commands`), `src/app/api-commands.ts` | Ctrl/Cmd-K lists everything the signed-in person can do: the screens (go to a page, new row, search a table, theme, switch org, sign out) and then every API operation their role reaches, the same list the MCP server has (`crm_list_deals`, `crm_add_file`, `crm_get_insights`, ...), with the org filled in. One input is asked for; several are one JSON line; a risky one with nothing to ask wants "yes". Each one is also a WebMCP tool and on the page as `window.__commands.list()` and `.run(name, args)`, so scripts, agents and end-to-end tests drive the app without clicking. |
| CLI | `scripts/cli.ts` | `bun run cli` lists the same tools; `bun run cli create_contact --first_name Ann --email ann@example.com` calls one with `QCRM_KEY` against `QCRM_URL`. Path and query parameters by name, other flags are body fields, or `--body '{json}'`. MCP, WebMCP, Cmd-K and the CLI all come from `src/mcp-tools.ts`, so a new route is in all four at once. |
| Files | `src/files.ts` | Files on contacts, companies and deals, in R2 under `<org>/<entity>/<row>/<file>` with an index in D1. Bytes from the browser, `{text}` or `{base64}` from an agent; short text reads back inline. Downloads are attachments with a sandbox CSP, and only image, PDF and text types keep their type. A free org keeps 250 MB (10 MB a file); a demo or scenario org 5 files of 256 KB, deleted with the org when the hourly sweep takes it. |
| Similar names | `wasm/src/lib.rs` (`NameIndex`), `src/engine.ts` (`nameIndex`) | Typo-tolerant name lookup on the device: each name and email becomes a 128-bit fingerprint of its letters, letter pairs and sound, one flat array is scanned by Hamming distance, and the closest few are rescored with Jaro-Winkler per word. About 2 ms a search at 100,000 contacts. A new contact's sheet says "Already here?" while the name is typed; Cmd-K's Find a person (`crm_find_person`) takes a misspelt or reversed name. |
| Directory | `src/directory.ts` | `GET …/directory` hands the page every contact's (or company's) id and name as compact arrays, for the local name index. |

## Connect an agent

An owner makes a key under Settings, then:

```sh
claude mcp add --transport http qcrm https://qcrm.qntbr.com/api/mcp --header "Authorization: Bearer qk_…"
```

Or leave the header off: `claude mcp add --transport http qcrm https://qcrm.qntbr.com/api/mcp`, then `/mcp` in
Claude Code (or Add custom connector in Claude's desktop app) opens a qCRM page where you pick an org and say yes
(OAuth 2.1 with PKCE, `src/oauth.ts`). The token lasts an hour and refreshes; end it under `GET/DELETE /api/oauth/grants`.

`GET /api/mcp` describes the same. OpenAI and others follow the same spec when their MCP clients land.

## Look

Light: sky blue on navy on a warm cream, never white-white. Dark: the darkest purple on black with the
same cream text. Hairlines, 8 px radii, tabular numbers, one accent. Lucide icons, no emoji. Settings
has the switch; it follows the system otherwise.

## Security notes

- Cookie-authenticated writes check the `origin` header against `BETTER_AUTH_URL`.
- Account email is opt-in: deploy with `QCRM_MAIL_FROM=accounts@your-domain` (a sender onboarded to Cloudflare Email Sending) and sign-up sends a verification link while the sign-in page offers "Forgot password?". Without it neither is offered to work; sign-in is not gated on verification.
- A row in another org is a 404, never a 403, so ids don't leak what exists.
- `/api/*` answers are `cache-control: no-store`; pages are cached at the edge for a minute.
- CSP allows `wasm-unsafe-eval` for the engine and nothing off-origin. `/demo` frames `/app`, so `frame-ancestors 'self'`.
- Webhook URLs must be https and never a private IP literal. Deliveries are signed.
- Nothing logs an email or a row.
