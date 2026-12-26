# The Library: games from other studios

Gap 4 of [notes/FULL_CIRCLE.md](../../notes/FULL_CIRCLE.md) ([#4055](https://github.com/QuinnsCode/RustyBuns/issues/4055)).
Today every game in the Library is a row in `APPS` (`src/apps.ts`), added in a PR to this repo. A studio that isn't ours
needs a way in that doesn't go through our PRs, and a review before its game is on everyone's shelf. This page is
that design; the build is [#4075](https://github.com/QuinnsCode/RustyBuns/issues/4075), after the new-game template
([#4053](https://github.com/QuinnsCode/RustyBuns/issues/4053)).

## What a row in APPS does today

A row isn't only a tile. It is a grant, and that is why a stranger's game can't just show up:

| Job | Where | What a row lets the game do |
| --- | --- | --- |
| Sign-in client | `oauth.ts`, `handle.ts` (`returnTo`) | a handoff code goes to its `returns` (or each origin's `/`) |
| Calls from its page | `door.ts` (`cors`) | its origins call `/api/exchange` and `/api/hub` |
| Qollab | `door.ts`, `qollab/*` | a token with its id as `aud` opens a Hub, Party or Space |
| The tile | `app/pages.tsx`, `eq_apps` | a card in its genre's row, linked to its first origin |
| The shelf | `studios.ts` (`house`) | QNTBR holds it until another studio claims it |
| Who may start | `members.ts` (`starts`) | `play` or `member` from a person's first sign-in |

So the review is a review of the origins and returns as much as of the game: once listed, eqosys sends sign-in codes to them.

## Two lists, one answer

`APPS` stays ours: in code, reviewed by PR, and the only place `member`, a native `scheme` or `featured` can come from.
A studio's game is a **listing**, a row in D1 with the same fields plus its studio and a state. `appsOf(conf)` is
`APPS` plus the listings that are listed, read once a minute per isolate. Every caller above asks `appOf(conf, id)` in
`src/listings.ts` instead of the fixed list, and `mayUse` for who: a draft or a game in review answers only its studio.
A listing's id is a plain slug (`rocket-golf`), unique across the Library and kept by its studio once taken (even after
a pull): an id in `APPS` can't be taken, and two studios can't collide. (Studios have no slug of their own yet, and an id
rides in URLs, `aud` and labels, so it has no `/`.) The names a token's `aud` already means something by (`eqosys`,
`erase`, `qlave`, `qlave-admin`) and our games not yet in `APPS` (`load-in`, `fleet-commander`) can't be taken either.

## The steps

```
  draft ──send──▶ in review ──list──▶ listed ──pull──▶ pulled
    ▲                 │
    └──── refused ◀───┘  (with the reviewer's note; fix and send again)
```

- **Draft.** A studio's owner or admin fills it in: name, genre, origins (https only), returns, card text and a shot.
  It starts `experimental` with `play`. A draft already signs in, but only the studio's own members and the friends they invite: the maker
  tests the real sign-in, friends and parties from their real site before anyone else can see it.
  The Studio tab's **New game** saves a draft with no origins yet (`/do/new-game`, then off to codeSplitter to make it
  from the starter). Its first real deploy (stage `prod`) fills them in: codeSplitter calls `eq_listing_ship` with the
  maker's own token for codeSplitter (it signs in with `offline_access`, so it can refresh it), which sets the listing's
  origin while it has none, puts the deploy on the Ship door and keeps the repo it came from (`studio_apps.repo`), which the
  Make door and "Deploy to my own Cloudflare" open. That and `eq_listing_play` are the only things an app's token may do to a
  studio's games, and only codeSplitter's, for a studio the maker owns or runs as admin (#6833). A draft with no origins
  can't be sent.
  `eq_listing_play` says which public codeSplitter repo the draft plays from, before any deploy: its studio opens it at
  `/play/<id>`. A friend who opens a studio member's party link there is let in to the draft and stays in, at most 20 a
  game (`letIn`, `listing_guests`), until the studio's owner or admin removes them on the Studio tab or with `eq_listing_uninvite`
  (`removeGuest`): their place is free, and only a party link made after that lets them in again. Everyone else gets the same "fresh link" page whether or not the game exists.
- **In review.** Sent from the Studio page's Ship door. eqosys checks what a machine can (`src/checks.ts`) and keeps
  the answers on the listing, in `eq_listing_review`'s queue (`verdict: "check"` runs them again): each origin
  answers over https; the page is HTML and every script and stylesheet it names answers; someone in the studio has
  signed in to it through eqosys; and its `window.<game>` harness (the template's, named as `bun run new-game` names
  it) is in its scripts. Then Cloudflare Browser Run (the `BROWSER` binding, `src/browse.ts`) opens the page: it threw
  no errors in its first 1.5 s, and `window.<game>.state()` answered. Without the binding those two are left out and the
  reviewer runs `bun run probe --url <origin> --js "<game>.state()"`, the line the check hands over. Then a person looks: it plays, its name
  and card don't pass it off as someone else's game, nothing the house rules keep out (the same as codeSplitter's:
  no weapons, sexual or political content), and an `erase` URL if it keeps data per account.
- **Listed.** The reviewer lists the game as they read it (the queue's `at`): a change made since is refused and read again.
  The tile shows in its genre's row with the studio's name on it, its origins join the CORS set, and
  anyone can sign in. Changing the origins or returns sends it back to review, since those are where codes go;
  card text and the shot change freely.
- **Refused.** Back to the studio with a note. Nothing about it shows.
- **Pulled.** The super admin, or the studio itself, takes it down: the tile goes, sign-ins and tokens with its
  `aud` stop at the door. Players' saves in it are kept 30 days, then erased.

Who reviews: the super admin for now. A reviewer role comes when there are more listings than one person can look at.

## What a studio's game gets, and doesn't

- The shared achievements (`SHARED`) only; its own list comes later, from its studio, not a PR here.
- Friends, parties, rooms and saves through Qollab, the same doors our games use, under the same per-app limits. Who a
  person's friends are stays theirs: a studio's game can't ask, accept, drop or hand out the friend link.
- [Spaces](QOLLAB.md#spaces): only your studio's own space. There the game does what the signed-in player can: reads the
  channels they see, their direct messages and files, and, if they run it, invites, removes people, deletes and downloads the history. The player's
  other spaces stay shut to it, and it can't join one by invite or make one.
- No studios (they hold other people's names and emails), no download of the player's data and no deleting their account.
- Its `erase` URL is called only for people who opened it, after our apps have erased, and can't hold the deletion up.
- Reports from its players go to its studio in eqosys, not to issues on this repo (`reports.ts` files ours there).
- Its visitors in the studio's own Visitors view, not ours.

## Why it waits for the template

The machine half of the review leans on the harness: the eqosys sign-in, the Qollab party and `window.<game>.state()`
that #4053 puts in every new game. A game made without the template can still be listed; its maker adds the handle by hand.

## What is built

[#4075](https://github.com/QuinnsCode/RustyBuns/issues/4075) built the listings (`src/listings.ts`, migration `20261109000000_listings.sql`),
the tools (`eq_listing_save`, `eq_listing_send`, `eq_listing_review`, `eq_listing_uninvite`, `eq_listing_pull`), the shelf and tile, and one
journey (`test/library.test.ts`). [#4091](https://github.com/QuinnsCode/RustyBuns/issues/4091) added the Studio tab's form by the
Ship door (`/do/listing-save`, `-send`, `-pull`, for owners and admins), the studio's reports inbox (a report from its game is
kept in the `reports` row with its kind, title and body, migration `20261111000000_studio_reports.sql`, and shown under the game
on the Studio tab and in `eq_studios`, the newest 20, the reporter as the same opaque id), and the shared achievements (`catalogOf`
gives a listing the `SHARED` ones its maturity can unlock, and `unlock` reads the maturity through `appOf`). Still to come: the
machine checks ([#4090](https://github.com/QuinnsCode/RustyBuns/issues/4090), after the template).
