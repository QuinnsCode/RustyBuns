// The settings panel: the Meshy key, spend guards, and where finished models go.
import { useEffect, useState } from "react";
import { scrimProps } from "./scrim.ts";
import { api, type Engine, type Settings, type Status, type Summary, type UsageRecord } from "./api.ts";

const QUEUE_LIMITS: [string, number][] = [["Pro", 10], ["Studio", 20], ["Premium", 30], ["Ultra", 100]];

const ENGINES: { id: Engine; name: string; hint: string }[] = [
  { id: "unity", name: "Unity", hint: "Pick a folder under your project's Assets, e.g. Assets/Meshy. Unity imports .glb with the glTFast package (com.unity.cloud.gltfast)." },
  { id: "unreal", name: "Unreal", hint: "Pick a folder under your project's Content, e.g. Content/Meshy. Unreal 5 imports .glb through Interchange; with Auto Reimport on (Editor Preferences → Loading & Saving) new files come in by themselves, otherwise drag them in." },
  { id: "blender", name: "Blender", hint: "Any folder. Ready cards also get an Open in Blender button that loads the models into an empty scene." },
  { id: "folder", name: "Any folder", hint: "A shared drive, or another tool's import folder." },
];

/** The two keys this app keeps, each the same way. */
const SERVICES = {
  meshy: {
    name: "Meshy", env: "MESHY_API_KEY", has: (s: Status) => s.hasKey, fromEnv: (s: Status) => s.keyFromEnv,
    save: async (k: string) => { const { balance } = await api.setKey(k); return { balance, text: `Key works. ${balance.toLocaleString()} credits on the account.` }; },
    forget: api.forgetKey,
    help: <>Get a key at <a href="https://www.meshy.ai/settings/api" target="_blank" rel="noreferrer">meshy.ai, under Settings, then API</a>. It stays on this computer and is only ever sent to Meshy.</>,
  },
  gemini: {
    name: "Gemini", env: "GEMINI_API_KEY", has: (s: Status) => s.hasGeminiKey, fromEnv: (s: Status) => s.geminiKeyFromEnv,
    save: async (k: string) => { await api.setGeminiKey(k); return { balance: -1, text: "Key works. Pictures are billed to its Google project." }; },
    forget: api.forgetGeminiKey,
    help: <>For the Pictures step only. Get a key with billing on at <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">aistudio.google.com</a>. It stays on this computer and is only ever sent to Gemini.</>,
  },
};

/** The key goes in and never comes back out: masked, never prefilled, no reveal button. */
export function KeyField({ status, onSaved, service = "meshy" }: { status: Status; onSaved: (balance: number) => void; service?: keyof typeof SERVICES }) {
  const sv = SERVICES[service];
  const hasKey = sv.has(status);
  const [key, setKey] = useState("");
  const [replacing, setReplacing] = useState(!hasKey);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { setReplacing(!hasKey); }, [hasKey]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { balance, text } = await sv.save(key);
      setMsg({ ok: true, text });
      setReplacing(false);
      onSaved(balance);
    } catch (err) { setMsg({ ok: false, text: (err as Error).message }); }
    setKey("");
    setBusy(false);
  };

  return (
    <div className="keyfield">
      {hasKey && !replacing ? (
        <div className="row">
          <span className="sealed" aria-label="API key saved and hidden">●●●●●●●●●●●●●●●●</span>
          <span className="tag ok">{sv.fromEnv(status) ? `From ${sv.env}` : "Saved · hidden"}</span>
          {!sv.fromEnv(status) && <>
            <button className="ghost small" onClick={() => setReplacing(true)}>Replace</button>
            <button className="ghost small" onClick={() => sv.forget().then(() => onSaved(-1))}>Remove</button>
          </>}
        </div>
      ) : (
        <form className="row" onSubmit={save}>
          <input type="password" name={`${service}-key`} placeholder={`Paste your ${sv.name} API key`} value={key} onChange={(e) => setKey(e.target.value)}
            autoComplete="off" spellCheck={false} data-1p-ignore data-lpignore="true" data-form-type="other" aria-label={`${sv.name} API key`} />
          <button className="primary" disabled={!key || busy}>{busy ? "Checking…" : "Check and save"}</button>
          {hasKey && <button type="button" className="ghost" onClick={() => { setReplacing(false); setKey(""); }}>Keep the old one</button>}
        </form>
      )}
      {msg && <p className={msg.ok ? "ok small" : "error small"} role="status">{msg.text}</p>}
      <p className="muted small">{sv.help}</p>
    </div>
  );
}

