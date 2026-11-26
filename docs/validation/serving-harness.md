# Serving harness evidence

Recorded for the patterns in `serving-patterns/`. The harness is in
[`fixtures/serving-harness/`](../../fixtures/serving-harness/README.md). Run it with
`just verify-harness`.

## What this evidence is

A pattern labels each example as illustrative, statically checked or executed. "Executed" in a pattern
means a check in this transcript. The harness runs four Pothos subgraphs in one process under the Hive
Gateway runtime, over three fake owner services that know nothing about GraphQL. It is not an
application, and passing it says nothing about load, latency or a production runtime.

A check named "defect" switches one safeguard off and asserts the wrong result that follows. Those
checks are the evidence for the "Failure and recovery" sections.

## Versions, and why they are not the cited ones

The patterns cite upstream source at the revisions in the Mori corpus, which are Hive Gateway runtime
3.0.0, router runtime 2.0.0, Pothos core 4.18.1, federation composition 0.27.3 and GraphQL Yoga 6.1.1.
Those releases were published between 2026-11-20 and 2026-11-23. This machine's package manager refuses
a release younger than seven days, and that rule was left in place
([FRIC-2](../friction-log/2-release-age-rule-blocks-running-the-harness-at-the-cited-hive-gateway-release.md)).
The harness therefore ran the newest releases the rule allows, listed at the top of the transcript.
The Pothos plugins are the cited versions. The gateway runtime is one major version behind.

So each claim about the gateway has two kinds of support: the source read at 3.0.0, and execution at
2.14.1. Re-run the harness at 3.0.0 on or after 2026-11-30 and replace this transcript.

`@apollo/subgraph` is pinned at 2.14.4 for a different reason: 2.15.0 and later do not load with
`@pothos/plugin-federation` 4.5.4
([FRIC-1](../friction-log/1-pothos-federation-plugin-fails-to-load-with-apollo-subgraph-2-15-or-later.md)).

## Transcript

