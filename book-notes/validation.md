---
type: Reference
title: "Book edition and validation record"
description: "Record the book edition, its PDF identity, every page-checked passage, the corrections, and where the book does not fit a federated GraphQL edge."
docId: DOC-1
generated:
  by: process:claude-code
  at: "2026-11-25T23:43:12Z"
resource: mori://shinzui/graphql-serving-patterns/docs/book-validation
tags: [book-notes, graphql, source-validation]
status: stable
sources:
  - resource: https://doi.org/10.1007/978-1-4842-8992-1
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-validation
---

# Book edition and validation record

## Edition

Peter Royal, *Building Modern Business Applications: Reactive Cloud Architecture for Java, Spring, and
PostgreSQL*, Apress, 2023. Ebook ISBN 978-1-4842-8992-1; [book DOI](https://doi.org/10.1007/978-1-4842-8992-1).

The PDF is held in [`mori://shinzui/event-sourcing-full-app-patterns`](mori://shinzui/event-sourcing-full-app-patterns),
project-relative `ebook.pdf` (artifact-level URI pending). Its SHA-256 is
`0a502d60ba9c1a58ac8ae871dc53def9a3d1b94ea01c01768658742271e9810b`. That is the same file the
[Keiro business-application catalog validated](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-validation),
so that catalog's chapter notes (DOC-1 to DOC-17 there) are cited directly for general claims. The PDF
and its extracted text are not distributed in this repository.

## Checked passages

Checked on 2026-11-25 against the PDF text (`pdftotext -layout`), with printed p. 112 also read as a
rendered page image. Printed page numbers are the ones at the foot of each page. The offset between
printed and PDF page numbers changes through the file, so each range is recorded as observed.

| Chapter | Printed pages | PDF pages | Offset | Note |
|---|---|---|---|---|
| 7, Constraints and Principles | 59–62 | 65–68 | +6 | [DOC-2](graphql-as-the-interface-constraint.md), [DOC-5](the-books-graphql-stack.md) |
| 8, High-Level Data Flow | 72–78 | 77–83 | +5 | [DOC-2](graphql-as-the-interface-constraint.md) |
| 10, Command Generator | 91–102 | 95–106 | +4 | [DOC-3](mutation-results-and-visibility.md), [DOC-4](live-queries-and-change-communication.md) |
| 11, Event Materializer | 105–116 | 109–120 | +4 | [DOC-4](live-queries-and-change-communication.md), [DOC-3](mutation-results-and-visibility.md), [DOC-6](federation-and-graphql-between-systems.md) |
| 12, Testing, Monitoring, and Observability | 119–120 | 123–124 | +4 | [DOC-3](mutation-results-and-visibility.md), [DOC-5](the-books-graphql-stack.md) |
| 13, Required Technologies | 133–143 | 136–146 | +3 | [DOC-5](the-books-graphql-stack.md), [DOC-4](live-queries-and-change-communication.md), [DOC-2](graphql-as-the-interface-constraint.md) |
| 14, Building with Modern Spring, Java, and PostgreSQL | 147–162 | 147–162 | 0 | [DOC-5](the-books-graphql-stack.md), [DOC-4](live-queries-and-change-communication.md) |
| 15, Expansion Points and Beyond | 169–175 | 169–175 | 0 | [DOC-6](federation-and-graphql-between-systems.md), [DOC-3](mutation-results-and-visibility.md) |

The notes are rewritten explanations. They quote only schema names and short phrases. Other chapters
are not re-checked here: cite the Keiro catalog's notes for them.

## Corrections and qualifications

Each row is a statement that was made, or is easily made, about the book, and what the checked pages
show.

| Claim | Local treatment | Book evidence |
|---|---|---|
| The book has no federation | Wrong. Chapter 15 describes Apollo Federation over services that each expose GraphQL. It is an expansion point, not the core design, and it covers only a query | pp. 173–175 |
| The book's live query is the only way to read | A query still returns a point-in-time snapshot. The book steers callers toward subscriptions as the primary way, and does not forbid rendering from a query | pp. 136, 159 |
| A subscription only carries future changes | Wrong. The live query sends a snapshot on subscribing, then further snapshots | pp. 111–112, 159, 161 |
| Every view change produces a subscription tick | Not guaranteed. Notifications are coarse, ephemeral and unordered | p. 141 |
| A change notification carries the changed data | In the book's mechanism it is a signal to re-run the query. The trigger example does carry the row as a payload, but the subscription re-reads | pp. 150–151, 160–161 |
| The book states that a live query must attach before it reads | It states that order only for the mutation result. For live queries it points to the message-log pattern | pp. 95, 160–161 |
| A successful mutation returns the changed data | It returns only a position, and says this is a deliberate difference from other advice | p. 98 |
| A position is one global number | True of the core design with one event log. With more logs, the book pairs the revision with the log it belongs to | pp. 98, 108, 169–170 |
| A request carries one mutation | Several are allowed and run serially. The book prefers one, for reasoning about failure | p. 92 |
| A repeated request identifier returns the original result | The book leans toward a distinct failure plus a lookup query, and names returning a variation of success as the alternative | pp. 94–95 |
| The book prescribes a subscription transport | It names Server-Sent Events and WebSockets and chooses neither | p. 62 |
| The book's schema is written schema-first, so code-first is a departure | The claim is that the schema is designed as a contract and not projected from an internal model. The authoring tool is a translation | p. 72 |

## Where the book does not fit a federated GraphQL edge

The book's core design is one application: one GraphQL service, one command processor, one event log
and one view. Each row names an assumption, the page that shows it, and the note that discusses it.
A pattern that departs here records `diverges`.

| Book assumption | Shown on | Why it does not fit an edge over separately owned services | Note |
|---|---|---|---|
| One GraphQL service reads one materialized view, and its resolvers query the view's database directly | pp. 134, 161 | The edge reads through each owner's read interface and owns no view | [DOC-5](the-books-graphql-stack.md) |
| Subgraphs are the domain services, each exposing GraphQL, behind a separately deployed router | pp. 173–175 | The backend services know nothing about GraphQL, so a subgraph is an adapter at the edge | [DOC-6](federation-and-graphql-between-systems.md) |
| The command generator waits on the processed-command log | pp. 91, 95 | The edge cannot see an owner's logs. The owner's command interface reports the disposition | [DOC-3](mutation-results-and-visibility.md) |
| One command processor and one event log, so one integer position | pp. 98, 142 | Each owner has its own log, so a position is scoped to an owner | [DOC-3](mutation-results-and-visibility.md) |
| Every query has a same-named live query, and the subscription is the primary read | pp. 111–112, 136 | A normalized client renders a screen from one query and merges later payloads by object identity. A whole-screen snapshot per change re-sends everything | [DOC-4](live-queries-and-change-communication.md) |
| The change notification comes from the view's own database | pp. 141, 150–151, 160 | The edge needs a signal from every owner, delivered across a process boundary | [DOC-5](the-books-graphql-stack.md) |
| Success returns only a position | p. 98 | A normalized client may need the changed objects or their identities | [DOC-3](mutation-results-and-visibility.md) |

The book does not discuss pagination or connections, global object identification, normalized client
stores, persisted operations, authorization, or subscriptions and mutations through a router. Guidance
on those comes from the upstream and specification layers, not from the book.
