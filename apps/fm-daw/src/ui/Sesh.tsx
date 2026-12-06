// "In the sesh": who's in under the track list, each with the track they're on, an Invite that copies the
// sesh's link, the last chat line and a box to say something (which opens the full chat). Who's on which
// track comes from the room (src/presence.ts); the chat's names and lines from src/chat.ts.
import { useState } from "react";
import { nameOf, LINE_MAX, type ChatView } from "../chat.ts";
import { hue } from "./Chat.tsx";

/** A person's avatar letters: their name's first two, or their tag's. */
const initials = (name: string) => (name.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 2) || "?").toUpperCase();
/** A person's colour, the chat's own for them. */
export const personColor = (who: string) => `hsl(${hue(who)} 70% 62%)`;

export function SeshStrip(props: {
  on: Record<string, number | null>; chat: ChatView; trackNames: string[]; online: boolean; quiet: boolean; locked: boolean;
  onSay(text: string): void; onOpenChat(): void;
}) {
  const { on, chat } = props;
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);
  // you first, then the others in the order the room lists them
  const people = Object.keys(on).sort((a, b) => Number(b === chat.you) - Number(a === chat.you));
  const last = [...chat.lines].reverse().find((l) => !l.deleted);
  function invite() {
    const link = location.origin + location.pathname;
    void navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => setCopied(false));
  }
  function send(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim() || !props.online || props.quiet) return;
    props.onSay(draft);
    setDraft("");
    props.onOpenChat();
  }
  return (
    <section className="sesh" aria-label="Who is in the sesh">
      <div className="sesh-head">
        <span className="silk">In the sesh · {people.length}</span>
        <button className="ghost sesh-invite" onClick={invite} title={props.locked ? "Copy the sesh's link: they'll need the code too" : "Copy the sesh's link to send to someone"}>
          {copied ? "Link copied" : "+ Invite"}
        </button>
      </div>
      <ul className="sesh-people">
        {people.map((who) => {
          const name = who === chat.you ? "You" : nameOf(chat, who), t = on[who];
          return (
            <li key={who} data-who={who}>
              <span className="avatar" style={{ "--who": personColor(who) } as React.CSSProperties} aria-hidden="true">{initials(who === chat.you ? nameOf(chat, who) : name)}</span>
              <span className="sesh-name">{name}</span>
              <span className="dim sesh-on">{t !== null && t !== undefined ? props.trackNames[t] ?? "" : ""}</span>
            </li>
          );
        })}
      </ul>
      {last && (
        <button className="sesh-last" onClick={props.onOpenChat} title="Open the chat">
          <b style={{ color: personColor(last.from) }}>{last.from === chat.you ? "you" : nameOf(chat, last.from)}</b> {last.text}
        </button>
      )}
      <form className="sesh-say" onSubmit={send}>
        <input value={draft} maxLength={LINE_MAX} onChange={(e) => setDraft(e.currentTarget.value)} onFocus={props.onOpenChat} aria-label="Message the sesh"
          placeholder={!props.online ? "Offline" : props.quiet ? "Listen only" : "Say something…"} disabled={!props.online || props.quiet} />
      </form>
    </section>
  );
}

/** The dot on a track row for each person on it. */
export function TrackDots({ who, chat }: { who: string[]; chat: ChatView }) {
  return <>{who.map((w) => {
    const name = w === chat.you ? "You" : nameOf(chat, w);
    return <span key={w} className="track-who" style={{ "--who": personColor(w) } as React.CSSProperties} title={`${name} ${w === chat.you ? "are" : "is"} on this track`} aria-label={`${name} on this track`} role="img" />;
  })}</>;
}