```text
$ just verify-harness
serving-harness, 2026-11-26, bun 1.4.4
  @graphql-hive/gateway-runtime 2.14.1
  @graphql-hive/router-runtime 1.6.13
  @graphql-mesh/transport-common 1.1.3
  @theguild/federation-composition 0.27.1
  @pothos/core 4.18.0
  @pothos/plugin-federation 4.5.4
  @pothos/plugin-relay 4.9.0
  @pothos/plugin-dataloader 4.5.0
  @pothos/plugin-errors 4.9.4
  @apollo/subgraph 2.14.4
  graphql-yoga 5.24.6
  graphql 16.15.0

PASS composition: four Pothos subgraphs compose, with the federation, relay and dataloader plugins in one builder
  obs  subgraphs: directory, documents, conversations, node
  obs  Node is declared in 4 subgraphs and composes as one interface with 4 implementers
PASS composition: a second subgraph that defines an owned field is rejected at build time
  obs  composition error: Non-shareable field "Document.title" is resolved from multiple subgraphs: it is resolved from subgraphs "documents" and "intruder" and defined as non-shareable in all of them
PASS pin guard: the installed @apollo/subgraph still exports what @pothos/plugin-federation imports
  obs  @apollo/subgraph 2.14.4: 2.15.0 and later no longer export these three names
PASS in-process: a federated supergraph runs through createGatewayRuntime with local executors
  obs  subgraph executions, in order: directory -> documents -> conversations -> directory
  obs  transport kind the supergraph asked for: http (ignored: every executor is local)
PASS request context: one object is built per operation and reaches every subgraph by reference
  obs  4 subgraph executions shared context req-2
PASS batching: loaders keyed by owner operation and one authorization batcher are shared across subgraphs
  obs  owner calls: directory.principalsGetMany(p1) ; authorization.batchCheck(1) ; documents.getMany(d1) ; conversations.threadByDocumentMany(d1) ; authorization.batchCheck(1) ; conversations.threadsGetMany(t1) ; conversations.messagesByThread(t1,after=null,limit=21) ; directory.principalsGetMany(p2)
  obs  authorization flushes: 2 (one per wave of dependent checks)
PASS capability fields: one check per row is sent as one authorization call
  obs  authorization calls: authorization.batchCheck(1) ; authorization.batchCheck(3) (the thread, then three rows together)
PASS read your writes: the positions of a mutation, the next query and the next event share a scope and an order
  obs  mutation conversations:4; subscription event conversations:4; later query conversations:4
PASS authorization unavailable: the read fails closed, and other owners still answer
  obs  document -> null with "authorization service is down"; the document was never fetched; viewer still resolved
PASS per-subgraph hook: onSubgraphExecute sees each local execution by subgraph name
  obs  hook saw: directory, documents, conversations, directory
PASS node hub: node(id) is routed by type and resolved by the owner, with one owner fetch
  obs  subgraph executions: node -> documents -> conversations
  obs  the hub's check and the owner's entity resolution shared one documents.getMany call
PASS node hub: unknown, missing and hidden objects are null, without errors
  obs  nodes -> Document, Message, Principal, null, null, null, Thread
  obs  owner calls: conversations.messagesGetMany(m2) ; directory.principalsGetMany(p1) ; authorization.batchCheck(4) ; documents.getMany(d1) ; conversations.threadsGetMany(t1)
PASS node hub defect: a hub that returns a stub without asking the owner invents objects
  obs  selecting only id: the missing and the hidden document both come back as objects
  obs  selecting a non-null owner field: null, with the error "Cannot return null for non-nullable field Document.title."
PASS node hub: a malformed ID is an input error, and an unavailable owner fails only its own nodes
  obs  malformed -> BAD_USER_INPUT; owner down -> nodes[0] null with an error at ["nodes",0], nodes[1] resolved
PASS references: a reference to a missing object keeps its id, and is null with an error once an owner field is selected
  obs  author { id } -> the reference; author { id displayName } -> null, "Cannot return null for non-nullable field Principal.displayName."
PASS mutation: one owner command, a typed result, and the changed nodes with a position
  obs  subgraph executions: conversations -> directory
  obs  the same requestId again: replayed=true, same message, nothing written twice
PASS mutation: an owner rejection is a typed payload member, and a missing sign-in is a top-level error
  obs  closed thread -> ThreadClosed; thread the caller may not see -> ThreadNotFound; no sign-in -> UNAUTHENTICATED; the owner was called once, for the closed thread only
PASS mutation: a requestId reused for a different request is a caller error, and nothing is written
  obs  same requestId, different body -> REQUEST_ID_CONFLICT; 4 messages stored
PASS nodeUpdated: a snapshot on attach, then one owner-resolved event per change
  obs  subgraph executions for the subscription: node -> conversations -> conversations
  obs  one context for the whole subscription, 2 read scopes
  obs  after the client disconnects: 0 listeners remain
PASS subscription defect: one read scope for the whole subscription serves a stale object
  obs  the event says visibleAsOf sequence 4 and carries revision 3: the loader cached the thread at attach time
PASS attachment: a change that lands between the attach and the snapshot is delivered
  obs  eager attach: snapshot at revision 9, then the signal's event (sequence 9)
PASS attachment defect: an iterator that is not yet listening loses the same change
  obs  lazy attach: the snapshot arrives and the signal published before the first next() never does
PASS connection subscription: edges after the cursor first, then live edges, in order and once
  obs  edges delivered: Fourth, Fifth, Sixth, Seventh; the first was written between the query and the attach
PASS connection: a cursor the owner does not recognize is an input error, not a restart
  obs  unknown cursor -> BAD_USER_INPUT
PASS live boundary ends: RESYNC_REQUIRED past the backlog limit, FORBIDDEN on revocation, NOT_FOUND at the start
  obs  cursor beyond the backlog limit -> RESYNC_REQUIRED, no data, then complete; revoked -> FORBIDDEN, no data, then complete; unknown or hidden at the start -> NOT_FOUND
PASS signal reset: node and edge-added boundaries repair themselves by reading
  obs  node: revision 50 after the reset; edges: the unsignalled message arrives after the reset
PASS burst: many signals for one boundary are latched into few events, and the last shows the latest state
  obs  20 signals -> 2 event(s); revisions seen: 29, 29
PASS owner outage during an event: the subscription ends with an error instead of skipping the change
  obs  event -> error "conversations owner is down", then complete; no listener left
PASS cancellation: a client that disconnects aborts the request signal held in the context
  obs  context.signal.aborted before the client aborts: false; after: true
PASS persisted operations: a known document runs by id, an arbitrary document is refused
  obs  by id: 200; arbitrary document: 200 "PersistedQueryOnly"; unknown id: 200 "PersistedQueryNotFound"
PASS persisted operations: a subscription runs by id, and a client-chosen id field can be read
  obs  subscription by id delivered its first edge; doc_id request -> ran
PASS error masking: with masking on, an owner failure reaches the client without the owner message
  obs  owner failure -> "Unexpected error."; a deliberate GraphQLError keeps its code: BAD_USER_INPUT
PASS plan artifact: the query-planner handler yields a plan per operation and still executes locally
  obs  plan root: QueryPlan; fetches by subgraph, in plan order: documents -> directory -> conversations -> directory
  obs  executed locally: documents -> directory -> conversations -> directory
PASS planner handler: a subscription runs and each event is completed across subgraphs, but useQueryPlan reports no plan for it
  obs  backlog event: Third by Ada; live event: Live by Grace; plans reported: 0
PASS worked screen: a discussion on a document, from query to mutation to subscription, with its failures
  obs  1 query: "Quarterly plan", thread VGhyZWFkOnQx, 3 messages, endCursor bTM, visibleAsOf conversations:3
  obs  2 subscribe: thread snapshot at revision 3; no backlog of edges after the cursor
  obs  3 mutation: accepted, visibleAsOf conversations:4; edge event for the same message at 4; thread event at revision 4
  obs  4 another member: edge "Thanks" by Ada
  obs  7 lost response: the same requestId again -> replayed=true, the same message TWVzc2FnZTptNg, and one edge event, not two
  obs  6 reset: both subscriptions read again (thread at revision 6, no missed edges); a cursor 3 edges behind a limit of 2 ends with RESYNC_REQUIRED, and the client refetches 6 messages and resubscribes
  obs  5 revoked: both subscriptions end with FORBIDDEN and no data; the query now returns document: null

all 35 checks passed
```

## What the transcript does not show

- Hive Gateway runtime 3.0.0 or router runtime 2.0.0 in execution.
- Any cost: planning time, merge time, memory, or overhead against a single schema.
- A real network, a real owner service, or a real change-signal transport between processes.
- A Relay client. The payload shapes are checked. What Relay's store does with them is not.
- The WebSocket transport. Subscriptions ran over GraphQL over Server-Sent Events only.
- Node.js. The run used Bun 1.4.4.
