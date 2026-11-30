// The pedal rack from any page (#6663): `openRack()` opens it as a plugin window over the page you're on. It is Q
// Amp's own page in a frame (amp.html?rack), so it is the same board, the same engine and the same live input; on Q Amp
// itself it opens in the page. This file imports no circuits, so a page that calls it takes none of them on.
import { check, obj, oneOf } from "@rustybuns/util/guard";

export interface RackOptions {
  /** Start on the live input rather than the source the rack was last on. */
  source?: "guitar";
  /** The window was closed. */
  onClose?: () => void;
}

/** What the framed rack says to the page around it to be closed. */
export const RackClose = obj({ type: oneOf(["q-rack-close"]) });

let inPage: ((o: RackOptions) => void) | null = null;
/** Q Amp's page says it can show the rack itself. */
export const rackHere = (open: (o: RackOptions) => void): void => { inPage = open; };

let shut: (() => void) | null = null;
/** Open the rack; the answer closes the window again. */
export function openRack(o: RackOptions = {}): () => void {
  if (inPage) { inPage(o); return () => {}; }
  if (shut) return shut;
  const frame = document.createElement("iframe");
  frame.id = "q-rack-window";
  frame.title = "Pedal rack";
  frame.allow = "microphone; midi; autoplay";
  frame.src = `/amp.html?rack${o.source ? `=${o.source}` : ""}`;
  frame.style.cssText = "position:fixed;inset:0;width:100%;height:100%;border:0;z-index:2147483000;background:#060709";
  const heard = (e: MessageEvent<unknown>) => { if (e.source === frame.contentWindow && e.origin === location.origin && check(RackClose, e.data)) close(); };
  const close = () => {
    window.removeEventListener("message", heard);
    frame.remove();
    shut = null;
    o.onClose?.();
  };
  window.addEventListener("message", heard);
  frame.addEventListener("load", () => frame.contentWindow?.focus());
  document.body.append(frame);
  return (shut = close);
}
