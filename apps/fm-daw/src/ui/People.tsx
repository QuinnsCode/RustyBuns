// Who's in the sesh and what each may do. A leader toggles each person's play, edit, mix and lead, answers a
// raised hand Yes or No, and can hand the lead on. Everyone else sees their own grants and raises a hand for
// what they don't have. The World checks every grant (src/grants.ts); this only shows them and asks.
// The list runs in the room's queue order (src/stamps.ts: who wins two edits made at once); a leader drags people up and down by the grip (arrow keys on it too), or on a touch screen steps them with its up and down buttons.
// Guest list opens the sesh's guest list (@rustybuns/util/guest-panel, src/guest-list.ts): invites, roles, blocks and its log.
import { useEffect, useRef, useState } from "react";
import { guestPanel, type GuestPanel } from "@rustybuns/util/guest-panel";
import { can as listCan, type Acted, type GuestAct, type GuestList } from "@rustybuns/util/guests";
import { mayHere, SKIN, STUDIO_PERMS } from "../guest-list.ts";
import { nameOf, type ChatView } from "../chat.ts";
import { TRACKS } from "../engine/params.ts";
import { CANS, leaders, playTracks, rankOf, type Can, type GrantClient, type GrantServer } from "../grants.ts";
import type { Floor } from "../project.ts";
import { Icon } from "./Chat.tsx";

const WORD: Record<Can, string> = { play: "Play", edit: "Edit", mix: "Mix", lights: "Lights", speak: "Speak", lead: "Lead" };
const TIP: Record<Can, string> = {
  play: "Play into the room: notes, takes and the studio's gear (off, pick the tracks they may play)", edit: "Edit the groove: notes, sounds, tempo and loops",
  mix: "Work the desk: mutes, solos, EQ, space and squash",
  lights: "Run the room's light desk", speak: "Their mic into the room, and the chat (everything off is listen only)", lead: "Lead: grant the others, hold the floor, set the code",
};

