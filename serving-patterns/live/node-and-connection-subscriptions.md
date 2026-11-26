---
type: Pattern
title: "Node and connection subscriptions"
description: "Give each live boundary of a screen one subscription with a payload a normalized client can merge: a node, or an edge of a connection."
generated:
  by: process:claude-code
  at: "2026-11-26T01:50:00Z"
resource: mori://shinzui/graphql-serving-patterns/docs/live-node-and-connection-subscriptions
tags: [graphql, serving, live, subscriptions, relay]
status: current
relationship: supplements
baseline: mori://shinzui/event-sourcing-full-app-patterns/docs/screen-data-subscription-mental-model
sources:
  - resource: mori://shinzui/event-sourcing-full-app-patterns/docs/screen-data-subscription-mental-model
  - resource: mori://shinzui/event-sourcing-full-app-patterns/docs/subscription-flow-implementation-typescript
  - resource: mori://shinzui/event-sourcing-full-app-patterns/docs/frontend-relay-patterns
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-live-queries-and-change-communication
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-graphql-as-the-interface-constraint
  - resource: mori://graphql-hive/gateway/packages/@graphql-tools/federation
  - resource: mori://shinzui/graphql-serving-patterns/docs/live-change-signals-and-attachment
  - resource: mori://shinzui/graphql-serving-patterns/docs/composition-entity-ownership-and-the-node-hub
---

# Node and connection subscriptions

## Problem and applicability

A screen that should stay live could subscribe in many ways: one subscription for the whole screen,
one per component, one per field, or one per kind of business event. Most of these either re-send far
more than changed or multiply connections and payload types.

This pattern says what a subscription is attached to, what its payload looks like, and which subgraph
owns it. It applies to every subscription the edge offers.
[Change signals and attachment](change-signals-and-attachment.md) says how each one starts, what
triggers an event, and how it ends.

It defines one term: a **live boundary**.

## Book principle and source layer

The book's subscription returns the same type as the query it mirrors, and each tick is a full state,
not a description of a change ([DOC-4](../../book-notes/live-queries-and-change-communication.md),
pp. 111–112). It notes that a union as the payload lets ticks vary
([DOC-2](../../book-notes/graphql-as-the-interface-constraint.md), pp. 75–76). This pattern keeps
both ideas: a payload is state in the query's own types, and an edge event is one kind of tick.

The book attaches one live query to each query. This pattern attaches a subscription to each live
boundary instead. That departure is recorded in
[change signals and attachment](change-signals-and-attachment.md).

