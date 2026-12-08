"use client";

// The editor. It knows engines only as /api/engines describes them and audio only as /api/render returns it, so a
// new model shows up here without a line changed. Script and settings stay in this browser (localStorage); takes
// stay in memory until the page closes.
import { createElement, useEffect, useRef, useState } from "react";
import { AudioLines, AudioWaveform, Bot, ChevronsRight, CircleHelp, Copy, Download, FastForward, FolderOpen, Hourglass, LoaderCircle, Mic, Play, Plus, RefreshCw, Square, Tag, TextSelect, UserRound, type IconNode } from "lucide";
import { check } from "@rustybuns/util/guard";
import { getJson, parseJson, readJson } from "@rustybuns/util/http";
import { EngineList, ErrorReply, MAX_RENDER_CHARS, ScriptObject, readScript, type EngineInfo, type Segment, type Shape } from "../wire.ts";
import { SAMPLE } from "./sample.ts";
import { mountCommands } from "./commands.ts";
import { analyse, player } from "./player.ts";
import { Strip } from "./Strip.tsx";

interface Sound { url: string; peaks: number[]; dur: number }
interface Take extends Sound { id: number; text: string; engine: string; voice: string; whole: boolean }
interface Menu { x: number; y: number; seg: number; from: number; to: number }

const SAVE_KEY = "voxmodel:v1";

function load(): Segment[] {
  try { return check(ScriptObject, parseJson(localStorage.getItem(SAVE_KEY)))?.segments ?? SAMPLE; } catch { return SAMPLE; }
}

const sleepFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

