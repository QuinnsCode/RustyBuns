// A game skins every eqosys surface once (`eqosys({ ..., skin })`, src/skin.ts): in a real page, the account chip, the
// report form, the achievement toast, the party lobby and the spaces panel all wear its tokens and extra rules, and with no skin they wear the house tokens, dark ones on a dark system.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from "bun:test";
import { TOKENS } from "@rustybuns/ui";
import { chromePath, launchChrome, load, openTab } from "../../../scripts/chrome.ts";
import { skinServer } from "./skin-server.ts";

setDefaultTimeout(60_000); // every eqosys surface in headless Chrome

const server = await skinServer();
let chrome: Awaited<ReturnType<typeof launchChrome>> | undefined;
beforeAll(async () => { if (chromePath()) chrome = await launchChrome(); });
afterAll(() => { chrome?.stop(); server.stop(true); });

type Look = { bg: string; image: string; border: string; radius: string; font: string; edge: string; deckled: boolean; tilt: boolean };
const looks = async (query: string, dark = false) => {
  const tab = await openTab(chrome!.cdp, { w: 1024, h: 700 });
  await tab.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/${query}`, 300);
  const got = await tab.eval<{ surfaces: Record<string, Look>; who: string; button: string; fits: { select: boolean; members: boolean; chip: boolean; stamp: boolean; lobby: boolean } }>(`(() => {
    const look = (sel) => { const s = getComputedStyle(document.querySelector(sel)); const under = getComputedStyle(document.querySelector(sel), "::before"); return { bg: s.backgroundColor, image: s.backgroundImage + under.backgroundImage, border: s.borderTopColor, radius: s.borderTopLeftRadius, font: s.fontFamily, edge: s.boxShadow, deckled: under.maskImage !== "none", tilt: s.rotate !== "none" || s.transform !== "none" }; };
    return { surfaces: { chip: look(".eq-chip"), form: look(".rb-report .eq-form"), toast: look(".eq-toast"), lobby: look(".rb-lobby"), spaces: look(".rb-spaces") }, who: getComputedStyle(document.querySelector(".eq-who")).textTransform, button: getComputedStyle(document.querySelector(".rb-spaces-tabs .eq-btn:not(.on)")).boxShadow,
      // A game page's own rules stop at the surfaces: the form's Kind is as wide as its other fields, and the member column's buttons stay inside the panel.
      fits: { select: document.querySelector(".rb-report select").offsetWidth === document.querySelector(".rb-report input").offsetWidth,
        members: [...document.querySelectorAll(".rb-spaces-online .eq-btn")].every((b) => b.getBoundingClientRect().right <= document.querySelector(".rb-spaces").getBoundingClientRect().right),
        // The chip is a tag the size of its name and button, lifted off the page like the panels, not a bar across the column.
        chip: (() => { const c = document.querySelector(".eq-chip.in"); return c.offsetWidth < c.parentElement.parentElement.clientWidth / 2 && (getComputedStyle(c).boxShadow !== "none" || getComputedStyle(c).filter !== "none"); })(),
        // Beside the name the chip carries a mark of the game (Two Fronts' rank chevrons, Mythic's wax seal, Skate's deck sticker).
        stamp: getComputedStyle(document.querySelector(".eq-chip.in .eq-who"), "::before").backgroundImage !== "none",
        // The lobby reads "Party KRTZ: Ada (host), Grace ready" on one line, and Start, Copy link and Settings share the row under it.
        lobby: (() => { const who = document.querySelector(".rb-lobby-who"), rows = new Set([...document.querySelectorAll(".rb-lobby > .eq-btn")].map((b) => b.offsetTop + b.offsetHeight / 2)); // layout rows, so a tilted sticker still counts as one row
          return who.getClientRects().length === 1 && who.offsetHeight < 2 * parseFloat(getComputedStyle(who).lineHeight) && rows.size === 1; })() } };
  })()`);
  await tab.close();
  return got;
};

test.skipIf(!chromePath())("a skin's tokens land on the chip, report form, toast, lobby and spaces; no skin is the house look, light or dark", async () => {
  const skinned = await looks("");
  for (const [name, l] of Object.entries(skinned.surfaces)) expect({ name, bg: l.bg, border: l.border, radius: l.radius, font: l.font }).toEqual({ name, bg: "rgb(28, 33, 40)", border: "rgb(156, 122, 42)", radius: "1px", font: "Courier" });
  expect(skinned.who).toBe("uppercase");
  const house = await looks("?house");
  // The house look's tiles have one even outline: no thick slab of the outline's colour under them, which read as a broken border on dark.
  for (const [name, l] of Object.entries({ ...house.surfaces, ...(await looks("?house", true)).surfaces })) expect({ name, slab: / 0px [2-4]px 0px 0px/.test(l.edge) }).toEqual({ name, slab: false });
  for (const [name, l] of Object.entries(house.surfaces)) expect({ name, bg: l.bg, radius: l.radius }).toEqual({ name, bg: "rgb(255, 255, 255)", radius: name === "chip" ? "999px" : TOKENS["--ui-radius"] });
  // The house look follows a dark system; a game's own skin doesn't.
  for (const [name, l] of Object.entries((await looks("?house", true)).surfaces)) expect({ name, bg: l.bg }).toEqual({ name, bg: "rgb(23, 23, 26)" });
  for (const [name, l] of Object.entries((await looks("", true)).surfaces)) expect({ name, bg: l.bg }).toEqual({ name, bg: "rgb(28, 33, 40)" });
});

// #4148: a real game's skin points at its own stylesheet (var(--plate), var(--paper), var(--f-book)); over that stylesheet,
// its paper or plate and its face reach every surface, under a texture where the game lays one (the colour is in the image).
// Two Fronts' chip is the one exception it chose: a brass tag (#4210), so its "paper" there is the brass. Skate's surfaces
// are stickers, each printed in a colour of its own.
test.skipIf(!chromePath())("each game's own paper and face land on the chip, report form, toast, lobby and spaces, and its page rules stay out", async () => {
  const games = [
    ["two-fronts", "rgb(23, 28, 35)", `"Share Tech Mono", ui-monospace, monospace`, "rgb(216, 168, 63)"],
    ["mythic-masters", "rgb(232, 217, 181)", `"IM Fell English", Georgia, "Times New Roman", serif`],
    ["skate-tech-park", "rgb(251, 247, 240)", "system-ui, sans-serif"],
  ] as const;
  const prints: Record<string, Record<string, string>> = { "two-fronts": { chip: "rgb(216, 168, 63)" }, "skate-tech-park": { chip: "rgb(226, 87, 43)", toast: "rgb(255, 210, 63)", lobby: "rgb(127, 208, 234)", form: "rgb(255, 158, 194)", spaces: "rgb(183, 236, 93)" } };
  for (const [game, plain, face] of games) {
    const got = await looks(`?game=${game}`);
    expect({ game, ...got.fits }).toEqual({ game, select: true, members: true, chip: true, stamp: true, lobby: true });
    for (const [name, l] of Object.entries(got.surfaces)) {
      const paper = prints[game]?.[name] ?? plain;
      expect({ game, name, paper: l.bg === paper || l.image.includes(paper), font: l.font }).toEqual({ game, name, paper: true, font: face });
      // Mythic's panels and its chip are loose leaves of the tome: the paper is cut to a deckled edge.
      expect({ game, name, deckled: l.deckled }).toEqual({ game, name, deckled: game === "mythic-masters" });
      // Skate's are die-cut stickers on a deck: a white cut edge round the ink line, a halftone, each set at a tilt.
      if (game === "skate-tech-park") expect({ name, cut: l.edge.startsWith("rgb(255, 255, 255) 0px 0px 0px 6px"), halftone: l.image.includes("radial-gradient"), tilt: l.tilt }).toEqual({ name, cut: true, halftone: true, tilt: true });
    }
    // and the buttons on them are small stickers with a white cut, not the house's pills.
    if (game === "skate-tech-park") expect(got.button.startsWith("rgb(255, 255, 255) 0px 0px 0px 3px")).toBe(true);
  }
});

// The house look's buttons and fields are one even outline, light or dark: no slab under a button, no tinted strip inside a field's top.
test.skipIf(!chromePath())("in the house look every button and field has one even border, light and dark", async () => {
  for (const dark of [false, true]) {
    const tab = await openTab(chrome!.cdp, { w: 1024, h: 700 });
    await tab.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
    await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/?house`, 300);
    const uneven = await tab.eval<string[]>(`[...document.querySelectorAll(".eq .eq-btn, .eq input, .eq select, .eq textarea")].filter((el) => el.offsetWidth && !el.closest(".eq-badge")).filter((el) => { const s = getComputedStyle(el); return / 0px [1-4]px 0px 0px/.test(s.boxShadow) || s.boxShadow.includes("inset") || s.borderTopColor !== s.borderBottomColor; }).map((el) => el.getAttribute("aria-label") || el.placeholder || el.textContent)`);
    await tab.close();
    expect({ dark, uneven }).toEqual({ dark, uneven: [] });
  }
});

