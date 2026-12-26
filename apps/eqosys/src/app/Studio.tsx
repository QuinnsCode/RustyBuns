// The Studio tab (studios.ts, VISION.md): each studio the person is in, their role, who else is in, and the shelf, where every app
// shows its four doors: Play (its site), Keep (the person's own unlocks in it, on its eqosys page), Make (its codeSplitter repo,
// once linked) and Ship (live, with the stage, version and time its last deploy reported). An owner or admin asks people in by email here, and
// they join once they say yes to the invite at the top of their own Studio tab (#6232); with no studio yet, the person can make one.
// A studio's own game (listings.ts) also has its form by the Ship door, for its owners and admins: save, send to review, pull. Its
// players' reports (reports.ts) sit under it, for everyone in the studio. A new game starts from the form under the shelf; New game
// (and the Make door of a game with no repo) makes its code in codeSplitter from the starter game (apps/starter-game, #4053).
import { KINDS, ROLES, type Invite, type Role, type Studio as Shelf } from "../studios.ts";
import { GUESTS_MAX, type Draft, type Guest, type State } from "../listings.ts";
import { CODESPLITTER, GENRES, starterUrl } from "../apps.ts";
import { btn } from "./Glass.tsx";
import { proofOf, SSO_CALLBACK } from "../sso.ts";
import { NOTE_MAX, PLACES, PLAYERS, type Ask, type Asked } from "../host-asks.ts";

type Unlocks = Map<string, Map<string, number>>;
/** The hosting asks (host-asks.ts): `all` for the super admin only, `mine` for the forms, `said` the game just asked about. */
export interface Hosting { all: Ask[] | null; mine: Asked[]; said: string }

