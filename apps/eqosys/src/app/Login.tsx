// The sign-in page: one glass panel over the sky (Glass.tsx). No script: the sign-in / new-here switch is two radios
// and :has().
import type { Me } from "../auth.ts";
import type { Ask } from "../handle.ts";
import { Brand, Glass, btn, greeting } from "./Glass.tsx";
import { cardFor, messageOf } from "./pages.tsx";
import { Art } from "./Art.tsx";
import { contactHref } from "@rustybuns/util/report";
import { ourApp, playOf, type QApp } from "../apps.ts";
import { cardOf } from "../cards.ts";
import COPY from "../../content/first-screen.json";

const H = COPY.home, L = COPY.login;
/** A line with its {app}, {friend} or {provider} filled in, in bold. */
const fill = (line: string, vars: Record<string, string | undefined>) =>
  line.split(/\{(\w+)\}/).map((part, i) => (i % 2 ? <b key={i}>{vars[part] ?? ""}</b> : part));
/** The same as plain text, for a button. */
const plain = (line: string, vars: Record<string, string | undefined>) => line.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? "");

/** The games a stranger's first visit shows: ones that play in a browser with no account, in plain words. */
export const WELCOME = ["park-hide-seek", "skate-tech-park", "alien-disc-golf", "two-fronts"]
  .flatMap((id) => { const a = ourApp(id); return a && playOf(a) ? [a] : []; });

const CSS = `
body:has(.sky) main{display:grid;align-content:center}
.pane{width:min(100%,25rem);margin-inline:auto}
@media(min-width:40rem){.pane{width:clamp(28rem,34vw,32rem);padding:2.4rem 2.6rem 1.8rem}}
.pane .sw input{position:absolute;opacity:0;pointer-events:none}
.pane:has(#t-in:checked) .f-new,.pane:has(#t-new:checked) .f-in{display:none}
.pane form{display:grid;gap:.8rem}
.pane .in{display:block}
.pane .in span{display:block;font-size:.74rem;font-weight:500;letter-spacing:.06em;text-transform:uppercase;color:var(--mut);margin:0 0 .35rem .1rem}
.pane .in input{display:block;width:100%}
.pane button{width:100%;margin-top:.3rem}
.pane .social button{margin:0}
.pane .flip{text-align:center;font-size:.88rem;color:var(--mut);margin:1.2rem 0 0}
.pane .flip label{color:var(--ink);cursor:pointer;text-decoration:underline;text-decoration-color:color-mix(in oklab,var(--ink) 35%,transparent);text-underline-offset:3px}
.pane .flip label:hover{text-decoration-color:var(--ink)}
.pane:has(#t-in:checked) .flip .to-in,.pane:has(#t-new:checked) .flip .to-new{display:none}
.pane .or{display:flex;align-items:center;gap:.75rem;color:var(--mut);font-size:.76rem;letter-spacing:.06em;text-transform:uppercase;margin:1.2rem 0 .8rem}
.pane .or::before,.pane .or::after{content:"";flex:1;height:1px;background:var(--rim)}
.pane .social{display:grid;gap:.5rem}
.pane .social form{display:block}
.pane .social button{display:flex;align-items:center;justify-content:center;gap:.55rem}
.pane .social button.apple{background:var(--ink);border-color:var(--ink);color:rgb(from var(--ink) calc(255 - r) calc(255 - g) calc(255 - b))}
.pane .social svg{width:1.05em;height:1.05em;fill:currentColor}
.pane .came{display:grid;grid-template-columns:5.5rem minmax(0,1fr);align-items:center;gap:.4rem .8rem;margin:0 0 1.1rem;padding:.45rem;border-radius:14px;border:1px solid var(--rim);background:var(--field);color:var(--ink);text-decoration:none}
.pane .came>span:first-child{display:block;border-radius:9px;overflow:hidden;aspect-ratio:16/9}.pane .came img,.pane .came svg{display:block;width:100%;height:100%;object-fit:cover}
.pane .came b{display:block;font-weight:500;overflow-wrap:anywhere}.pane .came small{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:.78rem;line-height:1.35;color:var(--mut)}
.pane .me{margin-bottom:1.3rem}
.pane .work{margin-top:1rem;text-align:center;font-size:.88rem;color:var(--mut)}
.pane .work summary{cursor:pointer;width:max-content;margin-inline:auto}
.pane .work form{margin-top:.8rem;text-align:left}
.pane .again{text-align:center;margin-top:1rem}
.pane .again button{width:auto;font:inherit;cursor:pointer;background:none;border:0;color:var(--mut);font-weight:400;font-size:.86rem;padding:.2rem .4rem;text-decoration:underline;text-underline-offset:3px}
.pane .again button:hover{filter:none;color:var(--ink)}
.hello{display:grid;gap:1.1rem;width:min(100%,25rem);margin-inline:auto;padding-top:3.2rem}
.hello .pane{width:100%}
.hello #join .brand{display:none}
.what h1{font-size:2rem}
.what .lead{margin-bottom:1.1rem}
.what h2{font-size:.74rem;font-weight:500;letter-spacing:.06em;text-transform:uppercase;color:var(--mut);margin:0 0 .6rem .1rem}
.what .games{display:grid;grid-template-columns:1fr 1fr;gap:.6rem}
.what .games a{display:block;border-radius:14px;overflow:hidden;border:1px solid var(--rim);background:var(--field);color:var(--ink);text-decoration:none;transition:border-color .2s,transform .2s}
.what .games a:hover{border-color:color-mix(in oklab,var(--acc) 60%,var(--rim));transform:translateY(-2px)}
.what .games img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover}
.what .games b{display:block;padding:.5rem .65rem .15rem;font-weight:500;font-size:.92rem}
.what .games span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;margin:0 .65rem .6rem;font-size:.78rem;line-height:1.35;color:var(--mut)}
.what .go{display:flex;align-items:center;justify-content:center;text-decoration:none;margin-top:1.1rem}
@media(min-width:60rem){.hello{width:min(100%,64rem);grid-template-columns:minmax(0,1fr) clamp(28rem,34vw,32rem);align-items:center;gap:1.6rem;padding-top:0}.what .go{display:none}.what .games img{aspect-ratio:2/1}.what .games span{-webkit-line-clamp:1}}
@media(prefers-reduced-motion:reduce){.what .games a{transition:none}}
`;