// The chip's sign-out button sits inside it like a nested tile: its corners curve with the chip's (no rounder), and in
// every look it carries no second edge under its outline.
test.skipIf(!chromePath())("the chip's button curves with the chip and carries no edge of its own, in every look", async () => {
  for (const query of ["?house", "", "?game=two-fronts", "?game=mythic-masters", "?game=skate-tech-park"]) {
    const tab = await openTab(chrome!.cdp, { w: 1024, h: 700 });
    await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/${query}`, 300);
    const got = await tab.eval<{ chip: number; btn: number; h: number; lip: boolean }>(`(() => {
      const c = document.querySelector(".eq-chip.in"), b = c.querySelector(".eq-btn"), s = getComputedStyle(b);
      return { chip: parseFloat(getComputedStyle(c).borderTopLeftRadius), btn: parseFloat(s.borderTopRightRadius), h: b.offsetHeight, lip: s.boxShadow.includes("0px 2px 0px") || s.boxShadow.includes("0px 3px 0px") };
    })()`);
    await tab.close();
    // a pill chip may hold a pill button; otherwise the inner corner is the tighter one
    const pill = got.chip >= got.h / 2;
    expect({ query, nested: pill || got.btn < got.chip || got.chip === 0, lip: got.lip }).toEqual({ query, nested: true, lip: false });
  }
});

// #3600: eqosys's badge is its own mark: the same shapes on the report form and the toast whatever a game's skin does.
test.skipIf(!chromePath())("the eqosys badge looks the same in Two Fronts, Mythic Masters, Skate Tech Park and the house look", async () => {
  const badges = async (query: string) => {
    const tab = await openTab(chrome!.cdp, { w: 1024, h: 700 });
    await tab.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/${query}`, 300);
    const got = await tab.eval<unknown[][][]>(`[".rb-report .eq-badge", ".eq-toast .eq-badge", ".eq-chip .eq-badge"].map((sel) => {
      const look = (el, keys, pseudo) => { const s = getComputedStyle(el, pseudo); return keys.map((k) => s[k]); };
      const b = document.querySelector(sel), mark = b.querySelector("i");
      return [[mark.offsetWidth, mark.offsetHeight, ...look(mark, ["borderRadius", "backgroundImage"])], look(mark, ["backgroundColor", "clipPath"], "::after"), [b.querySelector("svg").innerHTML]];
    })`);
    await tab.close();
    return got;
  };
  const house = await badges("?house");
  expect(house[1]).toEqual(house[0]);
  expect(house[2]).toEqual(house[0]);
  for (const game of ["two-fronts", "mythic-masters", "skate-tech-park"]) expect({ game, badge: await badges(`?game=${game}`) }).toEqual({ game, badge: house });
});

