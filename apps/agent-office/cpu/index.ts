// The Mac's CPU on the office page (#6940): a small chip beside the helper badges. It stays hidden while the machine
// is fine, shows a Lucide CPU icon when the CPU has been at 90% or more for a few seconds (its tip says how busy), and
// Settings › You can show the number always, in mono with one decimal, like 99.9%. The chip's box is always there
// and always the same size (sized for 100.0%, tabular digits), so showing, hiding or changing it moves nothing.
// The number comes from the office (live/cpu.ts, /__rb/cpu), asked once a second while this tab is in view.
// It only shows; nothing here pauses or holds a worker.
import { Cpu, createElement } from "lucide";
import { hot } from "../reload/hot.ts";
import { CpuReply } from "../live/replies.ts";
import { el } from "@rustybuns/util/dom";
import { check } from "@rustybuns/util/guard";

const KEY = "rb-cpu-number";
const number = () => { try { return localStorage.getItem(KEY) === "1"; } catch { return false; } };
const saveNumber = (on: boolean) => { try { on ? localStorage.setItem(KEY, "1") : localStorage.removeItem(KEY); } catch {} };

const style = el("style");
style.textContent =
  // the size never depends on what it shows: 6ch holds 100.0% in a mono face
  ".rb-cpu{box-sizing:border-box;width:calc(6ch + 50px);height:40px;flex:none;display:inline-flex;align-items:center;gap:6px;padding:0 10px;" +
  "border:2px solid #d8d2c4;border-radius:20px;background:#fffdf7;color:#555;visibility:hidden;" +
  "font:600 13px/1 ui-monospace,'SF Mono',Menlo,Consolas,monospace;font-variant-numeric:tabular-nums}" +
  ".rb-cpu svg{width:18px;height:18px;flex:none}.rb-cpu-n{width:6ch;text-align:right;white-space:nowrap}" +
  ".rb-cpu[data-show]{visibility:visible}.rb-cpu[data-high]{border-color:#e8a33d;color:#a85a00}" +
  // no helper badges on this page: its own corner
  ".rb-cpu-alone{position:fixed;bottom:12px;right:12px;z-index:2147482000}";
const chip = el("div", { className: "rb-cpu", role: "status" }, createElement(Cpu), el("span", { className: "rb-cpu-n" }));
const n = chip.querySelector<HTMLElement>(".rb-cpu-n")!;
let last: CpuReply | null = null;

/** Shows a reading (also the handle for a check: globalThis.__rbCpu.show({ cpu: 3, high: false, at: 0 })). */
function show(r: CpuReply | null) {
  last = r;
  const on = number();
  const high = !!r?.high;
  chip.toggleAttribute("data-high", high);
  chip.toggleAttribute("data-show", !!r && (high || on));
  n.textContent = r && on ? `${r.cpu.toFixed(1)}%` : "";
  const tip = !r ? "" : high ? `The Mac's CPU is at ${r.cpu.toFixed(1)}%, at 90% or more for a few seconds. Workers keep running.` : `The Mac's CPU: ${r.cpu.toFixed(1)}%`;
  chip.title = tip;
  chip.ariaLabel = tip || "The Mac's CPU";
}

/** Beside the helper badges when they're on the page, else in a corner of its own. */
function place() {
  const row = document.querySelector(".rb-helper-row");
  if (row && chip.parentElement !== row) { chip.classList.remove("rb-cpu-alone"); row.append(chip); }
  else if (!row && !chip.isConnected) { chip.classList.add("rb-cpu-alone"); document.body.append(chip); }
}

function setting() {
  const box = el("input", { type: "checkbox", checked: number() });
  box.addEventListener("change", () => { saveNumber(box.checked); show(last); });
  const scope = el("span", { className: "scope you", title: "Only for you, kept in this browser" }, "Just you");
  const note = el("p", { className: "setting-note" },
    "The whole Mac's CPU, as a percent beside the helper badges. Without it, the CPU icon shows only while the Mac stays over 90%.");
  return el("div", { className: "setting rb-cpu-setting" }, el("div", { className: "setting-head" }, el("h4", {}, "Mac CPU"), scope),
    el("label", {}, box, " Always show the number"), note);
}

function addTo(modal: Element) {
  const pane = modal.querySelector<HTMLElement>('section.settings-pane[aria-label="You"]');
  if (pane && !pane.querySelector(".rb-cpu-setting")) pane.append(setting());
}

let timer: ReturnType<typeof setTimeout> | undefined, stopped = false;
async function poll() {
  clearTimeout(timer);
  if (stopped || document.hidden) return;
  place();
  try {
    const res = await fetch("/__rb/cpu", { credentials: "same-origin" });
    // signed out, or an office without the route: nothing to show, and nothing to keep asking
    if (res.redirected || res.status === 401 || res.status === 404) return;
    if (res.ok) show(check(CpuReply, await res.json()));
  } catch { show(null); }
  if (!stopped) timer = setTimeout(poll, 1_000);
}

function start() {
  document.head.append(style);
  (globalThis as { __rbCpu?: { show: typeof show } }).__rbCpu = { show };
  document.querySelectorAll(".modal.settings").forEach(addTo);
  const observer = new MutationObserver((records) => {
    for (const r of records) for (const node of r.addedNodes) {
      if (!(node instanceof Element)) continue;
      if (node.matches(".modal.settings")) addTo(node);
      else node.querySelectorAll(".modal.settings").forEach(addTo);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });
  const wake = () => { if (!document.hidden) void poll(); };
  document.addEventListener("visibilitychange", wake);
  void poll();
  hot("rb-cpu", () => {
    stopped = true; clearTimeout(timer); observer.disconnect(); document.removeEventListener("visibilitychange", wake);
    chip.remove(); style.remove(); document.querySelectorAll(".rb-cpu-setting").forEach((s) => s.remove());
  });
}

if (document.body) start();
else document.addEventListener("DOMContentLoaded", start, { once: true });
