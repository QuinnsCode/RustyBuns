// Shoots the link-preview picture, public/og.png (1200x630, what X, Slack and iMessage show): the visualizer itself at a medium
// roast with medium creamer, filling the frame, with the name in dark brown on a marshmallow plate in the middle: X lays
// the site name over the bottom-left corner, and Slack, WhatsApp and others crop toward the centre.
//   bun apps/coffeelamp/og.ts
import { launchChrome, load, openTab } from "../../scripts/chrome.ts";
import { writeFileSync } from "node:fs";

const pub = `${import.meta.dir}/public`;
const server = Bun.serve({ port: 0, fetch: async (req) => {
  const path = new URL(req.url).pathname;
  // The element is served straight from its source (it imports nothing), so the shot needs no build first.
  if (path === "/coffee-visualizer.js") return new Response(new Bun.Transpiler({ loader: "ts" }).transformSync(await Bun.file(`${import.meta.dir}/coffee-visualizer.ts`).text()), { headers: { "content-type": "text/javascript" } });
  return new Response(Bun.file(`${pub}${path === "/" ? "/index.html" : path}`));
} });
const { cdp, stop } = await launchChrome();
try {
  const tab = await openTab(cdp, { w: 1200, h: 630 });
  const url = `http://localhost:${server.port}/`;
  // The faders load from the browser's memory, already poured and marbled, so the shot needs no wait for the cream.
  await load(cdp, tab, url, 300);
  await tab.eval(`localStorage.setItem("coffee-lamp", JSON.stringify({ roast: 50, cream: 50 }))`);
  await load(cdp, tab, url, 2500);
  await tab.eval(`(() => {
    for (const el of [document.getElementById("desk"), document.querySelector("header")]) el.style.display = "none";
    const plate = document.createElement("div");
    plate.innerHTML = '<h2>Coffee Visualizer</h2><p>Roast it, pour the cream, stir.</p>';
    plate.style.cssText = "position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;white-space:nowrap;padding:24px 44px 26px;border-radius:30px;color:#2b160b;" +
      "background:radial-gradient(120% 140% at 30% 15%,#fffaf2,#f7efe2 55%,#e9dcc8);" +
      "box-shadow:inset 0 -6px 12px rgba(160,120,80,.25),inset 0 3px 6px rgba(255,255,255,.8),0 18px 40px rgba(0,0,0,.5)";
    plate.querySelector("h2").style.cssText = "margin:0;font:400 76px/1 'Russo One',sans-serif;letter-spacing:.01em;color:#2b160b";
    plate.querySelector("p").style.cssText = "margin:10px 0 0;font:600 26px/1.2 'Exo 2',sans-serif;color:#5a3520";
    document.body.append(plate);
    return document.fonts.ready.then(() => true);
  })()`);
  await Bun.sleep(2500); // the fill rebuilds the fluid at full size; let it swirl a moment
  const { data } = await tab.call("Page.captureScreenshot", { format: "png" });
  writeFileSync(`${pub}/og.png`, Buffer.from(data, "base64"));
  console.log(`${pub}/og.png`);
} finally { stop(); server.stop(); }
