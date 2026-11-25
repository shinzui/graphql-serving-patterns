---
type: Reference
title: "Book edition and validation record"
description: "Record the book edition, its PDF identity, every page-checked passage, the corrections, and where the book does not fit a federated GraphQL edge."
docId: DOC-1
generated:
  by: process:claude-code
  at: "2026-11-25T23:30:00Z"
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

None yet. This bundle adds notes only for the GraphQL passages the Keiro notes summarize briefly: the
interface constraint, mutation results, live queries and change communication, and the book's GraphQL
stack (chapters 7, 8, 10, 11, 13 and 14). Each note will cite printed and PDF pages, and this record
will list every checked range, the corrections, and the places where the book does not fit a
federated GraphQL edge over separately owned services.