/** A stranger's first visit: what eqosys is, games to play right now with no account, and the form one tap away (beside it on a wide screen). */
const Welcome = () => (
  <section className="pane what" aria-label="What eqosys is">
    <Brand />
    <h1>{H.heading}</h1>
    <p className="lead">{H.lead}</p>
    <h2>{H.playNow}</h2>
    <div className="games">{WELCOME.map((a) => { const c = cardOf(a.id, a.name); return (
      <a key={a.id} href={playOf(a)!}><img src={`/cards/${a.id}.jpg`} alt="" width={640} height={360} decoding="async" draggable={false} /><b>{c.name}</b><span>{c.blurb}</span></a>
    ); })}</div>
    <a className={`${btn(true)} go`} href="#join">{H.makeAccount}</a>
  </section>
);

/** The ask passed along by every form on the page. */
const Carry = ({ ask }: { ask: Ask | null }) => ask && (
  <>
    <input type="hidden" name="app" value={ask.app.id} />
    <input type="hidden" name="return" value={ask.back.href} />
    <input type="hidden" name="challenge" value={ask.challenge} />
    {ask.state && <input type="hidden" name="state" value={ask.state} />}
    {ask.nonce && <input type="hidden" name="nonce" value={ask.nonce} />}
  </>
);

const Field = ({ label, ...input }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <label className="in"><span>{label}</span><input {...input} /></label>
);

// Simple Icons' marks (CC0), inline so the page fetches nothing for them.
const MARKS: Record<string, { name: string; d: string }> = {
  github: { name: "GitHub", d: "M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2 0 1.9 1.2 1.9 1.2 1 1.8 2.8 1.3 3.5 1 0-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6 0-3.2 0 0 1-.3 3.4 1.2a11.5 11.5 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.6.2 2.8 0 3.2.9.8 1.3 1.9 1.3 3.1 0 4.6-2.8 5.6-5.5 5.9.5.4.9 1 .9 2.2v3.3c0 .3.1.7.8.6A12 12 0 0 0 12 .3" },
  google: { name: "Google", d: "M12.5 10.2v3.9h5.5c-.2 1.4-1.6 4-5.5 4-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.9 1.5l2.6-2.5C17.3 3.3 15.1 2.3 12.5 2.3 7.1 2.3 2.7 6.7 2.7 12s4.4 9.7 9.8 9.7c5.6 0 9.4-4 9.4-9.5 0-.6-.1-1.1-.2-1.6h-9.2z" },
  apple: { name: "Apple", d: "M17.1 12.7c0-2.5 2-3.6 2.1-3.7-1.2-1.7-3-1.9-3.6-2-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.1 2.5-1.8 3.1-.5 7.6 1.3 10.1.8 1.2 1.8 2.6 3.1 2.5 1.3 0 1.7-.8 3.3-.8 1.5 0 2 .8 3.3.8 1.4 0 2.2-1.2 3.1-2.5 1-1.4 1.3-2.8 1.4-2.8 0 0-2.7-1-2.8-4.1M14.6 5.3c.7-.8 1.1-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4" },
};

/** One button per provider. Apple's is solid in the page's ink (black by day, white at night, as its guidelines ask), the rest are glass. */
const Social = ({ ask, social }: { ask: Ask | null; social: string[] }) => (
  <div className="social">
    {social.map((p) => (
      <form key={p} method="post" action="/do/social"><Carry ask={ask} /><input type="hidden" name="provider" value={p} />
        <button className={p === "apple" ? `${btn(true)} apple` : btn()} type="submit"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={MARKS[p]?.d} /></svg>{plain(L.continueWith, { provider: MARKS[p]?.name ?? p })}</button></form>
    ))}
  </div>
);

