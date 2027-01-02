// /make.html?repo=<owner>/<name>: a game being made (maker/page.ts), over codeSplitter's own routes for one that plays from its repo (play.ts).
import { arr, bool, field, int, nul, obj, rec, str, type Guard } from "@rustybuns/util/guard";
import { asksIn } from "./maker/light.ts";
import { mountMaker, type Host } from "./maker/page.ts";

const Agent = obj({ key: nul(obj({ made: int(0, 1e15), heard: nul(int(0, 1e15)), expires: int(0, 1e15) })) });
const Prompt = obj({ prompt: str(20_000), play: str(2_000), solo: str(2_000) });
const Guide = obj({ guide: str(200_000), files: rec(str(2_000_000, { min: 0 })) });
const Saved = obj({ problems: arr(str(2_000), 50) });
const Ok = obj({ ok: bool() });
const Changed = obj({ changed: arr(str(200), 5_000), seen: str(64, { min: 0 }) });
const Judged = obj({ kept: bool() });
const Version = obj({ version: str(100) });

async function ask<T>(url: string, guard: Guard<T>, method = "GET", body?: string): Promise<T> {
  const res = await fetch(url, { method, body }), said: unknown = await res.json().catch(() => null);
  if (!res.ok) { const why = field(said, "error"); throw new Error(typeof why === "string" ? why : "codeSplitter didn't answer. Try again in a moment."); }
  return guard(said);
}

export async function openMaker(root: HTMLElement, search = location.search) {
  const repo = /^([\w.-]{1,100})\/([\w.-]{1,100})$/.exec(new URLSearchParams(search).get("repo") ?? "");
  const stop = (words: string, to: string, link: string) => {
    const main = document.createElement("main"), p = document.createElement("p"), a = document.createElement("a");
    main.className = "stop"; p.textContent = words; a.href = to; a.textContent = link; main.append(p, a); root.replaceChildren(main);
    return null;
  };
  if (!repo) return stop("This link names no game.", "/", "Home");
  const at = `/api/repos/${repo[1]}/${repo[2]}`, code = `/#/r/${repo[1]}/${repo[2]}`;
  try {
    // The key first: only someone who may change the game gets an answer, and this page is theirs alone.
    await ask(`${at}/play-agent`, Agent);
    const { guide, files } = await ask(`${at}/play-guide`, Guide);
    const title = /<title>([^<]{1,80})<\/title>/.exec(files["index.html"] ?? "")?.[1]?.trim() || repo[2]!;
    document.title = title;
    const host: Host = {
      title, code, play: `${at}/play/`, before: `${at}/play-before/`, asks: asksIn(guide),
      key: async () => (await ask(`${at}/play-agent`, Agent)).key,
      line: async () => { const r = await ask(`${at}/play-prompt`, Prompt, "POST"); return { line: r.prompt, friends: r.play === r.solo ? null : r.play }; },
      read: async (path) => {
        const res = await fetch(`${at}/play/${path}?source`, { cache: "no-store" });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error("The game didn't answer. Try again in a moment.");
        return res.text();
      },
      save: async (path, text) => {
        const { problems } = await ask(`${at}/play/${path}`, Saved, "PUT", text);
        if (problems.length) throw new Error(problems[0]);
      },
      version: async () => (await ask(`${at}/play-version`, Version)).version,
      changed: () => ask(`${at}/play-kept`, Changed),
      judge: async (what, seen) => { await ask(`${at}/play-kept`, Judged, "POST", JSON.stringify({ do: what, seen })); },
      tell: async (report) => { await ask(`${at}/play-now`, Ok, "PUT", JSON.stringify(report)); },
      takeBack: async () => { await ask(`${at}/play-agent`, Agent, "DELETE"); },
    };
    return mountMaker(root, host);
  } catch (e) { return stop(e instanceof Error ? e.message : String(e), code, "Open its page"); }
}
