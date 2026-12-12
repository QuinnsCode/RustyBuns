// The board's alarms from Ester's checks watch (live/checks-done.ts, #7937): a red strip across the top of the office
// while a PR has been red 15 minutes with no new push, or the watch itself stopped looking or can't read GitHub.
// It listens to /__rb/checks/events. When that stream can't be opened or goes quiet for 90 s, that is an alarm too:
// an office whose server never got the watch (started before it, not restarted) must not look like "all fine".
// globalThis.__rbAlarms.show(reply) draws a reply, for a check of the page.
import { TriangleAlert, createElement } from "lucide";
import { el } from "@rustybuns/util/dom";
import { check } from "@rustybuns/util/guard";
import { hot } from "../reload/hot.ts";
import { ChecksReply } from "../live/replies.ts";

const QUIET_MS = 90_000;
const style = el("style");
style.textContent =
  ".rb-alarms{position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:2147482500;display:none;flex-direction:column;gap:4px;" +
  "max-width:min(720px,calc(100vw - 24px))}.rb-alarms[data-on]{display:flex}" +
  ".rb-alarm{display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:12px;background:var(--qs-danger,#c3423f);color:#fff;" +
  "font:600 13px/1.35 system-ui,sans-serif;box-shadow:0 2px 10px #0004}.rb-alarm svg{width:18px;height:18px;flex:none}";
const box = el("div", { className: "rb-alarms", role: "alert" });

function show(r: ChecksReply | null) {
  const alarms = r ? r.alarms : [{ key: "no-stream", text: "The checks watch isn't answering: red and green PRs may go unsaid. Restart the office (bun run office:update).", since: 0 }];
  box.replaceChildren(...alarms.map((a) => {
    return el("div", { className: "rb-alarm" }, createElement(TriangleAlert), el("span", {}, a.text));
  }));
  box.toggleAttribute("data-on", alarms.length > 0);
}

let src: EventSource | undefined, heard = Date.now();
function listen() {
  src?.close();
  src = new EventSource("/__rb/checks/events");
  src.addEventListener("alarms", (e) => {
    let v: unknown = null;
    try { v = JSON.parse((e as MessageEvent<string>).data); } catch {}
    const r = check(ChecksReply, v);
    if (r) { heard = Date.now(); show(r); }
  });
  // a 404 (an office without the watch) closes it for good: say so, and try again in a minute
  src.addEventListener("error", () => { if (src?.readyState === EventSource.CLOSED) { show(null); setTimeout(listen, 60_000); } });
}
const quiet = setInterval(() => { if (Date.now() - heard > QUIET_MS) show(null); }, 15_000);

document.head.append(style);
document.body.append(box);
listen();
(globalThis as { __rbAlarms?: { show: typeof show } }).__rbAlarms = { show };

hot("rb-alarms", () => { src?.close(); clearInterval(quiet); box.remove(); style.remove(); });
