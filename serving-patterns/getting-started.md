---
type: Navigation
title: GraphQL serving patterns
description: Choose composition, read, live-screen and mutation patterns for a GraphQL product API served over GraphQL-agnostic backend services.
generated:
  by: process:claude-code
  at: "2026-11-25T23:45:00Z"
resource: mori://shinzui/graphql-serving-patterns/docs/getting-started
tags: [graphql, serving, navigation]
status: current
sources:
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/getting-started
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-validation
---

# GraphQL serving patterns

Start with a screen or a command and the person using it. This catalog covers the **serving edge**:
the GraphQL product API that people and user interfaces call, composed over backend services that
know nothing about GraphQL. Its patterns cover:

- how the schema is composed from logical subgraphs that run inside one process;
- how a screen reads its data and stays live through GraphQL subscriptions;
- how a mutation reports what happened;
- how the set of operations is governed.

## Where the guidance comes from

Three layers, kept apart on purpose:

- **The book.** Peter Royal's *Building Modern Business Applications* grounds the principles: GraphQL
  as the interface, semantic mutations, materialized views, and live queries that start with a
  snapshot. General chapters are page-checked in the
  [Keiro business-application catalog's book notes](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-validation).
  This catalog's own [book notes](../book-notes/index.md) cover the GraphQL passages in more depth.
- **Application guides about the book**, in
  [`mori://shinzui/event-sourcing-full-app-patterns`](mori://shinzui/event-sourcing-full-app-patterns).
  They are adaptations, not book claims.
- **Upstream sources and specifications**: Hive Gateway, GraphQL Yoga, Pothos, Relay, and the GraphQL
  and Apollo Federation specifications. Each is cited at the exact revision a pattern relies on.

The book grounds the catalog; it does not bind it. The book describes a single Java and PostgreSQL
application with one GraphQL service. Where that does not fit a federated edge over separately owned
services, a pattern says so and records the departure.

Event-sourcing mechanics belong elsewhere. Command processing, materialization and freshness are
owned by [`mori://shinzui/keiro-runtime-patterns`](mori://shinzui/keiro-runtime-patterns) and the
[Keiro business-application catalog](mori://shinzui/keiro-runtime-business-application-patterns). This
catalog links to them and adds only what the GraphQL edge decides.

## Where to go next

The [authoring contract](architecture/authoring-contract.md) explains how a pattern relates to its
baseline and how to depart from the book. The [source map](architecture/source-map.md) lists every
source this catalog draws on, its owner, and the pattern that covers it.