// #3069: at phone width the worded corner button sat on games' bottom-row controls; there it is a flag alone, and its form still fits.
test.skipIf(!chromePath())("the Report button is a small flag at phone width, worded on a desktop, and its form opens on screen", async () => {
  const corner = async (w: number, h: number) => {
    const tab = await openTab(chrome!.cdp, { w, h }, w < 600);
    await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/`, 300);
    const got = await tab.eval<{ button: number[]; form: number[]; flag: boolean; closed: boolean; scrim: boolean }>(`(() => {
      const rect = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
      const flag = document.querySelector(".rb-report > .eq-btn"), form = document.querySelector(".rb-report .eq-form");
      form.hidden = true;
      const button = rect(flag);
      flag.click();
      const open = { form: rect(form), flag: flag.getBoundingClientRect().width > 0, scrim: getComputedStyle(form.parentElement, "::before").content !== "none" };
      form.querySelector(".eq-head .eq-btn").click();
      return { button, ...open, closed: form.hidden };
    })()`);
    await tab.close();
    return got;
  };
  const phone = await corner(390, 844);
  expect(phone.button).toEqual([342, 796, 378, 832]);
  // Open on a phone, the form is a sheet across the bottom, under half the screen, the flag gives way and Close shuts it.
  const [l, t, r, b] = phone.form;
  expect([l, r, b]).toEqual([0, 390, 844]);
  expect(t).toBeGreaterThan(844 / 2);
  expect(phone.flag).toBe(false);
  expect(phone.closed).toBe(true);
  // The sheet covers what is under it on purpose: the page behind dims on a phone, and a desktop's corner card dims nothing.
  expect(phone.scrim).toBe(true);
  const desk = await corner(1024, 700);
  expect(desk.scrim).toBe(false);
  expect(desk.button[2]! - desk.button[0]!).toBeGreaterThan(60);
});

// On a desktop the report form's heading reads "Tell the developer" on one line beside the eqosys tag, in every look.
test.skipIf(!chromePath())("the report form's heading fits on one line beside the tag on a desktop, in every look", async () => {
  for (const look of ["?house", "?game=two-fronts", "?game=mythic-masters", "?game=skate-tech-park"]) {
    const tab = await openTab(chrome!.cdp, { w: 1024, h: 700 }, false);
    await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/${look}`, 300);
    const got = await tab.eval<{ lines: number; fits: boolean }>(`(() => {
      document.querySelector(".rb-report .eq-form").hidden = false;
      const t = document.querySelector(".rb-report .eq-title"), range = document.createRange();
      // From the second letter on: a tome's big red first letter is a taller box of its own on the same line.
      range.setStart(t.firstChild, 1); range.setEnd(t.firstChild, t.firstChild.length);
      return { lines: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size, fits: range.getBoundingClientRect().right <= document.querySelector(".rb-report .eq-head .eq-badge").getBoundingClientRect().left };
    })()`);
    await tab.close();
    expect({ look, ...got }).toEqual({ look, lines: 1, fits: true });
  }
});