The shapes below come from the application guide
[`screen-data-subscription-mental-model`](mori://shinzui/event-sourcing-full-app-patterns/docs/screen-data-subscription-mental-model).
It is an adaptation, not a book claim. This pattern supplements it with ownership under federation,
the attach snapshot, and the rule that decides which boundaries repair themselves.

## Upstream baseline

- The guide proposes `nodeUpdated(id)` for a changed node, edge-added and edge-removed subscriptions
  for a connection, a node for a workflow's status, and a pause for thought beyond three to five
  subscriptions on a screen.
- **Hive Gateway** resolves a subscription event's fields across subgraphs, so a root field in one
  subgraph can return an entity another subgraph owns.
- **Relay's server specification** makes `id` the identity of a node. A payload that carries a node
  with its `id` and `__typename` is one a normalized client can merge. What Relay's store then does is
  outside what this catalog has verified ([ADR 0002](../../docs/adr/0002-source-relay-guidance.md)).

## Serving recommendation

### One subscription per live boundary

A **live boundary** is a part of a screen that changes as a unit while the screen is open. There are
three kinds:

- **a node**: one object, such as a document's discussion thread;
- **a connection**: the membership of one list, such as the messages of a thread;
- **a workflow status**: the progress of something long-running, which is a node.

Subscribe to boundaries. Do not subscribe per component or per field, and never offer one subscription
that means "something changed". More than three to five subscriptions on one screen is a sign to look
for a summary node, or for one connection in place of several nodes.

### A node boundary: `nodeUpdated`

```graphql
type Subscription {
  nodeUpdated(id: ID!): NodeUpdate!
}
type NodeUpdate {
  node: Node!
  visibleAsOf: ReadPosition
}
```

- **The node hub owns it**, because the hub already routes IDs to owners
  ([entity ownership and the node hub](../composition/entity-ownership-and-the-node-hub.md)). The hub
  confirms the node with its owner, returns a reference, and the gateway resolves the selected fields
  from the owning subgraph.
- **The client selects what its components need**, with a fragment per type on `node`. The payload is
  the node itself, so every component reading that node is updated by one event.
- **Each event is a full read of the node.** The first is the attach snapshot.
- **A workflow or job status is `nodeUpdated` on its node.** It needs no subscription of its own.

### A connection boundary: edge subscriptions

A connection subscription is owned by the subgraph that owns the connection. Name it for the parent
and the connection, such as `threadMessageEdgeAdded`.

**An edge added** carries what the connection's own edges carry, so a client can append it:

```graphql
type Subscription {
  threadMessageEdgeAdded(threadId: ID!, after: String): ThreadMessageEdgeAdded!
}
type ThreadMessageEdgeAdded {
  cursor: String!
  node: Message!
  visibleAsOf: ReadPosition!
}
```

- The client passes `after`, the `endCursor` of the page it already has.
- On attachment the subscription emits **every edge after that cursor**, then each new edge as it
  appears. The backlog is the attach snapshot of a connection.
- On a signal, the subscription reads the edges after the last one it emitted. It does not emit "the
  edge in the signal". However many signals were merged, every new edge is emitted once, in order.

**An edge removed** carries the removed node's `id`, so a client can drop it:

```graphql
type ThreadMessageEdgeRemoved {
  deletedNodeId: ID!
  visibleAsOf: ReadPosition!
}
```

A removal cannot be found by reading forward from a cursor. The owner has to say what was removed
since a position. Offer an edge-removed subscription only where the owner's read interface can answer
that. Where it cannot, removal is handled by refetching the connection.

### Which boundaries repair themselves

This decides how much a lost or reset signal costs.

| Boundary | An event is | After a lost or reset signal |
|---|---|---|
| Node | A full read of the node | The next event is correct. Nothing was skipped that still matters |
| Connection, edges added | A read forward from the last cursor | The next read returns everything added. Nothing is skipped |
| Connection, edges removed | A removal the owner reported | A removal may have been missed. End with `RESYNC_REQUIRED` |
| Reordering, or a change to a row's position | Not expressible as an added or removed edge | Refetch the connection |

Prefer shapes whose events are reads. They need no continuity, so a gap in the signals delays an
update and never corrupts the screen.

### Domain-specific subscriptions

Add a subscription named for a business event only when the event has meaning a node update cannot
carry, such as "the import finished with these failures". Its payload still contains nodes with their
`id`, so a normalized client can merge it. Never design a payload around one screen's layout.

## Alternatives and divergences

**One live query per screen.** The book's shape. It re-sends everything on the screen when one row
changes, it cannot paginate, and a list arrives as a new list each time. See
[change signals and attachment](change-signals-and-attachment.md) for the recorded divergence.

**One subscription per component.** It follows the component tree instead of the data. Two components
reading one node open two streams for the same change.

**A concrete-typed root for each type**, such as `threadUpdated` and `documentUpdated`. It avoids an
interface in the payload. It was the fallback if a `Node`-typed payload could not be resolved across
subgraphs. It can be, so the generic field is preferred: one field, one owner, and no new field for
each new type.

**An invalidation-only payload.** The event says "refetch" and carries no data. Use it where the
change cannot be expressed as a node or an edge, such as a reorder. It costs a query for each event
and is always correct.

**Edges carried in `nodeUpdated` of the parent.** Subscribing to the parent node and re-selecting its
connection re-sends a page of the list for each new row. It is simple and fine for a short list that
is shown whole. Use an edge subscription for a list that pages or grows.

## Failure and recovery

- **The subscriber can no longer see the node.** The subscription ends with `FORBIDDEN` and sends no
  data.
- **A node is deleted.** Its owner stops returning it, which the subscriber sees as the same end. If a
  screen must tell a deletion from a revocation, the owner models deletion as a state of the node.
- **A burst of changes.** A node boundary emits a few events with the latest state. An edge-added
  boundary emits each new edge once. Neither emits one event for each signal.
- **A connection subscription starts with a stale cursor.** It would emit every edge after that
  cursor, which may be many. Bound the backlog: past a limit, end with `RESYNC_REQUIRED` before sending
  anything, and let the client refetch.
- **A cursor the owner does not recognize.** The subscription fails at the start with an input error.
- **Too many subscriptions on a screen.** Each costs a connection and a re-read for every event.
  Replace several node subscriptions with a summary node or a connection.
- **An owner emits no signals.** Offer no subscription for its boundaries. The screen uses the query
  and its refresh policy.

## Evidence

Upstream source: Hive Gateway at upstream commit `61ba30d4e2d197ab3840f69dfd24e8d5cb9b5439` (corpus
wrapper `01e2ea4e`), `packages/federation/tests/subscription.test.ts`. It shows a subscription root in
one subgraph whose event is completed from another. It uses a concrete payload type and no snapshot.
[Live attachment evidence](../../docs/validation/live-attachment.md) records what it does and does not
show.

Executed, in the [serving harness transcript](../../docs/validation/serving-harness.md), on Hive
Gateway runtime 2.14.1:

- "nodeUpdated: a snapshot on attach, then one owner-resolved event per change": a `Node`-typed
  payload from the hub, resolved by the owning subgraph on each event;
- "connection subscription: edges after the cursor first, then live edges, in order and once";
- "burst: many signals for one boundary are latched into few events, and the last shows the latest
  state";
- "connection subscription: edges after the cursor first, then live edges, in order and once", which
  posts three messages at once;
- "signal reset: node and edge-added boundaries repair themselves by reading";
- "live boundary ends: RESYNC_REQUIRED past the backlog limit, FORBIDDEN on revocation, NOT_FOUND at
  the start";
- "planner handler: a subscription runs and each event is completed across subgraphs, but
  useQueryPlan reports no plan for it".

The schema fragments above are **illustrative**. The executed forms of `nodeUpdated` and
`threadMessageEdgeAdded` are in
[`fixtures/serving-harness/subgraphs.ts`](../../fixtures/serving-harness/subgraphs.ts).

Not shown: an edge-removed subscription, a deleted node, a domain-specific subscription, a burst of
posts from separate processes (the harness posts three at once in one process), and what a Relay client's store does with any of these payloads.
