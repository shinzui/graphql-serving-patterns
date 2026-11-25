---
type: Explanation
title: "Live queries and change communication"
description: "How the book keeps a caller current: a subscription that sends a snapshot and then new snapshots, driven by change notifications that carry no guarantee of one tick per change."
docId: DOC-4
generated:
  by: process:claude-code
  at: "2026-11-25T23:41:53Z"
resource: mori://shinzui/graphql-serving-patterns/docs/book-live-queries-and-change-communication
tags: [book-notes, graphql]
status: stable
sources:
  - resource: https://doi.org/10.1007/978-1-4842-8992-1_11
  - resource: https://doi.org/10.1007/978-1-4842-8992-1_13
  - resource: https://doi.org/10.1007/978-1-4842-8992-1_14
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-event-materializer
---

# Live queries and change communication

Chapter 11 of Peter Royal's *Building Modern Business Applications* (2023), with the mechanism from
chapters 13 and 14. Checked passages: printed pp. 105–116 (PDF pages 109–120); pp. 134–136 and 141
(PDF pages 137–139 and 144); pp. 159–161 (PDF pages 159–161). Printed p. 112 was also read as a page
image. See the [edition and validation record](validation.md). The Keiro note
[`book-event-materializer`](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-event-materializer) covers materialization. This note covers the
subscription the caller holds.

## The view the subscription reads

The view model exists to answer GraphQL requests, so its stored shape should need little
transformation (p. 105). Put the revision (the event sequence number) and provenance in the schema.
The book uses one reusable type for both (pp. 105–106).

Events are materialized in order, in a transaction. Using the processed-command log, the events of one
command can be one transaction, so a reader sees only states that are consistent at the end of a
mutation (pp. 106–107, 134–135). A checkpoint records the last materialized sequence number, which
makes "wait until at least this position" possible (p. 107).

With several input logs, a checkpoint is kept per source. Events from different sources interleave by
arrival, so the derivation must reach the same result in any arrival order (p. 108). A position is
therefore meaningful per source, not across them.

The view is disposable. A new version can rebuild from the start of the log in a new location while
the old one keeps serving (pp. 109–110).

## The live query

The specification gives a subscription no meaning beyond "a sequence of the field's type" (p. 111).
The book uses the **live query** pattern (pp. 111–112):

- the `Subscription` type has a field with the same name, arguments and type as a `Query` field;
- on subscribing, the caller receives a snapshot of the current state;
- as the requested data changes, further snapshots follow, for as long as the subscription is held.

Each tick is a full state, not a description of what changed. The book finds that this suits
interfaces, which display states. A transport may send differences underneath, as long as the
developer sees full states (p. 112).

Chapter 14 states it again: a query gives a point-in-time snapshot, and a subscription gives a
snapshot followed by further snapshots (p. 159). The two root fields return the same data (p. 161).
The schema cannot express these semantics, so they must be documented (p. 112).

The same subscription can serve another system that needs the state and not the reason for the change
(p. 112).

## What causes a tick

After materializing an event, the materializer can work out which subscriptions are affected, or let
the store emit change events (p. 113). The design chapters describe it as follows:

- the materializer publishes a fire-and-forget message when it updates the view for a domain
  identifier (pp. 135, 141);
- each GraphQL subscription is a transient subscription to those messages (p. 141);
- a message is a signal to *re-execute the query*. It is not the data (pp. 160–161).

The pub/sub channel is ephemeral and unordered. A subscriber gets nothing published before it arrived,
and loses anything undelivered when it leaves (p. 141). A tick per update is **not** guaranteed, since
what changed in the view and what the selection set asks for differ. The book accepts coarse
notifications, and tunes them only when measured (p. 141).

The book states one ordering rule explicitly, for the mutation result: subscribe to the
processed-command log *before* appending the command, or a fast result is missed (p. 95). It does not
spell out the equivalent order for a live query. It says that a live query follows the message-log
pattern, where a notification triggers a read from the last known position (pp. 160–161).

## When the view fails

If the view store is unavailable, reads fail and writes continue. Where mutations need a revision
read from the view, writes are effectively disabled as well (p. 114). If the materializer cannot
handle an event, it stops, for that source at least. Queries keep serving the older view (pp. 114–115).

## Fit for a federated edge

**Transfers.** A snapshot at subscription time, notifications as wake-up signals with data re-read
from the view, tolerance for coarse and missed signals, per-source positions, and revisions exposed in
the schema.

**Transfers with translation.** "Re-execute the query" is one resolver over one view in the book. At a
federated edge, the re-read resolves through the gateway across subgraphs, with the subscriber's own
request context. The attach-before-read order that the book states only for mutation results (p. 95)
has to be stated for live screens too.

**Does not fit as written.** The book pairs every query with a same-named subscription and makes the
subscription the primary way to read (p. 136). That fits a client that renders whatever the latest
snapshot says. It does not fit a client with a normalized store that renders a screen from one query
and merges later payloads by object identity. A whole-screen live query would re-send the whole
screen for one changed row, and a list would be re-sent as a list. The book does not discuss
pagination, connections or normalized clients.