export const STUDIO_CSS = `
.home .studio header{display:flex;flex-wrap:wrap;align-items:baseline;gap:.4rem .8rem;margin-bottom:.8rem}
.home .studio header b{font-family:Lexend,system-ui,sans-serif;font-weight:600;font-size:1.4rem;flex:1 1 auto;min-width:min(100%,min-content);overflow-wrap:break-word}
.home .pill{display:inline-flex;align-items:center;gap:.3rem;flex:none;white-space:nowrap;font-size:.74rem;padding:.12rem .55rem;border-radius:999px;border:1px solid var(--rim);color:var(--mut);text-decoration:none}
.home a.pill{color:var(--ink)}.home a.pill:hover{border-color:color-mix(in oklab,var(--acc) 60%,transparent)}
.home .pill.on{color:var(--onacc);background:var(--acc);border-color:transparent}
.home .people{display:flex;flex-wrap:wrap;gap:.4rem;margin:0 0 .8rem}
.home .people>span{display:inline-flex;align-items:baseline;gap:.4rem;max-width:100%;padding:.3rem .65rem;border-radius:12px;border:1px solid var(--rim)}
.home .people>span.asked{border-style:dashed}
.home .people b{font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.home .people span span{font-size:.72rem;color:var(--mut)}
.home .shelf{display:grid;gap:.35rem}.home .shelf .people{flex:1 1 100%;min-width:0;align-items:center;margin:0}.home .shelf .people b{min-width:0}.home .shelf .people>small{color:var(--mut)}
.home .shelf>div{display:flex;flex-wrap:wrap;align-items:center;align-content:flex-start;gap:.4rem .6rem;padding:.5rem 0;border-top:1px solid var(--rim)}
.home .shelf>div>b{flex:1 1 10rem;min-width:0;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.home .doors{display:flex;flex-wrap:wrap;align-items:center;gap:.3rem}
.home .shelf .note{flex:1 1 100%;font-size:.78rem;color:var(--mut)}
.home .shipped{font-size:.72rem;color:var(--mut);font-variant-numeric:tabular-nums;white-space:nowrap}
.home .studio form{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.9rem}.home .studio form input,.home .studio form textarea{flex:1 1 12rem;min-width:0}
.home .studio form textarea{font:inherit;min-height:2.6rem;resize:vertical}
.home .shelf>div:has(details[open]){grid-column:1/-1}.home .shelf details{flex:1 1 100%}.home .shelf details>summary{cursor:pointer;font-size:.78rem;color:var(--mut);width:max-content}
.home .shelf details form{margin-top:.5rem}.home .studio details.add{margin-top:.6rem}
.home .inbox{display:grid;gap:.4rem;margin-top:.4rem}.home .inbox>div{display:grid;gap:.15rem;padding:.4rem .6rem;border-radius:10px;border:1px solid var(--rim);min-width:0}
.home .inbox b{font-weight:500;overflow-wrap:anywhere}.home .inbox p{margin:0;font-size:.82rem;white-space:pre-wrap;overflow-wrap:anywhere}
.home .inbox small{font-size:.72rem;color:var(--mut)}
.home .studio .people form{display:inline-flex;margin:0;align-self:center}
.home .people button{display:inline-grid;place-items:center;width:1.4rem;height:1.4rem;padding:0;border:0;border-radius:999px;background:none;color:var(--mut);cursor:pointer}
.home .people button:hover{color:var(--ink);background:color-mix(in oklab,var(--rim) 60%,transparent)}.home .people button svg{width:.9rem;height:.9rem}
.home .shipit{flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:flex-start;gap:.4rem}
.home .shelf .shipit details{flex:0 1 auto}.home .shelf .shipit details[open]{flex-basis:100%}
.home .shelf .shipit summary{display:flex;flex-wrap:wrap;align-items:center;gap:.4rem;list-style:none;width:auto}.home .shipit summary::-webkit-details-marker{display:none}
.home .shipit .pill{color:var(--ink)}
.home .studio .shipit textarea{padding:.68rem .85rem;border-radius:12px;background:var(--field);border:1px solid var(--rim);color:var(--ink)}
.home .studio .shipit fieldset{display:flex;flex-wrap:wrap;gap:.7rem;margin:0;padding:0;border:0;font-size:.82rem}.home .studio .shipit fieldset input{flex:none}
.home .shipit .said{flex:1 1 100%;margin:0;font-size:.82rem}
.home .shelf .step{flex:1 1 100%;display:flex;flex-wrap:wrap;align-items:center;gap:.4rem .7rem;margin:0;font-size:.82rem}.home .shelf p.step{display:block}.home .shelf .step a.play{color:var(--onacc);text-decoration:none}.home .shelf .step form{display:contents}.home .shelf .step a{color:var(--ink)}
.home .nextstep{flex:1 1 100%;display:flex;align-items:center;justify-content:space-between;gap:.6rem;font-size:.82rem}.home .nextstep[hidden]{display:none}
.home .nextstep a{color:var(--ink)}
.home .nextstep button{display:inline-grid;place-items:center;flex:none;width:1.6rem;height:1.6rem;padding:0;border:0;border-radius:999px;background:none;color:var(--mut);cursor:pointer}
.home .nextstep button svg{width:.9rem;height:.9rem}
`;

// Lucide's user-minus (ISC).
const UserMinus = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 11h-6" /></svg>;

// Lucide's x (ISC).
const Close = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>;

/** Where Qollab is. */
const QOLLAB = "https://github.com/QuinnsCode/RustyBuns/tree/main/apps/qollab#readme";

