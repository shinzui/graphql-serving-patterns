# Live attachment evidence

Recorded for `docs/plans/4-document-query-first-read-and-live-screen-subscription-patterns.md`, before
the live-screen patterns were written. It answers two questions: can a generic `nodeUpdated` field in
one subgraph have its node resolved by another, and which attachment rule loses no update.

## 1. A subscription whose fields come from another subgraph

**Upstream source.** Hive Gateway at upstream commit `61ba30d4e2d197ab3840f69dfd24e8d5cb9b5439` (corpus
wrapper `01e2ea4e`), `packages/federation/tests/subscription.test.ts`:

- two subgraph schemas, `posts` and `comments`, are composed and stitched with
  `getStitchedSchemaFromSupergraphSdl`;
- `onSubschemaConfig` gives each a local executor, `createDefaultExecutor(schema)`, so nothing crosses
  a network;
- the root field `Subscription.commentAdded` is in `comments` and returns a `Comment`;
- the selection asks for `post { id title }`. `Comment.post` is resolved in `comments`, and
  `Post.title` belongs to `posts`, so each event makes the gateway ask `posts` for the entity;
- the test publishes one event through a mutation and expects the event to carry the post's title.

What that test shows: at the stitching level, with in-process executors, each subscription event is
completed with entity fields from a second subgraph.

What it does not show:

- the gateway runtime (`createGatewayRuntime`), or any transport to a client;
- a root field whose payload is the `Node` *interface*. `commentAdded` returns a concrete type that its
  own subgraph owns;
- a snapshot on attachment, authorization per event, or what happens when the stream is cut.

**Executed here.** The [serving harness](serving-harness.md) covers the first two gaps, on Hive Gateway
runtime 2.14.1 over GraphQL over Server-Sent Events:

- "nodeUpdated: a snapshot on attach, then one owner-resolved event per change". The root field is in
  the `node` hub and returns `NodeUpdate { node: Node }`. The hub returns an id-only reference, and
  the trace shows `node -> conversations -> conversations`: the owner resolves the fields on the
  snapshot and again on the event;
- "planner handler: a subscription runs and each event is completed across subgraphs…" shows the
  same under the query-planner handler.

So the generic `Node`-typed payload works, and the fallback this plan allowed for (a concrete-typed
root for each subscription) is not needed.

## 2. Which attachment rule loses no update

`scripts/check-live-attachment.py` enumerates every ordering of a query, a subscription start, the
attach, the snapshot and three changes, for one live boundary. It checks that the client ends on the
owner's latest revision and never goes back to an older one. `just check-docs` runs it.

```text
$ python3 scripts/check-live-attachment.py
PASS: attach-then-read, client starts after-response: 220 orderings, 0 lose an update, 0 regress.
PASS: attach-then-read, client starts in-parallel: 7920 orderings, 1233 lose an update, 2876 regress.
      example: change_0 > change_1 > query_read > change_2 > sub_start > sub_attach > snapshot_read > snapshot_deliver > event_0 > event_1 > event_2 > query_deliver
PASS: attach-then-read, client starts in-parallel+guard: 7920 orderings, 0 lose an update, 0 regress.
PASS: read-then-attach, client starts after-response: 440 orderings, 51 lose an update, 0 regress.
      example: change_0 > change_1 > query_read > query_deliver > sub_start > snapshot_read > change_2 > snapshot_deliver > sub_attach > event_0 > event_1 > event_2
PASS: naive, client starts after-response: 120 orderings, 19 lose an update, 0 regress.
      example: change_0 > change_1 > query_read > change_2 > query_deliver > sub_start > sub_attach > event_0 > event_1 > event_2
Scope: one boundary, 3 changes, ordering only. No network, database, authorization or client library.
```

Reading the result:

- **attach, then read, with the subscription started after the query's response** loses nothing and
  never regresses. This is the recommended rule;
- **read, then attach** loses a change that lands between the two. A snapshot is not enough if it is
  read before the listener exists;
- **no snapshot** loses a change that lands between the query's read and the attach;
- **starting the query and the subscription together** lets a late query response overwrite a newer
  subscription payload. A client that does this needs a guard: never replace a node with an older
  revision of itself.

`just test-checks` proves the model refuses to call the two unsafe rules safe.

The harness shows the same three server-side behaviors against the running gateway:

- "attachment: a change that lands between the attach and the snapshot is delivered";
- "attachment defect: an iterator that is not yet listening loses the same change";
- "connection subscription: edges after the cursor first, then live edges, in order and once".

## What neither piece of evidence shows

- Signals lost in transit between an owner and the edge. The model assumes a signal sent after the
  attach arrives.
- A Relay client's store. The guard and the start order are obligations on the client that this
  repository has not run.
- Durable replay. Nothing here resumes a stream after a disconnect without a new snapshot.