export function People(props: {
  grants: GrantServer; guests: GuestList | null; floor: Floor; chat: ChatView; maker: boolean; onGrant(m: GrantClient): void; onGuest(a: GuestAct): Promise<Acted>;
}) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState(false);
  // the person being dragged by their grip, and the row it's over
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const { grants, asks, here } = props.grants;
  const you = props.chat.you ?? undefined;
  const lead = mayHere(props.guests, grants, props.floor, you, props.maker, "lead");
  const blocker = !!you && !!props.guests && listCan(props.guests, you, "block");
  const heads = leaders(grants);
  const hands = Object.keys(asks).filter((id) => here.includes(id)).length;
  const can = (id: string, c: Can) => mayHere(props.guests, grants, props.floor, id, false, c);
  // who's in, highest in the queue first; a leader moves someone to where another stands
  const order = grants.order ?? [];
  const rows = [...here].sort((a, b) => rankOf(grants, a) - rankOf(grants, b));
  const place = (id: string, to: string) => {
    const at = order.indexOf(to);
    if (id === to || at < 0 || !order.includes(id)) return;
    const next = order.filter((x) => x !== id);
    next.splice(at, 0, id);
    props.onGrant({ t: "order", who: next });
  };
  const sorts = lead && rows.length > 1;
  return (
    <span className="people-wrap">
      <button className={hands && lead ? "ghost on" : "ghost"} onClick={() => setOpen(!open)} aria-expanded={open}
        title={hands && lead ? `${hands} raised hand${hands > 1 ? "s" : ""}` : "Who's in, and what each may do"}>
        <Icon name="users" />{hands > 0 && lead ? <span className="people-n">{hands}</span> : null}
      </button>
      {open && (
        <div className="people" role="dialog" aria-label="People in this sesh">
          {props.guests && you && <button className={list ? "ghost tiny on" : "ghost tiny"} aria-pressed={list} onClick={() => setList(!list)}
            title="The guest list: invite people in as a role, take them off, block them, and see who did what">Guest list</button>}
          {list && props.guests && you && <GuestBox me={you} list={props.guests} send={props.onGuest} />}
          {rows.map((id, row) => {
            const mine = id === you, isLead = heads.includes(id), asked = asks[id];
            // someone on the guest list has their role's grants: the list changes them, not these toggles
            const listed = !!props.guests?.guests[id];
            return (
              <div className={over === id && dragged && dragged !== id ? "person over" : "person"} key={id} data-who={id}
                onDragOver={sorts ? (e) => { if (dragged) { e.preventDefault(); setOver(id); } } : undefined}
                onDrop={sorts ? (e) => { e.preventDefault(); if (dragged) place(dragged, id); setDragged(null); setOver(null); } : undefined}>
                {sorts && <span className="person-grip" role="button" tabIndex={0} draggable aria-label={`Move ${nameOf(props.chat, id)} in the queue order`}
                  title="Queue order: drag up or down (or arrow keys). Two edits made at the same moment, the one higher up wins"
                  onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", id); setDragged(id); }}
                  onDragEnd={() => { setDragged(null); setOver(null); }}
                  onKeyDown={(e) => {
                    const to = e.key === "ArrowUp" ? rows[row - 1] : e.key === "ArrowDown" ? rows[row + 1] : undefined;
                    if (to) { e.preventDefault(); place(id, to); }
                  }}><Icon name="grip" /></span>}
                {/* touch doesn't fire HTML5 drag and has no arrow keys: a step up or down instead (shown on touch screens, app.css) */}
                {sorts && <span className="person-move">
                  <button className="ghost tiny" disabled={row === 0} aria-label={`Move ${nameOf(props.chat, id)} up the queue order`} title="Up the queue order"
                    onClick={() => place(id, rows[row - 1])}><Icon name="up" /></button>
                  <button className="ghost tiny" disabled={row === rows.length - 1} aria-label={`Move ${nameOf(props.chat, id)} down the queue order`} title="Down the queue order"
                    onClick={() => place(id, rows[row + 1])}><Icon name="down" /></button>
                </span>}
                <span className="person-name">
                  {isLead && <span title="Leads this sesh"><Icon name="lead" /></span>}
                  {nameOf(props.chat, id)}{mine ? " (you)" : ""}
                  {asked && <span className="warn-text" title={`Asks to ${asked}`}><Icon name="hand" /></span>}
                </span>
                <span className="person-cans">
                  {CANS.map((c) => {
                    const has = isLead || can(id, c);
                    const toggle = () => {
                      const now = CANS.filter((x) => x !== "lead" && can(id, x));
                      props.onGrant({ t: "grant", who: id, can: has ? now.filter((x) => x !== c) : [...now, c] });
                    };
                    return lead && !mine && id !== grants.maker && !listed
                      ? <button key={c} className={has ? "ms on" : "ms"} aria-pressed={has} aria-label={WORD[c]} title={`${WORD[c]}: ${TIP[c]}`} onClick={toggle}><Icon name={c} /></button>
                      : <span key={c} className={has ? "ms on" : "ms"} role="img" aria-label={has ? WORD[c] : `No ${WORD[c]}`} title={`${WORD[c]}: ${TIP[c]}`}><Icon name={c} /></span>;
                  })}
                </span>
                {!isLead && !can(id, "play") && (lead && !mine && id !== grants.maker || playTracks(grants, id)) && (() => {
                  // no whole-seat play: the leader picks the tracks they may play, one toggle a track
                  const some = playTracks(grants, id) ?? [];
                  const now = CANS.filter((x) => x !== "lead" && can(id, x));
                  const pick = (t: number) => props.onGrant({ t: "grant", who: id, can: now, tracks: some.includes(t) ? some.filter((x) => x !== t) : [...some, t] });
                  return (
                    <span className="person-tracks" role="group" aria-label="Tracks they may play">
                      {Array.from({ length: TRACKS }, (_, t) => {
                        const on = some.includes(t), tip = `${on ? "Plays" : "Let them play"} track ${t + 1}`;
                        return lead && !mine
                          ? <button key={t} className={on ? "ms on" : "ms"} aria-pressed={on} title={tip} onClick={() => pick(t)}>{t + 1}</button>
                          : on ? <span key={t} className="ms on" title={`Plays track ${t + 1}`}>{t + 1}</span> : null;
                      })}
                    </span>
                  );
                })()}
                {lead && asked && !mine && <span className="person-ask">
                  <span role="img" aria-label={`Asks to ${asked}`} title={`Asks to ${asked}`}><Icon name="hand" /> <Icon name={asked} /></span>
                  <button className="ghost" aria-label="Yes" title={`Yes, let them ${asked}`} onClick={() => props.onGrant({ t: "answer", who: id, yes: true })}><Icon name="yes" /></button>
                  <button className="ghost" aria-label="No" title="No" onClick={() => props.onGrant({ t: "answer", who: id, yes: false })}><Icon name="no" /></button>
                </span>}
                {blocker && !mine && id !== props.guests?.owner && <button className="ghost tiny" title={`Block ${nameOf(props.chat, id)}: they leave now and can't come back`}
                  onClick={() => void props.onGuest({ t: "block", who: id })}><Icon name="ban" /></button>}
                {lead && !mine && !isLead && <button className="ghost tiny" title="Hand the lead to them: they lead, you don't"
                  onClick={() => props.onGrant({ t: "handOn", who: id })}>Hand on</button>}
                {mine && !lead && <span className="person-ask">
                  {CANS.filter((c) => !can(id, c) && c !== asked).map((c) => (
                    <button key={c} className="ghost tiny" aria-label={`Raise your hand to ${c}`} title={`Raise your hand to ${c}`} onClick={() => props.onGrant({ t: "ask", can: c })}>
                      <Icon name="hand" /> <Icon name={c} />
                    </button>
                  ))}
                  {asked && <span className="dim">Asked to {asked}</span>}
                </span>}
              </div>
            );
          })}
        </div>
      )}
    </span>
  );
}

/** The guest panel, mounted once and handed each list the World sends. */
function GuestBox(props: { me: string; list: GuestList; send(a: GuestAct): Promise<Acted> }) {
  const box = useRef<HTMLDivElement>(null), panel = useRef<GuestPanel | null>(null);
  const send = useRef(props.send);
  send.current = props.send;
  useEffect(() => {
    if (!box.current) return;
    const p = guestPanel(box.current, { me: props.me, list: props.list, send: (a) => send.current(a), perms: STUDIO_PERMS, skin: SKIN, title: "Guest list" });
    panel.current = p;
    return () => { p.close(); panel.current = null; };
  }, [props.me]);
  useEffect(() => { panel.current?.set(props.list); }, [props.list]);
  return <div className="people-guests" ref={box} />;
}
