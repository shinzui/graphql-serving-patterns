---
type: Pattern
title: "Batching and authorization fan-in"
description: "Make a page cost a bounded number of owner calls and authorization calls, however many rows and subgraphs it touches."
generated:
  by: process:claude-code
  at: "2026-11-26T01:10:00Z"
resource: mori://shinzui/graphql-serving-patterns/docs/reads-batching-and-authorization-fan-in
tags: [graphql, serving, reads, batching, authorization]
status: current
relationship: supplements
baseline: mori://hayes/pothos/packages/@pothos/plugin-dataloader
sources:
  - resource: mori://hayes/pothos/packages/@pothos/plugin-dataloader
  - resource: mori://hayes/pothos/packages/@pothos/plugin-federation
  - resource: mori://shinzui/graphql-serving-patterns/docs/composition-in-process-execution-and-request-context
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-the-books-graphql-stack
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-live-queries-and-change-communication
  - resource: mori://shinzui/madoguchi/docs/initial-spec
---

# Batching and authorization fan-in

## Problem and applicability

A page with a list of forty rows, each with an author and an edit button, can turn into forty author
lookups and forty permission checks. Behind a federated edge it is worse, because the rows, the
authors and the permissions belong to different owners, and each subgraph sees only its own part.

This pattern applies to every resolver that calls an owner or the authorization service. It uses the
shared request context and the read scope defined in
[in-process execution and request context](../composition/in-process-execution-and-request-context.md),
and says what to put through them.

## Book principle and source layer

The book shapes its view for the schema, so that a read needs little work
([DOC-4](../../book-notes/live-queries-and-change-communication.md), p. 105), and its resolvers read one
database ([DOC-5](../../book-notes/the-books-graphql-stack.md), p. 161). It has no fan-out to several
owners and says nothing about batching or authorization at the interface. This pattern follows the
book's aim, a read that does bounded work, by other means. Nothing here departs from a book
statement.

## Upstream baseline

- **Pothos' federation plugin** resolves `_entities` by calling an entity's `resolveReference` once for
  each representation. Ten references to the same type are ten calls.
- **Pothos' dataloader plugin** provides loadable objects and fields over the `dataloader` library,
  which collects the keys requested in one turn of the event loop and makes one batch call. Its loaders
  live on the context object and belong to one builder.
- **Hive Gateway** merges the entity requests of one plan step into one request for each subgraph.

None of these shares a batch across subgraphs, and none batches authorization. Those are the two
decisions this pattern adds.

## Serving recommendation

### Every owner call goes through a loader

A resolver never calls an owner client directly for something that has an identifier. It asks a
loader, and the loader makes one batch call for all the identifiers requested in the same turn.

- **Loaders are keyed by owner operation**, and live in the read scope of the shared context. Two
  subgraphs that need the same principal share one lookup.
- **`resolveReference` always uses a loader.** This is the only thing that batches entity resolution.
- **An owner needs a batch read for anything a list can reference.** If an owner has only a
  single-object read, ask the owner for a batch read. A loader that calls it in a loop only hides the
  fan-out.
- **A batch read returns results in the order of the keys**, with a gap for a missing one. The loader
  maps a gap to `null`.

A page then costs one owner call per owner operation per step of the plan, not one per row.

### Authorization has three shapes

**An object read: check, then fetch.** Ask the authorization service whether this caller may view the
object, and fetch only if it may. A denied object and a missing object both resolve to `null`. The
owner's load function does both steps, so the node hub and entity resolution get the same answer from
the same code.

**A list read: the owner filters.** Give the owner an authorized set or a predicate, and let it apply
that in storage as part of the page query. The edge never fetches a page and removes the rows the
caller may not see. That would return short pages, break cursors, and reveal by the gaps that hidden
rows exist.

**A capability field: queue, then flush once.** A field such as `viewerCanEdit` asks one question per
row. Each resolver queues its check on the read scope's batcher, and the batcher sends everything
queued in the same turn as one call.

### One batcher, shared by every subgraph

