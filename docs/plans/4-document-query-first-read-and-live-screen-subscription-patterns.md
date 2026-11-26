---
id: 4
slug: document-query-first-read-and-live-screen-subscription-patterns
title: "Document query-first read and live-screen subscription patterns"
kind: exec-plan
created_at: 2026-11-25T23:07:47Z
master_plan: "docs/masterplans/1-bootstrap-a-book-aligned-graphql-serving-pattern-catalog.md"
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-25T23:07:47Z
  revisions:
    - model: "claude-fable-5-2"
      harness: "claude-code"
      at: 2026-11-25T23:37:04Z
      mode: "update"
      note: "Name the upstream commit beside each corpus wrapper commit."
    - model: "claude-fable-5-2"
      harness: "claude-code"
      at: 2026-11-26T00:21:12Z
      mode: "implement"
      note: "Implement M1 to M3: four read and live patterns, the ordering model, ADR 0004."
---

# Document query-first read and live-screen subscription patterns

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

After this plan, a gateway author knows how to make a screen read correctly and stay live. The
patterns cover:

- the screen renders from one persisted query;
- lists are cursor connections over the owners' pagination;
- a page's lookups and authorization checks are batched;
- the screen stays fresh through GraphQL subscriptions that carry Relay-normalizable nodes and edges,
  with no update lost between the query and the subscription.

A small executable model in this repository proves that last property for the recommended attachment
rule, and shows that the naive rule loses updates.


## Progress

- [x] M1: `serving-patterns/reads/query-first-screens.md` and
      `serving-patterns/reads/batching-and-authorization-fan-in.md` are published and pass
      `just check-docs`. Accepted 2026-11-26.
- [x] M2: The early check is accepted. One `nodeUpdated` subscription is traced through Hive Gateway's
      federation subscription test, and `scripts/check-live-attachment.py` shows the recommended
      attachment rule loses no update across all interleavings while naive query-then-subscribe does.
      Accepted 2026-11-26: `docs/validation/live-attachment.md` records the trace and the model's
      output (0 of 220 orderings lose an update under attach-then-read; 19 of 120 with no snapshot; 51
      of 440 with read-then-attach). `just test-checks` proves the model rejects both unsafe rules.
      The harness executes a `Node`-typed `nodeUpdated` through the gateway runtime, so the
      concrete-typed fallback is not needed.
- [x] M3: `serving-patterns/live/node-and-connection-subscriptions.md` and
      `serving-patterns/live/change-signals-and-attachment.md` are published. The ADR is
      `docs/adr/0004-attach-live-screens-before-reading-their-snapshot.md`, because 0003 was taken by
      the harness decision. Accepted 2026-11-26: `just check-docs HEAD` passes with 16 concepts and 28
      published rows, and `just verify-harness` passes 30 checks.


## Surprises & Discoveries

- **A snapshot does not close the gap by itself.** Read-then-attach loses the change in between, and
  so does any check that loads the object before attaching, because the load is cached and becomes the
  snapshot. The harness's own hub made that mistake and a check caught it. The rule is therefore
  "attach, then read", not "emit a snapshot".
- **Yoga's pub/sub iterator is lazy.** Nothing listens until its first read. Executed as a defect
  check.
- **The client does not need to compare `visibleAsOf` in the common case.** If it starts the
  subscription after applying the query's response, delivery is already in order. A guard by node
  revision is needed only when the two start together, or when a refetch races an event. The model
  shows both.
- **`visibleAsOf` has to be readable to be compared.** It is a shared value type with a scope and a
  sequence. An opaque string only works when the server compares.
- **Events that are reads need no continuity.** A node event and an edges-added event repair
  themselves after a lost or reset signal. Only removals need `RESYNC_REQUIRED`. This replaced a
  blanket rule that any gap ends the subscription.
- **An owner outage during an event ends the subscription** with an error. Continuing would skip the
  change.
- **Pothos documents the loader lifetime problem** (`packages/plugin-dataloader/README.md`,
  "Subscriptions"), which corroborates the read-scope rule from plan 3.
- The plan's ban on claiming an executed federated subscription is superseded: the harness executes
  one, at gateway runtime 2.14.1, and the patterns say so with that version.


## Decision Log

