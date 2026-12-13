// Learn's map (owner, 2026-12-11): every path with lessons as a dot, how hard it is across (first steps to deep) and
// how much maths and engineering is in it up (hands-on and setup at the bottom). Where each sits is `sits` in
// src/paths.ts. A dot's pill keeps inside the plot: it hangs off its point by the point's own share of the width and
// height, so one at the right edge reads leftward. A press goes to that path's page (learn-board.ts). Plain HTML.
import { ICON, iconSvg, type LearnPath } from "./paths.ts";

export function pathMap(paths: readonly LearnPath[], finished: (p: LearnPath) => boolean, go: (p: LearnPath) => void): HTMLElement {
  const sec = document.createElement("section");
  sec.className = "lbm";
  sec.setAttribute("aria-label", "Where each path sits");
  sec.innerHTML = `<h3>Where each path sits</h3><p>Across: how deep it goes. Up: how much maths and engineering, against hands-on setup.</p>
    <div class="lbm-box"><span class="lbm-y" aria-hidden="true"><b>More maths</b><b>More hands-on</b></span>
    <div class="lbm-plot"></div><span class="lbm-x" aria-hidden="true"><b>First steps</b><b>Deep</b></span><ol class="lbm-key"></ol></div>`;
  const plot = sec.querySelector<HTMLElement>(".lbm-plot")!, key = sec.querySelector<HTMLElement>(".lbm-key")!;
  // narrow, the names would pile up: each dot shows its number and the key under the plot names it
  for (const [i, p] of paths.entries()) {
    const b = document.createElement("button"), done = finished(p), n = String(i + 1);
    b.type = "button"; b.className = done ? "lbm-dot done" : "lbm-dot";
    b.dataset.path = p.id; b.dataset.level = p.level; b.dataset.subject = p.subject;
    b.style.setProperty("--x", String(p.sits.hard)); b.style.setProperty("--y", String(p.sits.maths));
    b.innerHTML = `<i data-n="${n}">${done ? iconSvg(ICON.done, 12) : ""}</i><span class="lbm-name"></span>`;
    b.querySelector(".lbm-name")!.textContent = p.name;
    b.title = `${p.name}: ${p.level === "explore" ? "Explore" : "Path"}${done ? ", finished" : ""}`;
    b.addEventListener("click", () => go(p));
    plot.append(b);
    const li = document.createElement("li"), k = document.createElement("button");
    k.type = "button"; k.className = "lbm-key-item"; k.dataset.key = p.id;
    k.innerHTML = `<i>${n}</i>`; k.append(p.name);
    k.addEventListener("click", () => go(p));
    li.append(k); key.append(li);
  }
  return sec;
}
