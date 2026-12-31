// The sesh's chat for the page: what the room has said, and your profile (name, chat size). The box itself is
// studio/chat-box.ts, mounted by RoomChat.tsx. The icons and a person's colour here are used across QDAW.
import { useEffect, useRef, useState } from "react";
import { heard, noChat, type ChatServer, type ChatView } from "../chat.ts";
import type { Me } from "../profile.ts";
import { fetchMe, localMe, myKey, saveMe } from "./me.ts";
import { PERM_PATHS } from "../perms.ts";

/** The chat's state for App: feed it the room's chat messages, and say hello with it on each open. */
export function useChat() {
  const [view, setView] = useState<ChatView>(noChat);
  const [me, setMe] = useState<Me>(localMe);
  const meRef = useRef(me);
  meRef.current = me;
  useEffect(() => {
    let live = true;
    void fetchMe().then((got) => {
      if (!live || !got) return;
      // a name picked here before the profile store had one wins over its blank
      const local = meRef.current;
      const next = got.name || !local.name ? got : { ...got, name: local.name };
      setMe(next);
      if (next !== got) saveMe(next);
    });
    return () => { live = false; };
  }, []);
  return {
    view, me,
    update(next: Me) { setMe(next); saveMe(next); },
    onChat(m: ChatServer) { setView((v) => heard(v, m)); },
    hello: () => ({ key: myKey(), name: meRef.current.name }),
  };
}

const ICONS = {
  ...PERM_PATHS,
  x: ["M18 6 6 18", "m6 6 12 12"],
  users: ["M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0", "M22 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"],
  ban: ["M4.93 4.93l14.14 14.14", "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0"],
  grip: ["M9 5h.01", "M9 12h.01", "M9 19h.01", "M15 5h.01", "M15 12h.01", "M15 19h.01"],
  up: ["m18 15-6-6-6 6"],
  down: ["m6 9 6 6 6-6"],
} as const;
export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name].map((d) => <path key={d} d={d} />)}
    </svg>
  );
}

/** A steady colour per person, from their id. */
export const hue = (who: string) => parseInt(who.slice(0, 6), 16) % 360;
