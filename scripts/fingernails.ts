// Fingernails: a rounded box with a border on only some of its sides (or one side thicker or another colour), so the
// odd edge bends round the corners as a thin crescent. The owner calls them that and won't have them: they read as
// sloppy radius work. A raised, 3D edge (a full ring, an inset top highlight, a drop shadow) is the way to set a box off.
// A coloured stripe drawn with a hard inset shadow (inset 3px 0 0 ...) counts too: same crescent. So does a border on a
// rounded box that clips a picture (an img, canvas or video reaching its edge): where the picture meets the border the
// corner curls; draw the ring over the picture (a ::after on top) and leave the box itself unbordered.
//
// FINGERNAILS is an expression for the page: every shown element that has one, as "tag#id.class: why". `bun run probe`
// runs it on every look and fails when it finds any; a journey test can expect it to be [].
export const FINGERNAILS = `(() => {
  const out = [];
  for (const el of document.querySelectorAll("body *")) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    if (!r.width || !r.height || cs.visibility === "hidden" || cs.display === "none") continue;
    const radius = Math.max(...["TopLeft", "TopRight", "BottomRight", "BottomLeft"].map((c) => parseFloat(cs["border" + c + "Radius"]) || 0));
    if (radius < 2) continue;
    const sides = ["Top", "Right", "Bottom", "Left"].map((s) => ({ s, w: cs["border" + s + "Style"] === "none" ? 0 : parseFloat(cs["border" + s + "Width"]) || 0, c: cs["border" + s + "Color"] }));
    const on = sides.filter((x) => x.w > 0);
    let why = "";
    const pic = on.length && cs.overflow !== "visible" && [...el.querySelectorAll("img, canvas, video")].some((m) => {
      const q = m.getBoundingClientRect();
      return q.width && q.height && (q.top - r.top < 3 || r.bottom - q.bottom < 3) && (q.left - r.left < 3 || r.right - q.right < 3);
    });
    if (pic) why = "a border round a picture it clips (the picture's edge curls at the corners)";
    else if (on.length && on.length < 4) why = "a border on " + on.map((x) => x.s.toLowerCase()).join(", ") + " only";
    else if (on.length === 4 && (new Set(on.map((x) => x.w)).size > 1 || new Set(on.map((x) => x.c)).size > 1)) why = "one side thicker or another colour";
    else for (const sh of cs.boxShadow.split(/,(?![^(]*\\))/)) {
      if (!/inset/.test(sh)) continue;
      const n = (sh.replace(/rgba?\\([^)]*\\)|#[0-9a-f]+|inset/gi, "").match(/-?[\\d.]+px/g) || []).map(parseFloat);
      if (n.length >= 2 && (n[2] || 0) === 0 && Math.max(Math.abs(n[0]), Math.abs(n[1])) >= 2) { why = "a hard inset stripe (" + sh.trim() + ")"; break; }
    }
    if (why) out.push(el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + [...el.classList].map((c) => "." + c).join("") + ": " + why);
  }
  return out;
})()`;