export function Studio() {
  const [segs, setSegs] = useState<Segment[]>(SAMPLE);
  const [shape, setShape] = useState<Shape>("array");
  const [engines, setEngines] = useState<EngineInfo[]>([]);
  const [engine, setEngine] = useState("pacing");
  const [voice, setVoice] = useState("slow");
  const [takes, setTakes] = useState<Record<number, Take[]>>({});
  const [shown, setShown] = useState<Record<number, number>>({});
  const [busy, setBusy] = useState<number | null>(null);
  const [msg, setMsg] = useState("");
  const [menu, setMenu] = useState<Menu | null>(null);
  const [pauseScale, setPauseScale] = useState(1);
  const [playing, setPlaying] = useState<number | null>(null);
  const cache = useRef(new Map<string, Sound>());
  const nextId = useRef(1);
  const run = useRef(0); // bumps on every new playback, so an older one stops itself
  const audio = useRef<HTMLAudioElement | null>(null);
  const areas = useRef<(HTMLTextAreaElement | null)[]>([]);
  const live = useRef({ segs, engine, voice, takes, shown, engines, playing, pauseScale });
  live.current = { segs, engine, voice, takes, shown, engines, playing, pauseScale };

  useEffect(() => { setSegs(load()); void refresh(); }, []);
  useEffect(() => { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ segments: segs })); } catch { /* private mode */ } }, [segs]);

  async function refresh() {
    const got = await getJson("/api/engines", EngineList);
    if (!got) return setMsg("Couldn't read the engine list.");
    setEngines(got.engines);
    const cur = got.engines.find((e) => e.id === live.current.engine && e.ready) ?? got.engines.find((e) => e.ready);
    if (cur && cur.id !== live.current.engine) { setEngine(cur.id); setVoice(cur.voices[0]?.id ?? ""); }
    return got.engines;
  }

  /** The audio for these words in the current voice: from the cache, or rendered now. */
  async function soundFor(text: string, eng: string, v: string): Promise<Sound> {
    const key = `${eng}|${v}|${text}`;
    const hit = cache.current.get(key);
    if (hit) return hit;
    const res = await fetch("/api/render", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ engine: eng, voice: v, text }) });
    if (!res.ok) throw new Error((await readJson(res, ErrorReply))?.error ?? `Render failed (${res.status}).`);
    const blob = await res.blob();
    const sound = { url: URL.createObjectURL(blob), ...(await analyse(blob)) };
    cache.current.set(key, sound);
    return sound;
  }

  const shownTake = (seg: number, t = live.current.takes, s = live.current.shown): Take | undefined =>
    t[seg]?.find((x) => x.id === s[seg]) ?? t[seg]?.[0];

  /** Play one take from `from` seconds, moving its playhead. Resolves when it ends or something else starts. */
  async function playTake(seg: number, take: Take, from = 0, me = ++run.current): Promise<boolean> {
    audio.current?.pause();
    const a = new Audio(take.url);
    audio.current = a;
    a.currentTime = from;
    try { await a.play(); } catch { return false; }
    while (run.current === me && !a.ended && !a.paused) {
      player.set({ seg, take: take.id, phase: "audio", frac: a.duration ? a.currentTime / a.duration : 0 });
      await sleepFrame();
    }
    if (run.current === me) player.set(null);
    return run.current === me && a.ended;
  }

  /** Render words from one segment, keep the take, show it and play it. */
  async function renderTake(seg: number, text?: string, autoplay = true) {
    const full = (live.current.segs[seg]?.text ?? "").trim();
    const words = (text ?? full).trim();
    if (!words) return setMsg("Nothing to render.");
    if (words.length > MAX_RENDER_CHARS) return setMsg(`${words.length} characters; one render takes up to ${MAX_RENDER_CHARS}. Select less.`);
    setBusy(seg); setMsg(""); setMenu(null);
    try {
      const { engine: eng, voice: v } = live.current;
      const take: Take = { id: nextId.current++, text: words, engine: eng, voice: v, whole: words === full, ...(await soundFor(words, eng, v)) };
      setTakes((t) => ({ ...t, [seg]: [take, ...(t[seg] ?? [])].slice(0, 9) }));
      setShown((s) => ({ ...s, [seg]: take.id }));
      setBusy(null);
      if (autoplay) void playTake(seg, take);
      return take;
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally { setBusy(null); }
  }

  /** The take play-all uses: the shown one if it's this exact line in this voice, else a fresh render. */
  async function wholeTake(seg: number): Promise<Take | undefined> {
    const { segs: s, engine: eng, voice: v } = live.current;
    const text = (s[seg]?.text ?? "").trim();
    const fits = (t: Take | undefined) => t && t.text === text && t.engine === eng && t.voice === v;
    const cur = shownTake(seg);
    if (fits(cur)) return cur;
    const other = live.current.takes[seg]?.find(fits);
    if (other) { setShown((x) => ({ ...x, [seg]: other.id })); return other; }
    return (await renderTake(seg, undefined, false)) || undefined;
  }

  /** Every line from `from` on, each followed by its pause (scaled), the playhead running through both. */
  async function playAll(from = 0) {
    const me = ++run.current;
    setMenu(null); setMsg("");
    for (let i = from; i < live.current.segs.length && run.current === me; i++) {
      if (!live.current.segs[i]!.text.trim()) continue;
      setPlaying(i);
      const take = await wholeTake(i);
      if (!take || run.current !== me) break;
      if (!(await playTake(i, take, 0, me))) break;
      const wait = live.current.segs[i]!.pauseAfter * 1000 * live.current.pauseScale;
      const start = performance.now();
      while (run.current === me && performance.now() - start < wait) {
        player.set({ seg: i, take: take.id, phase: "pause", frac: (performance.now() - start) / wait });
        await sleepFrame();
      }
    }
    if (run.current === me) { player.set(null); setPlaying(null); }
  }

  function halt() { run.current++; audio.current?.pause(); player.set(null); setPlaying(null); }

  const edit = (i: number, patch: Partial<Segment>) => setSegs((s) => s.map((x, k) => (k === i ? { ...x, ...patch } : x)));

  function selection(i: number): string {
    const a = areas.current[i];
    return a ? a.value.slice(a.selectionStart, a.selectionEnd) : "";
  }

  function scriptJson(): string {
    return JSON.stringify(shape === "array" ? segs : { segments: segs }, null, 2);
  }

  async function openFile(f: File | undefined) {
    if (!f) return;
    const got = readScript(await f.text());
    if (!got) return setMsg(`${f.name} isn't a script: expected [{ "text", "pauseAfter", "tone" }, ...] or { "segments": [...] }.`);
    halt(); setSegs(got.segments); setShape(got.shape); setTakes({}); setShown({}); setMsg("");
  }

  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([scriptJson()], { type: "application/json" }));
    a.download = "script.json";
    a.click();
  }

  // The page's handle and Cmd+K: the same verbs for a person, an agent (WebMCP) and `bun run probe voxmodel`.
  useEffect(() => mountCommands({
    state: () => {
      const { segs: s, engine: e, voice: v, takes: t, engines: es, playing: p } = live.current;
      return { segments: s.length, engine: e, voice: v, playing: p, at: player.get(), engines: es.map((x) => ({ id: x.id, ready: x.ready, voices: x.voices.length })), takes: Object.fromEntries(Object.entries(t).map(([k, v2]) => [k, v2.map((x) => ({ id: x.id, text: x.text, seconds: Math.round(x.dur * 100) / 100, shown: shownTake(Number(k))?.id === x.id }))])) };
    },
    segment: (i) => live.current.segs[i] ?? null,
    render: async (i, text) => { const t = await renderTake(i, text); return t ? { take: t.id, text: t.text, engine: t.engine, voice: t.voice, seconds: t.dur } : { error: "not rendered" }; },
    setText: (i, text) => { if (!live.current.segs[i]) return false; edit(i, { text }); return true; },
    playAll: (from) => { void playAll(from); },
    stop: halt,
    refresh: async () => (await refresh())?.map((e) => ({ id: e.id, ready: e.ready, why: e.why })) ?? [],
    json: scriptJson,
  }), []);

  const cur = engines.find((e) => e.id === engine);
  const PAUSES = [{ v: 1, tip: "Pauses: real length" }, { v: 0.25, tip: "Pauses: a quarter" }, { v: 0, tip: "Pauses: none" }];
  const pauses = PAUSES.find((p) => p.v === pauseScale) ?? PAUSES[0]!;
  const copy = () => void navigator.clipboard.writeText(scriptJson()).then(() => setMsg(""), () => setMsg("Copy was refused."));

  return (
    <div className="studio" onClick={() => setMenu(null)}>
      <nav className="bar" aria-label="Tools">
        <div className="group" role="radiogroup" aria-label="Engine">
          {engines.map((e) => (
            <button key={e.id} type="button" role="radio" aria-checked={engine === e.id} aria-disabled={!e.ready}
              className={`ic${engine === e.id ? " on" : ""}${e.ready ? "" : " off"}`}
              data-tip={e.ready ? e.label : `${e.label}: ${e.why ?? "not ready"}`} aria-label={e.label}
              onClick={() => { if (!e.ready) return setMsg(e.why ?? `${e.label} isn't ready.`); setEngine(e.id); setVoice(e.voices[0]?.id ?? ""); setMsg(""); }}>
              <Icon node={ENGINE_ICONS[e.id] ?? Bot} />
            </button>
          ))}
          <button type="button" className="ic" data-tip="Check engines again" aria-label="Check engines again" onClick={() => void refresh()}><Icon node={RefreshCw} /></button>
        </div>
        <label className="voice" data-tip="Voice">
          <Icon node={UserRound} />
          <select value={voice} onChange={(ev) => setVoice(ev.target.value)} aria-label="Voice">
            {(cur?.voices ?? []).map((v) => <option key={v.id} value={v.id}>{v.label}</option>)}
          </select>
        </label>
        <div className="group">
          {playing === null
            ? <button type="button" className="ic go" data-tip="Play the whole script, with pauses" aria-label="Play all" onClick={() => void playAll(0)}><Icon node={Play} /></button>
            : <button type="button" className="ic go" data-tip="Stop" aria-label="Stop" onClick={halt}><Icon node={Square} /></button>}
          <button type="button" className="ic" data-tip={pauses.tip} aria-label={pauses.tip}
            onClick={() => setPauseScale(PAUSES[(PAUSES.indexOf(pauses) + 1) % PAUSES.length]!.v)}>
            <Icon node={pauseScale === 1 ? Hourglass : pauseScale === 0 ? FastForward : ChevronsRight} />
          </button>
        </div>
        <div className="group end">
          <label className="ic" data-tip="Open a script (.json)" aria-label="Open a script">
            <Icon node={FolderOpen} />
            <input type="file" accept=".json,application/json" onChange={(ev) => void openFile(ev.target.files?.[0])} />
          </label>
          <button type="button" className="ic" data-tip="Save script.json" aria-label="Save" onClick={download}><Icon node={Download} /></button>
          <button type="button" className="ic" data-tip="Copy the JSON" aria-label="Copy the JSON" onClick={copy}><Icon node={Copy} /></button>
          <span className="ic help" tabIndex={0} data-tip="Edit a line, then render it: you get its waveform and the pause after it. Select words and right-click to render just those. ⌘↵ renders, ⌘K lists everything." aria-label="Help"><Icon node={CircleHelp} /></span>
        </div>
      </nav>

      {msg ? <p className="msg" role="status">{msg}</p> : null}

      <section className="segs" aria-label="Script">
        {segs.map((s, i) => {
          const list = takes[i] ?? [];
          const take = shownTake(i, takes, shown);
          const stale = take && take.whole && take.text !== s.text.trim();
          return (
            <article key={i} className={`seg${playing === i ? " now" : ""}`}>
              <div className="top">
                <span className="n">{i + 1}</span>
                <textarea ref={(el) => { areas.current[i] = el; }} value={s.text} rows={Math.max(1, Math.ceil(s.text.length / 64))}
                  aria-label={`Line ${i + 1}`}
                  onChange={(ev) => edit(i, { text: ev.target.value })}
                  onKeyDown={(ev) => { if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") { ev.preventDefault(); void renderTake(i, selection(i) || undefined); } }}
                  onContextMenu={(ev) => { ev.preventDefault(); ev.stopPropagation(); const a = ev.currentTarget; setMenu({ x: ev.clientX, y: ev.clientY, seg: i, from: a.selectionStart, to: a.selectionEnd }); }} />
                <label className="tone" data-tip="Tone (saved with the line)">
                  <Icon node={Tag} />
                  <input value={s.tone ?? ""} placeholder="tone" aria-label="Tone" onChange={(ev) => edit(i, { tone: ev.target.value || undefined })} />
                </label>
              </div>
              <div className="line">
                <button type="button" className="ic play" disabled={!take} data-tip={take ? "Play this take" : "Render first"} aria-label="Play this take"
                  onClick={() => take && void playTake(i, take)}><Icon node={Play} /></button>
                <Strip seg={i} take={take} pause={s.pauseAfter} busy={busy === i}
                  onSeek={(f) => take && void playTake(i, take, f * take.dur)}
                  onPause={(n) => edit(i, { pauseAfter: n })} />
                <button type="button" className={`render${stale || !take ? " due" : ""}`} disabled={busy !== null}
                  data-tip={stale ? "The text changed since this take: render again" : "Render the selected words, or the whole line (⌘↵)"}
                  onClick={() => void renderTake(i, selection(i) || undefined)}>
                  <Icon node={busy === i ? LoaderCircle : AudioLines} spin={busy === i} />
                  <span>Render</span>
                </button>
              </div>
              {list.length > 1 || (take && !take.whole) ? (
                <div className="takes">
                  {list.length > 1 ? list.map((t, k) => (
                    <button key={t.id} type="button" className={`chip${t.id === take?.id ? " on" : ""}`}
                      data-tip={`${t.engine} · ${t.voice} · ${t.dur.toFixed(1)} s: “${t.text}”`} aria-label={`Take ${list.length - k}`}
                      onClick={() => { setShown((x) => ({ ...x, [i]: t.id })); void playTake(i, t); }}>{list.length - k}</button>
                  )) : null}
                  {take && !take.whole ? <q className="part">{take.text}</q> : null}
                </div>
              ) : null}
            </article>
          );
        })}
        <button type="button" className="ic add" data-tip="Add a line" aria-label="Add a line" onClick={() => setSegs((s) => [...s, { text: "", pauseAfter: 2 }])}><Icon node={Plus} /></button>
      </section>

      {menu ? (
        <div className="menu" style={{ left: menu.x, top: menu.y }} onClick={(ev) => ev.stopPropagation()} role="menu">
          <button type="button" role="menuitem" disabled={menu.from === menu.to}
            onClick={() => void renderTake(menu.seg, (segs[menu.seg]?.text ?? "").slice(menu.from, menu.to))}><Icon node={TextSelect} />Render selection</button>
          <button type="button" role="menuitem" onClick={() => void renderTake(menu.seg)}><Icon node={AudioLines} />Render whole line</button>
          <button type="button" role="menuitem" onClick={() => void playAll(menu.seg)}><Icon node={Play} />Play from here</button>
        </div>
      ) : null}
    </div>
  );
}

const ENGINE_ICONS: Record<string, IconNode> = { pacing: AudioWaveform, voxcpm2: Mic };

/** A Lucide icon as React elements. */
function Icon({ node, spin }: { node: IconNode; spin?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={spin ? "spin" : undefined}>
      {node.map(([tag, attrs], k) => createElement(tag, { key: k, ...attrs }))}
    </svg>
  );
}
