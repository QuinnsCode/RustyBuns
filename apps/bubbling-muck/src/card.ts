// A card opened up: the question, its answers as pictures, and the two ways to steer. And the list of what you steered.
import { picture, sketch } from "./draw.ts";
import { inWords, type Act, type Item, type Muck } from "./muck.ts";

type Kid = Node | string | null | undefined | false;
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter((k): k is Node | string => !!k));
  return e;
}
const button = (textContent: string, className: string, onclick: () => void) => el("button", { type: "button", textContent, className, onclick });

/** What happens to an act: false when it could not be saved. */
export type Doing = (a: Act) => Promise<boolean>;

/** A note started and not yet used, by decision: closing a card by mistake loses nothing. */
const drafts = new Map<string, string>();

export function openCard(box: HTMLDialogElement, i: Item, o: { muck: Muck; say: string; from?: { x: number; y: number }; act: Doing }): void {
  const { d } = i;
  let on = i.steer?.answer ?? null, busy = false;
  const problem = el("p", { className: "say" }, o.say);
  problem.setAttribute("role", "status");
  const note = el("textarea", { id: "note", maxLength: 4000, value: drafts.get(d.id) ?? i.steer?.note ?? "" });
  const send = async (a: Act) => {
    if (busy) return;
    busy = true;
    const ok = await o.act(a);
    busy = false;
    if (ok) { drafts.delete(d.id); box.close(); } else problem.textContent = "Not saved. Is the muck's server still running? Press again when it is.";
  };
  const answer = () => on ?? (note.value.trim() ? "own" : d.options.length ? null : "seen");
  const steer = (reach: "now" | "rule") => { const a = answer(); if (a) void send({ do: "steer", id: d.id, answer: a, reach, asked: i.asked, ...(note.value.trim() ? { note: note.value.trim() } : {}), at: Date.now() }); };
  const now = button("", "go", () => steer("now")), rule = button("Make it a rule", "go rule", () => steer("rule"));
  const opens = (k: string) => o.muck.items.filter((x) => x.state === "behind" && x.d.after?.id === d.id && x.d.after.in.includes(k)).length;
  const tiles = d.options.map((a) => {
    const n = opens(a.k);
    const t = el("button", { type: "button", className: "tile", onclick: () => { on = on === a.k ? null : a.k; draw(); } },
      a.img ? el("img", { src: a.img, alt: "" }) : a.draw ?? sketch(a.s) ? picture(a.draw ?? sketch(a.s) ?? "") : null, el("b", {}, a.s),
      el("p", {}, [a.t, n ? `Opens ${n} more.` : ""].filter(Boolean).join(" ")), a.k === d.pick && el("em", {}, `${d.by ?? "Agent"} leans here`));
    return { k: a.k, t };
  });
  const grid = el("div", { className: "tiles" }, ...tiles.map((t) => t.t));
  grid.style.setProperty("--n", String(tiles.length === 4 ? 2 : tiles.length || 1));
  const draw = () => {
    for (const { k, t } of tiles) t.setAttribute("aria-pressed", String(k === on));
    grid.classList.toggle("on", on !== null);
    const a = answer();
    now.disabled = rule.disabled = !a;
    rule.hidden = a === "seen";
    now.textContent = a === "seen" ? "Seen it" : "Steer now";
  };
  note.oninput = () => { drafts.set(d.id, note.value); draw(); };
  box.replaceChildren(
    el("div", { className: "head" }, el("b", {}, d.area), el("span", {}, d.level), d.by && el("span", {}, `from ${d.by}`), button("Close", "x", () => box.close())),
    el("h2", { id: "q", tabIndex: -1, autofocus: true }, d.q), d.why ? el("p", { className: "why" }, d.why) : "",
    el("p", { className: "up" }, `Up here because ${i.because.join(", ")}.`),
    ...(i.was !== undefined ? [el("p", { className: "why" }, `Before it changed, you answered: ${i.was || "seen"}`)] : []),
    ...(d.link ? [el("p", {}, el("a", { href: d.link, target: "_blank", rel: "noopener", textContent: "Look at it" }))] : []),
    ...(tiles.length ? [grid] : []), ...(d.pickWhy ? [el("p", { className: "why" }, `${d.by ?? "Agent"}: ${d.pickWhy}`)] : []),
    el("label", { className: "note" }, tiles.length ? "Say it your way, or add to your pick" : "Anything to say about it?", note),
    el("div", { className: "acts" }, now, rule, button("Sink it", "quiet", () => void send({ do: "sink", id: d.id, at: Date.now() }))),
    el("p", { className: "say" }, "Steer now settles this one. A rule also tells agents not to ask again about ones like it. Sink pushes it down for later."), problem);
  box.onkeydown = (e) => {
    if (e.target === note || e.metaKey || e.ctrlKey || e.altKey) return;
    const t = tiles[Number(e.key) - 1];
    if (t) { on = t.k; draw(); } else if (e.key === "n") steer("now"); else if (e.key === "r" && !rule.hidden) steer("rule"); else if (e.key === "s") void send({ do: "sink", id: d.id, at: Date.now() });
  };
  box.onclick = (e) => { if (e.target === box) { const r = box.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) box.close(); } };
  draw();
  box.showModal();
  box.scrollTop = 0;
  const r = box.getBoundingClientRect();
  box.style.transformOrigin = o.from ? `${o.from.x - r.left}px ${o.from.y - r.top}px` : "";
}

export function openLog(box: HTMLDialogElement, m: Muck, doing: Doing): void {
  const row = (i: Item) => el("div", { className: "done" }, el("div", {}, inWords(i) || "Seen", el("span", {}, `${i.d.area}: ${i.d.q}`)),
    button("Undo", "quiet", () => void doing({ do: "undo", id: i.d.id, at: Date.now() }).then((ok) => { if (ok) box.close(); })));
  const once = m.items.filter((i) => i.steer?.reach === "now"), pulls = [...m.pull].sort((a, b) => b[1] - a[1]);
  const list = (title: string, items: Item[]) => (items.length ? [el("h3", {}, title), ...items.map(row)] : []);
  box.replaceChildren(
    el("div", { className: "head" }, "What you steered", button("Close", "x", () => box.close())),
    el("h2", { id: "log-h" }, m.rules.length + once.length ? `${m.rules.length + once.length} steered, ${m.rules.length} of them rules` : "You haven’t steered anything yet"),
    ...(pulls.length ? [el("h3", {}, "How hard each place pulls up"), el("p", { className: "why" }, "Overrule agents somewhere and what is left there presses harder. Agree with them and it presses less."), ...pulls.map(([k, n]) => {
      const bar = el("i");
      bar.style.width = `${(n / 1.8) * 100}%`;
      return el("div", { className: "pull" }, k.replace("/", ", "), el("div", {}, bar));
    })] : []),
    ...list("Rules agents follow from here on", m.rules), ...list("This once", once));
  box.showModal();
}
