// eqosys's pages' Content-Security-Policy (worker.tsx). Only eqosys's own origin is reachable, except /spaces, whose voice
// channels open Qlave's signalling socket (QLAVE.md §2). Audio arrives over WebRTC and plays from a srcObject, which CSP
// doesn't govern, so Qlave's origin in connect-src is all voice needs.
import { qlaveUrl } from "./qollab/qlave.ts";

/** The policy, with `script` as script-src, `connect` as connect-src and `frame` as frame-src (codeSplitter, on /play/<id>). The type is eqosys's own (Glass.tsx). */
export const pageCsp = (script: string, connect = "'self'", frame = "'none'") =>
  `default-src 'none'; frame-src ${frame}; img-src 'self'; media-src 'self'; script-src ${script}; connect-src ${connect}; style-src 'unsafe-inline'; font-src 'self'; frame-ancestors 'none'; base-uri 'none'`;

/** /spaces' connect-src: eqosys, and Qlave's origin over https and its socket (http and ws for a local Qlave). */
export function spacesConnect(conf: { QLAVE_URL?: string }) {
  const q = new URL(qlaveUrl(conf)), ws = q.protocol === "http:" ? "ws:" : "wss:";
  return `'self' ${q.origin} ${ws}//${q.host}`;
}
