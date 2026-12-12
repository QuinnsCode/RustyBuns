# Recorded instruments

The sampler (`src/sampler/`, `src/wam/sampler.ts`) plays recordings that are not in this repo or the bundle. They sit in
the `fm-daw-samples` R2 bucket and the Worker serves them at `/samples/<library>/<file>`. A library is used only after
its licence is checked and written here.

| Library | In the app as | Licence | Checked | Source |
| --- | --- | --- | --- | --- |
| Salamander Grand Piano V3, by Alexander Holm | Grand piano (sampled) | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/): free to use, with credit | 2026-12-12, from the repo's LICENSE and the Internet Archive page | [sfzinstruments/SalamanderGrandPiano](https://github.com/sfzinstruments/SalamanderGrandPiano), [archive.org](https://archive.org/details/SalamanderGrandPianoV3) |
| VCSL (Versilian Community Sample Library) | not used yet | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/): public domain | 2026-12-12, from the repo's LICENSE | [sgossner/VCSL](https://github.com/sgossner/VCSL) |

**Credit (CC BY 3.0):** "Grand piano (sampled) uses the Salamander Grand Piano V3 by Alexander Holm, licensed under
CC BY 3.0. The recordings were trimmed (6 s at A0 to 1.5 s at C8, with a half-second fade), and 6 of the 16 velocity
layers were kept, converted to 16-bit WAV."

## What we keep of the grand piano

- 30 roots, A0 to C8 in minor thirds. A key plays the nearest root, retuned.
- 3 loudness layers (velocity up to 0.45, 0.78, 1), each with 2 takes: the source's v4/v5, v10/v11, v15/v16.
- 180 files, about 130 MB. That's inside R2's free 10 GB, and R2 charges nothing to download, so it costs **$0 a month**.
  The browser keeps each file after its first download (`Cache-Control: immutable`).

## Making and uploading the files

```sh
bun apps/fm-daw/scripts/grand-samples.ts ~/samples            # downloads the FLACs, writes ~/samples/grand/*.wav (needs ffmpeg)
bun apps/fm-daw/scripts/grand-samples.ts ~/samples --upload   # puts them in fm-daw-samples (the owner's Cloudflare login)
```

To use local files without the bucket, point a browser at them: `localStorage.setItem("fm-daw:samples", "http://127.0.0.1:<port>/")`
(the server must answer `/samples/grand/<file>` with CORS on). `scripts/sampler-check.ts` does this for its check in Chrome.
