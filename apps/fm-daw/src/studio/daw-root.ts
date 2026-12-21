// A place on the studio's page that wears QDAW's own stylesheet and nothing else does: a shadow root with app.css in it.
// The lane (lane.tsx) and the seat's strip (daw-strip.tsx) draw QDAW's own components in one.
import css from "../ui/app.css?inline";
import { onThemeChange } from "../ui/theme.ts";

export function dawRoot(id: string, more: string): { host: HTMLElement; mount: HTMLElement } {
  const host = document.createElement("div"), mount = document.createElement("div"), style = document.createElement("style");
  host.id = id;
  // QDAW's sheet, its page-wide rules turned onto this root alone; the host carries the page's data-theme
  style.textContent = css.replace(/:root\[([^\]]*)\]/g, ":host([$1])").replaceAll(":root", ":host").replace(/html, body, #root \{[^}]*\}/, "").replace(/body \{[^}]*\}/, "") + more;
  host.attachShadow({ mode: "open" }).append(style, mount);
  const look = () => { host.dataset.theme = document.documentElement.dataset.theme ?? "dark"; };
  look(); onThemeChange(look);
  return { host, mount };
}
