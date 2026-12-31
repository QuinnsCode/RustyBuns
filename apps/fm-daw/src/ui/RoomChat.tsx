// QDAW's end of the one chat box (studio/chat-box.ts): it hands the box the sesh's chat, your name, and the size your
// profile keeps, and tells the room your name whenever it differs from what the room has.
import { useEffect, useRef, type RefObject } from "react";
import { mountChat } from "../studio/chat-box.ts";
import type { useChat } from "./Chat.tsx";
import type { Net } from "./net.ts";

export type ChatBox = ReturnType<typeof mountChat>;
/** Here an open chat would cover the grid: it starts closed, and opening it is this visit's alone. */
const SMALL = "(max-width: 760px), (max-height: 500px)";

export function RoomChat(props: { chat: ReturnType<typeof useChat>; net: Net | null; online: boolean; quiet: boolean; box: RefObject<ChatBox | null> }) {
  const { chat, net, online, box } = props, { view, me } = chat;
  const now = useRef(props);
  now.current = props;
  useEffect(() => {
    const small = matchMedia(SMALL);
    let openHere = false;
    const mine = () => now.current.chat.me, keep = (next: typeof me) => now.current.chat.update(next);
    const b = mountChat({
      send: (text) => now.current.net?.chat({ t: "say", text }), unsay: (id) => now.current.net?.chat({ t: "unsay", id }),
      online: () => now.current.online, maySpeak: () => !now.current.quiet, opened() {},
      name: { get: () => mine().name, set: (name) => keep({ ...mine(), name }) },
      layout: {
        get: () => (small.matches ? { ...mine().chat, open: openHere } : mine().chat),
        set(l) { if (small.matches) openHere = l.open; keep({ ...mine(), chat: small.matches ? { ...l, open: mine().chat.open } : l }); },
      },
    });
    box.current = b;
    b.see(now.current.chat.view);
    b.show(true);
    return () => { b.remove(); box.current = null; };
  }, [box]);
  useEffect(() => box.current?.see(view), [box, view]);
  useEffect(() => box.current?.redraw(), [box, me, online, props.quiet]);
  const roomHas = view.you ? view.names[view.you] : undefined;
  useEffect(() => {
    if (online && view.you && me.name && roomHas !== me.name) net?.chat({ t: "rename", name: me.name });
  }, [online, view.you, me.name, roomHas, net]);
  return null;
}