// On a phone the flag's corner is where a chat keeps its Send button: it takes the place the spaces header keeps for it, in every look.
test.skipIf(!chromePath())("on a phone the Report flag sits in the spaces header, on none of the page's controls", async () => {
  for (const look of ["?house&closed", "?game=two-fronts&closed", "?game=mythic-masters&closed", "?game=skate-tech-park&closed"]) {
    const tab = await openTab(chrome!.cdp, { w: 390, h: 844 }, true);
    await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/${look}`, 300);
    const got = await tab.eval<{ covered: string[]; onScreen: boolean; inHeader: boolean }>(`(async () => {
      dispatchEvent(new Event("resize"));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const flag = document.querySelector(".rb-report > .eq-btn"), f = flag.getBoundingClientRect();
      const covered = [...document.querySelectorAll("button, input, select, textarea")].filter((el) => !flag.parentElement.contains(el)).filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.left < f.right && r.right > f.left && r.top < f.bottom && r.bottom > f.top; }).map((el) => el.getAttribute("aria-label") || el.placeholder || el.textContent);
      const h = document.querySelector(".rb-spaces-head").getBoundingClientRect();
      // in to a tenth of a pixel: the slot is the header's tallest item, so a flag a fraction over it hangs off the header's edge (#7167)
      return { covered, onScreen: f.top >= 0 && f.bottom <= innerHeight, inHeader: f.left >= h.left - 0.1 && f.right <= h.right + 0.1 && f.top >= h.top - 0.1 && f.bottom <= h.bottom + 0.1 };
    })()`);
    await tab.close();
    expect({ look, ...got }).toEqual({ look, covered: [], onScreen: true, inHeader: true });
  }
});

// In a desktop's narrow spaces panel the messages take its full width (the members go under them), and a message's trash and
// reply buttons stay beside its words, not on a line of their own.
test.skipIf(!chromePath())("on a desktop the messages get the panel's width and each message's buttons sit beside its words, in every look", async () => {
  for (const look of ["?house", "?game=two-fronts", "?game=mythic-masters", "?game=skate-tech-park"]) {
    const tab = await openTab(chrome!.cdp, { w: 1024, h: 700 }, false);
    await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/${look}`, 300);
    const got = await tab.eval<{ rows: number; below: string[]; wide: boolean; under: boolean }>(`(() => {
      const rows = [...document.querySelectorAll(".rb-spaces-log li")].filter((li) => li.querySelector(".rb-spaces-acts .eq-btn"));
      const below = rows.filter((li) => li.querySelector(".rb-spaces-acts").getBoundingClientRect().top >= li.querySelector("b").getBoundingClientRect().bottom).map((li) => li.textContent);
      const body = document.querySelector(".rb-spaces-body").getBoundingClientRect(), chat = document.querySelector(".rb-spaces-chat").getBoundingClientRect(), who = document.querySelector(".rb-spaces-online").getBoundingClientRect();
      return { rows: rows.length, below, wide: chat.width >= body.width * 0.85, under: who.top >= chat.bottom };
    })()`);
    await tab.close();
    expect(got.rows).toBeGreaterThan(0);
    expect({ look, below: got.below, wide: got.wide, under: got.under }).toEqual({ look, below: [], wide: true, under: true });
  }
});

