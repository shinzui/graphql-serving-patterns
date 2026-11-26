# Attach live screens before reading their snapshot

Status: Accepted
Date: 2026-11-26

## Context

Screens render from a query and are kept current by GraphQL subscriptions (user direction,
2026-11-25). A change that lands after the query read its data and before the subscription is
listening is lost unless something closes that gap.

Three sources bear on how:

- the book's live query sends a snapshot when a caller subscribes, and treats a notification as a
  signal to read again ([DOC-4](../../book-notes/live-queries-and-change-communication.md));
- the Keiro business-application catalog records the gap and chooses invalidation followed by a second
  query, because no resumable browser stream had been proved
  (`mori://shinzui/keiro-runtime-business-application-patterns`, project-relative
  `docs/adr/0003-reconcile-live-screens-through-authorized-read-contracts.md`, artifact-level URI
  pending);
- the application guides argue for rendering from a query
  (`mori://shinzui/event-sourcing-full-app-patterns/docs/screen-data-query-first-rationale`).

A snapshot alone does not close the gap. An ordering model and a running harness both show that a
snapshot read before the listener exists loses the change in between, and that a pub/sub iterator
which has not been read yet is not listening.

## Decision

Every subscription the edge serves follows one rule:

1. **Attach**: register the listener for the boundary's change signals.
2. **Read** the boundary's current state and emit it as the first event.
3. On each signal, **read again** with the subscriber's authority and a new read scope, and emit the
   result. A signal carries a reference and a position, and no data.

Clients start a subscription after they have applied the query's response. A client that starts both
at once must never replace a node with a lower revision of itself.

Prefer boundaries whose events are reads: a node, and the edges added to a connection after a cursor.
They need no continuity, so a lost signal delays an update and cannot corrupt a screen. A boundary
that cannot be repaired by reading ends with `RESYNC_REQUIRED`, and the client refetches and
resubscribes.

A subscription is offered only where an owner emits change signals. Elsewhere the screen uses the
query with a refresh policy, which is the Keiro catalog's default and stays the fallback everywhere.

## Consequences

The edge re-reads for every subscriber on every signal, so an event costs what the query costs. That
buys per-subscriber authorization and payloads in the query's own types.

Delivery is not durable. A signal lost in transit is repaired by the next signal or by the refresh
policy, not by replay. A boundary that needs every intermediate state needs a resumable stream, which
this catalog does not provide.

This departs from the book in two ways that the patterns record as `diverges`: the screen's first data
comes from a query, and a subscription is attached to a live boundary, not to a whole screen.

Evidence: `scripts/check-live-attachment.py` (run by `just check-docs`),
[live attachment evidence](../validation/live-attachment.md), and the "attachment" checks in the
[serving harness transcript](../validation/serving-harness.md). Patterns:
[change signals and attachment](../../serving-patterns/live/change-signals-and-attachment.md) and
[node and connection subscriptions](../../serving-patterns/live/node-and-connection-subscriptions.md).
