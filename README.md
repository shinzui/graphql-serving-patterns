# GraphQL serving patterns

Patterns for serving a GraphQL product API over backend services that know nothing about GraphQL. The
catalog covers in-process federation of logical subgraphs, query-first and live screens through GraphQL
subscriptions, mutations that report disposition separately from read visibility, and operation
governance.

The principles are grounded in Peter Royal's *Building Modern Business Applications*. The runtime
behavior is grounded in upstream sources cited at exact revisions: Hive Gateway, GraphQL Yoga, Pothos,
Relay, and the GraphQL and Apollo Federation specifications. The book grounds the catalog but does not
bind it: where it does not fit a federated edge over separately owned services, a pattern records the
departure. Event-sourcing mechanics stay with `mori://shinzui/keiro-runtime-patterns` and
`mori://shinzui/keiro-runtime-business-application-patterns`.

Start with [getting started](serving-patterns/getting-started.md), which maps ten patterns to the
questions they answer. The supporting
[book notes](book-notes/index.md) carry the [validation record](book-notes/validation.md). The
[MasterPlan](docs/masterplans/1-bootstrap-a-book-aligned-graphql-serving-pattern-catalog.md) tracks
the work.

## Validate and discover

Prerequisites: OKF 0.13.0.0 or later with OKF 0.2 support, Dhall and `dhall-to-json`, Bun 1.4 or later,
Python 3, Git and Just. Mori is needed only to refresh local discovery. The checks were last run with
OKF commit `e0dd9e30`. There is no CI yet: run the checks locally before pushing.

```bash
just check-docs
just check-docs HEAD
# At catalog completion, reject unfinished coverage:
just check-docs --complete
just test-checks
mori register --local
mori path mori://shinzui/graphql-serving-patterns/docs/getting-started
```

`just check-docs` also runs `scripts/check-live-attachment.py`, an ordering model for live screens.

## Executed evidence

`fixtures/serving-harness/` runs the patterns' claims against a real gateway in one process, with fake
owner services. It needs network access once, to install its pinned packages.

```bash
just verify-harness
```

Its recorded transcript is [`docs/validation/serving-harness.md`](docs/validation/serving-harness.md).
Run it before changing a pattern's Evidence section, and replace the transcript when its pinned
versions change. `just check-docs` does not run it.

Checks run in a temporary copy and never rewrite the working tree. To refresh the generated indexes on
purpose, run `okf index serving-patterns --write --okf-version 0.2` and
`okf index book-notes --write --okf-version 0.2`. Record each material change with `okf log add`.
