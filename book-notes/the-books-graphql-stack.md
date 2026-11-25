---
type: Explanation
title: "The book's GraphQL stack"
description: "The capabilities the book requires of its infrastructure, and the Java, Spring and PostgreSQL products it uses for them, read as an implementation translation."
docId: DOC-5
generated:
  by: process:claude-code
  at: "2026-11-25T23:41:53Z"
resource: mori://shinzui/graphql-serving-patterns/docs/book-the-books-graphql-stack
tags: [book-notes, graphql]
status: stable
sources:
  - resource: https://doi.org/10.1007/978-1-4842-8992-1_13
  - resource: https://doi.org/10.1007/978-1-4842-8992-1_14
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-required-technologies
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-implementation-translation
---

# The book's GraphQL stack

Chapters 13 and 14 of Peter Royal's *Building Modern Business Applications* (2023), with one passage
from chapter 12. Checked passages: printed pp. 133–143 (PDF pages 136–146); pp. 147–162 (PDF pages
147–162); p. 120 (PDF page 124). See the [edition and validation record](validation.md). The Keiro
notes [`book-required-technologies`](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-required-technologies) and
[`book-implementation-translation`](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-implementation-translation) cover both chapters for the
whole design. This note keeps to what serves GraphQL.

## What the design requires

Chapter 13 names capabilities, not products (p. 140). Three matter to the serving side:

- **Pub/sub messaging.** Many publishers and subscribers, no defined order, ephemeral messages.
  A subscriber receives nothing published before it arrived (p. 141). It turns an append-only log into
  an endless stream: a publish after commit triggers a re-read from the last position seen. It also
  backs GraphQL subscriptions (p. 141).
- **A database for the view.** The choice depends on the domain and is not permanent, because the
  event log is authoritative (p. 142).
- **Distributed locking.** The command processor and the materialization engine are singletons. Any
  instance can serve reads (p. 142).

Queries and subscriptions are served by a *view module* that reads the materialized view. The book
leaves it unspecified, because it depends on the domain (p. 134).

## What the book uses

- **PostgreSQL for all four capabilities**, to keep operations small (pp. 147–148). `NOTIFY` is
  transactional: a message is delivered only after its transaction commits, and never if it rolls back
  (p. 151). A connection that issues `LISTEN` is dedicated to listening (p. 151).
- **GraphQL-Java** for execution only. It leaves communication with other systems to its user. Its
  subscriptions use the Reactive Streams interfaces (p. 154).
- **Spring for GraphQL** on Spring Boot. Each field is backed by a `DataFetcher`, which may return a
  Project Reactor `Mono` or `Flux`. That makes request deadlines straightforward (p. 159). The fetchers
  for `Query` and `Subscription` root fields query the view's own database schema, so the two schemas
  barely differ (p. 161).
- **R2DBC**, whose PostgreSQL driver delivers `LISTEN` results as a `Flux` (p. 158).

The log reader and the subscription share one mechanism: a query loads the data, and a notification
tells the application to run it again (pp. 160–161). Only the latest notification needs to be kept,
which is what makes backpressure simple (p. 160).

**Transport.** Chapter 14 does not name a subscription transport. Chapter 7 names Server-Sent Events
and WebSockets as the two available (p. 62). For system tests, the book calls the GraphQL
implementation directly and tests the HTTP edge separately (p. 120).

**Language.** The book invites the reader to use another language or runtime, and asks only that its
expected lifetime be weighed (p. 154).

## Fit for a federated edge

**Transfers with translation.** Everything in chapter 14 is a product choice, and another product is
a translation, not a departure. What must survive the translation:

- a change notification is published only after the view change commits (p. 151);
- a notification is a signal to re-read, never the only copy of the data (pp. 141, 160);
- the consumer keeps only the latest signal under load (p. 160);
- a missed or coarse signal is tolerated, because the next read returns current state (p. 141).

**Does not fit as written.** The resolvers read the view's database directly (p. 161), and the
notification channel is the same database's. A gateway over separately owned services has neither. It
reads through each owner's read interface, and it needs a change signal that reaches it from every
owner.
