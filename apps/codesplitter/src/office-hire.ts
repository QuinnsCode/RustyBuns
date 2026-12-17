// The office's hire panel (#3423, Full Circle step 6): the one way a maker hires an agent onto a codeSplitter repo from
// the browser. The 3D client's own hire seats a worker with no repo (it predates codeSplitter), and a desk's agent run
// starts only from POST /api/office/<floor> (office.ts hireRun), so this panel is that POST: pick one of your repos, a
// file and a task, and a desk takes it. It then lists the floor's desks with their runs, polling the floor's GET (a
// second socket would put a second you in the room), shows what each agent said, and links a finished run's change to
// its file page, where the batch waits as a ghost diff to accept or throw away. office-client.ts adds it to the page.
//
// It is plain DOM over the 3D canvas, opened from a corner button, and it polls only while it is open.

/** The panel's markup and style, put before </body> of the office's index.html, and its script's tag. */
export const HIRE_PANEL = `<style>
#cs-hire-open{position:fixed;left:12px;top:62px;z-index:20;display:flex;align-items:center;gap:6px;padding:8px 12px;border:0;border-radius:8px;background:#1f2328;color:#fff;font:600 14px system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px #0006}
#cs-hire{position:fixed;left:12px;top:106px;z-index:20;width:min(360px,calc(100vw - 24px));max-height:calc(100vh - 180px);overflow:auto;padding:14px;border-radius:10px;background:#1f2328f2;color:#e6edf3;font:14px/1.45 system-ui,sans-serif;box-shadow:0 4px 18px #0008}
#cs-hire[hidden]{display:none}
#cs-hire h2{margin:0 0 10px;font-size:16px}
#cs-hire label{display:block;margin:8px 0 3px;color:#9da7b3;font-size:12px}
#cs-hire select,#cs-hire input,#cs-hire textarea{box-sizing:border-box;width:100%;padding:7px 8px;border:1px solid #3d444d;border-radius:6px;background:#0d1117;color:#e6edf3;font:inherit}
#cs-hire textarea{min-height:64px;resize:vertical}
#cs-hire button{padding:7px 12px;border:0;border-radius:6px;background:#e8590c;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer}
#cs-hire button.ghost{background:#3d444d}
#cs-hire button:disabled{opacity:.6;cursor:default}
#cs-hire .row{display:flex;gap:8px;align-items:center;margin-top:10px}
#cs-hire .say{min-height:1em;margin:8px 0 0;color:#ffa198;font-size:13px}
#cs-hire .desk{margin-top:10px;padding:10px;border-radius:8px;background:#0d1117}
#cs-hire .desk b{font-size:14px}
#cs-hire .muted{color:#9da7b3;font-size:12px}
#cs-hire pre{margin:6px 0 0;max-height:120px;overflow:auto;white-space:pre-wrap;word-break:break-word;font:12px/1.4 ui-monospace,monospace;color:#c9d1d9}
#cs-hire a{color:#ffa657}
#cs-hire svg{width:16px;height:16px;vertical-align:-3px}
</style>
<button id="cs-hire-open" type="button" aria-expanded="false" aria-controls="cs-hire"><i data-lucide="user-plus"></i>Hire on a repo</button>
<section id="cs-hire" hidden aria-label="Hire an agent on a repo">
  <h2>Hire an agent on a repo</h2>
  <form id="cs-hire-form">
    <label for="cs-hire-repo">Repo</label><select id="cs-hire-repo" required></select>
    <label for="cs-hire-path">File it works on</label><input id="cs-hire-path" list="cs-hire-files" required placeholder="src/app.js" autocomplete="off"><datalist id="cs-hire-files"></datalist>
    <label for="cs-hire-task">Task</label><textarea id="cs-hire-task" required placeholder="What should it change?"></textarea>
    <div class="row"><button id="cs-hire-go" type="submit">Hire</button><span class="muted" id="cs-hire-free"></span></div>
    <p class="say" id="cs-hire-say" role="status"></p>
  </form>
  <div id="cs-hire-desks"></div>
</section>
<script src="/vendor/lucide.min.js"></script>
<script src="/office/hire.js"></script>`;

