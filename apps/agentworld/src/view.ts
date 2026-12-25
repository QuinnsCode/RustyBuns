// A view link (`/v/<view>`, share.ts): someone's world, running in the same sealed frame, to look at. `/v/wonder-<slug>`
// is one of the galaxy's twelve wonders (wonders.ts), from the page itself. It reads the
// world and its models and has no way to change either: it never learns the room. After a build made with the room's
// page closed, it sends the world's picture, so the link's preview catches up (share.ts).
import { addCommands } from "@rustybuns/util/commands";
import { mountPalette } from "@rustybuns/util/palette";
import { Option, Schema } from "effect";
import { backdropUrl, Page } from "./page.ts";
import { startPictures } from "./pictures.ts";
import { VIEW } from "./share.ts";
import { onSound, soundButton, soundCommand } from "./sound.ts";
import { answerFrame, tellSound } from "./world-frame.ts";
import { atLevel, worldDoc } from "./world.ts";

const view = location.pathname.match(/^\/v\/([^/]+)\/?$/)?.[1] ?? "";
const frame = (attrs: Record<string, string>) => {
  const f = document.createElement("iframe");
  for (const [name, value] of Object.entries({ referrerpolicy: "no-referrer", ...attrs })) f.setAttribute(name, value);
  return f;
};

async function show(host: HTMLElement) {
  const wonder = view.startsWith("wonder-") ? (await import("./wonderWorlds.ts")).wonderPage(`w-${view.slice(7)}`) : null;
  const res = !wonder && VIEW.test(view) ? await fetch(`/api/view/${view}/world`).catch(() => null) : null;
  const page = wonder ?? (res?.ok ? Option.getOrNull(Schema.decodeUnknownOption(Page)(await res.json())) : null);
  if (!page) { host.textContent = "There is no world at this link."; return; }
  const world = frame({ sandbox: "allow-scripts allow-pointer-lock", title: "The world", allow: "fullscreen", class: "world" });
  const doc = worldDoc(page);
  let button = false;
  addEventListener("message", (e) => {
    if (world.contentWindow) answerFrame(e, world.contentWindow, `/api/view/${view}/files/`, {
      noisy: () => { if (!button) { button = true; soundButton(host); } },
      level: (went) => { world.dataset.level = ""; world.srcdoc = atLevel(doc, went); world.focus(); },
    });
  });
  onSound(() => { if (world.contentWindow) tellSound(world.contentWindow); });
  world.srcdoc = doc;
  const behind = page.backdrop ? [frame({ src: backdropUrl(page.backdrop), sandbox: "allow-scripts", title: "Backdrop", "aria-hidden": "true", tabindex: "-1" })] : [];
  if (!wonder) startPictures(`/api/view/${view}/picture`);
  host.replaceChildren(...behind, world);
}

addCommands([
  soundCommand,
  { name: "view_make_yours", title: "Make your own world", group: "Agent World", agent: false,
    description: "Opens Agent World.", execute: () => { location.href = "/"; } },
  { name: "view_copy_link", title: "Copy this world's link", group: "Share", agent: false, answers: true,
    description: "Puts this view link on the clipboard.", execute: () => navigator.clipboard.writeText(location.href).then(() => "Copied", () => "The clipboard said no: copy the address bar.") },
]);
mountPalette({ button: true, placeholder: "This world" });
const host = document.getElementById("view");
if (host) void show(host);
