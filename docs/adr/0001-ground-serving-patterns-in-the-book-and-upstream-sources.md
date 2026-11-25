# Ground serving patterns in the book and upstream sources

Status: Accepted
Date: 2026-11-25

## Context

Gateways such as `mori://shinzui/madoguchi` serve a GraphQL product API over backend services that know
nothing about GraphQL. They make the same decisions repeatedly: how to compose the schema, how a screen
reads and stays live, how a mutation reports what happened, and how the operation set is governed.
Peter Royal's *Building Modern Business Applications* describes a coherent GraphQL application with
semantic mutations, materialized views and live queries. Its core design is one Java and PostgreSQL
application with one GraphQL service, though. Federation appears only as an expansion point (chapter
15, [DOC-6](../../book-notes/federation-and-graphql-between-systems.md)), over services that each expose
GraphQL, and for queries only. The book does not cover GraphQL-agnostic backend services, subscriptions
or mutations through a router, or Relay. The
upstream libraries (Hive Gateway, Yoga, Pothos, Relay) define what is actually possible at runtime. The
Keiro catalogs already own event-sourcing mechanics. `mori://shinzui/keiro-runtime-patterns/okf/adrs/concepts/ADR-6`
requires one normative owner per topic.

## Decision

This catalog owns serving-edge decisions only. Event-sourcing mechanics remain with
`mori://shinzui/keiro-runtime-patterns` and `mori://shinzui/keiro-runtime-business-application-patterns`.
Upstream behavior remains with each library.

Three source layers stay distinct:

- **The book**, cited only through page-checked notes. This repository's `book-notes/` covers the GraphQL
  passages, and the Keiro catalog's notes cover the same edition's general chapters (matching PDF
  SHA-256).
- **Application guides** about the book (`mori://shinzui/event-sourcing-full-app-patterns`), which are
  adaptations, not book claims.
- **Upstream sources**, cited at the exact revision read.

The book grounds the catalog but does not bind it (user direction, 2026-11-25). Where its choice does not
fit a federated edge, a pattern follows the better choice and records `diverges`, naming the passage, the
changed decision, when to choose it, its cost, and the guarantee it keeps.

Every pattern names a `baseline` and a `relationship` (`supplements`, `diverges` or `gap`). Inherited
topics are source-map rows only. Use the shared `documentation.patternCatalog` and
`documentation.userDocumentation` profiles, pinned at `okf-profiles` v0.25.0, rather than a bespoke one.

## Consequences

Book claims need a passage check before a pattern relies on them, and upstream claims need a revision
that was actually read. A pattern cannot cite a library default as authority without saying which
release. Divergences from the book are visible and reviewable rather than silent. The catalog stays
documentation: an example is labeled illustrative, statically checked or executed, and a cited
upstream test is source evidence, not an execution in this repository.

See the [authoring contract](../../serving-patterns/architecture/authoring-contract.md) and the
[source map](../../serving-patterns/architecture/source-map.md).
