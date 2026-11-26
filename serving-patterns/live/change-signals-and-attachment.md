---
type: Pattern
title: "Change signals and attachment"
description: "Keep a query-rendered screen live with subscriptions that attach before they read, emit a snapshot, and re-read the owner on every change signal."
generated:
  by: process:claude-code
  at: "2026-11-26T01:30:00Z"
resource: mori://shinzui/graphql-serving-patterns/docs/live-change-signals-and-attachment
tags: [graphql, serving, live, subscriptions]
status: current
relationship: diverges
baseline: mori://shinzui/graphql-serving-patterns/docs/book-live-queries-and-change-communication
sources:
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-live-queries-and-change-communication
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-the-books-graphql-stack
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-mutation-results-and-visibility
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-event-materializer
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/reads-query-and-live-updates
  - resource: mori://shinzui/event-sourcing-full-app-patterns/docs/screen-data-query-first-rationale
  - resource: mori://shinzui/event-sourcing-full-app-patterns/docs/subscription-flow-implementation
  - resource: mori://graphql-hive/graphql-yoga/packages/@graphql-yoga/plugin-graphql-sse
  - resource: mori://graphql-hive/gateway/packages/@graphql-tools/federation
  - resource: mori://shinzui/graphql-serving-patterns/docs/composition-in-process-execution-and-request-context
  - resource: mori://shinzui/graphql-serving-patterns/docs/composition-entity-ownership-and-the-node-hub
---

# Change signals and attachment

## Problem and applicability

A screen has rendered from a query. Now it should stay current while it is open. A subscription can
push changes to it, and four things can go wrong:

- a change lands after the query read its data and before the subscription is listening, and nobody
  ever tells the screen;
- a pushed payload shows data the subscriber may no longer see;
- a pushed payload is older than what the screen already shows;
- the stream is cut, and the screen does not know what it missed.

This pattern says how a subscription attaches, what triggers each event, what an event contains, and
how a subscription ends. It applies to every subscription the edge serves. The shapes of those
subscriptions are in [node and connection subscriptions](node-and-connection-subscriptions.md).

It defines four terms that other patterns use: a **change signal**, **attachment**, the **attach
snapshot**, and the end codes **`RESYNC_REQUIRED`** and **`FORBIDDEN`**. A **live boundary** is defined
in the companion pattern, and `visibleAsOf` in
[query-first screens](../reads/query-first-screens.md).

## Book principle and source layer

The book's live query sends the current state when a caller subscribes, and a new state each time the
data changes ([DOC-4](../../book-notes/live-queries-and-change-communication.md), pp. 111–112). What
causes a new state is a notification that the view changed. The notification carries no guarantee and
is a signal to read again, not the data (DOC-4, pp. 141, 160–161). A notification is published only
after the change is committed ([DOC-5](../../book-notes/the-books-graphql-stack.md), p. 151).

This pattern **follows** all of that: a snapshot on attachment, signals that only wake a re-read,
tolerance for a coarse or missing signal, and signals sent after commit.

It **departs** in two places, set out under "Alternatives and divergences": the screen renders from a
query and not from the live query, and one live query per screen becomes one subscription per live
boundary.

The book states an attach-before-act order only for a mutation's result
(DOC-4, citing p. 95). It does not state it for a live
query. This pattern states it.

## Upstream baseline

- **The GraphQL specification** gives a subscription one root field and a stream of results, and no
  other meaning. A schema cannot say that a subscription starts with a snapshot.
- **Hive Gateway** completes each subscription event with entity fields from other subgraphs. Its
  federation test shows that at the stitching level, and the harness shows it through the gateway
  runtime.
- **GraphQL Yoga**, which the gateway runtime embeds, serves a subscription as Server-Sent Events when
  the client accepts `text/event-stream`, and offers the GraphQL over SSE protocol as a plugin. Its
  pub/sub returns a lazy iterator: nothing is listening until the iterator is first read.
