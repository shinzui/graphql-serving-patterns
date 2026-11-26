---
id: 5
slug: document-mutation-and-operation-governance-patterns-and-verify-a-worked-screen
title: "Document mutation and operation-governance patterns and verify a worked screen"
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
      at: 2026-11-26T00:29:07Z
      mode: "implement"
      note: "Implement M1 and M2: mutation and operations patterns, the worked screen, ADRs 0005 and 0006."
---

# Document mutation and operation-governance patterns and verify a worked screen

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

After this plan, a gateway author knows how a screen changes state and how the set of operations is
governed. The command patterns cover:

- one mutation calls exactly one owner's command;
- a mutation reports whether the command was accepted, rejected or ignored, separately from when its
  effect becomes visible;
- an owner's rejection is a typed member of the result, not a top-level error.

The operations patterns cover:

- only persisted operations run in production;
- each operation's execution plan is captured for review;
- performance is measured against a direct, unfederated baseline.

A worked screen then walks one realistic flow from query to mutation to subscription, including
failure, revocation and resync. With it, the catalog is complete, and `just check-docs --complete`
passes.


## Progress

- [x] M1: `serving-patterns/commands/single-owner-mutations.md` and
      `serving-patterns/operations/persisted-operations-and-plan-artifacts.md` are published and pass
      `just check-docs`. Accepted 2026-11-26.
- [x] M2: `serving-patterns/examples/discussion-on-a-document.md` and
      `docs/validation/serving-flow.md` are published. `just check-docs --complete` passes, ADRs are
      distilled, and the MasterPlan's Outcomes & Retrospective is written. Accepted 2026-11-26:
      `just check-docs HEAD --complete` reports 19 concepts and 45 source-map rows with complete
      coverage, `just verify-harness` passes 34 checks including the worked screen, and ADRs 0005 and
      0006 are recorded.


## Surprises & Discoveries

- **Hive Gateway can produce a real query plan**, through `unifiedGraphHandler` from
  `@graphql-hive/router-runtime` and its `useQueryPlan` plugin. The harness ran it with the same local
  executors and the same result as the default handler. The default handler has no plan, only a
  delegation trace. The operations pattern names both and tells them apart.
- **Relay's persisted-queries guide covers queries and mutations and does not mention
  subscriptions** (version v21.0.1, read 2026-11-26). The pattern does not claim that the compiler
  persists them, and tells a platform to check.
- **A refused document came back with HTTP status 200** and an error in the body, at gateway runtime
  2.14.1. A client has to read the body.
- **A complexity limit declared in a subgraph sees only that subgraph's part of an operation.** A
  limit on the client's operation belongs in a gateway plugin.
- **A changed node in a mutation result can be stale** when it comes from a plain read after the
  command. The pattern orders three sources by trust, and allows node fields only from the first two.
- **Revocation ends a subscription on the next signal**, not at the moment of revocation. The live
  pattern now says so, and says how to end it sooner.
- **`just test-checks` had been failing since plan 3's patterns were published.** The fixtures copied
  only `serving-patterns/`, `book-notes/`, `okf/` and `scripts/`, and the patterns link into `docs/` and
  `fixtures/`. Each fixture stopped at a broken link. Plan 4's Progress note that `just test-checks`
  proved the model's rejections was true only of the model case, which runs first. Fixed here by
  copying both directories. All eleven cases pass with exit status 0.
- The worked screen subscribes to the thread, not the document as this plan first said. In the example
  only the conversations owner emits signals, which shows the rule that a subscription is offered only
  where an owner can push.


## Decision Log

- Decision: A repeated `requestId` returns the original outcome, marked as replayed. A reuse with a
  different request is a caller error.
  Rationale: it is the Keiro pattern's contract and the alternative the book names, and it lets a
  caller recover from a lost response with one call. Recorded in
  [ADR 0005](../adr/0005-report-a-mutation-as-one-owner-command-with-a-typed-result.md).
  Date: 2026-11-26
- Decision: Recommend the default stitching handler to start, with a delegation trace as the artifact,
  and the planner handler after a platform has measured it.
  Rationale: upstream marks the option that selects the planner handler as experimental. Recorded in
  [ADR 0006](../adr/0006-govern-operations-by-a-persisted-set-and-a-recorded-trace.md).
  Date: 2026-11-26
- Decision: The worked screen is executed, as one harness check, and
  `docs/validation/serving-flow.md` says so. This replaces the plan's instruction to claim no running
  gateway.
  Rationale: ADR 0003 made the harness the catalog's executed evidence.
  Date: 2026-11-26
- Decision: Add source-map rows for the Madoguchi specification and the Relay persisted-queries guide.
  Rationale: both are sources the last patterns draw on.
  Date: 2026-11-26


## Outcomes & Retrospective

