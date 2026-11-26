---
type: Pattern
title: "Query-first screens"
description: "Render every screen from one persisted query over nodes and connections, so that a cold start, a reconnect and a refetch never depend on a subscription."
generated:
  by: process:claude-code
  at: "2026-11-26T01:00:00Z"
resource: mori://shinzui/graphql-serving-patterns/docs/reads-query-first-screens
tags: [graphql, serving, reads, relay, pagination]
status: current
relationship: supplements
baseline: mori://shinzui/keiro-runtime-business-application-patterns/docs/reads-query-and-live-updates
sources:
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/reads-query-and-live-updates
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-high-level-data-flow
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-live-queries-and-change-communication
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-graphql-as-the-interface-constraint
  - resource: mori://shinzui/event-sourcing-full-app-patterns/docs/frontend-relay-patterns
  - resource: mori://shinzui/event-sourcing-full-app-patterns/docs/screen-data-query-first-rationale
  - resource: mori://shinzui/relay-pagination
  - resource: mori://hayes/pothos/packages/@pothos/plugin-relay
  - resource: https://relay.dev/graphql/connections.htm
  - resource: mori://shinzui/graphql-serving-patterns/docs/composition-entity-ownership-and-the-node-hub
---

# Query-first screens

## Problem and applicability

A screen is a tree of components, and each needs some fields. The edge has to decide what one screen
load looks like: how many operations it takes, what shape a list has, and what the screen can still
do when nothing is pushing updates to it.

This pattern applies to every screen served through the edge. It is the read half of a live screen:
the [live-screen patterns](../live/change-signals-and-attachment.md) keep a screen fresh, and this one
makes it correct without them.

## Book principle and source layer

The book has clients observe the system with queries and change it with mutations
([`book-high-level-data-flow`](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-high-level-data-flow)).
It shapes the read model for the schema, and puts each item's revision in the schema
([DOC-4](../../book-notes/live-queries-and-change-communication.md), pp. 105–106). This pattern
follows all three.

The book also pairs every query with a live query and steers callers toward the subscription as the
main way to read (DOC-4, p. 136). This pattern does not follow that. The departure, and its reasons,
are recorded once, in
[change signals and attachment](../live/change-signals-and-attachment.md).

