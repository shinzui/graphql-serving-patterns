# Catalog bootstrap evidence

Recorded for `docs/plans/1-bootstrap-the-okf-catalog-contract-and-source-to-baseline-coverage-map.md`.

## Release and pin verification (2026-11-25)

- **okf-profiles.** `gh api repos/shinzui/okf-profiles/tags` lists `v0.25.0` (commit `db3e638`, tagged
  2026-10-23) as the latest tag. Both `okf/serving-patterns.dhall` (`documentation.patternCatalog`) and
  `okf/book-notes.dhall` (`documentation.userDocumentation`) import
  `https://raw.githubusercontent.com/shinzui/okf-profiles/v0.25.0/package.dhall` with integrity hash
  `sha256:ec74cc6f7b8ee1a5af81ee7fc8804f35cf2c9ba4010671d9e881da72eb6719d3`, frozen with `dhall freeze`.
  The profile source was read at the tag (`profiles/documentation/pattern-catalog.dhall` and
  `user-documentation.dhall`). It requires a `Navigation` concept named `getting-started` at the bundle
  root, puts every other pattern concept in a subdirectory, and uses `current` / `deprecated` status for
  patterns and DOC-N handles for notes.
- **mori-schema.** `mori.dhall` pins commit `1ed7527a9132dd3f4f2251c2ab7891fadb7006e8`
  (`sha256:30f64b8c…afa1`), the schema embedded in the installed Mori and used by
  `mori://shinzui/madoguchi` after `mori schema upgrade`. `mori validate` reports no violations.
- **OKF CLI.** Installed `okf v0.13.0.0`, commit `e0dd9e3047285caff6c4c4d9c6aee06e6ebb31b7`. CI pins
  the same commit.

## Discovery

`mori identity mint --write` assigned stable ID `project_01m8ag8tmrehpbmtw8m7n92842`.
`mori register --local` registered `shinzui/graphql-serving-patterns` in the local registry only.
Nothing was published to a shared registry, and the repository has no remote.

```text
$ mori path mori://shinzui/graphql-serving-patterns/docs/getting-started
/Users/shinzui/Keikaku/bokuno/graphql-serving-patterns/serving-patterns/getting-started.md
$ mori path mori://shinzui/graphql-serving-patterns/docs/book-validation
/Users/shinzui/Keikaku/bokuno/graphql-serving-patterns/book-notes/validation.md
```

## Checker and rejection fixtures

```text
$ just check-docs
No BASE_REF supplied: diff-aware log pairing not checked.
OK: 1 concepts (okf_version 0.2)
OK: 1 concepts (okf_version 0.2)
Catalog checks passed: 2 concepts across 2 bundles, 0 source-map entries.

$ python3 scripts/test-catalog-checks.py
PASS: missing description rejected for the expected reason
PASS: broken link rejected for the expected reason
PASS: stale index rejected for the expected reason
PASS: stale book index rejected for the expected reason
PASS: invalid book metadata rejected for the expected reason
PASS: direct pdf citation rejected for the expected reason
PASS: missing pattern section rejected for the expected reason
PASS: unlogged change rejected for the expected reason
```

The CI workflow `.github/workflows/serving-patterns.yml` runs the same commands. It has not run,
because the repository has no remote.