- Decision: The attachment rule is attach, then read, then re-read on each signal, with the client
  starting the subscription after the query's response
  ([ADR 0004](../adr/0004-attach-live-screens-before-reading-their-snapshot.md)).
  Rationale: it is the only server-side order that loses nothing in the model and in the harness, and
  it makes client-side comparison unnecessary in the common case.
  Date: 2026-11-26
- Decision: Number the ADR 0004, not 0003 as this plan first said.
  Rationale: 0003 records the harness decision made during plan 3.
  Date: 2026-11-26
- Decision: Add source-map rows for the two Keiro patterns this catalog builds on
  (`reads-query-and-live-updates` and `commands-outcomes-and-visibility`).
  Rationale: they are baselines the patterns name, and the map is the coverage boundary.
  Date: 2026-11-26
- Decision: The `subscription-flow-implementation` row moves from `gap` to `supplements`.
  Rationale: a federated subscription through the gateway runtime is now executed.
  Date: 2026-11-26


## Outcomes & Retrospective

Completed 2026-11-26. Four patterns are published: query-first screens, batching and authorization
fan-in, change signals and attachment, and node and connection subscriptions. The evidence is an
ordering model that `just check-docs` runs, and fourteen harness checks on live behavior, three of
which reproduce a defect.

The patterns differ from the plan and from Madoguchi's draft in ways that matter to a platform: the
rule is attach-then-read, each event renews the read scope, waits end on abort, `visibleAsOf` is a
structured position, and only boundaries that cannot be repaired by a read end with
`RESYNC_REQUIRED`.

Still open, and stated in the patterns: signals crossing a process boundary and the gap check on them,
token expiry, edge-removed subscriptions, the WebSocket transport, and everything a Relay client does
with these payloads. No friction entries were recorded under this plan.


## Context and Orientation

This repository is a documentation catalog of GraphQL serving patterns. Before starting, these must be
Complete:

- `docs/plans/1-bootstrap-the-okf-catalog-contract-and-source-to-baseline-coverage-map.md`, which
  provides `just check-docs`, the authoring contract in
  `serving-patterns/architecture/authoring-contract.md` and the source map;
- `docs/plans/2-page-check-the-book-s-graphql-and-live-query-passages.md`, which provides the
  page-checked notes this plan cites, especially `book-notes/live-queries-and-change-communication.md`.

M3 also needs M1 of `docs/plans/3-document-schema-composition-and-in-process-execution-patterns.md`,
which defines the `node` hub (`serving-patterns/composition/entity-ownership-and-the-node-hub.md`)
and the shared request context
(`serving-patterns/composition/in-process-execution-and-request-context.md`). Link to those
definitions; do not restate them. Read ADR `docs/adr/0001-ground-serving-patterns-in-the-book-and-upstream-sources.md`:
the book grounds but does not bind.

Terms in plain language:

- A **screen** is a page composed of components, each declaring the fields it needs as a Relay
  *fragment*.
- The **Relay store** is the client's normalized cache: records keyed by `id` (and `__typename`), so
  updating one record updates every component that reads it.
- A **subscription** is a long-lived GraphQL operation that sends a stream of results.
- A **live boundary** is a node, a connection (list) or a workflow status that changes while the screen
  is open. It is the unit you subscribe to.
- A **change signal** is a notice from an owning service that a resource changed, carrying the
  reference and a revision but no data.
- **`visibleAsOf`** is the owner's marker of the read state a payload reflects, so a client can tell a
  newer state from an older one.
- **Attachment** is the moment a subscription starts receiving changes.

The positions this plan reconciles:

- **The book** (Royal, chapter 11; the Keiro note
  `mori://shinzui/keiro-runtime-business-application-patterns/docs/book-event-materializer`, DOC-11,
  and this repository's chapter 11 note). The preferred live query sends an initial snapshot, then new
  snapshots when the results change (pp. 111–112). Subscriptions reflect materialized read state.
- **The application guides**, `mori://shinzui/event-sourcing-full-app-patterns/docs/screen-data-subscription-mental-model`
  and `…/docs/screen-data-query-first-rationale`. Query first, subscribe second. One subscription per
  live boundary, and generic `nodeUpdated(id)` plus connection edge subscriptions. More than three to
  five per screen is a smell.
- **The Keiro catalog's live-screen decision** (`mori://shinzui/keiro-runtime-business-application-patterns`,
  project-relative `docs/adr/0003-reconcile-live-screens-through-authorized-read-contracts.md`,
  artifact-level URI pending; pattern `…/docs/reads-query-and-live-updates`). A query followed by a later
  attachment loses changes in between. Without a proven durable browser stream, that catalog chose
  invalidation and requery. Its executable model is project-relative `scripts/check-screen-handoff.py`.
