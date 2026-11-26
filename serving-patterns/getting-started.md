---
type: Navigation
title: GraphQL serving patterns
description: Choose composition, read, live-screen and mutation patterns for a GraphQL product API served over GraphQL-agnostic backend services.
generated:
  by: process:claude-code
  at: "2026-11-26T00:28:07Z"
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

## Start from a question

| You are deciding | Read |
|---|---|
| Where the schema's code lives and who owns each type | [Subgraphs as context adapters](composition/subgraphs-as-context-adapters.md) |
| What a global ID is, and which subgraph answers `node(id)` | [Entity ownership and the node hub](composition/entity-ownership-and-the-node-hub.md) |
| How subgraphs run in one process, and what a request shares | [In-process execution and request context](composition/in-process-execution-and-request-context.md) |
| What one screen load looks like, and how lists page | [Query-first screens](reads/query-first-screens.md) |
| How to keep owner calls and authorization calls bounded | [Batching and authorization fan-in](reads/batching-and-authorization-fan-in.md) |
| How a subscription starts, what triggers an event, and how it ends | [Change signals and attachment](live/change-signals-and-attachment.md) |
| What a screen subscribes to, and what the payloads look like | [Node and connection subscriptions](live/node-and-connection-subscriptions.md) |
| What a mutation returns, and how a retry stays safe | [Single-owner mutations](commands/single-owner-mutations.md) |
| Which documents may run, and what is recorded about each | [Persisted operations and plan artifacts](operations/persisted-operations-and-plan-artifacts.md) |
| How all of it fits on one screen | [A worked screen: discussion on a document](examples/discussion-on-a-document.md) |

A first reading order is the worked screen, then the three composition patterns, then reads, live
screens, commands and operations.

## Three things that are easy to get wrong

Each of these read well on paper and failed when run. Each has a check in the
[serving harness](../docs/validation/serving-harness.md) that reproduces the failure.

- **A node hub that only routes invents objects.** It must ask the owner before it answers
  ([entity ownership and the node hub](composition/entity-ownership-and-the-node-hub.md)).
- **A subscription keeps one context for its whole life.** Anything cached in it goes stale after the
  first event, so each event needs a new read scope
  ([in-process execution and request context](composition/in-process-execution-and-request-context.md)).
- **A snapshot does not close the gap unless the listener exists first.** Attach, then read
  ([change signals and attachment](live/change-signals-and-attachment.md)).

## How far to trust a pattern

Every pattern ends with an Evidence section that separates three things: upstream source that was
read, behavior that was executed in this repository's harness, and illustration. The harness ran one
major version behind the Hive Gateway source the patterns cite, and it proves behavior, not cost. No
pattern has been run with a Relay client or a real owner service. What each pattern has not shown is
listed at its end.

## Where to go next

The [authoring contract](architecture/authoring-contract.md) explains how a pattern relates to its
baseline and how to depart from the book. The [source map](architecture/source-map.md) lists every
source this catalog draws on, its owner, and the pattern that covers it.
