# unkernel (Linux in wasm): should our apps use it?

Research for #6525, measured 2026-12-01 with `unkernel@0.3.0-261130-3ef745b`
(Linux 7.3.4, Alpine 3.24.4) on the office Mac (M1 Pro, 16 GB).

## Answer

**Yes, but only in one place: an opt-in terminal in the browser.** The best fit
is a "try it in a terminal" tab in codeSplitter. It loads only when someone
clicks it, never with the page. It boots fast and runs shell tools at
usable speed. It reads repo files that we pass in as a mount, with no
network.

**Not for these:**

- **Durable Objects.** Not tried. Everything below is browser and Bun.
- **Server-side checks.** Containers stay.
- **Anything heavy on the CPU.** Compute runs at a few times slower than native.

## Built

codeSplitter's Terminal tab (#6887) is this: `apps/codesplitter/src/terminal.ts`, pinned to
`unkernel@0.3.0-261129-61519ce` (the 261130 build measured below was under the lockfile's three-day
minimum release age on the day). The kernel and image are served from R2 under `/unkernel/<version>/`.
On the office Mac it booted to a prompt in headless Chrome on the page's main thread (not
cross-origin isolated) and read the repo through a lazy read-only file system over the API.

## Measured

| | Bun 1.4.4 (desktop host) | Chrome 158 (localhost page) |
| --- | --- | --- |
| Boot to the first `exec` ready | 74–208 ms | 135 ms |
| First `exec` (`cat /etc/alpine-release`) | 280 ms | 291 ms |
| `sh` loop, 20,000 turns | 1.2 s | 0.9 s |
| `seq 100000 \| sort -r` | 2.5 s | 1.9 s |
| `ls /` | 4–8 ms | — |
| Host memory | 102–111 MiB RSS | — |

In the browser, the Alpine guest read `README.md` (262 lines) and
`package.json` from this repo through a `mounts` object tree. The page was
cross-origin isolated (COOP/COEP), so the kernel ran in a Web Worker.

**Download** (raw, then gzip -9):

| File | Raw | gzip |
| --- | --- | --- |
| `unkernel.wasm` | 12.7 MB | 4.8 MB |
| `web.mjs` + `core.mjs` | 1.75 MB | 0.5 MB |
| `alpine.erofs` (already compressed) | 4.05 MB | 4.0 MB |
| **Total** | **18.8 MB** | **≈ 9.3 MB** |

The Debian image is 77.8 MB. Alpine is the only sensible choice for a page.

These were not measured: a phone, Firefox, Safari, and a cold load over a
real network.

## Hosts

- **Node 22 does not work.** It has no JSPI. `--experimental-wasm-jspi`
  does not help, and the package says `node >= 24`.
- **Bun 1.4.4 works as is.** JavaScriptCore has JSPI. So desktop builds can
  run it with no Node.
- **Browsers** need JSPI: Chrome/Edge 137+, Firefox 153+, Safari/iOS 27+.
  Call `checkSupport()` before showing the tab.

## Hosting the image

The page fetches the kernel whole. It reads the distro image with range
requests, which a plain static server or R2 can serve. The total is about
17 MB per version (the kernel plus Alpine). Storage costs almost nothing,
and R2 does not charge for egress. Pin the version, and serve files under
a path that has the version in it, with a long cache time.

A range read does not stop a whole-file fetch: in this spike, Chrome also
fetched the full 4 MB image.

## GPL-2.0

The npm package is `MIT AND GPL-2.0-only`. The SDK and page code are MIT.
The kernel wasm and the base busybox are GPL-2.0. If we serve the kernel to
browsers or put it in a desktop build, that is distribution. What we must
do:

- Ship the unmodified upstream build, and link to the matching upstream
  source tag (the unkernel repo has the kernel patches and `setup.sh`).
- Keep the license texts and `THIRD-PARTY.md` next to the files we serve.

Our own app code talks to the kernel through the MIT SDK. It runs as a
separate program, not linked into the kernel, so our code stays under its
own license. This is a reading of the licenses, not legal advice. Before a
paid desktop build ships it, the owner decides.

## How it was run

The spike lived in a scratch folder, not in the repo. It was:

- `npm install unkernel`
- `fetchDistro("alpine")` with `UNKERNEL_CACHE_DIR` set to the scratch
  folder
- `createKernel({ distro, memoryMiB: 256 })`, then timed `vm.exec` calls
- for the browser: a small `Bun.serve` that sends COOP/COEP headers and
  answers range requests, and a page that calls `createKernel` from
  `unkernel/web` with `distro: "/uk/alpine.erofs"`
