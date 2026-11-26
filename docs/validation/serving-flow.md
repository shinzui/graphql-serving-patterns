# Serving flow evidence

Recorded for `serving-patterns/examples/discussion-on-a-document.md`. For each step of the worked
screen it names the pattern, the upstream source and the executed checks behind the step, and says
what is only illustration.

Three kinds of support appear below, and they are not interchangeable:

- **source**: an upstream file at a named commit, read and not run here;
- **model**: `scripts/check-live-attachment.py`, which checks orderings and nothing else;
- **executed**: a check in the [serving harness transcript](serving-harness.md), run on Hive Gateway
  runtime 2.14.1 with fake owners.

## The steps

| Step | Pattern | Source | Executed checks | Illustration only |
|---|---|---|---|---|
| 1. One query renders the screen | [query-first screens](../../serving-patterns/reads/query-first-screens.md), [entity ownership and the node hub](../../serving-patterns/composition/entity-ownership-and-the-node-hub.md), [batching and authorization fan-in](../../serving-patterns/reads/batching-and-authorization-fan-in.md), [in-process execution and request context](../../serving-patterns/composition/in-process-execution-and-request-context.md) | Hive Gateway `packages/fusion-runtime/src/utils.ts`; Pothos `packages/plugin-federation/src/schema-builder.ts` | "in-process…", "request context…", "batching…", "worked screen" step 1 | The fake owners, and the names in the schema |
| 2. Subscribe to two boundaries | [node and connection subscriptions](../../serving-patterns/live/node-and-connection-subscriptions.md), [change signals and attachment](../../serving-patterns/live/change-signals-and-attachment.md) | Hive Gateway `packages/federation/tests/subscription.test.ts`; Yoga `packages/subscription/src/create-pub-sub.ts` | "nodeUpdated: a snapshot on attach…", "attachment…", "connection subscription…", "worked screen" step 2 | The client's start order. No Relay client ran |
| 3. The member posts | [single-owner mutations](../../serving-patterns/commands/single-owner-mutations.md) | Pothos `packages/plugin-errors/README.md` | "mutation: one owner command…", "mutation: an owner rejection…", "read your writes…", "worked screen" step 3 | The owner's read model catching up at once |
| 4. Another member posts | [change signals and attachment](../../serving-patterns/live/change-signals-and-attachment.md) | As step 2 | "worked screen" step 4 | Signals crossing a process boundary |
| 5. Access is revoked | [change signals and attachment](../../serving-patterns/live/change-signals-and-attachment.md), [batching and authorization fan-in](../../serving-patterns/reads/batching-and-authorization-fan-in.md) | None upstream. This is the catalog's rule | "live boundary ends…", "worked screen" step 5 | A real authorization service, and token expiry |
| 6. The signal stream resets | [node and connection subscriptions](../../serving-patterns/live/node-and-connection-subscriptions.md) | None upstream | "live boundary ends…", "signal reset…", "worked screen" step 6 | How a real edge detects a reset. The harness is told |
| 7. A response is lost | [single-owner mutations](../../serving-patterns/commands/single-owner-mutations.md) | The Keiro command pattern owns receipts | "mutation: one owner command…", "worked screen" step 7 | An owner's receipt storage and its retention |

The persisted form of these operations is covered by
[persisted operations and plan artifacts](../../serving-patterns/operations/persisted-operations-and-plan-artifacts.md)
and the two "persisted operations" checks. The worked screen itself runs the documents as text.

## The worked-screen check

```text
PASS worked screen: a discussion on a document, from query to mutation to subscription, with its failures
  obs  1 query: "Quarterly plan", thread VGhyZWFkOnQx, 3 messages, endCursor bTM, visibleAsOf conversations:3
  obs  2 subscribe: thread snapshot at revision 3; no backlog of edges after the cursor
  obs  3 mutation: accepted, visibleAsOf conversations:4; edge event for the same message at 4; thread event at revision 4
  obs  4 another member: edge "Thanks" by Ada
  obs  7 lost response: the same requestId again -> replayed=true, the same message TWVzc2FnZTptNg, and one edge event, not two
  obs  6 reset: both subscriptions read again (thread at revision 6, no missed edges); a cursor 3 edges behind a limit of 2 ends with RESYNC_REQUIRED, and the client refetches 6 messages and resubscribes
  obs  5 revoked: both subscriptions end with FORBIDDEN and no data; the query now returns document: null
```

Step 7 runs before steps 6 and 5 in the check, because a member whose access was revoked cannot post.

## The ordering model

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

## What this does not establish

- That the flow runs on Hive Gateway runtime 3.0.0, the version of the cited source.
- What any step costs.
- That a Relay client applies these payloads as the patterns expect.
- That real owners can supply what the steps assume: a command that reports a disposition and keeps
  receipts, a read model with a position, a batch read, and change signals sent after commit. A
  platform has to confirm each of these with each owner before it offers the step.
