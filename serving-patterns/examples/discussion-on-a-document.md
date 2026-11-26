---
type: Pattern
title: "A worked screen: discussion on a document"
description: "Follow one screen from its query through a mutation and two subscriptions, including revocation, a signal reset and a lost response, with the pattern each step uses."
generated:
  by: process:claude-code
  at: "2026-11-26T03:10:00Z"
resource: mori://shinzui/graphql-serving-patterns/docs/examples-discussion-on-a-document
tags: [graphql, serving, example, live, mutations]
status: current
relationship: supplements
baseline: mori://shinzui/madoguchi/docs/initial-spec
sources:
  - resource: mori://shinzui/madoguchi/docs/initial-spec
  - resource: mori://shinzui/graphql-serving-patterns/docs/composition-subgraphs-as-context-adapters
  - resource: mori://shinzui/graphql-serving-patterns/docs/composition-entity-ownership-and-the-node-hub
  - resource: mori://shinzui/graphql-serving-patterns/docs/composition-in-process-execution-and-request-context
  - resource: mori://shinzui/graphql-serving-patterns/docs/reads-query-first-screens
  - resource: mori://shinzui/graphql-serving-patterns/docs/reads-batching-and-authorization-fan-in
  - resource: mori://shinzui/graphql-serving-patterns/docs/live-change-signals-and-attachment
  - resource: mori://shinzui/graphql-serving-patterns/docs/live-node-and-connection-subscriptions
  - resource: mori://shinzui/graphql-serving-patterns/docs/commands-single-owner-mutations
  - resource: mori://shinzui/graphql-serving-patterns/docs/operations-persisted-operations-and-plan-artifacts
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-graphql-as-the-interface-constraint
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-mutation-results-and-visibility
---

# A worked screen: discussion on a document

## Problem and applicability

The other patterns each answer one question. A person building a screen needs to see them work
together, in order, with the payloads a client would receive. This pattern walks one screen through
seven steps and names the pattern behind each.

Use it as a map when designing a screen that shows something one owner holds, beside something
another owner holds, and that must stay current. It adds no rule of its own.

**The screen.** A document page shows the document's title and, beside it, a discussion: a thread of
messages, each with its author. Three owners are involved, and none of them speaks GraphQL:

- a *documents* service holds the document;
- a *conversations* service holds the thread and its messages;
- a *directory* service holds the people.

An authorization service decides who may see a document. Seeing a document's thread follows from
seeing the document.

## Book principle and source layer

The flow is the book's loop: observe with a query, change with a mutation, and watch a subscription
for the result ([DOC-2](../../book-notes/graphql-as-the-interface-constraint.md), p. 78;
[DOC-3](../../book-notes/mutation-results-and-visibility.md), p. 98). Where the steps
depart from the book, the pattern each step links to records the departure. This example follows
those patterns and adds no divergence.

## Upstream baseline

The application this example generalizes is one platform's design for a discussion attached to a
document, in `mori://shinzui/madoguchi/docs/initial-spec`. That specification is an example of
applying these patterns. It is not evidence for them, and this walk-through can be followed without
it. The upstream behavior each step relies on is cited in the pattern the step links to.

## Serving recommendation

The schema comes from four subgraphs: `documents`, `conversations`, `directory`, and the `node` hub
([subgraphs as context adapters](../composition/subgraphs-as-context-adapters.md)). The documents below
are **illustrative** in their names. Each one is executed, in this form, by the harness check "worked
screen".

### Step 1. One query renders the screen

```graphql
query DocumentDiscussionScreen($id: ID!) {
  viewer { id displayName }
  document(id: $id) {
    id title revision
    discussion {
      id revision closed
      messages(first: 20) {
        visibleAsOf { scope sequence }
        edges { cursor node { id body author { id displayName } } }
        pageInfo { hasNextPage endCursor }
      }
    }
  }
}
```

`document` comes from the documents subgraph. `discussion` is a field the conversations subgraph adds
to `Document`, so the gateway takes the document's `id` and asks conversations for it. Each message's
`author` is a reference that the directory subgraph resolves
([entity ownership and the node hub](../composition/entity-ownership-and-the-node-hub.md)).

Observed: four subgraph executions (directory, documents, conversations, directory), all sharing one
context. The three authors and the viewer are two people, and each is fetched once. Authorization is
asked twice, once for the document and once for the thread
([batching and authorization fan-in](../reads/batching-and-authorization-fan-in.md)). The page ends at
cursor `m3`, at position `conversations:3`.

The screen is complete at this point. Everything after it only keeps it current
([query-first screens](../reads/query-first-screens.md)).

### Step 2. Subscribe to the two live boundaries

After applying the response, the client starts two subscriptions:

```graphql
subscription ThreadMessageAdded($threadId: ID!, $after: String) {
  threadMessageEdgeAdded(threadId: $threadId, after: $after) {
    cursor visibleAsOf { scope sequence }
    node { id body author { displayName } }
  }
}
subscription ThreadUpdated($id: ID!) {
  nodeUpdated(id: $id) {
    visibleAsOf { scope sequence }
    node { __typename id ... on Thread { revision closed } }
  }
}
```

The first is the connection boundary, with `after` set to the page's `endCursor`. The second is the
thread as a node boundary, which carries whether the thread is closed
([node and connection subscriptions](../live/node-and-connection-subscriptions.md)).

