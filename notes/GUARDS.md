# Check what comes in

Moved from [AGENTS.md](../AGENTS.md#check-what-comes-in), which keeps the short rules.

## The rule, in full

A parsed body, fetch reply, tool's arguments or stored string is `unknown` until something looks at it. Don't
assert a shape onto it (`as { owner: string }`, `const x: Foo = await r.json()`), no `any` or `as never`, and no
`Record<string, unknown>` poked field by field: that is a second, hand-kept copy of a type the other end already has.
A shape is a guard from `@rustybuns/util/guard` (`obj`, `str`, `num`, `oneOf`, `arr`, `opt`, `or`, `said`), and the
guard is the type (`type X = Of<typeof X>`). Declare it once where both ends can import it (no Bun or DOM in that file:
`apps/agent-office/connect/types.ts`, `ester/state.ts`), have the server write `x satisfies Reply`, and read it with
`getJson(url, Reply)` or `check(Reply, v)`; in a codeSplitter route `need(body, guard)` gives the typed value or a 400.
Test the wrong shape. `isRecord` is only for walking JSON that has no fixed shape (a linter over authored files, a deep
merge). CI runs `bun scripts/boundary-audit.ts`, which fails on a new unchecked value or `Record<string, unknown>`,
and on a file that got better but didn't lower its count in `scripts/boundary-audit.allow.json`
(`--update` writes it, `--list` shows every one). The allowance only goes down.

`bun run lint` is oxlint (the whole repo in about two seconds): its correctness rules plus seven vendored
anti-slop rules (`scripts/lint/anti-slop`: chained `as unknown as X`, `Reflect.get`/`apply`, a widen-then-assert,
a reducer that copies its accumulator, a filter-then-map that walks the array twice, a dictionary of `unknown`
(`Record<string, unknown>`, off in tests)). Same ratchet, per file and rule, in `scripts/lint.allow.json`;
`bun run lint <files>` lists what is in the files you touched. CI runs it in the `typecheck` job.

Where a type is known, pass it forward through a generic instead of casting the result: D1's
`first<Row>()`, `first<number>("n")` and `all<Row>()`, `repoRow<Row>(...)`, `storage.get<T>()`.
A helper that hands back rows takes a type parameter rather than returning `Record<string, unknown>`
for every caller to cast. Declare a shape once (`RepoRef` in codeSplitter's `repos.ts`) and import it.
