import { writeFileSync } from "node:fs";
const { launchChrome, openTab, load } = await import("/Users/ryanquinn/agent-office/QuinnsCode/RustyBuns/.agent-office/worktrees/byte-9417-ring/scripts/chrome.ts");
const code = await Bun.file(import.meta.dir + "/score.js").text(), srv = Bun.serve({ port: 0, hostname: "127.0.0.1", fetch: () => new Response("<!doctype html><title>r</title>", { headers: { "content-type": "text/html" } }) });
const { cdp, stop } = await launchChrome(); const kill = setTimeout(async () => { console.log("gave up"); await stop(); process.exit(1); }, 420_000);
const MIX = { arp: 1.93, box: 1.74, chant: 1.6, choir: 1.62, hat: .55, horn: 1.96, low: 1.58, noise: 1.81, pad: 1.54, snare: 2, stab: 1.91, sub: 1.86 }; // the owner's saved mix
try {
  const tab = await openTab(cdp, { w: 400, h: 300 }, false, true); await load(cdp, tab, `http://127.0.0.1:${srv.port}/`, 200); await tab.eval(code + ";1");
  await tab.eval(`(window.__done = null, (async () => { const t0 = performance.now(), O = OpeningScore.overture(), spb = 60/68, sr = 48000, secs = O.reduce((t, b) => t + 4*spb*b.pace, 0) + 9, c = new OfflineAudioContext(2, Math.ceil(secs*sr), sr), s = OpeningScore.makeScore(c); s.listen("", null, ${JSON.stringify(MIX)}, 0);
    let at = .3; for (const [i, b] of O.entries()) { const t = at, go = () => { s.bar(b, t, spb*b.pace); window.__bar = i; }; if (i < 1) go(); else c.suspend(Math.floor((t - .25)*sr/128)*128/sr).then(() => { go(); c.resume(); }); at += 4*spb*b.pace; }
    const r = await c.startRendering(), L = r.getChannelData(0), R = r.getChannelData(1), o = window.__o = new Uint8Array(L.length*6), v = new DataView(o.buffer); let pk = 0;
    for (let i = 0; i < L.length; i++) for (const [j, x] of [[0, L[i]], [1, R[i]]]) { pk = Math.max(pk, Math.abs(x)); const q = Math.round(Math.max(-1, Math.min(1, x))*8388607); v.setUint8(i*6 + j*3, q & 255); v.setInt16(i*6 + j*3 + 1, q >> 8, true); }
    window.__done = { bytes: o.length, peak: pk, ms: Math.round(performance.now() - t0) }; })().catch(e => { window.__done = { error: String(e) }; }), 1)`);
  let d: any = null; while (!(d = await tab.eval("window.__done"))) await Bun.sleep(1000); console.log(d); if (d.error) throw new Error(d.error);
  const parts: Buffer[] = []; for (let a = 0; a < d.bytes; a += 3 << 20) parts.push(Buffer.from(await tab.eval<string>(`(() => { const u = __o.subarray(${a}, ${a + (3 << 20)}); let t = ""; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); })()`), "base64"));
  writeFileSync(import.meta.dir + "/ov.raw", Buffer.concat(parts));
} catch (e) { console.log("failed", String(e).slice(0, 300)); } finally { clearTimeout(kill); await stop(); srv.stop(); process.exit(0); }
