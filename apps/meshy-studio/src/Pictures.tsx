// The Pictures step: the owner's queue.json, one Gemini batch picture per asset (half price),
// saved as <file>.png in 000_pictures_to_check. Every send shows its price and asks first.
// A redo goes to the top of the next batch, with a new prompt or an example picture.
import { useEffect, useState } from "react";
import { scrimProps } from "./scrim.ts";
import { KeyField } from "./Settings.tsx";
import { api, type Plan, type PicturesSummary, type Status } from "./api.ts";

const base64 = async (f: File) => {
  const b = new Uint8Array(await f.arrayBuffer());
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
};

export function PicturesPanel({ status, onClose, onStatus }: { status: Status; onClose: () => void; onStatus: () => void }) {
  const [sum, setSum] = useState<(PicturesSummary & { error?: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ask, setAsk] = useState<{ test: boolean; plan: Plan } | null>(null);
  const [redo, setRedo] = useState<{ file: string; prompt: string; example: File | null }>({ file: "", prompt: "", example: null });
  const run = (p: Promise<PicturesSummary & { error?: string }>) => p.then((s) => { setSum(s); setError(s.error ?? null); }, (e) => setError(e.message));

  useEffect(() => { run(api.pictures()); }, []);
  // While a batch is at Gemini, check on it now and then (each check is free).
  useEffect(() => {
    if (!sum?.batch) return;
    const t = setInterval(() => run(api.pictures()), 15_000);
    return () => clearInterval(t);
  }, [sum?.batch?.name]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && (ask ? setAsk(null) : onClose());
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [ask]);

  const send = (a: { test: boolean; plan: Plan }) => { setAsk(null); run(api.picturesSend(a.test, a.plan.dollars)); };
  const doRedo = async () => {
    const example = redo.example ? { name: redo.example.name, data: await base64(redo.example) } : undefined;
    await run(api.picturesRedo(redo.file.trim(), redo.prompt || undefined, example));
    setRedo({ file: "", prompt: "", example: null });
  };

  return (
    <div className="scrim center" {...scrimProps(onClose)}>
      <div className="modal plate pictures" role="dialog" aria-label="Pictures">
        <h2>Pictures</h2>
        <p className="muted small">One picture per asset, sent as a Gemini batch at half price (about $0.017 a picture). Each one lands in <code>{sum?.folder ?? "000_pictures_to_check"}</code> as <code>&lt;file&gt;.png</code>; move the good ones into 000 for Meshy. A picture already in the workspace is never sent again. No Meshy credits are used.</p>

        <h3>Gemini API key</h3>
        <KeyField service="gemini" status={status} onSaved={onStatus} />

        <h3>Queue</h3>
        <label className="row">
          <input type="file" accept=".json,application/json" aria-label="queue.json"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) run(api.picturesQueue(f).then((s) => { setError(s.loaded.dropped ? `${s.loaded.dropped} rows couldn't be read and were left out.` : null); return s; })); }} />
        </label>
        {sum && <p className="small">{sum.queued} in the queue · {sum.made} pictures made · {sum.full.left} to go</p>}

        {sum && <details>
          <summary>Prefaces</summary>
          <p className="muted small">Each prompt is the preface, the asset's description, then the style line. A queue file with its own prefaces or style line replaces these.</p>
          {(["character", "props", "suffix"] as const).map((k) => {
            const now = k === "suffix" ? sum.suffix : sum.prefaces[k];
            return (
              <label key={k} className="stack">
                <span className="small">{k === "character" ? "Characters (kind set)" : k === "props" ? "Everything else" : "Style line (after the description)"}</span>
                <textarea rows={k === "suffix" ? 2 : 3} defaultValue={now} key={now}
                  onBlur={(e) => e.target.value !== now && run(api.picturesPrefaces({ ...sum.prefaces, suffix: sum.suffix, [k]: e.target.value }))} />
              </label>
            );
          })}
        </details>}

        {sum?.batch ? (
          <p className="small" role="status">A {sum.batch.test ? "test " : ""}batch of {sum.batch.files.length} is at Gemini. Batches can take up to a day; this checks every 15 seconds while open.</p>
        ) : sum && (
          <div className="row">
            <button className="ghost" disabled={!sum.test.count || !status.hasGeminiKey} onClick={() => setAsk({ test: true, plan: sum.test })}>Test batch: {sum.test.label}</button>
            <button className="primary" disabled={!sum.full.count || !status.hasGeminiKey} onClick={() => setAsk({ test: false, plan: sum.full })}>Everything: {sum.full.label}</button>
          </div>
        )}
        {sum?.note && <p className="ok small">{sum.note}</p>}
        {sum && sum.misses.length > 0 && <p className="small">Missed (in the next batch): {sum.misses.map((m) => `${m.file} (${m.why})`).join(", ")}</p>}

        <details>
          <summary>Redo a picture{sum?.redos.length ? ` · ${sum.redos.length} waiting` : ""}</summary>
          <p className="muted small">Goes to the top of the next batch. The old picture stays beside it as &lt;file&gt;.miss.png.</p>
          <input placeholder="file, e.g. hero_knight" value={redo.file} onChange={(e) => setRedo({ ...redo, file: e.target.value })} aria-label="File to redo" />
          <textarea rows={3} placeholder="A new prompt (optional)" value={redo.prompt} onChange={(e) => setRedo({ ...redo, prompt: e.target.value })} aria-label="New prompt" />
          <label className="small">Example picture (optional) <input type="file" accept="image/png,image/jpeg" onChange={(e) => setRedo({ ...redo, example: e.target.files?.[0] ?? null })} /></label>
          <button className="ghost" disabled={!redo.file.trim()} onClick={doRedo}>Redo next batch</button>
        </details>

        {error && <p className="error small" role="alert">{error}</p>}
        <div className="row end">
          <button className="ghost" onClick={() => api.reveal("pictures")}>Show folder</button>
          <button className="ghost" onClick={onClose}>Close</button>
        </div>
      </div>

      {ask && (
        <div className="scrim center" {...scrimProps(() => setAsk(null))}>
          <div className="modal plate" role="dialog" aria-label="Confirm pictures">
            <h2>Send {ask.plan.label}?</h2>
            <p className="small">{ask.test ? "A test batch: a spread across kinds, redos first." : "Every picture not made yet, redos first."} Billed by Google to the key's project, not Meshy.</p>
            <div className="row end">
              <button className="ghost" onClick={() => setAsk(null)} autoFocus>Not now</button>
              <button className="primary" onClick={() => send(ask)}>Send for {ask.plan.label.split(", ")[1]}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