export function SettingsPanel({ status, sum, balance, onClose, onStatus, onSummary, onBalance }: {
  status: Status; sum: Summary; balance: number | null; onClose: () => void;
  onStatus: () => void; onSummary: (s: Summary) => void; onBalance: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [engine, setEngine] = useState<Engine>((sum.sync ?? sum.pendingSync)?.engine ?? "unity");
  const [dir, setDir] = useState((sum.sync ?? sum.pendingSync)?.dir ?? "");
  const s = status.settings;
  const set = (patch: Partial<Settings>) => api.settings(patch).then(onStatus, (e) => setError(e.message));
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, []);

  const pick = async () => {
    const r = await api.pick(`Pick the ${ENGINES.find((e) => e.id === engine)!.name} folder for finished models`).catch(() => null);
    if (r?.dir) setDir(r.dir);
    else if (r && !r.supported) setError("No system folder dialog here: type the path instead.");
  };
  const connect = () => api.sync(dir, engine).then((x) => { onSummary(x); setError(null); }, (e) => setError(e.message));

  return (
    <div className="scrim" {...scrimProps(onClose)}>
      <aside className="drawer plate" role="dialog" aria-label="Settings">
        <header className="row">
          <h2>Settings</h2>
          <button className="ghost small" onClick={onClose} aria-label="Close settings">Close</button>
        </header>
        {error && <p className="error small" role="alert">{error}</p>}

        <section>
          <h3>Meshy API key</h3>
          <KeyField status={status} onSaved={() => { onStatus(); onBalance(); }} />
          <h3>Gemini API key</h3>
          <KeyField service="gemini" status={status} onSaved={onStatus} />
        </section>

        <section>
          <h3>Spending</h3>
          <div className="gauge">
            <span className="label">Balance</span>
            <strong className="credits">{balance === null ? "…" : balance.toLocaleString()}</strong>
            <span className="label">credits</span>
            <button className="ghost small" onClick={onBalance}>Refresh</button>
          </div>
          <p className="muted small">Spent in this workspace so far: {sum.spent.toLocaleString()} credits.</p>
          <label className="check">
            <input type="checkbox" checked={s.confirmSends} onChange={(e) => set({ confirmSends: e.target.checked })} />
            Show the cost and ask before every send
          </label>
          <label className="row">
            <span>Batch limit</span>
            <input type="number" min={0} step={10} defaultValue={s.batchCap} key={s.batchCap} className="num"
              onBlur={(e) => Number(e.target.value) !== s.batchCap && set({ batchCap: Number(e.target.value) })} />
            <span className="muted small">credits per send (0 = none). The app refuses bigger sends, and any send over your balance.</span>
          </label>
          <label className="row">
            <span>Plan queue</span>
            <select value={s.maxQueued} onChange={(e) => set({ maxQueued: Number(e.target.value) })}>
              {QUEUE_LIMITS.map(([n, v]) => <option key={v} value={v}>{n}: {v} at once</option>)}
            </select>
          </label>
        </section>

        <Usage />

        <section>
          <h3>Game engine</h3>
          <p className="muted small">Finished models are also copied here, keeping your folders, and re-copied when you resize or rename them.</p>
          <div className="seg" role="radiogroup" aria-label="Engine">
            {ENGINES.map((e) => (
              <button key={e.id} role="radio" aria-checked={engine === e.id} className={engine === e.id ? "on" : ""} onClick={() => setEngine(e.id)}>{e.name}</button>
            ))}
          </div>
          <p className="small hint">{ENGINES.find((e) => e.id === engine)!.hint}</p>
          <div className="row">
            <input className="grow" value={dir} onChange={(e) => setDir(e.target.value)} placeholder="/path/to/MyGame/Assets/Meshy" aria-label="Engine folder" />
            <button className="ghost" onClick={pick}>Choose…</button>
          </div>
          <div className="row">
            <button className="primary" disabled={!dir} onClick={connect}>{sum.sync ? "Update" : "Connect"}</button>
            {sum.sync && <button className="ghost" onClick={() => api.syncOff().then(onSummary)}>Disconnect</button>}
          </div>
          {sum.pendingSync && <p className="warn small" role="status">This workspace's settings copy finished models to <code>{sum.pendingSync.dir}</code>. That folder wasn't picked on this computer, so nothing is copied there until you Connect.</p>}
          {sum.sync && <p className="ok small">Copying to {ENGINES.find((e) => e.id === sum.sync!.engine)?.name}: <code>{sum.sync.dir}</code></p>}
          <p className="muted small">Blender: {status.blender ? "found on this computer." : "not found. Install it, or set BLENDER_PATH."}</p>
        </section>
      </aside>
    </div>
  );
}

/** Meshy's own record of billed tasks (Studio and Enterprise plans), newest first. */
function Usage() {
  const [rows, setRows] = useState<UsageRecord[] | null>(null);
  const [days, setDays] = useState(30);
  const [error, setError] = useState<string | null>(null);
  const load = () => {
    const end = new Date();
    api.usage({ page_size: "100", start_time: new Date(end.getTime() - days * 864e5).toISOString(), end_time: end.toISOString() })
      .then((r) => { setRows(r); setError(null); }, (e) => setError(e.message));
  };
  const total = rows?.reduce((n, r) => n + r.consumed_credits, 0) ?? 0;
  const byEndpoint = new Map<string, number>();
  for (const r of rows ?? []) byEndpoint.set(r.endpoint, (byEndpoint.get(r.endpoint) ?? 0) + r.consumed_credits);
  return (
    <section>
      <h3>Usage history</h3>
      <div className="row">
        <select value={days} onChange={(e) => setDays(Number(e.target.value))}>{[1, 7, 30, 90, 365].map((d) => <option key={d} value={d}>Last {d} day{d === 1 ? "" : "s"}</option>)}</select>
        <button className="ghost small" onClick={load}>{rows ? "Refresh" : "Show"}</button>
      </div>
      {error && <p className="muted small">{error}</p>}
      {rows && <>
        <p className="small"><strong className="credits">{total.toLocaleString()}</strong> credits over {rows.length} task{rows.length === 1 ? "" : "s"}{rows.length === 100 ? " (the latest 100)" : ""}.</p>
        <table className="bill">
          <tbody>{[...byEndpoint].sort((a, b) => b[1] - a[1]).map(([e, n]) => <tr key={e}><td>{e}</td><td /><td className="n">{n}</td></tr>)}</tbody>
        </table>
      </>}
    </section>
  );
}