/** The panel's script, served beside it as /office/hire.js: the page's CSP lets no inline script run. */
export const HIRE_JS = `(() => {
  const $ = (id) => document.getElementById(id), panel = $("cs-hire"), open = $("cs-hire-open");
  const floor = new URLSearchParams(location.search).get("floor") || "main", at = "/api/office/" + encodeURIComponent(floor);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const icons = () => window.lucide && window.lucide.createIcons();
  const call = async (u, body) => {
    const r = await fetch(u, body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {});
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "codeSplitter said " + r.status);
    return j;
  };
  // Typing here mustn't walk your avatar around the room.
  for (const k of ["keydown", "keyup", "keypress"]) panel.addEventListener(k, (e) => e.stopPropagation());

  let me = null, timer = 0;
  const say = (t) => { $("cs-hire-say").textContent = t || ""; };
  async function repos() {
    me = me || (await call("/api/office/whoami")).me.account.name;
    const list = (await call("/api/users/" + encodeURIComponent(me))).repos || [];
    $("cs-hire-repo").innerHTML = list.length ? list.map((r) => '<option value="' + esc(r.owner + "/" + r.name) + '">' + esc(r.owner + "/" + r.name) + "</option>").join("")
      : '<option value="">Make a repo in codeSplitter first</option>';
    await files();
  }
  async function files() {
    const repo = $("cs-hire-repo").value;
    if (!repo) return;
    const t = await call("/api/repos/" + repo + "/tree?path=").catch(() => ({ entries: [] }));
    $("cs-hire-files").innerHTML = (t.entries || []).filter((e) => e.type !== "dir").map((e) => '<option value="' + esc(e.path) + '">').join("");
  }
  const review = (r) => "/#/f/" + encodeURIComponent(r.owner) + "/" + encodeURIComponent(r.repo) + "/" + encodeURIComponent(r.path);
  const said = { running: "working", done: "done: its change waits for you", failed: "failed", stopped: "stopped" };
  async function desks() {
    const f = await call(at);
    const mine = f.workers.filter((w) => w.run);
    $("cs-hire-free").textContent = f.desks.filter((d) => !d.workerId).length + " desks free";
    $("cs-hire-desks").innerHTML = mine.map((w) => '<div class="desk" data-worker="' + esc(w.id) + '"><b>' + esc(w.name) + "</b> "
      + '<span class="muted">' + esc(w.deskId.replace("desk-", "desk ")) + " · " + esc(w.run.owner + "/" + w.run.repo) + " · " + esc(w.run.path) + "</span>"
      + '<div class="muted"><i data-lucide="' + (w.run.status === "running" ? "loader" : w.run.status === "done" ? "check" : "circle-alert") + '"></i> ' + esc(said[w.run.status]) + (w.run.branch ? " on " + esc(w.run.branch) : "") + "</div>"
      + (w.run.output ? "<pre>" + esc(w.run.output) + "</pre>" : "")
      + '<div class="row">' + (w.run.status === "done" ? '<a href="' + review(w.run) + '" target="_blank" rel="noopener"><i data-lucide="file-diff"></i> Review the change</a>' : "")
      + '<button type="button" class="ghost" data-home="' + esc(w.id) + '">Send home</button></div></div>').join("");
    icons();
  }
  const tick = () => desks().catch((e) => say(e.message));
  function show(on) {
    panel.hidden = !on;
    open.setAttribute("aria-expanded", String(on));
    clearInterval(timer);
    if (!on) return;
    repos().catch((e) => say(e.message));
    tick();
    timer = setInterval(tick, 2500);
  }
  open.addEventListener("click", () => show(panel.hidden));
  $("cs-hire-repo").addEventListener("change", () => files());
  $("cs-hire-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const go = $("cs-hire-go");
    go.disabled = true; say("");
    try {
      await call(at, { t: "worker.spawn", repo: $("cs-hire-repo").value, path: $("cs-hire-path").value.trim(), prompt: $("cs-hire-task").value.trim() });
      $("cs-hire-task").value = "";
      await desks();
    } catch (err) { say(err.message); } finally { go.disabled = false; }
  });
  $("cs-hire-desks").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-home]");
    if (!b) return;
    b.disabled = true;
    await call(at, { t: "worker.kill", workerId: b.dataset.home }).catch((err) => say(err.message));
    tick();
  });
  icons();
})();
`;
