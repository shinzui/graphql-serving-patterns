---
type: Guide
title: "Authoring serving patterns"
description: "Relate every pattern to a named baseline, keep the book and upstream source layers apart, and make departures from the book explicit."
generated:
  by: process:claude-code
  at: "2026-11-26T00:07:22Z"
resource: mori://shinzui/graphql-serving-patterns/docs/architecture-authoring-contract
tags: [graphql, serving, authoring]
status: current
sources:
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/architecture-authoring-contract
  - resource: mori://shinzui/keiro-runtime-patterns/okf/adrs/concepts/ADR-6
---

# Authoring serving patterns

## Ownership

One owner per topic ([`ADR-6`](mori://shinzui/keiro-runtime-patterns/okf/adrs/concepts/ADR-6)). This
catalog owns decisions made at the **GraphQL serving edge**: how the schema is composed and executed, how
a screen reads and stays live, how a mutation reports what happened, and how the operation set is
governed. Upstream libraries own their own behavior. Command processing, materialization and freshness
are owned by [`mori://shinzui/keiro-runtime-patterns`](mori://shinzui/keiro-runtime-patterns) and the
[Keiro business-application catalog](mori://shinzui/keiro-runtime-business-application-patterns). A
pattern here links to those owners and adds only what the edge decides. Copying an upstream recipe or a
Keiro contract is not a pattern.

## Three source layers

- **Book.** Peter Royal's *Building Modern Business Applications*. Cite a book claim through a page-checked
  note: a `DOC-N` handle in this repository's [book notes](../../book-notes/index.md), or a Keiro
  catalog note such as
  [`book-event-materializer`](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-event-materializer).
  Never cite the PDF directly. The checker rejects it.
- **Adaptation.** Application guides written about the book, in
  [`mori://shinzui/event-sourcing-full-app-patterns`](mori://shinzui/event-sourcing-full-app-patterns).
  A guide's recommendation is never presented as the book's.
- **Upstream.** Library sources and specifications. Cite the **upstream commit** you read and the file.
  The Mori corpus holds each upstream project as a Git subtree inside a local wrapper repository, so the
  wrapper's own commit means nothing upstream. Take the upstream commit from the wrapper's subtree
  history (`git log --grep "^Add '" --grep "^Merge commit '"`), and add the wrapper commit only as a
  local convenience. For example, Hive Gateway at upstream `61ba30d4` (corpus wrapper `01e2ea4e`). If
  the corpus moves, re-read before citing the new commit. Cite a specification by URL and the date read.

**The book grounds this catalog. It does not bind it.** The book describes a single Java, Spring and
PostgreSQL application with one GraphQL service. Where its choice does not fit a federated edge over
separately owned services, follow the better choice and record it as a divergence. Following the book
is never a reason on its own, and a departure from it is never hidden. A different language or framework
(Java, Spring, GraphQL-Java) is an implementation translation, not a divergence of principle.

## Pattern shape

A `Pattern` concept lives in a subject folder (`composition/`, `reads/`, `live/`, `commands/`,
`operations/`, `examples/`) and has these sections, in order:

1. `Problem and applicability`: the decision this pattern answers, and when it applies.
2. `Book principle and source layer`: what the book says, through a note, and whether this pattern
   follows, translates or departs from it.
3. `Upstream baseline`: the upstream behavior relied on, with revision and file.
4. `Serving recommendation`: the named choice this pattern adds.
5. `Alternatives and divergences`: the options considered, and for every divergence the departed
   baseline or book passage, the changed decision, when to choose it, its cost, and the guarantee it keeps.
6. `Failure and recovery`: what breaks, what the client observes, and how it recovers.
7. `Evidence`: upstream commits and files, with each example labeled **illustrative**, **statically
   checked** or **executed**. A cited upstream test is source evidence unless its execution in this
   repository is recorded. A pattern never claims a running implementation it has not observed.

**Executed** has one meaning here: a named check in the
[serving harness transcript](../../docs/validation/serving-harness.md), which records the exact package
versions that ran. When those versions differ from the cited source, the pattern says so. The harness
proves behavior, not cost. A claim about latency or overhead needs a measurement of its own.

Frontmatter adds two fields to the profile's:

- `baseline`: the nearest baseline, as a `mori://` URI or a specification URL;
- `relationship`: one of the following.
  - **supplements**: adds a serving decision the baseline leaves to its consumer.
  - **diverges**: deliberately departs from a named baseline or from the book.
  - **gap**: a needed behavior without evidence yet. Give a supported fallback, and say what evidence
    would close the gap.

A topic the baseline already covers is **inherited**: it gets a source-map row, never a pattern.
Narrative patterns carry no `PAT-N` handle. Promoting a pattern to an assessable one is a separate,
deliberate decision.

## Identity, logs and indexes

Every concept's `resource` is `mori://shinzui/graphql-serving-patterns/docs/<key>`, and its DocRef with
the same key is registered in `mori.dhall`. Keep keys stable across file renames. Book notes carry
stable `DOC-N` handles from `okf id next`. Update `generated.at` for a material change and add an entry
to the nearest `log.md`. Never hand-edit an `index.md`: regenerate it. Plans, ADRs, validation evidence
and scripts stay outside both bundles.

## Validating a change

From the repository root:

```bash
okf log add serving-patterns <concept-id> -m 'Describe the material change.'
okf index serving-patterns --write --okf-version 0.2
okf index book-notes --write --okf-version 0.2
just check-docs
just check-docs HEAD    # also checks that every changed concept changed its nearest log
just test-checks
mori register --local
```

The checker validates the frozen profiles, the manifest, strict OKF metadata, the DocRef join, the
pattern sections and fields, local links, the source map, graph integrity and index freshness. It
cannot judge semantic accuracy or non-duplication. Those still need a direct comparison with the cited
source. The [source map](source-map.md) is the finite coverage boundary. `just check-docs --complete`
rejects any row still `planned`.