// At phone width a toast is as wide as the screen, and Mythic's drops in under its cog, where the account chip can be.
test.skipIf(!chromePath())("on a phone a toast covers neither the account chip nor a corner button the game marks", async () => {
  const tab = await openTab(chrome!.cdp, { w: 390, h: 844 }, true);
  await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/?game=mythic-masters&closed&wheel`, 300);
  const got = await tab.eval<Record<string, boolean>>(`(() => {
    const t = document.querySelector(".eq-toasts").getBoundingClientRect(), covers = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return r.top < t.bottom && r.bottom > t.top; };
    return { chip: covers(".eq-chip"), wheel: covers("#wheel"), onScreen: t.top >= 0 && t.bottom <= innerHeight };
  })()`);
  await tab.close();
  expect(got).toEqual({ chip: false, wheel: false, onScreen: true });
});

// The chip folds into its badge and back, the parts gliding over a state that already changed; a lobby member's dot pops
// once as they turn ready. All of it is done moving a moment later, and under reduced motion nothing moves at all.
test.skipIf(!chromePath())("the chip folds into its badge and back, a dot lights as someone turns ready, and nothing keeps moving", async () => {
  const run = async (reduce: boolean) => {
    const tab = await openTab(chrome!.cdp, { w: 390, h: 844 }, true);
    await tab.call("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: reduce ? "reduce" : "no-preference" }] });
    await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/?game=skate-tech-park&closed`, 300);
    const got = await tab.eval<Record<string, unknown>>(`(async () => {
      const chip = document.querySelector(".eq-chip"), parts = () => [...chip.querySelectorAll("[data-part]")].map((p) => p.dataset.part).join(" ");
      const moving = (el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === "running" && a.effect.getTiming().iterations !== Infinity).length;
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const open = parts();
      // done moving: every finite animation ends (a slow runner takes longer than the 0.4 s they run), capped at 2 s
      const settle = (el) => Promise.race([Promise.all(el.getAnimations({ subtree: true }).filter((a) => a.effect.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), wait(2000)]).then(() => wait(60)); // and their end handlers ran
      chip.querySelector(".eq-fold").click();
      const folded = { parts: parts(), expanded: chip.querySelector(".eq-fold").getAttribute("aria-expanded"), frame: chip.classList.contains("in"), kept: localStorage.getItem("eq.chip.folded"), moving: moving(chip) };
      await settle(chip);
      const settled = moving(chip) + chip.querySelectorAll(":scope > :not([data-part])").length;
      chip.querySelector(".eq-fold").click();
      const back = { parts: parts(), frame: chip.classList.contains("in"), kept: localStorage.getItem("eq.chip.folded") };
      members([{ id: "a", name: "Ada", host: true, ready: true }, { id: "b", name: "Grace", host: false, ready: false }]);
      members([{ id: "a", name: "Ada", host: true, ready: true }, { id: "b", name: "Grace", host: false, ready: true }]);
      const lit = [...document.querySelectorAll(".rb-lobby-m.lit")].map((m) => m.firstChild.textContent);
      await settle(document.body);
      const still = moving(document.querySelector(".rb-lobby")) + moving(chip);
      // Folded, then signed out: Sign in still shows beside the badge, which is only a mark there.
      localStorage.setItem("eq.chip.folded", "1");
      chip.querySelector("[data-part=act]").click();
      const out = { parts: parts(), folds: !!chip.querySelector(".eq-fold"), word: chip.querySelector("[data-part=act]")?.textContent };
      localStorage.removeItem("eq.chip.folded");
      return { open, folded, settled, back, lit, still, out };
    })()`);
    await tab.close();
    return got;
  };
  const moved = await run(false);
  expect(moved).toMatchObject({ open: "badge who act", folded: { parts: "badge", expanded: "false", frame: true, kept: "1" }, settled: 0, back: { parts: "badge who act", frame: true, kept: null }, lit: ["Grace"], still: 0, out: { parts: "badge act", folds: false, word: "Sign in" } });
  expect((moved.folded as { moving: number }).moving).toBeGreaterThan(0);
  const calm = await run(true);
  expect((calm.folded as { moving: number }).moving).toBe(0);
});