Completed 2026-11-26. The mutation pattern, the operations pattern and the worked screen are
published, and the catalog's coverage is complete: 45 source-map rows, 39 published and 6 inherited.
The worked screen runs end to end in the harness, seven steps with their failures.

What stayed open is stated where a reader will meet it. The mutation pattern does not show the no-op
and pending dispositions or an owner whose read model lags. The operations pattern shows no
measurement of overhead, which is the largest open question in the catalog. Nothing has been run with
a Relay client or a real owner.

No friction entries were recorded under this plan. ADRs 0005 and 0006 hold its durable decisions.


## Context and Orientation

This repository is a documentation catalog of GraphQL serving patterns. Start M1 only when these are
done:

- `docs/plans/1-bootstrap-the-okf-catalog-contract-and-source-to-baseline-coverage-map.md` is
  Complete. It provides the checker, `serving-patterns/architecture/authoring-contract.md` and the
  source map.
- M3 of `docs/plans/4-document-query-first-read-and-live-screen-subscription-patterns.md` is accepted.
  It defines `visibleAsOf` and the live boundary in `serving-patterns/live/change-signals-and-attachment.md`.

M2 also needs `docs/plans/3-document-schema-composition-and-in-process-execution-patterns.md` and that
plan 4 Complete. Link to their patterns; never restate their definitions. Read ADR
`docs/adr/0001-ground-serving-patterns-in-the-book-and-upstream-sources.md` (the book grounds but does
not bind) and ADR `docs/adr/0004-attach-live-screens-before-reading-their-snapshot.md`.

Terms in plain language:

- A **mutation** is a GraphQL operation that changes state.
- A **command** is the owning service's request to change state.
- **Disposition** is what happened to the command: accepted, rejected with a reason, ignored because it
  changed nothing (a no-op), or not yet known.
- **Read visibility** is when the change appears in what queries return. It can lag acceptance.
- A **persisted operation** is a GraphQL document registered ahead of time by its hash; the server runs
  only registered documents.
- An **execution-plan artifact** is a file recording how the gateway splits an operation across
  subgraphs.

The baseline for disposition and visibility is the Keiro catalog's pattern
`mori://shinzui/keiro-runtime-business-application-patterns/docs/commands-outcomes-and-visibility`,
and its ADR 0002 (`mori://shinzui/keiro-runtime-business-application-patterns`, project-relative
`docs/adr/0002-separate-command-disposition-from-read-visibility.md`, artifact-level URI pending):

- disposition is independent of read visibility;
- a no-op or rejection gets no invented position;
- a visibility timeout does not reverse acceptance;
- a lost response is followed by a same-identity lookup, not a new command.

This plan adds what the GraphQL edge decides on top: the payload shape, single-owner routing, typed
errors, and how `visibleAsOf` from plan 4 lets the client wait for its own change through a
subscription. The book's command-generator passages are in
`mori://shinzui/keiro-runtime-business-application-patterns/docs/book-command-generator` (DOC-10) and
in this repository's `book-notes/mutation-results-and-visibility.md`.

Upstream sources, through Mori:

- **Pothos** errors plugin, `mori://hayes/pothos` at revision `ddd8d00c` (a corpus wrapper commit; the upstream commit is `ea2666f3`), `packages/plugin-errors/README.md`;
- **Pothos** complexity plugin, `packages/plugin-complexity/README.md`;
- **Hive Gateway** persisted documents, `mori://graphql-hive/gateway` at `01e2ea4e` (a corpus wrapper commit; the upstream commit is `61ba30d4`),
  `packages/runtime/src/persistedDocumentsCache.ts` and the `persistedDocuments` option in
  `packages/runtime/src/types.ts` (including `allowArbitraryDocuments`);
- **Relay**'s persisted-query support, cited as ADR `docs/adr/0002-source-relay-guidance.md` directs.

Hive Gateway executes federation through graphql-tools stitching delegation, so an Apollo-style query
plan may not exist. The operations pattern must say what artifact is actually obtainable: a
delegation trace from a fixture run, at minimum the subgraphs called, their order and the number of
`_entities` batches.

The worked screen generalizes Kikan's shared document discussion (Kikan ADR 0002,
`mori://shinzui/kikan`, project-relative `docs/adr/0002-place-member-discussions-in-the-kikan-serving-boundary.md`,
artifact-level URI pending). A document owned by one subgraph shows a discussion thread owned by
another, and a member posts a message. Madoguchi's specification (`mori://shinzui/madoguchi/docs/initial-spec`)
is the application example.


## Plan of Work


### M1 — Commands and operation governance

Write `serving-patterns/commands/single-owner-mutations.md`:

- one mutation calls exactly one owner's command;
- a workflow across owners belongs to the owners or to a durable workflow one owner exposes as a single
  command, never to gateway resolver code;
