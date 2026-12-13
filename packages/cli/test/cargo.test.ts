import { expect, test } from "bun:test";
import { linkedCrates } from "../src/cargo.ts";

const pkg = (id: string, kind = "lib") => ({ id, name: id, version: "1.0.0", manifest_path: `/reg/${id}/Cargo.toml`, license: id === "b" ? null : "MIT", repository: null, targets: [{ kind: [kind] }] });
const meta = {
  packages: [pkg("engine"), pkg("a"), pkg("b"), pkg("derive", "proc-macro"), pkg("cc")],
  workspace_members: ["engine"],
  resolve: { nodes: [
    { id: "engine", deps: [{ pkg: "a", dep_kinds: [{ kind: null }] }, { pkg: "derive", dep_kinds: [{ kind: null }] }, { pkg: "cc", dep_kinds: [{ kind: "build" }] }] },
    { id: "a", deps: [{ pkg: "b", dep_kinds: [{ kind: null }] }] },
  ] },
};

test("lists the crates the engine links: proc-macros, build deps and the workspace's own left out", () => {
  expect(linkedCrates(meta)).toEqual([
    { name: "a", version: "1.0.0", license: "MIT", source: "", dir: "/reg/a" },
    { name: "b", version: "1.0.0", license: "UNKNOWN", source: "", dir: "/reg/b" },
  ]);
});

test("a reply of another shape lists no crates", () => {
  expect(linkedCrates({ packages: "nope" })).toEqual([]);
  expect(linkedCrates(undefined)).toEqual([]);
});