test.skipIf(!chromePath())("the lobby's voice row: join, see who is talking, mute yourself, hang up", async () => {
  const tab = await openTab(chrome!.cdp, { w: 390, h: 844 }, true);
  await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/?closed`, 300);
  const got = await tab.eval<Record<string, unknown>>(`(async () => {
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const row = () => document.querySelector(".rb-lobby-voice"), btn = (label) => row().querySelector(\`[aria-label="\${label}"]\`);
    members([{ id: "a", name: "Ada", host: true, ready: true }, { id: "b", name: "Grace", host: false, ready: true, voice: true }]);
    const before = row().querySelector("p").textContent;
    btn("Join voice").click();
    await wait(50);
    const speakers = [...row().querySelectorAll("li")].map((li) => li.textContent + (li.classList.contains("talking") ? " (talking)" : ""));
    btn("Mute yourself").click();
    const muted = call.selfMuted && !!btn("Unmute yourself");
    btn("Leave voice").click();
    return { before, speakers, muted, left: call.left, said: voiceSaid.join(), after: !!btn("Join voice") };
  })()`);
  await tab.close();
  expect(got).toEqual({ before: "In voice: Grace", speakers: ["Ada", "Grace (talking)"], muted: true, left: true, said: "in,out", after: true });
});

test.skipIf(!chromePath())("Skate's stacked stickers (chip, party lobby, spaces) each keep about 10 px of board clear of the next one's white cut", async () => {
  const gaps: Record<string, boolean[]> = {};
  for (const [size, w, h, mobile] of [["desktop", 1024, 700, false], ["phone", 390, 844, true]] as const) {
    const tab = await openTab(chrome!.cdp, { w, h }, mobile);
    await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/?game=skate-tech-park&closed`, 300);
    // The white cut is a 6 px ring plus a 1 px line round each sticker's box (the tilt is in the box already).
    gaps[size] = await tab.eval<boolean[]>(`(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), [c, l, s] = [".eq-chip.in", ".rb-lobby", ".rb-spaces"].map(r); return [l.top - c.bottom - 14, s.top - l.bottom - 14].map((g) => Math.round(g) >= 9); })()`);
    await tab.close();
  }
  expect(gaps).toEqual({ desktop: [true, true], phone: [true, true] });
});

// #6128: at tablet width the open report form sat on the spaces panel's corner. Beside it, on a tablet and a desktop, the
// form keeps at least 16 px clear of the panel in every look (on a phone the form is a sheet over a dimmed page, on purpose).
test.skipIf(!chromePath())("the open report form keeps 16 px clear of the spaces panel on a tablet and a desktop, in every look", async () => {
  for (const [w, h] of [[820, 1180], [1024, 700]] as const) for (const look of ["?house", "?game=two-fronts", "?game=mythic-masters", "?game=skate-tech-park"]) {
    const tab = await openTab(chrome!.cdp, { w, h }, w < 1000);
    await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/${look}`, 300);
    const gap = await tab.eval<number>(`(() => {
      const f = document.querySelector(".rb-report .eq-form").getBoundingClientRect(), s = document.querySelector(".rb-spaces").getBoundingClientRect();
      return Math.round(Math.max(f.left - s.right, s.left - f.right, f.top - s.bottom, s.top - f.bottom));
    })()`);
    await tab.close();
    expect({ w, look, clear: gap >= 16 }).toEqual({ w, look, clear: true });
  }
});

