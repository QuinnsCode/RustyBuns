// The page around a game that plays from its repo (/play/<id>, play.tsx). The game's frame has no origin and no token, so it asks in
// @rustybuns/util/play's messages, read through that guard, and this page asks eqosys with a token for that one game: who is playing,
// a party (the same client a deployed game has), and the player's saves. What the game can ask for is that list and nothing more.
import { party as partyClient, type PartyMsg } from "@rustybuns/util/eqosys";
import { check, obj, num, str } from "@rustybuns/util/guard";
import { PlayAsk, type PlayTell } from "@rustybuns/util/play";

const Token = obj({ token: str(8192), id: str(200), name: str(200), life: num(1, 1e6) });

export function mountPlay(frame: HTMLIFrameElement, invite: HTMLButtonElement | null) {
  const app = frame.dataset.app ?? "";
  let held: { token: string; id: string; name: string; until: number } | null = null;
  /** The token for this game, a fresh one when it is near its end; null when they are signed out. */
  async function token() {
    if (held && held.until > Date.now() + 60_000) return held;
    const t = await fetch(`/api/play-token?app=${encodeURIComponent(app)}`).then(async (r) => r.ok ? check(Token, await r.json()) : null, () => null);
    return held = t && { ...t, until: Date.now() + t.life * 1000 };
  }
  // The frame has no origin to name, so "*" it is: frame-src keeps anything but codeSplitter out of it, and no message holds a token.
  const tell = (m: PlayTell) => frame.contentWindow?.postMessage(m, "*");
  const pass = (msg: PartyMsg) => tell({ t: "party", msg });

  let code = "", key = "", party: ReturnType<typeof partyClient> | null = null;
  const link = () => { const u = new URL(`/play/${app}`, location.origin); u.searchParams.set("party", code); if (key) u.searchParams.set("invite", key); return u.toString(); };
  const drawInvite = () => { if (invite) { invite.hidden = !code || !key; invite.textContent = "Copy invite link"; } };
  /** A party client for one run of the game: a reload of the frame gets a new one, so it hears who is in and the start again. */
  function fresh() {
    party?.leave();
    code = key = "";
    const p = party = partyClient({ url: () => location.origin, token: () => held?.token ?? null });
    const mine = () => party === p;
    p.onMembers((members) => { if (mine()) pass({ t: "members", members }); });
    p.onStart((s) => { if (mine()) pass({ t: "start", ...s }); });
    p.onRefused((why) => { if (mine()) pass({ t: "refused", why }); });
    p.onRules((r) => { if (mine()) { key = r.invite ?? ""; drawInvite(); pass(r); } });
    p.onSay((m) => { if (mine()) pass(m); });
    p.onGame((m) => { if (mine()) pass(m); });
    p.onGone((why) => { if (mine()) { code = key = ""; drawInvite(); tell({ t: "gone", why }); } });
    drawInvite();
  }

  async function hear(m: PlayAsk) {
    const answer = (value: string | null) => { if (m.n !== undefined) tell({ t: "answer", n: m.n, value }); };
    if (m.t === "hello") { fresh(); const t = await token(); return tell({ t: "hello", login: t && { id: t.id, name: t.name } }); }
    if (m.t === "signin") return location.assign("/login");
    const t = await token();
    if (!t) return answer(null);
    if (m.t === "make") return answer(await party?.make() ?? null);
    if (m.t === "join" && m.code) { code = m.code; return party?.join(m.code, m.invite); }
    if (m.t === "ready") return party?.ready(!!m.ready);
    if (m.t === "start") return party?.start();
    if (m.t === "say" && m.text) return party?.say(m.text);
    if (m.t === "game" && m.text) return party?.game(m.text);
    if (m.t === "leave") { party?.leave(); code = key = ""; return drawInvite(); }
    if ((m.t !== "save" && m.t !== "load") || !m.slot) return;
    const r = await fetch(`/q/save/${m.slot}`, { headers: { authorization: `Bearer ${t.token}` }, ...(m.t === "save" ? { method: "PUT", body: m.value ?? "" } : {}) }).catch(() => null);
    answer(r?.ok ? m.t === "save" ? "" : await r.text() : null);
  }
  // One at a time, in the order the game asked: a join waits for its hello's token.
  let line = Promise.resolve();
  addEventListener("message", (e) => {
    const m = e.source === frame.contentWindow ? check(PlayAsk, e.data) : null;
    if (m) line = line.then(() => hear(m)).then(() => {}, (err) => console.error("eqosys play:", err));
  });
  invite?.addEventListener("click", () => {
    navigator.clipboard.writeText(link()).then(() => { invite.textContent = "Copied: send it to a friend"; }, () => { prompt("Send this to a friend", link()); });
  });
  // The game may have asked before this script was here to hear it: a fresh load asks again.
  const at = frame.src;
  frame.src = at;
  return { state: () => ({ app, code, link: code && key ? link() : "", signedIn: !!held }) };
}