Each attaches and then reads. `nodeUpdated` emits the thread as it is now. The edge subscription emits
every message after the cursor, which is none
([change signals and attachment](../live/change-signals-and-attachment.md)).

Observed: a snapshot event with the thread at revision 3 and `visibleAsOf: null`, and no edge event.

The document itself has no subscription here. In this example the documents owner emits no change
signals, so that part of the screen relies on the query and its refresh policy.

### Step 3. The member posts a message

```graphql
mutation PostMessage($requestId: String!, $threadId: ID!, $body: String!) {
  postMessage(requestId: $requestId, threadId: $threadId, body: $body) {
    __typename
    ... on MutationPostMessageSuccess {
      data { replayed visibleAsOf { scope sequence } message { id body author { displayName } } thread { id revision } }
    }
    ... on MutationRejection { message }
  }
}
```

One mutation calls one command of the conversations owner
([single-owner mutations](../commands/single-owner-mutations.md)).

Observed: the success member, with the new message, the thread at revision 4, and
`visibleAsOf: conversations:4`. Then two events: an edge for the same message at position 4, and a
thread event at revision 4. The client knows its write is visible because the edge event's position is
at or past the mutation's, in the same scope.

Had the thread been closed, the result would have been the `ThreadClosed` member, with no GraphQL
error and no position.

### Step 4. Another member posts

Nothing is asked of this client. The owner emits a signal after its read model has the new message.

Observed: an edge event with the message and its author's name, resolved from the directory subgraph
with this subscriber's context, and a thread event.

### Step 5. The member's access is revoked

The authorization service stops allowing this member to view the document. The next signal for the
thread makes each subscription read again, and the read is refused.

Observed: both subscriptions end with `FORBIDDEN` and no data, and no listener remains. The screen's
query, run again, returns `document: null`, exactly as for a document that does not exist.

### Step 6. The owner's signal stream resets, and a client falls far behind

The conversations owner's signal stream restarts, and the edge cannot know which signals it missed.

Observed: neither subscription ends. Both boundaries have events that are reads, so each reads again.
The thread subscription emits the thread's current state. The edge subscription reads from its last
cursor, finds nothing new, and sends nothing.

`RESYNC_REQUIRED` is for a subscriber that a read cannot bring up to date. A client that was away
subscribes again with its old cursor, now more edges behind than the edge is willing to replay.

Observed: that subscription ends at once with `RESYNC_REQUIRED` and no data. The client runs the
screen's query again, gets the whole list, and subscribes from the new `endCursor`.

### Step 7. A response is lost

The member posts, and the response never arrives. The client sends the same mutation again with the
same `requestId`.

Observed: the success member with `replayed: true` and the same message `id`. The owner was called
twice and wrote once. The edge subscription delivered one edge, not two.

## Alternatives and divergences

**Subscribe to the document instead of the thread.** The screen could watch the document with
`nodeUpdated` and select `discussion` under it. One subscription would then cover the title and the
thread, and every new message would re-send a page of the list. It suits a short discussion shown
whole. It needs the documents owner to emit a signal when a thread under a document changes, which is
one owner signalling about another's data. Prefer the boundary whose owner emits the signal.

**One live query for the whole screen.** The book's shape, set aside in
[change signals and attachment](../live/change-signals-and-attachment.md).

**Post, then refetch the screen.** No subscription is needed. It is correct, and it shows other
members' messages only on the next refresh. It is what this screen does wherever an owner emits no
signals.

## Failure and recovery

| Step | What can go wrong | What the client sees | Recovery |
|---|---|---|---|
| 1 | The directory owner is down | Messages with `author: null` and an error at each author's path. The rest of the screen renders | Refetch later |
| 1 | The caller may not view the document | `document: null` | None |
| 2 | A message is posted between the query and the attach | The edge subscription's first event is that message | None needed |
| 3 | The thread is closed | The `ThreadClosed` member | Tell the person |
| 3 | The event for the caller's own write does not arrive | The success member and nothing after it | Wait within a bound, then refetch. Do not post again |
| 5 | Access is revoked and no signal follows | No more data, and an open stream | The stream ends on the next signal, or when the token expires |
| 6 | Signals are lost with no reset | A stale thread until the next signal | The refresh policy |
| 6 | The cursor is too far behind | `RESYNC_REQUIRED` at the start | Refetch, then subscribe again |
| 7 | The retry uses a new `requestId` | A second message | Reuse the identity. This is the caller's obligation |

## Evidence

Executed, in the [serving harness transcript](../../docs/validation/serving-harness.md): the check
"worked screen: a discussion on a document, from query to mutation to subscription, with its
failures" runs steps 1 to 7 against the running gateway and records one line for each. It runs step 7
before steps 6 and 5, because a revoked member cannot post. The numbering here is the order a reader
meets the ideas.

[Serving flow evidence](../../docs/validation/serving-flow.md) lists, for each step, the pattern, the
upstream source and the harness checks behind it, and says what is illustration.

Of the failure table's rows, four are covered by named checks: a caller who may not view the
document, a message posted between the query and the attach, a closed thread, and revocation followed
by a signal. The other four were not run as written: the directory owner being down, the caller's own
event not arriving, signals lost with no reset, and a retry with a new `requestId`. They follow from
behavior that other checks show.

The harness uses fake owners, in-process signals, and no Relay client, on Hive Gateway runtime 2.14.1.
It shows the payloads. It does not show what a client's store does with them, or what any step costs.