- **The Keiro read pattern**
  ([`reads-query-and-live-updates`](mori://shinzui/keiro-runtime-business-application-patterns/docs/reads-query-and-live-updates))
  records that a query followed by a later attachment loses changes in between. Its supported design
  is invalidation with a second query after the attach, because no resumable browser stream had been
  proved. It allows a snapshot subscription as an alternative, provided the handoff is handled.

## Serving recommendation

### A change signal names what changed, and nothing more

An owner emits a change signal when something a client may be watching has changed. A signal has:

- a reference to the boundary that changed, as a global ID;
- the owner's scope and the position of the change in that owner's read model.

It carries no field values. Three rules follow.

1. **An owner emits a signal only after its read model reflects the change.** A signal that arrives
   before the data would make the edge read the old state and report it as new.
2. **The edge normalizes every owner's stream into this one shape.** Subgraphs never see an owner's
   internal events.
3. **Signals are latched, not queued.** However many arrive for a boundary while the edge is busy, it
   keeps one wake-up. This bounds the work under a burst and loses nothing, because the next read
   returns the current state.

### Attach, then read

A subscription does two things when it starts, in this order:

1. **Attach**: register the listener for the boundary's change signals.
2. **Read** the boundary's current state, and emit it as the **attach snapshot**.

A change that lands before the attach is in the snapshot. A change that lands after it produces a
signal. There is no moment in which a change is neither read nor signalled.

The order is easy to get wrong in three ways, and each loses updates silently:

- **No snapshot.** A change between the query and the attach is never delivered.
- **Read, then attach.** A change between the two is never delivered. This includes any check that
  loads the object before attaching, because the load is cached and becomes the snapshot.
- **An iterator that is not yet listening.** Creating a pub/sub iterator does not register a
  listener. With Yoga's pub/sub, and with any lazy async iterator, the listener is registered on the
  first read. Attach means the listener exists, not that an object does.

### Every event is a read, with the subscriber's authority

On a signal, the subscription starts a new read scope and reads the boundary again through the owning
subgraph, with the subscriber's own context. An event is therefore exactly what the equivalent query
would return to this subscriber now. It is never a copy of what the signal or another subscriber saw.

Each event carries `visibleAsOf`, and a caller waiting for its own write compares it with the position
its mutation returned. Where the position comes from depends on the boundary:

- a node event carries the position its signal announced. The attach snapshot has no signal, and a node
  read returns no position, so its `visibleAsOf` is `null`;
- an edge event carries the position of the page read that found the edge. It is never `null`, on the
  backlog or after it.

### The client starts the subscription after the query's response

With attach-then-read on the server, a client that starts its subscription after it has applied the
query's response receives a snapshot at least as new as the query, and then events in order. Nothing
needs comparing.

A client that starts both at once can receive the query's response after a newer subscription
payload. That client must apply a guard: never replace a node with a lower `revision` of the same
node. The same guard covers a refetch that races an event.

### How a subscription ends

A subscription never skips a change silently. When it cannot go on correctly, it ends with a code, and
the client acts on the code.

| Code | When | What the client does |
|---|---|---|
| `NOT_FOUND` | At the start: the boundary is unknown, missing, or hidden from the subscriber | Nothing to subscribe to |
| `FORBIDDEN` | On an event: the subscriber may no longer see the boundary. No data is sent | Remove the object from the screen |
| `RESYNC_REQUIRED` | A read cannot bring the subscriber up to date: a removal may have been missed, or its cursor is too far behind to replay | Refetch the query, then subscribe again |
| Any other error | An event could not be read, for example because the owner is down. No data is sent | Refetch the query, then subscribe again, with a backoff |
| The stream closes with no code | The token expired, the server restarted, or the connection dropped | Refetch the query, then subscribe again with a fresh token |

A reset of the signal stream does not always need `RESYNC_REQUIRED`. Whether it does depends on the
boundary's shape, as [node and connection subscriptions](node-and-connection-subscriptions.md)
explains: a boundary whose events are full re-reads repairs itself.

### Authorization and lifetime

- Authorize at the start, and again on every event. The event's read does this, because the owner's
  load function checks before it fetches. A subscriber who loses access therefore stops receiving data
  at once, and the stream itself ends on the next signal for the boundary. To end it sooner, have the
  authorization service emit a signal for the boundaries a revocation affects.
- A client needs no acknowledgment that the attach happened. The snapshot is the acknowledgment for a
  node. A connection with nothing after its cursor sends nothing, and still loses nothing, because any
  edge added later is read from that cursor.
- Use a new read scope for every event, or the subscription serves what it cached when it attached.
- End every wait on the request's abort signal, or a client that leaves keeps a listener alive.
- End the subscription when the caller's token expires. An open stream must not outlive the
  credential that opened it.

### Signals can still be lost

Attach-then-read closes the gap at the start. It does not make delivery durable. A signal can be lost
between an owner and the edge, and an event can be lost between the edge and a browser. Two things
bound the damage:

- give each owner's signals a sequence, so the edge sees a gap and treats it as a reset;
- keep the query path's refresh policy (on focus, on reconnect, and on an interval), because a screen
  that renders from a query can always repair itself with one.

### Transport and operations

A subscription is a persisted operation, like a query. Use Server-Sent Events by default. It is plain
HTTP, it passes through ordinary infrastructure, and a subscription only flows from server to client.

Offer a subscription only for a boundary whose owner emits change signals. Until an owner does, that
part of the screen uses the query and its refresh policy.

## Alternatives and divergences

**Divergence from the book: render from a query, and keep the snapshot at attachment.**

- *Departed passage:* chapter 11, pp. 111–112, and chapter 13, p. 136 (DOC-4). Every query has a
  same-named live query, and the subscription is the primary way to read.
- *Changed decision:* the screen renders from a query. A subscription keeps a boundary fresh and still
  begins with a snapshot.
- *When to choose it:* the client holds a normalized store and renders a screen from one query, lists
  are paginated, and a cold start or a reconnect must not wait on a stream.
- *Cost:* two operations where the book has one, and a rule about the order they start in.
- *Guarantee kept:* a subscriber always starts from current state and then sees each later state, and
  everything it sees comes from the read model, never from raw events.

**Divergence from the book: one subscription per live boundary, not per screen.** A whole-screen live
query re-sends the screen for one changed row, and re-sends a list as a list. The reasons, and the
boundary shapes, are in [node and connection subscriptions](node-and-connection-subscriptions.md).

**Divergence from the Keiro read pattern: a snapshot subscription where an owner can push.** That
pattern's default is invalidation followed by a second query, and it names a snapshot subscription as
an alternative that must handle the handoff. This pattern takes the alternative, and handles the
handoff with attach-then-read.

- *When to choose it:* the owner emits change signals and the edge can read on the subscriber's
  behalf.
- *Cost:* the edge does the re-read for every subscriber, and each event costs what the query would.
- *Guarantee kept:* the same one the Keiro pattern states. This is eventual reconciliation with a
  refresh policy behind it, not lossless delivery.
- *When not to:* an owner that cannot emit signals. Keep the Keiro default there: query, and requery
  on a policy.

**Send the change in the signal.** The event would be cheaper, with no re-read. It would also deliver
one subscriber's view of the data to all, skip authorization, and carry an owner's internal shape into
the graph. Rejected.

**A durable, resumable stream.** A server that keeps a cursor per subscriber and replays after a
disconnect gives lossless delivery. Nothing here provides it, and nothing upstream has been shown to.
It stays an alternative for a boundary that truly needs every intermediate state.

**WebSocket transport.** The gateway runtime supports it. Choose it when the same connection must also
carry client-to-server messages. It was not run here.

## Failure and recovery

| What happens | What the subscriber sees | Recovery |
|---|---|---|
| A change lands between the query and the attach | The attach snapshot already shows it | None needed |
| A change lands between the attach and the snapshot's read | The snapshot shows it, and one event follows with the same state | None needed. The extra event is harmless |
| Many changes arrive at once | One event, or a few, with the latest state | None needed. Intermediate states are not promised |
| A signal is lost after the attach | Nothing, until the next signal or refresh | The refresh policy. A sequence gap seen by the edge is a reset |
| The signal stream resets | For a boundary whose events are reads (a node, edges added), a correct next event. For one that reports removals, `RESYNC_REQUIRED` | Refetch and resubscribe on `RESYNC_REQUIRED` |
| The subscriber loses access | `FORBIDDEN`, no data, then the stream completes | Remove the object |
| The client disconnects | Nothing | The server ends the wait on the abort signal and removes the listener |
| The owner is unavailable during an event | An error with no data, then the stream completes | Refetch and resubscribe, with a backoff. Ending is deliberate: continuing would skip the change |

## Evidence

Upstream sources:

- Hive Gateway at upstream commit `61ba30d4e2d197ab3840f69dfd24e8d5cb9b5439` (corpus wrapper
  `01e2ea4e`): `packages/federation/tests/subscription.test.ts`, and
  `packages/router-runtime/src/executor.ts`, where one subscription fetch brings each event and the
  rest of the plan runs for it.
- GraphQL Yoga at upstream commit `d450b6ea2acb7594dc4135c359a8989bd85ba2ba` (corpus wrapper
  `b15e9cbd`): `packages/subscription/src/create-pub-sub.ts` (`subscribe` returns a `Repeater`, which
  runs its executor on the first read); `packages/graphql-yoga/src/plugins/result-processor/sse.ts`
  (the `text/event-stream` response); `packages/plugins/graphql-sse/` (the GraphQL over SSE protocol
  plugin).

Statically checked: `scripts/check-live-attachment.py`, run by `just check-docs`, enumerates every
ordering of a query, an attach, a snapshot and three changes. Attach-then-read with the subscription
started after the query's response loses nothing in 220 orderings. Read-then-attach loses an update in
51 of 440, and no snapshot in 19 of 120. Starting both at once regresses unless the client guards by
revision. The output and its limits are in
[live attachment evidence](../../docs/validation/live-attachment.md).

Executed, in the [serving harness transcript](../../docs/validation/serving-harness.md), on Hive
Gateway runtime 2.14.1 and GraphQL Yoga 5.24.6 over Server-Sent Events, which are older than the
sources above:

- "nodeUpdated: a snapshot on attach, then one owner-resolved event per change", which also shows no
  listener left after a disconnect;
- "attachment: a change that lands between the attach and the snapshot is delivered";
- "attachment defect: an iterator that is not yet listening loses the same change";
- "subscription defect: one read scope for the whole subscription serves a stale object";
- "live boundary ends: RESYNC_REQUIRED past the backlog limit, FORBIDDEN on revocation, NOT_FOUND at
  the start", which covers a boundary that is hidden from the subscriber;
- "signal reset: node and edge-added boundaries repair themselves by reading";
- "burst: many signals for one boundary are latched into few events, and the last shows the latest
  state";
- "owner outage during an event: the subscription ends with an error instead of skipping the change";
- "read your writes: the positions of a mutation, the next query and the next event share a scope and
  an order".

The signal latch and the subscriptions in
[`fixtures/serving-harness/`](../../fixtures/serving-harness/README.md) are **illustrative**. The
harness's signals are in-process.

Not shown, and still open:

- a signal crossing a process boundary, and the sequence-gap check on it;
- token expiry ending a subscription;
- the client's start order and revision guard in a Relay client
  ([ADR 0002](../../docs/adr/0002-source-relay-guidance.md));
- the WebSocket transport, the GraphQL over SSE protocol plugin, and gateway runtime 3.0.0;
- a real owner's push interface. A platform must show one before it offers a subscription on it.
