// The Book's voice on the trail (#7209), in blood ink and with no bubble: a red-brown thread bleeds out of the Book's
// edge (the Compendium button in the world HUD), runs up to the head of the screen, and the line is written there a few
// words at a time in wet strokes that drip. Then it dries darker and fades. It lies over play and pauses nothing. It
// sits in the band above your fighter, clear of the stick and the HUD, and takes no clicks. src/chatter.ts says when
// and what; this only draws, and asks `scratch` for the quill's sound (src/quill.ts).
const WORDS_A_BEAT = 3, BEAT_MS = 420, DRY_MS = 2600, FADE_MS = 1400, BLEED_MS = 650;

export function bleed(from: () => HTMLElement | null, scratch: (strokes: number, stepMs: number) => void) {
  const root = Object.assign(document.createElement("div"), { className: "bleed", hidden: true });
  root.setAttribute("role", "status"); root.setAttribute("aria-live", "polite");
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), thread = document.createElementNS("http://www.w3.org/2000/svg", "path");
  svg.classList.add("bleed-thread"); svg.setAttribute("aria-hidden", "true"); svg.append(thread);
  const text = Object.assign(document.createElement("p"), { className: "bleed-line" });
  root.append(svg, text);
  document.body.append(root);
  let timers: number[] = [];
  const later = (ms: number, f: () => void) => { timers.push(window.setTimeout(f, ms)); };
  function stop() { for (const t of timers) clearTimeout(t); timers = []; root.hidden = true; root.classList.remove("dry", "gone"); }

  return {
    get speaking() { return !root.hidden; },
    /** Write `line`. A line already up is wiped first. */
    say(line: string) {
      stop();
      const words = line.split(/\s+/).filter(Boolean);
      text.replaceChildren(...words.flatMap((w, i) => {
        const s = Object.assign(document.createElement("span"), { textContent: w });
        s.style.animationDelay = `${BLEED_MS + Math.floor(i / WORDS_A_BEAT) * BEAT_MS}ms`;
        if (i % 5 === 3 || i === words.length - 1) s.classList.add("drip"); // a word now and then runs down
        return i ? [" ", s] : [s]; // real spaces between the words, so a screen reader hears a sentence
      }));
      root.hidden = false;
      // the thread: from the Book's edge to the line's first word, a wet curve
      const b = from()?.getBoundingClientRect(), t = text.getBoundingClientRect();
      if (b && b.width) {
        svg.setAttribute("viewBox", `0 0 ${innerWidth} ${innerHeight}`);
        const x0 = b.left < innerWidth / 2 ? b.right : b.left, y0 = b.top + b.height / 2, x1 = b.left < innerWidth / 2 ? t.left : t.right, y1 = t.bottom;
        thread.setAttribute("d", `M${x0},${y0} C${x0 + (x1 - x0) * 0.1},${y0 - 120} ${x1},${y1 + 140} ${x1},${y1}`);
        const len = thread.getTotalLength?.() ?? 1200;
        thread.style.strokeDasharray = `${len}`; thread.style.strokeDashoffset = `${len}`;
        svg.style.display = "";
        requestAnimationFrame(() => { thread.style.strokeDashoffset = "0"; });
      } else svg.style.display = "none";
      const beats = Math.ceil(words.length / WORDS_A_BEAT), written = BLEED_MS + beats * BEAT_MS;
      later(BLEED_MS, () => scratch(beats, BEAT_MS));
      later(written + DRY_MS, () => root.classList.add("dry"));
      later(written + DRY_MS + 900, () => root.classList.add("gone"));
      later(written + DRY_MS + 900 + FADE_MS, stop);
    },
    /** Gone now: a fight, a scene or a menu came up. */
    hush() { if (!root.hidden) { for (const t of timers) clearTimeout(t); timers = []; root.classList.add("gone"); later(300, stop); } },
  };
}
