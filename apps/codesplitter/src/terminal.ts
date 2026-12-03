// The Terminal tab (#6887, notes/UNKERNEL.md): Alpine Linux in the browser, with this repo's files read-only at /repo.
// The page loads this file only when someone opens the tab, and this file loads unkernel only then too: its web
// build from /unkernel/<version>/ (static), and the kernel and image from the same path (the UNKERNEL bucket,
// src/unkernel.ts). No network in the guest: no `net`, so no Wisp. checkSupport() runs before anything boots, and
// a browser without JSPI is told why instead.
//
// The screen is a plain one: the shell's output in a <pre> with its escape codes taken out, and a line to type in.
// TERM is "dumb", so the shell sends little to take out.
import { check } from "@rustybuns/util/guard";
import type { Fs, FsAttr, FsDirEntry, FsFile } from "unkernel/web";
import { FileReply, TreeReply, type TreeItem } from "./reply-shapes.ts";

type Unkernel = typeof import("unkernel/web");

/** Set by build.ts from the pinned unkernel's package.json. */
declare const UNKERNEL_VERSION: string;
/** Where the pinned build is served: the kernel, the image, their licenses and the web code. */
export const unkernelBase = `/unkernel/${UNKERNEL_VERSION}/`;

export interface TerminalOpts {
  owner: string;
  repo: string;
  /** The branch the page reads (null: main). */
  branch: string | null;
  /** The page's own API call: a path under /api, its JSON back, or a throw. */
  api(path: string): Promise<unknown>;
}

/** What the tab is doing, for `window.csTerminal.state()` (probe) and the journey test. */
export interface TerminalState { phase: "loading" | "unsupported" | "missing" | "booting" | "ready" | "ended" | "failed"; why: string; output: string }

const loadUnkernel = (url: string): Promise<Unkernel> => import(url);

/** A read-only file system over the API: a folder is listed when the shell first looks in it, a file read when it is first opened. */
export function repoFs(o: TerminalOpts, uk: Pick<Unkernel, "FsError">): Fs {
  const on = o.branch ? `&branch=${encodeURIComponent(o.branch)}` : "";
  const at = `/repos/${encodeURIComponent(o.owner)}/${encodeURIComponent(o.repo)}`;
  const dirs = new Map<string, Promise<TreeItem[]>>(), files = new Map<string, Promise<Uint8Array>>();
  const rel = (p: string) => p.slice(1);
  const list = (dir: string) => {
    let got = dirs.get(dir);
    if (!got) dirs.set(dir, got = o.api(`${at}/tree?path=${encodeURIComponent(dir)}${on}`).then((r) => {
      const t = check(TreeReply, r);
      if (!t) throw new uk.FsError("EIO", `the listing of /${dir} didn't read`);
      return t.entries;
    }));
    return got;
  };
  const entry = async (p: string): Promise<TreeItem | "root"> => {
    if (p === "/") return "root";
    const cut = p.lastIndexOf("/"), e = (await list(rel(p.slice(0, cut)))).find((x) => x.name === p.slice(cut + 1));
    if (!e) throw new uk.FsError("ENOENT");
    return e;
  };
  const bytes = (p: string) => {
    let got = files.get(p);
    if (!got) files.set(p, got = o.api(`${at}/do/file?path=${encodeURIComponent(rel(p))}${on}`).then((r) => {
      const f = check(FileReply, r);
      if (!f) throw new uk.FsError("EIO", `${p} didn't read`);
      return new TextEncoder().encode(f.lines.map((l) => l.text + "\n").join(""));
    }));
    return got;
  };
  return {
    async getattr(p): Promise<FsAttr> {
      const e = await entry(p);
      if (e === "root" || e.type === "dir") return { type: "dir", mode: 0o555 };
      return { type: "file", mode: 0o444, size: (await bytes(p)).length };
    },
    async readdir(p): Promise<FsDirEntry[]> {
      return (await list(rel(p))).map((e) => ({ name: e.name, type: e.type === "dir" ? "dir" : "file" }));
    },
    async open(p): Promise<FsFile> {
      const b = await bytes(p);
      return { read: (offset, length) => b.subarray(offset, offset + length) };
    },
  };
}

/** The shell's output as plain text: escape sequences out, a carriage return back to the line's start, a backspace takes a character. */
export function plain(shown: string, more: string): string {
  let out = shown;
  const text = more.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)/g, "").replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "").replace(/\x1b[@-_]/g, "").replace(/\r\n/g, "\n");
  for (const ch of text) {
    if (ch === "\r") out = out.slice(0, out.lastIndexOf("\n") + 1);
    else if (ch === "\b") { if (!out.endsWith("\n")) out = out.slice(0, -1); }
    else if (ch === "\n" || ch === "\t" || ch >= " ") out += ch;
  }
  return out.length > 200_000 ? out.slice(-150_000) : out;
}