/** `appleTop`: on an iPhone, iPad or Mac the buttons (Apple's first) sit above the email form, since Face ID is one tap. */
export function Login({ ask, me, social, appleTop, error, t0, friend, game, opens = "in" }: { ask: Ask | null; me: Me | null; social: string[]; appleTop?: boolean; error?: string; t0: number; /** Whose friend link brought them here. */ friend?: string;
  /** The public game they came from (back.ts cameFor): named in the words, and its card above the form. */ game?: QApp; /** The form it opens on (handle.ts opensOn). */ opens?: "in" | "new" }) {
  // A friend's link keeps its own words ("Ada invited you"); the game it names still shows as its card.
  const app = ask?.app.name ?? (friend ? undefined : game && cardFor(game).name);
  const top = !!appleTop && social[0] === "apple";
  const hello = greeting(t0);
  // Nobody sent them and this browser has never signed up here: say what this is first. A game's /login?app=... stays a straight sign-in.
  const welcome = !me && !ask && !friend && !game && !error && opens === "new";
  const card = !me && !ask && game ? cardFor(game) : null;
  const form = (
      <div id="join">
        <section className="pane">
          <Brand />
          {me ? (
            <>
              <h1>{hello}</h1>
              <p className="lead">{app ? fill(L.signedInFor, { app }) : L.signedIn}</p>
              {messageOf(error) && <p className="bad" role="alert">{messageOf(error)}</p>}
              <div className="me"><i>{(me.name || me.email).slice(0, 1)}</i><div><b>{me.name || me.email}</b><span>{me.email}</span></div></div>
              <form method="post" action="/do/continue"><Carry ask={ask} /><button className={btn(true)} type="submit">{app ? plain(L.continueTo, { app }) : L.myApps}</button></form>
              <form className="again" method="post" action="/do/logout"><Carry ask={ask} /><button type="submit">{L.notYou}</button></form>
            </>
          ) : (
            <>
              <div className="sw"><input type="radio" name="tab" id="t-in" defaultChecked={opens === "in"} /><input type="radio" name="tab" id="t-new" defaultChecked={opens === "new"} /></div>
              {card && game && <a className="came" href={`/app/${game.id}`} aria-label={plain(L.cameFor, { app: card.name })}><span>{game.shot ? <img src={`/cards/${game.id}.jpg`} alt="" width={640} height={360} decoding="async" draggable={false} /> : <Art id={game.id} />}</span><span><b>{card.name}</b>{card.blurb && <small>{card.blurb}</small>}</span></a>}
              <div className="f-in">
                <h1>{hello}</h1>
                <p className="lead">{app ? fill(L.signInFor, { app }) : friend ? fill(L.signInFriend, { friend }) : L.oneAccount}</p>
              </div>
              <div className="f-new">
                <h1>{card ? plain(L.makeToPlay, { app: card.name }) : L.makeHeading}</h1>
                <p className="lead">{app ? fill(L.makeFor, { app }) : friend ? fill(L.makeFriend, { friend }) : L.oneAccount}</p>
              </div>
              {messageOf(error) && <p className="bad" role="alert">{messageOf(error)}</p>}
              {top && <><Social ask={ask} social={social} /><div className="or">{L.orEmail}</div></>}
              <form className="f-in" method="post" action="/do/signin">
                <Carry ask={ask} />
                <Field label={L.email} name="email" type="email" autoComplete="username" placeholder={L.emailPlaceholder} required />
                <Field label={L.password} name="password" type="password" autoComplete="current-password" placeholder="••••••••••" required />
                <button className={btn(true)} type="submit">{L.signIn}</button>
              </form>
              <form className="f-new" method="post" action="/do/signup">
                <Carry ask={ask} />
                <Field label={L.name} name="name" autoComplete="nickname" placeholder={L.namePlaceholder} />
                <Field label={L.email} name="email" type="email" autoComplete="username" placeholder={L.emailPlaceholder} required />
                <Field label={L.newPassword} name="password" type="password" autoComplete="new-password" placeholder="••••••••••" minLength={10} required />
                <button className={btn(true)} type="submit">{L.makeMine}</button>
              </form>
              {!top && social.length > 0 && <><div className="or">{L.or}</div><Social ask={ask} social={social} /></>}
              <details className="work"><summary>{L.company}</summary>
                <form method="post" action="/do/sso">
                  <Carry ask={ask} />
                  <Field label={L.workEmail} name="email" type="email" autoComplete="username" placeholder={L.workPlaceholder} required />
                  <button className={btn()} type="submit">{L.continueCompany}</button>
                </form></details>
              <p className="flip">
                <span className="to-new">{L.newHere} <label htmlFor="t-new">{L.makeAnAccount}</label></span>
                <span className="to-in">{L.haveOne} <label htmlFor="t-in">{L.signInLink}</label></span>
              </p>
            </>
          )}
        </section>
        <p className="foot">{app ? plain(L.backTo, { app }) : L.foot} <a href="/privacy">{L.privacy}</a> · <a href={contactHref("Trouble signing in to eqosys")}>{L.help}</a></p>
      </div>
  );
  return <Glass t0={t0} css={CSS}>{welcome ? <div className="hello"><Welcome />{form}</div> : form}</Glass>;
}