The application guide
[`screen-data-query-first-rationale`](mori://shinzui/event-sourcing-full-app-patterns/docs/screen-data-query-first-rationale)
argues for rendering from a query: a cold start has no events to replay, a reconnect must be cheap,
and a query has pagination and error semantics that a subscription lacks. That guide is an adaptation,
not a book claim. This pattern adopts its conclusion.

## Upstream baseline

- **The Keiro read pattern**
  ([`reads-query-and-live-updates`](mori://shinzui/keiro-runtime-business-application-patterns/docs/reads-query-and-live-updates))
  owns read-model semantics, guarded reads and the refresh policy for a screen with no live channel.
  This pattern adds only what GraphQL and Relay require.
- **Relay's Cursor Connections Specification** fixes the list shape: a connection with `edges` and
  `pageInfo`, an edge with `cursor` and `node`, and `first`/`after` and `last`/`before` arguments
  ([specification](https://relay.dev/graphql/connections.htm), read 2026-11-25).
- **Pothos' relay plugin** builds connection and edge types with `t.connection`, and lets a connection
  carry extra fields.
- **`mori://shinzui/relay-pagination`** gives an owner service keyset pagination that already returns a
  connection, with a sort that ends in a unique tie-breaker.

## Serving recommendation

**One persisted query renders the screen.** That query alone must be enough to draw the screen: on a
cold start, after a reconnect, and when a client refetches. No part of a screen waits for a
subscription to deliver its first data.

**Components read nodes.** Every object a component may refetch or keep fresh implements `Node` and
has a global `id` ([entity ownership and the node hub](../composition/entity-ownership-and-the-node-hub.md)).
The screen query selects those nodes, and each component declares the fields it needs as a fragment on
its node.

**Every node exposes its revision.** A node has a `revision` field that grows with each change to that
node. It lets a client tell two reads of the same node apart without comparing anything else.

**A list is a connection, mapped one to one onto the owner's keyset pagination.**

- The cursor is an opaque encoding of the owner's keyset position. The edge never invents a cursor from
  an offset or a row count.
- The edge asks the owner for one more row than the page size to learn whether another page exists, or
  uses the owner's own answer when the owner returns one.
- Filtering, sorting and authorization run in the owner's storage. The edge does not fetch a page and
  then drop rows from it, because the page would come back short and the cursors would skip.
- A connection carries `visibleAsOf`, the position its owner's read model had when the page was read.

**`visibleAsOf` is a position in one owner's read model.** It has a scope, which names the owner's
read model, and a sequence. Two positions compare only when their scopes are equal. Model it as a
shared value type with those two fields when a client must compare positions itself, which a live
screen does. An opaque string is enough only when a client just hands it back to the server.

**A page model that spans contexts** lives in the subgraph whose use case it is and returns entity
references for the rest ([subgraphs as context adapters](../composition/subgraphs-as-context-adapters.md)).

**Nullability follows failure.** A field that can fail apart from its parent is nullable, and so are
list items (DOC-2, p. 74). A field whose owner always has a value is non-null. That matters beyond
style: a non-null owner field is what turns a reference to a missing object into `null`.

**A screen with no subscription needs a stated refresh policy**: on focus, on reconnect, and on an
interval that suits the product. The Keiro read pattern owns that policy. A subscription shortens the
delay. It does not remove the need for the policy, because signals can be lost.

## Alternatives and divergences

**A live query as the screen's only read.** This is the book's shape. It is set aside for the reasons
in [change signals and attachment](../live/change-signals-and-attachment.md), where the divergence is
recorded.

**A query per component.** Each component fetches for itself. It is easy to write and produces a
waterfall of requests, each paying for authorization and batching again. Use fragments and one query.

**Offset pagination.** Simple, and wrong under concurrent writes: an insert shifts every later row, so
a page repeats or skips. It also cannot give a connection subscription a place to resume from. Use
keyset pagination.

**Waiting in the query for a position.** The book lets a caller pass the position from its mutation
and have the query wait until the view has reached it
([DOC-3](../../book-notes/mutation-results-and-visibility.md)). Offer that argument only where the
owner's read interface can wait for a position. The edge cannot wait on a read model it does not own.
Without it, the caller watches its subscription or refetches.

## Failure and recovery

- **One owner fails during the query.** The fields that owner serves are `null`, with an error at
  their path, and the rest of the screen renders. This is why failing fields are nullable.
- **A cursor is no longer valid.** The owner rejects it. The edge reports an input error, and the
  client refetches the connection from its start.
- **A list item is hidden from this caller.** The owner leaves it out, in storage. The edge never
  reveals that it exists.
- **The response is older than what the screen already shows.** This happens when a query races a
  subscription or another query. The client keeps the node with the higher `revision`. The
  [attachment rule](../live/change-signals-and-attachment.md) removes the common case by ordering the
  two.
- **The read model is behind a write the caller just made.** The connection's `visibleAsOf` is lower
  than the mutation's. The caller waits for a subscription event at or past that position, or
  refetches.

## Evidence

Upstream sources:

- Pothos at upstream commit `ea2666f3b4accd13efeaee2857006f67437c3e1a` (corpus wrapper `ddd8d00c`):
  `packages/plugin-relay/README.md`, sections "Creating Connections" and "Extending all connections".
- `mori://shinzui/relay-pagination` at commit `dbdd24f`: `README.md`, for keyset pagination with a
  unique tie-breaker and a `Connection` response. It is a first-party owner-side library.
- Relay's Cursor Connections Specification, by URL, read 2026-11-25.

Executed, in the [serving harness transcript](../../docs/validation/serving-harness.md):

- "in-process: a federated supergraph runs through createGatewayRuntime with local executors" runs one
  screen query across three owners, with a connection and its `pageInfo`;
- "connection subscription: edges after the cursor first…" resumes from the connection's `endCursor`;
- "read your writes: the positions of a mutation, the next query and the next event share a scope and
  an order";
- "references: a reference to a missing object keeps its id, and is null with an error once an owner
  field is selected";
- "connection: a cursor the owner does not recognize is an input error, not a restart".

The screen query and the connection in
[`fixtures/serving-harness/`](../../fixtures/serving-harness/README.md) are **illustrative**. The harness pages forward only, over a fake owner, and its `Principal` node has no `revision` field.

Not shown: a Relay client, fragments, backward pagination, an owner built on `relay-pagination`,
authorized list filtering in an owner, and a query argument that waits for a position. What Relay's
store does with a response is outside what this catalog has verified
([ADR 0002](../../docs/adr/0002-source-relay-guidance.md)).