/** Boot the terminal into `el`. Resolves with `stop`, which ends the shell and the kernel (the page calls it on leaving). */
export async function openTerminal(el: HTMLElement, o: TerminalOpts): Promise<{ stop(): void }> {
  const st: TerminalState = { phase: "loading", why: "", output: "" };
  Object.assign(window, { csTerminal: { state: () => ({ ...st }) } });
  el.innerHTML = `<div class="term-say" role="status"></div><pre class="term-out" tabindex="0" aria-live="polite" aria-label="Terminal output"></pre>
    <form class="term-in" hidden><span aria-hidden="true">$</span><input name="line" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Type a command, then Enter" placeholder="ls /repo"></form>`;
  const say = el.querySelector<HTMLElement>(".term-say")!, out = el.querySelector<HTMLElement>(".term-out")!, form = el.querySelector<HTMLFormElement>(".term-in")!, input = form.querySelector("input")!;
  const set = (phase: TerminalState["phase"], why = "") => { st.phase = phase; st.why = why; say.textContent = why; say.hidden = !why; };
  let stopped = false;
  const stops: (() => unknown)[] = [];
  const stop = () => { stopped = true; for (const s of stops.splice(0)) try { s(); } catch {} };

  set("loading", "Getting Linux: about 9 MB the first time, then your browser keeps it.");
  let uk: Unkernel;
  try { uk = await loadUnkernel(unkernelBase + "web.mjs"); }
  catch { set("failed", "The terminal didn't load. Reload the page to try again."); return { stop }; }
  const support = await uk.checkSupport();
  if (!support.ok) {
    set("unsupported", `This browser can't run the terminal: ${support.problems.join(" ")} It needs JSPI: Chrome or Edge 137 and up, Firefox 153 and up, or Safari 27 and up.`);
    return { stop };
  }
  const here = await fetch(unkernelBase + "unkernel.wasm", { method: "HEAD" }).then((r) => r.ok, () => false);
  if (!here) { set("missing", "The terminal's Linux files aren't on this site yet."); return { stop }; }
  if (stopped) return { stop };

  set("booting", "Starting Alpine Linux, with no network. Your repo is at /repo, read-only.");
  try {
    const vm = await uk.createKernel({
      kernel: unkernelBase + "unkernel.wasm",
      distro: unkernelBase + "alpine.erofs",
      memoryMiB: 256,
      mounts: { "/repo": { fs: repoFs(o, uk), readOnly: true } },
    });
    stops.push(() => vm.stop());
    if (stopped) { stop(); return { stop }; }
    const cols = Math.max(40, Math.floor(out.clientWidth / 8) || 80);
    const sh = await vm.spawn("/bin/sh", ["-l"], { cols, rows: 24, term: "dumb", cwd: "/repo" });
    stops.unshift(() => sh.close());
    const dec = new TextDecoder();
    void sh.output.pipeTo(new WritableStream({ write: (b) => {
      const end = out.scrollHeight - out.scrollTop - out.clientHeight < 40;
      st.output = plain(st.output, dec.decode(b, { stream: true }));
      out.textContent = st.output;
      if (end) out.scrollTop = out.scrollHeight;
    } })).catch(() => {});
    void sh.ended.then(() => { if (!stopped) { set("ended", "The shell ended. Open the tab again for a new one."); form.hidden = true; } }, () => {});
    set("ready");
    form.hidden = false;
    const history: string[] = [];
    let back = 0;
    form.addEventListener("submit", (e) => { e.preventDefault(); const line = input.value; if (line) history.push(line); back = 0; input.value = ""; void sh.write(line + "\n"); });
    input.addEventListener("keydown", (e) => {
      if (e.ctrlKey && (e.key === "c" || e.key === "d")) { e.preventDefault(); input.value = ""; void sh.write(e.key === "c" ? "\x03" : "\x04"); }
      else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
        e.preventDefault();
        back = Math.max(0, Math.min(history.length, back + (e.key === "ArrowUp" ? 1 : -1)));
        input.value = back ? history[history.length - back]! : "";
      }
    });
    out.addEventListener("click", () => { if (!getSelection()?.toString()) input.focus(); });
    input.focus();
  } catch {
    stop();
    set("failed", "Linux didn't start here. Reload the page to try again.");
  }
  return { stop };
}