- **The user's direction (2026-11-25):** use GraphQL subscriptions wherever possible to keep the UI
  live.

The recommendation combines them:

- the screen renders from a query;
- each subscription **emits the current state on attachment** (the book's initial snapshot) and then
  changes;
- the client keeps whichever payload has the newer `visibleAsOf`.

This closes the gap without giving up query-first rendering. It diverges from the Keiro catalog's
invalidation default where owners can push, and keeps that default as the fallback where they cannot.

Upstream evidence, on disk through Mori:

- **Hive Gateway**, `mori://graphql-hive/gateway` at revision `01e2ea4e` (a corpus wrapper commit; the upstream commit is `61ba30d4`):
  `packages/federation/tests/subscription.test.ts` runs a subscription whose root field
  (`commentAdded`) lives in one subgraph while entity fields (`post { title }`) resolve from another,
  with in-process executors. `packages/runtime/tests/subscriptions.test.ts` and
  `packages/runtime/src/getGraphQLWSOptions.ts` cover the runtime's subscription transports.
- **Pothos**, `mori://hayes/pothos` at `ddd8d00c` (a corpus wrapper commit; the upstream commit is `ea2666f3`): `packages/plugin-dataloader/README.md` and
  `packages/plugin-relay/README.md`, for connections.
- **GraphQL Yoga**, `mori://graphql-hive/graphql-yoga` at `b15e9cbd` (a corpus wrapper commit; the upstream commit is `d450b6ea`), for GraphQL over SSE.
- **Backend pagination**: `mori://shinzui/relay-pagination` (Relay-compliant keyset pagination for
  Servant/hasql services).

Madoguchi's specification section 11 (`mori://shinzui/madoguchi/docs/initial-spec`) is the application
example. Generalize Kikan names: the authorization decision service is `kikan-en` in Kikan, and the
change sources are Rei, Danwa, Kizashi, Kawa and Kehai.


## Plan of Work


### M1 — Query-first screens, connections, batching and authorization

Write `serving-patterns/reads/query-first-screens.md`:

- a screen is fragments over nodes, rendered from one persisted query that can draw the screen alone;
- lists are Relay cursor connections mapped one to one onto owner keyset pagination;
- a cross-context page model lives in the subgraph whose use case it is, and returns entity references.

Relationship: `supplements` the Keiro read-side pattern for GraphQL specifics.

Write `serving-patterns/reads/batching-and-authorization-fan-in.md`:

- request-scoped loaders keyed by backend operation;
- `_entities` calls `resolveReference` per representation, so batching must come from loaders;
- object reads check before fetching, and list reads push an authorized predicate to the owner instead
  of filtering in memory;
- capability fields (`canEdit` and similar) queue checks on one batcher flushed once per gateway
  execution step.

Relationship: `supplements` Pothos' dataloader plugin.


### M2 — Early representative check (prototyping)

Before writing the live patterns, prove the two behaviors they depend on.

First, trace one generic `nodeUpdated` shape through Hive Gateway's federation subscription test.
Record in `docs/validation/live-attachment.md`:

- which subgraph owns the subscription root;
- how an entity reference returned by that root is resolved in the owner on each event;
- what this proves (stitching-level, in-process) and what it does not (runtime transport, SSE, a
  generic `Node`-typed root).

If a generic `node: Node` payload cannot be resolved this way, record the alternative: a root that
returns a concrete type per subscription.

Second, write `scripts/check-live-attachment.py`, a finite model checker like the Keiro catalog's
`scripts/check-screen-handoff.py`. It models:

- an owner with a revision counter;
- a client that issues a query and starts a subscription;
- changes arriving at any point.

It enumerates every interleaving of query response, attachment, initial snapshot and change
deliveries for a small bound (for example up to three changes). It checks that the client's final
state equals the owner's last revision, and that the client never moves to an older revision. Run it
under two rules: "naive" (query, then subscribe without an initial snapshot) and "recommended"
(subscribe emits a snapshot on attachment, and the client keeps the newer `visibleAsOf`). The naive
rule must produce counterexamples and the recommended rule must have none. Print the counts, add the
script to `just check-docs` or document it beside it, and record the output.


### M3 — Live-screen patterns and ADR

Write `serving-patterns/live/node-and-connection-subscriptions.md`. It covers:

- one subscription per live boundary;
- generic `nodeUpdated(id)` returning `{ node, visibleAsOf }`, owned by the `node` hub;
- connection subscriptions (`…EdgeAdded` with `cursor` and `node`, `…EdgeRemoved` with
  `deletedNodeId`) owned by the connection's subgraph;
- workflow status as `nodeUpdated` on its node;
- the three-to-five guidance;
- domain-specific subscriptions only with workflow meaning, and always normalizable.

Relationship: `supplements` the application guide and Hive Gateway's federated subscriptions.

Write `serving-patterns/live/change-signals-and-attachment.md`. It covers:

- signals published only after the owner's read model reflects the change, carrying a reference and a
  revision but no data;
- every event re-read through the owning subgraph with the subscriber's authority;
- an initial snapshot on attachment;
- `visibleAsOf` comparison on the client;
- a `FORBIDDEN` end when access is lost;
- a `RESYNC_REQUIRED` end when continuity is lost, followed by refetch and resubscribe;
- an end on token expiry;
- persisted subscriptions, with SSE as the default transport.

Relationship: `diverges` from the Keiro catalog's invalidation-and-requery default where an owner can
push, citing M2's model, and keeping that default as the fallback where an owner cannot. Also
`diverges` from the book's snapshot-only live query in favor of query-first rendering, with the book's
snapshot kept at attachment. Cite the book notes by `DOC-N`.

Write `docs/adr/0003-attach-live-screens-with-an-initial-snapshot.md` recording the attachment rule,
its evidence and its fallback. Update the source-map rows for the application guides and gateway
subscriptions to `published`.


## Concrete Steps

From the repository root:

```bash
sed -n 1,200p /Users/shinzui/Keikaku/hub/graphql/gateway-project/gateway/packages/federation/tests/subscription.test.ts
sed -n 1,200p /Users/shinzui/Keikaku/keiro-business-applicataion-patterns/scripts/check-screen-handoff.py
python3 scripts/check-live-attachment.py
just check-docs
```

Expected shape of the model's output (the counts depend on your bound):

```text
naive: <N> interleavings, <K> lose an update (K > 0)
recommended: <N> interleavings, 0 lose an update, 0 regress
```


## Validation and Acceptance

`just check-docs` passes with the four patterns. `python3 scripts/check-live-attachment.py` exits 0 and
shows counterexamples for the naive rule and none for the recommended rule. A test fixture proves the
checker fails if the recommended rule is broken, for example by dropping the attachment snapshot.
`docs/validation/live-attachment.md` states what the Hive Gateway trace proves and does not. ADR 0003
exists. No pattern claims a deployed or executed federated subscription through a gateway runtime.
Each live pattern says such evidence is pending in the consumer (for example Madoguchi's
proof-of-concept items 1 and 12).


## Idempotence and Recovery

The model checker is deterministic and safe to rerun. If the trace shows that a generic `Node` payload
cannot be resolved, change the pattern to concrete-typed roots and record the decision. Do not keep
claiming the generic shape. Upstream checkouts are read-only.


## Interfaces and Dependencies

Hard dependencies: `docs/plans/1-bootstrap-the-okf-catalog-contract-and-source-to-baseline-coverage-map.md`
and `docs/plans/2-page-check-the-book-s-graphql-and-live-query-passages.md` Complete. For M3,
`docs/plans/3-document-schema-composition-and-in-process-execution-patterns.md` M1 must be accepted.
This plan owns the definitions of live boundary, change signal, `visibleAsOf`, initial-snapshot
attachment, `FORBIDDEN` / `RESYNC_REQUIRED` endings, and ADR 0003.
`docs/plans/5-document-mutation-and-operation-governance-patterns-and-verify-a-worked-screen.md`
consumes `visibleAsOf` and the live-boundary definitions for its mutation payload pattern and its
worked screen. Commits carry the `MasterPlan:` and `ExecPlan:` trailers.