// Two Fronts bolts its plates at the four corners (--bolts: 15 px bolts, 6 px in from the padding edge). Content sits clear of
// them, so no bolt covers a word, a logo or a control: the toast's eqosys logo, the lobby's "Party", the form's email link.
const boltHits = `(() => {
  const hits = [], meets = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  for (const sel of [".eq-toast", ".rb-lobby", ".rb-report .eq-form", ".rb-spaces"]) for (const plate of document.querySelectorAll(sel)) {
    const r = plate.getBoundingClientRect(), s = getComputedStyle(plate);
    const box = { left: r.left + parseFloat(s.borderLeftWidth), right: r.right - parseFloat(s.borderRightWidth), top: r.top + parseFloat(s.borderTopWidth), bottom: r.bottom - parseFloat(s.borderBottomWidth) };
    const bolts = [[box.left + 6, box.top + 6], [box.right - 21, box.top + 6], [box.left + 6, box.bottom - 21], [box.right - 21, box.bottom - 21]].map(([x, y]) => ({ left: x, top: y, right: x + 15, bottom: y + 15 }));
    const content = [], walk = document.createTreeWalker(plate, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode());) if (n.textContent.trim()) { const g = document.createRange(); g.selectNodeContents(n); for (const q of g.getClientRects()) content.push([n.textContent.trim(), q]); }
    for (const el of plate.querySelectorAll("svg, img, button, input, select, textarea, a")) content.push([el.getAttribute("aria-label") || el.textContent.trim() || el.tagName, el.getBoundingClientRect()]);
    for (const [what, q] of content) if (q.width && q.height && bolts.some((b) => meets(b, q))) hits.push(sel + ": " + what.slice(0, 40));
  }
  return [...new Set(hits)];
})()`;
test.skipIf(!chromePath())("no Two Fronts corner bolt sits on a plate's content on a tablet and a desktop", async () => {
  for (const [w, h] of [[820, 1180], [1024, 700]] as const) {
    const tab = await openTab(chrome!.cdp, { w, h }, w < 1000);
    await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/?game=two-fronts`, 300);
    const hits = await tab.eval<string[]>(boltHits);
    await tab.close();
    expect({ w, hits }).toEqual({ w, hits: [] });
  }
});

// #6128 round 20: the report form's head (Tell the developer, the eqosys badge, Close) sat 4 px apart in Two Fronts on a tablet
// and a desktop. In every look the three keep at least 8 px between them (the house sets 10, a tilted Skate sticker reads a pixel or two less).
test.skipIf(!chromePath())("the report form's title, badge and Close keep 8 px apart on a tablet and a desktop, in every look", async () => {
  for (const [w, h] of [[820, 1180], [1024, 700]] as const) for (const look of ["?house", "?game=two-fronts", "?game=mythic-masters", "?game=skate-tech-park"]) {
    const tab = await openTab(chrome!.cdp, { w, h }, w < 1000);
    await load(chrome!.cdp, tab, `http://127.0.0.1:${server.port}/${look}`, 300);
    const gaps = await tab.eval<number[]>(`(() => {
      const [title, badge, close] = [...document.querySelector(".rb-report .eq-head").children], words = document.createRange();
      words.selectNodeContents(title);
      const t = words.getBoundingClientRect(), b = badge.getBoundingClientRect(), c = close.getBoundingClientRect();
      return [Math.round(b.left - t.right), Math.round(c.left - b.right)];
    })()`);
    await tab.close();
    expect({ w, look, gaps, roomy: gaps.every((g) => g >= 8) }).toEqual({ w, look, gaps, roomy: true });
  }
});