The batcher belongs to the read scope, not to a subgraph. Checks for objects of different owners that
are queued in the same turn travel together. Within a scope it remembers each decision, so the node hub's
check and the owner's entity resolution ask once.

Count authorization calls per page as you count owner calls. The number to expect is one per wave of
resolvers that depend on each other: the parent object, then its rows. It does not grow with the
number of rows or of subgraphs.

A write never reuses a read's decision. A mutation is a new operation with a new read scope, and it
asks again.

## Alternatives and divergences

**Pothos' loadable types alone.** They batch well inside one builder. They cannot share a cache across
subgraphs, because each builder has its own. Use them for data only one subgraph reads, and the shared
registry for anything two subgraphs might ask for.

**Checking authorization in the gateway, before planning.** A gateway plugin sees the client's
operation, not the objects it will touch, so it can decide only coarse questions such as "is this
caller signed in". Object decisions need the object, which only a resolver has.

**Filtering lists at the edge.** Rejected, for the reasons above. It is the one shortcut that produces
wrong pages and leaks.

**A decision cache that outlives the request.** It saves calls and serves decisions that have been
revoked. Keep decisions inside the read scope. If the authorization service is the bottleneck, that is
its owner's problem to solve with its own cache and its own invalidation.

## Failure and recovery

- **A batch read fails.** Every key in that batch fails, and each field that asked for one is `null`
  with an error. Other owners' fields are unaffected.
- **The authorization service is unavailable.** Fail closed: every queued check fails, the objects
  resolve to `null` with an error, the owner is never asked for them, and fields that need no check
  still resolve. Never treat an unanswered check as permission.
- **A batch is too large for the owner.** Split it in the loader, at the owner's stated limit. Do not
  cap the page to hide it.
- **Owner calls grow with rows.** Some resolver is bypassing its loader, or an owner has no batch
  read. Count owner calls per operation in a test, and fail the test when the count depends on the
  page size.
- **A subscription's later events read stale data.** The read scope was not renewed for the event. See
  [in-process execution and request context](../composition/in-process-execution-and-request-context.md).

## Evidence

Upstream source, Pothos at upstream commit `ea2666f3b4accd13efeaee2857006f67437c3e1a` (corpus wrapper
`ddd8d00c`):

- `packages/plugin-federation/src/schema-builder.ts`: `_entities` is `@apollo/subgraph`'s field over the
  entity types, which calls each type's reference resolver per representation;
- `packages/plugin-dataloader/README.md`: loadable objects, "Manually using dataloader", and
  "Subscriptions".

Hive Gateway at upstream commit `61ba30d4e2d197ab3840f69dfd24e8d5cb9b5439` (corpus wrapper `01e2ea4e`):
`packages/fusion-runtime/src/utils.ts`, where `getOnSubgraphExecute` wraps each subgraph executor in a
batching executor keyed by the request context unless batching is turned off.

Executed, in the [serving harness transcript](../../docs/validation/serving-harness.md):

- "batching: loaders keyed by owner operation and one authorization batcher are shared across
  subgraphs". The viewer and two of three authors are the same principal, and it is fetched once. The
  transcript lists every owner call for the screen;
- "node hub: unknown, missing and hidden objects are null, without errors". Four checks, for objects of
  two owners, go out as one authorization call;
- "node hub: node(id) is routed by type and resolved by the owner, with one owner fetch";
- "capability fields: one check per row is sent as one authorization call";
- "authorization unavailable: the read fails closed, and other owners still answer".

The loader registry and batcher in
[`fixtures/serving-harness/runtime.ts`](../../fixtures/serving-harness/runtime.ts) are
**illustrative**.

Not shown: checks queued by two separately executed subgraphs in the same turn (the four checks above
are queued by two owners' load functions during the hub's execution), a failing batch read's effect on
every key, a list filtered by the owner under an authorized predicate, a real authorization service, a
batch that exceeds an owner's limit, and any measurement of latency.
`mori://shinzui/madoguchi/docs/initial-spec` applies this to one platform's authorization service. It
is an example, not evidence.
