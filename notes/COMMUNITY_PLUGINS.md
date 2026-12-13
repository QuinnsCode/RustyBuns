# Community plugins: what works now, and the Full Circle way to share them

The owner asked (2026-12-08): how do people add their own plugins, can they use C++ VST3s, what can they make, and is
this a small Full Circle (codeSplitter → plugin → shared software)?

## What works today (FM DAW / Qollab Studio)

| Where | Formats | How a player adds one | Code |
| --- | --- | --- | --- |
| Desktop app | **VST3, CLAP, Audio Units** | Install it the usual way. **Plays** on a track lists every `.vst3`/`.clap` in the usual folders and every AU on the Mac. Its own editor opens. | `native/crates/fm_daw/src/{vst3,clap,au,hosted}.rs`, `src/plugin-track.ts` |
| Browser | **Web Audio Modules (WAM 2)** | **Plays → A web plugin from a link…** (instrument) or **Insert → A web effect from a link…** (effect). Each site needs the player's own yes. | `src/ui/wam.ts` |
| Any DAW | anything | **To my DAW** sends the desk's notes to a MIDI port; the player's own DAW plays its plugins. | `src/ui/midi-out.ts` |

So **yes, C++ VST3s work now**, on the desktop app: JUCE, iPlug2 or the bare Steinberg SDK all make the same
`.vst3`. Since SDK 3.8 (2025-10-29) VST3 is MIT, so hosting costs nothing and needs no agreement. Our hosts are
written by hand from the headers, with no crate.

**What they can make:** instruments (under **Plays**) and effects (under **Insert** in the browser; effects and AU MIDI
effects on the desktop). Every parameter becomes a track slider, MIDI learn works, and bounces include them.

## The gap: nothing travels

- A groove that uses a VST3 names a file on one computer. A friend without it gets that track left out of the bounce.
- A native plugin is unsandboxed machine code that runs as the player. If we let people hand `.vst3` binaries to each
  other, Qollab becomes a way to spread malware. On macOS an unsigned one is also blocked by Gatekeeper.
- A web plugin travels (it's a link), but "say yes only for a site you know" is the whole safety story.
- There's no catalogue, no author, no version, and no way to build one.

## The Full Circle shape: one source, two outputs, built by us

```
codeSplitter (write it)  →  build lane (compile it)  →  catalogue (share it)  →  Qollab Studio (play it together)
  a plugin template           WAM bundle + VST3/CLAP      eqosys author, version    Plays / Insert list it by name
```

1. **Write it in codeSplitter.** A "New plugin" template: DSP in one file, parameters declared once. The DSP language
   decides everything else:
   - **Faust** compiles one source to a WAM *and* to C++ for VST3/CLAP. The easiest path for a newcomer.
   - **Rust** builds to wasm (a WAM's audio thread) and to a CLAP/VST3 with the same headers we already host.
   - **C++** (iPlug2 has a web target, check its WAM version; JUCE has none) for people who already write plugins.
2. **We build it from source, never take binaries.** The build lane compiles the WAM and, for the desktop, the
   VST3/CLAP, then signs and notarizes the Mac build with our identity. What runs on a player's machine is what we
   built from code anyone can read.
3. **The catalogue** serves WAM bundles from one plugins origin of ours (R2 behind a Worker), with the author's
   eqosys name and a version. "Trust this site" becomes "it's in the Qollab catalogue". A groove names
   `catalogue:<author>/<plugin>@<version>`, not a path, so a friend's desk fetches the same plugin.
4. **Play it together.** In a sesh everyone gets the web build, and its sound already rides the live line. A desktop
   player can pick the native build for lower latency.

The **web build is the shared one**, because it runs for everyone with no install. Native builds are a desktop
extra, and they're the export to other DAWs ("made in Qollab, plays in your DAW"). That's what makes it a
Full Circle loop: codeSplitter writes it, Cloudflare serves it, eqosys signs it, Qollab plays it.

## Decisions for the owner

1. **First DSP language for the template:** Faust (quickest to a sound, one source → both formats) or Rust (our own
   stack, no new tool). Recommendation: **Faust first**, Rust second.
2. **Native builds in the catalogue at all**, or web-only for the first version. Recommendation: **web-only first**.
   Signing and notarizing other people's code under our Apple identity is a real liability and needs a review step.
3. **Review before listing:** none, owner approval, or automatic checks only.

## Not checked

- Whether Faust's WAM 2 output loads in `src/ui/wam.ts` without changes (it should: it's the WAM 2 API).
- Cost of a build lane per plugin (Cloudflare Containers or Bob); price it before building one.
- Windows and Linux desktop hosting of VST3 (the editor window is macOS-only for now, #5516).
