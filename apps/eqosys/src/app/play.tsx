// /play/<id>: a studio's game before it is deployed, running from its codeSplitter repo in a frame (apps/codesplitter/src/play.ts).
// The frame is sandboxed with no origin, so the game holds no token: play.client.ts, on this page, does its party and its saves.
import type { Listing } from "../listings.ts";
import { Glass } from "./Glass.tsx";

const CSS = `
.playing{position:fixed;inset:0;display:flex;flex-direction:column;background:#0b0f1a;color:#eef2ff;font-family:Lexend,system-ui,sans-serif}
.playing header{display:flex;align-items:center;gap:12px;min-height:52px;padding:4px max(12px,env(safe-area-inset-left));font-size:14px}
.playing header b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.playing header a,.playing header button{display:inline-flex;align-items:center;min-height:44px;padding:0 12px;border:0;border-radius:10px;background:none;color:inherit;font:inherit;text-decoration:none;cursor:pointer}
.playing header button{background:#eef2ff;color:#0b0f1a;font-weight:600}
.playing header [hidden]{display:none}
.playing header .gap{flex:1}
.playing iframe{flex:1;width:100%;border:0;background:#0b0f1a}
`;

export function PlayPage({ app, from, search, team }: { app: Listing; /** codeSplitter's address. */ from: string; search: URLSearchParams; /** One of its studio, who may change it. */ team: boolean }) {
  const kept = new URLSearchParams([...search].filter(([k]) => k === "party" || k === "invite"));
  const src = `${from}/api/repos/${app.play}/play/${kept.size ? `?${kept}` : ""}`;
  return (
    <main className="playing">
      <style>{CSS}</style>
      <title>{app.name}</title>
      <header>
        <a href={team ? "/?tab=studio" : "/"}>&larr; {team ? "Studio" : "Home"}</a>
        <b>{app.name}</b>
        <span className="gap" />
        {team && <a href={`${from}/#/r/${app.play}`}>Change it</a>}
        <button id="play-invite" type="button" hidden>Copy invite link</button>
      </header>
      <iframe id="play" data-app={app.id} src={src} title={app.name} sandbox="allow-scripts allow-pointer-lock" allow="autoplay; fullscreen; gamepad" />
    </main>
  );
}

/** Not for this person, or not there: the same words, so an id says nothing. */
export const NoPlay = ({ t0 }: { t0: number }) => (
  <Glass t0={t0} css="">
    <main className="glass" style={{ maxWidth: 460, margin: "18vh auto", padding: 28 }}>
      <h1>You need a fresh link</h1>
      <p>This game isn't out yet, so it opens from a friend's invite. Ask them to make a party in it and send you the link.</p>
      <p><a href="/">Home</a></p>
    </main>
  </Glass>
);
