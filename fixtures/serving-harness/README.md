# Serving harness

Executed evidence for the serving pattern catalog. It is not a product and not a starting point for
one. It runs four logical subgraphs (directory, documents, conversations and the `node` hub) inside
one process under the Hive Gateway runtime, over three fake owner services that know nothing about
GraphQL, and checks the behavior the patterns rely on.

```bash
bun install --frozen-lockfile
bun verify.ts
```

`just verify-harness` does both from the repository root. The run prints a transcript and exits
nonzero if a check fails. The recorded transcript is in
[`docs/validation/serving-harness.md`](../../docs/validation/serving-harness.md).

- `runtime.ts`: the global ID codec, the fake owners, the request context with its read scopes, change
  signals, and the builder factory.
- `subgraphs.ts`: the four subgraphs and their manifests.
- `gateway.ts`: composition, the in-process transport, and a test client.
- `verify.ts`: the checks. Checks named "defect" switch a safeguard off and assert the wrong result.

The versions are pinned exactly in `package.json`. They are older than the upstream revisions the
patterns cite, for a reason recorded in the transcript. The code runs under Bun and is not type-checked.