/** The Ship door's two choices, under a studio's own game: your own cloud, or ask us to host it (host-asks.ts). */
function ShipIt({ game, name, repo, mine, said, cs }: { game: string; name: string; repo: string | null; mine?: Asked; said: boolean; cs: string }) {
  return (
    <div className="shipit" aria-label={`Ship ${name}`}>
      <a className="pill" href={ownCloudUrl(repo, cs)}>Deploy to my own Cloudflare</a>
      <details>
        <summary><span className="pill">Host it for me</span><span>Want us to host your game? Talk with us.</span></summary>
        <form method="post" action="/do/studio-host" aria-label={`Ask us to host ${name}`}>
          <input type="hidden" name="game" value={game} />
          <input value={name} readOnly aria-label="Game" />
          <select name="players" defaultValue={mine?.players ?? PLAYERS[0][0]} aria-label="Roughly how many players">{PLAYERS.map(([id, words]) => <option key={id} value={id}>{words} players</option>)}</select>
          <fieldset aria-label="Where it plays">{PLACES.map((p) => <label key={p}><input type="checkbox" name="places" value={p} defaultChecked={mine ? mine.places.includes(p) : p === "web"} /> {p}</label>)}</fieldset>
          <textarea name="note" maxLength={NOTE_MAX} placeholder="anything we should know" aria-label="A note" defaultValue={mine?.note} />
          <button className={btn(true)} type="submit">{mine ? "Send again" : "Send"}</button>
        </form>
      </details>
      {said && <p className="said" role="status">Thanks, we'll be in touch.</p>}
    </div>
  );
}

/** Everyone who asked us to host a game, for the super admin. */
function HostingAsks({ asks }: { asks: Ask[] }) {
  return (
    <section className="card studio" aria-label="Hosting asks">
      <header><b>Hosting asks</b><span className="pill">{asks.length}</span></header>
      {asks.length === 0 ? <span className="mut">Nobody has asked yet.</span> : (
        <div className="inbox">
          {asks.map((a) => (
            <div key={`${a.email} ${a.game}`}>
              <span><b>{a.title}</b> <span className="mut">· {a.studio}</span></span>
              <span>{a.name} · <a href={`mailto:${a.email}`}>{a.email}</a></span>
              {a.note && <p>{a.note}</p>}
              <small>{[PLAYERS.find(([id]) => id === a.players)?.[1] ?? a.players, ...a.places, shippedAt(a.at)].join(" · ")}</small>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/**
 * A new game from the starter: codeSplitter makes it, signed in with this eqosys account (`signin`). In a studio, eqosys first keeps it
 * there as a draft (/do/new-game), so the game's first deploy only has to fill in its address; with no studio yet, a solo one is made for it.
 */
function NewGame({ studio }: { studio?: string }) {
  return (
    <form method="post" action="/do/new-game" aria-label="A new game from the starter" title="Opens codeSplitter: a game of yours with the engine, an eqosys sign-in, a Qollab party and a state() harness">
      {studio && <input type="hidden" name="studio" value={studio} />}
      {/* A name is all a maker gives: its id (the web address and repo name) is made from it on the way (idFromName). */}
      <input name="title" placeholder="its name, like Rocket Golf" aria-label="The game's name" minLength={3} maxLength={40} required />
      <button className={btn(true)} type="submit">Make it in codeSplitter</button>
    </form>
  );
}

/** When a deploy went out, in UTC: "2026-11-06 14:02". */
const shippedAt = (t: number) => new Date(t).toISOString().slice(0, 16).replace("T", " ");

const ROLE_WORD: Record<Role, string> = { owner: "owner", admin: "admin", maker: "maker" };

/** Where a studio's own game stands in its review (listings.ts). */
const STATE_TIP: Record<State, string> = {
  draft: "Only your studio can sign in to it: send it to review when it's ready",
  "in review": "Waiting for a review: only your studio can sign in to it yet",
  listed: "On everyone's shelf",
  refused: "Sent back: fix it and send it again",
  pulled: "Out of the Library: players' saves go in 30 days",
};

const runs = (s: Shelf) => s.role === "owner" || s.role === "admin";

/** How to deploy to your own Cloudflare, for a game whose repo eqosys doesn't know. */
const DEPLOY_GUIDE = "https://github.com/QuinnsCode/RustyBuns/blob/main/GETTING_STARTED.md#3-cloudflare";
/** "Deploy to my own Cloudflare": the game's own repo's infra page in codeSplitter (its deployed stages, Workers and storage on the map), signed in with eqosys; the guide while its repo isn't known. */
const ownCloudUrl = (repo: string | null, cs: string) => repo ? `${cs}/map.html?${new URLSearchParams({ repo, signin: "eqosys" })}` : DEPLOY_GUIDE;
/** A repo's page in codeSplitter, signed in with eqosys. */
const repoUrl = (repo: string, cs: string) => `${cs}/?signin=eqosys#/r/${repo}`;

/** One app's four doors. */
function Doors({ a, unlocks, cs }: { a: Shelf["apps"][number]; unlocks: Unlocks; cs: string }) {
  const kept = unlocks.get(a.id)?.size ?? 0;
  return (
    <span className="doors">
      {a.play ? <a className="pill" href={a.play} title={`Play ${a.name}`}>Play</a> : <span className="pill" title="No site yet">Play</span>}
      <a className="pill" href={`/app/${a.id}`} title="Your unlocks and saves in it">Keep{kept ? ` ${kept}` : ""}</a>
      {a.make ? <a className="pill" href={repoUrl(a.make, cs)} title={`Its code: ${a.make}`}>Make</a> : a.state ? <a className="pill" href={starterUrl(a.id, a.name, cs)} title="Nothing made yet: start it in codeSplitter from the starter game">Make</a> : <span className="pill" title="No codeSplitter repo linked yet">Make</span>}
      <span className={a.ship === "live" ? "pill on" : "pill"} title={a.shipped ? `${a.shipped.stage} ${a.shipped.version}, ${shippedAt(a.shipped.at)}` : a.ship === "live" ? "Live (no deploy reported yet)" : "Not deployed yet"}>{a.ship === "live" ? "Live" : a.shipped ? "Deployed" : "Not shipped"}</span>
      {a.shipped && <span className="shipped">{a.shipped.stage} {a.shipped.version} · {shippedAt(a.shipped.at)}</span>}
    </span>
  );
}

/** A studio's own game's next step, in words on its row (#7114): deploy it, send it to review, wait, or where players find it. Only
 * those who run the studio get the button; it posts the same send as Change it's Send to review. */
function NextStep({ studio, a, runs }: { studio: string; a: Shelf["apps"][number]; runs: boolean }) {
  const send = (words: string) => runs && a.draft ? (
    <form method="post" action="/do/listing-send" aria-label={`Send ${a.name} to review`}><input type="hidden" name="studio" value={studio} /><input type="hidden" name="id" value={a.id} />
      <button className={btn(true)} type="submit">{words}</button></form>) : <span className="mut">An owner or admin of the studio sends it.</span>;
  // Sending needs a site (listings.ts send): a reported deploy gives it one, or the maker typed it in under Change it.
  const site = a.draft ? a.draft.origins.length > 0 : !!a.shipped;
  // Playable from its repo before any deploy, by the studio and the friends it invites (play.tsx).
  const playIt = a.trying && <p><a className="play" href={a.trying}>Play it now</a> <span className="mut">Make a party in it to bring friends.</span></p>;
  if (a.state === "draft") return site
    ? <div className="step">{playIt}{a.shipped ? "Deployed. " : ""}Next: send it to review, so everyone can find it in the Library. {send("Send it to review")}</div>
    : <div className="step">{playIt}Next: deploy it, then send it to review.</div>;
  if (a.state === "refused") return <div className="step">Next: fix what the review said, save it, then send it again. {send("Send it again")}</div>;
  if (a.state === "in review") return <p className="step" role="status">Waiting for review. Only your studio can sign in to it until it's listed.</p>;
  if (a.state === "listed") return <p className="step">Listed: players find it in the Library and on <a href={`/app/${a.id}`}>its page</a>.</p>;
  return null;
}

/** A studio's game's fields: blank for a new one, its saved ones to change it. Send and Pull post the same form; only its id counts there. */
function GameForm({ studio, draft, state }: { studio: string; draft?: Draft; state?: State }) {
  const lines = (l?: string[]) => (l ?? []).join("\n");
  return (
    <form method="post" action="/do/listing-save" aria-label={draft ? `Change ${draft.name}` : "Add a game"}>
      <input type="hidden" name="studio" value={studio} />
      <input name="id" placeholder="its id, like rocket-golf" pattern="[a-z0-9]+(-[a-z0-9]+)*" minLength={3} maxLength={40} required defaultValue={draft?.id} readOnly={!!draft} title="Lowercase letters, numbers and dashes. Kept once taken." />
      <input name="name" placeholder="its name" maxLength={40} required defaultValue={draft?.name} />
      <select name="genre" defaultValue={draft?.genre ?? GENRES[0]} aria-label="Genre">{GENRES.map((g) => <option key={g} value={g}>{g}</option>)}</select>
      <textarea name="origins" placeholder="its sites, one a line: https://rocket-golf.example" required defaultValue={lines(draft?.origins)} title="Where its pages call eqosys from. Changing these sends it back to review." />
      <textarea name="returns" placeholder="sign-in returns, one a line (each site's / if empty)" defaultValue={lines(draft?.returns)} title="The exact URLs a sign-in comes back to. Changing these sends it back to review." />
      <input name="erase" type="url" placeholder="erase URL, if it keeps data per account" defaultValue={draft?.erase} />
      <input name="blurb" placeholder="its card's line" maxLength={120} defaultValue={draft?.blurb} />
      <button className={btn(true)} type="submit">Save</button>
      {(state === "draft" || state === "refused") && <button className={btn()} type="submit" formAction="/do/listing-send" formNoValidate title="Send what was last saved to review">Send to review</button>}
      {draft && state !== "pulled" && <button className={btn()} type="submit" formAction="/do/listing-pull" formNoValidate title="Out of the Library: players' saves go in 30 days">Pull</button>}
    </form>
  );
}

/** The friends a party link let into a game that isn't listed yet, each with Remove, for those who run the studio. */
function Guests({ a, guests }: { a: Shelf["apps"][number]; guests: Guest[] }) {
  return (
    <div className="people" aria-label={`Friends let in to ${a.name}`}>
      <small>Friends let in: {guests.length} of {GUESTS_MAX}</small>
      {guests.map((g) => <span key={g.id} title={`Let in ${shippedAt(g.at)}`}><b>{g.name || "someone"}</b>
        <form method="post" action="/do/listing-uninvite"><input type="hidden" name="id" value={a.id} /><input type="hidden" name="guest" value={g.id} />
          <button type="submit" title={`Remove ${g.name || "someone"}`} aria-label={`Remove ${g.name || "someone"} from ${a.name}`}><UserMinus /></button></form></span>)}
    </div>
  );
}

/** A studio's game's newest reports from its players, by the same opaque id GitHub issues use. */
function Inbox({ reports }: { reports: NonNullable<Shelf["apps"][number]["reports"]> }) {
  return (
    <details>
      <summary>Reports {reports.length}</summary>
      <div className="inbox">
        {reports.map((r) => (
          <div key={`${r.from} ${r.at}`}>
            <span><span className="pill">{r.kind}</span> <b>{r.title}</b></span>
            <p>{r.text}</p>
            {r.detail && <p className="mut">{r.detail}</p>}
            <small>{r.from} · {shippedAt(r.at)}{r.page ? ` · ${r.page}` : ""}{r.build ? ` · ${r.build}` : ""}</small>
          </div>
        ))}
      </div>
    </details>
  );
}

/** Company sign-in (sso.ts), for the studio's owner: the provider's issuer, the client it made for us, and the company's mail
 * domain. Anyone signing in with an email there lands in the studio as `role`. The secret is sealed; a blank one keeps it. */
function CompanySignIn({ s, origin }: { s: Shelf; origin: string }) {
  const c = s.sso;
  return (
    <details className="add"><summary className="pill">{c ? `Company sign-in: ${c.domain}` : "Company sign-in"}</summary>
      <p className="mut">Register <code>{origin}{SSO_CALLBACK}</code> as the redirect URI with your company's provider (Google Workspace, Entra, Okta).</p>
      <form method="post" action="/do/studio-sso" aria-label={`${s.name}'s company sign-in`}>
        <input type="hidden" name="studio" value={s.id} />
        <input name="issuer" type="url" placeholder="issuer, like https://acme.okta.com" required defaultValue={c?.issuer} />
        <input name="clientId" placeholder="client id" required defaultValue={c?.clientId} />
        <input name="secret" type="password" autoComplete="off" placeholder={c?.secret ? "client secret (kept; type to change)" : "client secret"} />
        <input name="domain" placeholder="mail domain, like acme.com" required defaultValue={c?.domain} />
        <select name="role" defaultValue={c?.role ?? "maker"} aria-label="Their role">{ROLES.filter((r) => r !== "owner").map((r) => <option key={r} value={r}>{ROLE_WORD[r]}</option>)}</select>
        <button className={btn(true)} type="submit">{c ? "Save" : "Connect"}</button>
        {c && <button className={btn()} type="submit" name="off" value="1" formNoValidate>Take it off</button>}
      </form>
      {/* Domain proof (sso.ts proveDomain): company sign-in starts once the domain is proved, and no other studio can claim it. */}
      {c && (c.proved ? (
        <form method="post" action="/do/studio-sso" aria-label={`Who must use ${s.name}'s company sign-in`}>
          <p className="mut">{c.domain} is proved: coworkers who already have an account here are linked at their first company sign-in.</p>
          <p className="mut">{c.only ? `Company sign-in is the only way in for ${c.domain} emails.` : `${c.domain} emails may also sign in with a password or GitHub, Google or Apple.`}</p>
          <input type="hidden" name="studio" value={s.id} />
          <button className={btn()} type="submit" name="only" value={c.only ? "0" : "1"}>{c.only ? "Allow other sign-ins" : "Company sign-in only"}</button>
        </form>
      ) : (
        <form method="post" action="/do/studio-sso" aria-label={`Prove ${s.name} owns ${c.domain}`}>
          <p className="mut">Prove {c.domain} is yours: add this TXT record to it, then check. Company sign-in starts once it's proved.</p>
          <code>{proofOf(s.id)}</code>
          <input type="hidden" name="studio" value={s.id} />
          <button className={btn()} type="submit" name="prove" value="1">Check the record</button>
        </form>))}
    </details>
  );
}

const makes = (s: Shelf) => runs(s) && s.kind !== "business";

export function Studios({ studios, invites = [], unlocks, origin = "", hosting, making, cs = CODESPLITTER }: { studios: Shelf[]; invites?: Invite[]; unlocks: Unlocks; origin?: string; hosting?: Hosting; making?: boolean; /** The codeSplitter Make and Ship open (codeSplitterAt). */ cs?: string }) {
  // Home's "Want to make an app?" lands here with New game open: the first studio's, or one of its own with no studio to hold it.
  const opened = making ? studios.find(makes)?.id : undefined;
  return (
    <>
      <h2>Studios</h2>
      {making && !opened && <section className="card studio" aria-label="New game"><header><b>New game</b></header><NewGame /></section>}
      {invites.map((i) => (
        <section key={i.studio} className="card studio" aria-label={`Invite to ${i.name}`}>
          <header><b>{i.name}</b><span className="pill">{i.kind}</span><span className="pill on">asks you: {ROLE_WORD[i.role]}</span></header>
          <p className="mut">{i.by || "Its owner"} asked you to join. Nobody there sees you until you say yes.</p>
          <form method="post" action="/do/studio-join" aria-label={`Answer ${i.name}'s invite`}>
            <input type="hidden" name="studio" value={i.studio} />
            <button className={btn(true)} type="submit" name="answer" value="yes">Join</button>
            <button className={btn()} type="submit" name="answer" value="no">No thanks</button>
          </form>
        </section>
      ))}
      {studios.length === 0 && invites.length === 0 && <p className="card mut">You aren't in a studio yet. A studio is the account that makes apps: just you, a team or a business.</p>}
      {studios.map((s) => (
        <section key={s.id} className="card studio" aria-label={s.name}>
          <header><b>{s.name}</b><span className="pill">{s.kind}</span><span className="pill on">you: {ROLE_WORD[s.role]}</span></header>
          <div className="people" aria-label="Members">
            {s.people.map((p) => <span key={p.email} title={p.email}><b>{p.name || p.email}</b><span>{ROLE_WORD[p.role]}</span>
              {runs(s) && (p.role !== "owner" || s.role === "owner") && (
                <form method="post" action="/do/studio-remove"><input type="hidden" name="studio" value={s.id} /><input type="hidden" name="email" value={p.email} />
                  <button type="submit" title={`Take ${p.name || p.email} out`} aria-label={`Take ${p.name || p.email} out of ${s.name}`}><UserMinus /></button></form>
              )}</span>)}
            {(s.pending ?? []).map((p) => <span key={p.email} className="asked" title={`${p.email}: invited, not in yet`}><b>{p.email}</b><span>invited {ROLE_WORD[p.role]}</span>
              <form method="post" action="/do/studio-remove"><input type="hidden" name="studio" value={s.id} /><input type="hidden" name="email" value={p.email} />
                <button type="submit" title={`Take back the invite to ${p.email}`} aria-label={`Take back the invite to ${p.email}`}><UserMinus /></button></form></span>)}
          </div>
          <div className="shelf" aria-label="Shelf">
            {s.apps.length === 0 ? <span className="mut">No apps on the shelf yet.</span> : s.apps.map((a) => (
              <div key={a.id}><b>{a.name}</b>{a.state && <span className={a.state === "listed" ? "pill on" : "pill"} title={a.note ?? STATE_TIP[a.state]}>{a.state}</span>}<Doors a={a} unlocks={unlocks} cs={cs} />
                {a.note && a.state === "refused" && <span className="note">{a.note}</span>}
                <NextStep studio={s.id} a={a} runs={runs(s)} />
                {a.guests && a.guests.length > 0 && a.state !== "pulled" && <Guests a={a} guests={a.guests} />}
                {a.draft && runs(s) && a.state !== "pulled" && <details><summary>Change it</summary><GameForm studio={s.id} draft={a.draft} state={a.state} /></details>}
                {a.reports && a.reports.length > 0 && <Inbox reports={a.reports} />}
                {a.state && a.state !== "pulled" && <>
                  <ShipIt game={a.id} name={a.name} repo={a.make} mine={hosting?.mine.find((m) => m.game === a.id)} said={hosting?.said === a.id} cs={cs} />
                  <p className="nextstep" data-closable={`qollab:${a.id}`}><a href={QOLLAB}>Add friends and parties in one call: Qollab</a>
                    <button type="button" title="Close" aria-label="Close"><Close /></button></p>
                </>}</div>
            ))}
          </div>
          {runs(s) && <details className="add"><summary className="pill">Add a game</summary><GameForm studio={s.id} /></details>}
          {makes(s) && <details className="add" open={s.id === opened}><summary className="pill">New game</summary><NewGame studio={s.id} /></details>}
          {s.space ? <p><a className="pill" href="/spaces">The studio's space</a></p> : runs(s) && (
            <form method="post" action="/do/studio-space" aria-label={`Make ${s.name}'s space`}>
              <input type="hidden" name="studio" value={s.id} />
              <input name="name" defaultValue={s.name} maxLength={60} required aria-label="The space's name" />
              <button className={btn()} type="submit">Make its space</button>
            </form>
          )}
          {s.role === "owner" && <CompanySignIn s={s} origin={origin} />}
          {runs(s) && (
            <form method="post" action="/do/studio-add" aria-label={`Invite someone to ${s.name}`}>
              <input type="hidden" name="studio" value={s.id} />
              <input name="email" type="email" placeholder="their email" required />
              <select name="role" defaultValue="maker">{ROLES.filter((r) => r !== "owner" || s.role === "owner").map((r) => <option key={r} value={r}>{ROLE_WORD[r]}</option>)}</select>
              <button className={btn(true)} type="submit">Invite</button>
            </form>
          )}
        </section>
      ))}
      {hosting?.all && <HostingAsks asks={hosting.all} />}
      <form className="card row" method="post" action="/do/studio-make" aria-label="Make a studio">
        <input name="name" placeholder="a new studio's name" maxLength={60} required />
        <select name="kind" defaultValue="solo">{KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</select>
        <button className={btn()} type="submit">Make a studio</button>
      </form>
    </>
  );
}