- the payload carries disposition, the changed node IDs and, when the owner supplies it, `visibleAsOf`;
- an owner's domain rejection is a typed union member (Pothos errors plugin);
- an idempotency key passes through to the owner;
- every mutation gets a fresh authorization check;
- after an accepted mutation, the client either waits for a subscription payload whose `visibleAsOf`
  is at least the mutation's, or refetches.

Relationship: `supplements` the Keiro command-outcome pattern. Where the book's command generator
returns results differently, record `diverges` with the reason.

Write `serving-patterns/operations/persisted-operations-and-plan-artifacts.md`:

- the Relay compiler produces the persisted manifest, subscriptions included;
- the gateway rejects arbitrary documents in production;
- parsing and validation caches are warmed;
- one delegation-trace artifact is kept per persisted operation and reviewed like a schema change;
- breaking changes are detected on the public schema;
- performance regression is measured against a direct Yoga baseline serving the same resolvers as one
  schema, with latency percentiles, backend request count and backend execution depth.

Name whether an Apollo-style plan exists at the cited revision; if not, name the trace that replaces
it. Relationship: `supplements` Hive Gateway's persisted documents. Agent or tool clients that need
arbitrary documents get their own allowlist, recorded as an alternative.


### M2 — The worked screen and completion

Write `serving-patterns/examples/discussion-on-a-document.md` (type `Pattern`, relationship
`supplements`). It walks one flow and links to the pattern each step uses:

1. The screen's persisted query fetches the document from its owner and the discussion thread from
   the conversations subgraph through an entity extension.
2. The client subscribes to the thread's edge-added connection and to `nodeUpdated` on the document;
   each subscription emits its initial snapshot.
3. The member posts a message. The mutation returns `accepted` with `visibleAsOf`, and the client waits
   for the edge-added payload at or after it.
4. Another member's message arrives as an edge.
5. The member's access is revoked, and the subscriptions end with `FORBIDDEN`.
6. The owner's stream resets, the subscription ends with `RESYNC_REQUIRED`, and the client refetches.
7. The mutation's response is lost, and the client looks the command up by its idempotency key rather
   than posting twice.

Each step states the observable payload. Use labeled illustrative GraphQL documents and payloads.

Record in `docs/validation/serving-flow.md`:

- for each step, which pattern and which upstream evidence supports it;
- which steps are only illustrative;
- the output of `python3 scripts/check-live-attachment.py` from plan 4.

Then finish the initiative:

- set every remaining source-map row to `published` or `inherited` and run `just check-docs --complete`;
- regenerate and reconcile all indexes and logs;
- distill durable decisions from all five plans into `docs/adr/`;
- update the MasterPlan's registry, Progress and Outcomes & Retrospective.


## Concrete Steps

From the repository root:

```bash
sed -n 1,120p /Users/shinzui/Keikaku/hub/graphql/gateway-project/gateway/packages/runtime/src/persistedDocumentsCache.ts
sed -n 1,200p /Users/shinzui/Keikaku/hub/graphql/pothos-project/pothos/packages/plugin-errors/README.md
okf index serving-patterns --write --okf-version 0.2
just check-docs
just check-docs --complete
```

`just check-docs --complete` exits 0 only when no source-map row is `planned`.


## Validation and Acceptance

`just check-docs --complete` passes. The worked screen's seven steps each link to a published pattern
and state an observable payload. A reader can follow it without Madoguchi or Kikan open.
`docs/validation/serving-flow.md` separates source evidence, executed evidence (the attachment model)
and illustration, and claims no running gateway. The operations pattern states truthfully which plan
artifact Hive Gateway can produce at the cited revision. The MasterPlan registry shows all five plans
Complete, and its Outcomes & Retrospective is written.


## Idempotence and Recovery

All changes are documents and are safe to revise. If `--complete` fails, the failing row names the
missing destination. Publish it, or reclassify it with a reason. Do not mark a row `inherited` only to
pass the check.


## Interfaces and Dependencies

Hard dependencies: `docs/plans/1-bootstrap-the-okf-catalog-contract-and-source-to-baseline-coverage-map.md`
Complete, and `docs/plans/4-document-query-first-read-and-live-screen-subscription-patterns.md` M3
accepted, for M1. For M2, also `docs/plans/3-document-schema-composition-and-in-process-execution-patterns.md`
and `docs/plans/4-document-query-first-read-and-live-screen-subscription-patterns.md` Complete. Soft
dependency: `docs/plans/2-page-check-the-book-s-graphql-and-live-query-passages.md`. This plan owns the
mutation payload definition, the operations pattern, the worked screen, `docs/validation/serving-flow.md`,
final index and log reconciliation, and the ADR distillation pass. Commits carry the `MasterPlan:` and
`ExecPlan:` trailers.
