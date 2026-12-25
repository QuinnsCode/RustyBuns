// The hourly run's check of the desktop app on each Mac and Linux (scripts/ci-apps.ts `smoke`): the Rust host built for
// this machine, a CLAP and a VST3 found and played through it, then the release file built and started.
import { $ } from "bun";
await $`rustup target add wasm32-unknown-unknown`;   // the engine's web half; GitHub's runners have Rust without it
await $`bun scripts/build-native.ts`;
await $`bun test test/clap-host.test.ts test/clap-editor.test.ts test/vst3-host.test.ts test/plugin-track.test.ts`;
const os = process.platform === "win32" ? "windows" : process.platform, target = `${os}-${process.arch}`;
const file = `dist/fm-daw-${target}${os === "windows" ? ".exe" : ""}`;
await $`bunx rustybuns build desktop --check --target ${target} --outfile ${file}`;
await $`bun ../../scripts/boot.ts --bin ${file}`;
