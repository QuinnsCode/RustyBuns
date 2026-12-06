// The colour scheme picker: the presets as swatch buttons (one, two and three colours), then Customise: your own main
// colour and any one track's. In QDAW's Session pop-up (ui/App.tsx) and the Green Room's Colours dialog (green-room.ts).
import "./scheme-picker.css";
import { mainOf, PRESETS, trackShades, withTrack, type Scheme } from "./scheme.ts";
import type { SchemeKeeper } from "./scheme-client.ts";

const GROUPS = [[1, "One colour"], [2, "Two colours"], [3, "Three colours"]] as const;
// lucide (ISC): rotate-ccw
const RESET = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>';

/** The picker for `keeper`'s scheme. `tracks` names the tracks that can take their own colour (none: no track row). */
export function schemePicker(keeper: SchemeKeeper, tracks: () => readonly string[] = () => []): { el: HTMLElement; stop(): void } {
  const el = document.createElement("div");
  el.className = "qs-scheme";
  const chips = (cs: readonly string[]) => `<span class="chips">${cs.map((c) => `<i style="background:${c}"></i>`).join("")}</span>`;
  el.innerHTML = GROUPS.map(([n, word]) => `<p class="qs-scheme-h">${word}</p><div class="qs-scheme-row">${PRESETS.filter((p) => p.colors.length === n)
    .map((p) => `<button type="button" class="qs-preset" data-preset="${p.id}" aria-pressed="false" title="${p.name}">${chips(p.colors)}<span>${p.name}</span></button>`).join("")}</div>`).join("") +
    `<p class="qs-scheme-h">Customise</p>
    <div class="qs-scheme-own"><label>Main colour <input type="color" class="qs-main"></label><button type="button" class="qs-reset qs-main-reset" aria-label="Main colour back to the scheme's" title="Back to the scheme's">${RESET}</button></div>
    <div class="qs-scheme-own qs-scheme-track"><label>Track <select class="qs-track"></select></label><input type="color" class="qs-track-color" aria-label="That track's colour"><button type="button" class="qs-reset qs-track-reset" aria-label="Track back to the scheme's colour" title="Back to the scheme's">${RESET}</button></div>`;
  const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const main = $<HTMLInputElement>(".qs-main"), pick = $<HTMLSelectElement>(".qs-track"), trackColor = $<HTMLInputElement>(".qs-track-color");

  const draw = (s: Scheme) => {
    for (const b of el.querySelectorAll<HTMLButtonElement>(".qs-preset")) b.setAttribute("aria-pressed", String(b.dataset.preset === s.preset));
    main.value = mainOf(s);
    $(".qs-main-reset").hidden = !s.main;
    const names = tracks();
    $(".qs-scheme-track").hidden = !names.length;
    if (!names.length) return;
    const at = Math.min(Number(pick.value) || 0, names.length - 1);
    if (pick.options.length !== names.length || [...pick.options].some((o, i) => o.text !== names[i])) {
      pick.replaceChildren(...names.map((n, i) => new Option(n || `Track ${i + 1}`, String(i))));
    }
    pick.value = String(at);
    trackColor.value = trackShades(s, Math.max(12, names.length))[at]!;
    $(".qs-track-reset").hidden = !s.tracks.some((t) => t.i === at);
  };

  el.addEventListener("click", (e) => {
    const b = e.target instanceof Element ? e.target.closest<HTMLButtonElement>(".qs-preset") : null;
    // a new scheme starts from its own colours: the main colour and tracks you set for the last one go
    const preset = PRESETS.find((p) => p.id === b?.dataset.preset)?.id;
    if (preset) keeper.set({ preset, main: "", tracks: [] });
  });
  main.addEventListener("input", () => keeper.set({ ...keeper.now(), main: main.value }));
  $(".qs-main-reset").addEventListener("click", () => keeper.set({ ...keeper.now(), main: "" }));
  pick.addEventListener("change", () => draw(keeper.now()));
  trackColor.addEventListener("input", () => keeper.set(withTrack(keeper.now(), Number(pick.value), trackColor.value)));
  $(".qs-track-reset").addEventListener("click", () => keeper.set(withTrack(keeper.now(), Number(pick.value), null)));

  draw(keeper.now());
  const stop = keeper.on(draw);
  return { el, stop };
}
