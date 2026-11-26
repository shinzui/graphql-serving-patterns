---
id: 3
slug: document-schema-composition-and-in-process-execution-patterns
title: "Document schema composition and in-process execution patterns"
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
      at: 2026-11-26T00:12:05Z
      mode: "implement"
      note: "Implement M1 and M2: three composition patterns, the evidence harness, ADR 0003."
---

# Document schema composition and in-process execution patterns

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

After this plan, a gateway author can read three patterns and know how to compose a GraphQL product
schema out of logical subgraphs that run inside one process over GraphQL-agnostic services. The
patterns cover:

- what a subgraph is and is not;
- which subgraph owns an entity, and how Relay's `Query.node` finds it;
- how request context, batching and authorization are shared without HTTP between gateway and
  subgraph.

Each pattern states the upstream behavior it relies on, at an exact source revision. It also states
where the book or an upstream default does not fit and what to do instead.


## Progress

- [x] M1: `serving-patterns/composition/entity-ownership-and-the-node-hub.md` and
      `serving-patterns/composition/in-process-execution-and-request-context.md` are published, pass
      `just check-docs`, and their source-map rows are `published`. These are the definitions EP-4
      consumes. Accepted 2026-11-26. The authoring contract now requires the upstream commit. EP-4 may
      rely on these terms: entity ownership, global ID, node hub, shared value type, shared request
      context and read scope.
- [x] M2: `serving-patterns/composition/subgraphs-as-context-adapters.md` is published. The source-map
      rows for composition are complete, and any divergence from the book or an upstream default is
      recorded with its reason. Accepted 2026-11-26: `just check-docs HEAD` passes with 12 concepts and
      14 published rows, and `just verify-harness` passes 25 checks.


## Surprises & Discoveries

- **A routing-only node hub invents objects.** The planned hub returned an entity reference after
  decoding the type. For a missing or hidden ID that is an object with a `__typename` and an `id`. The
  hub must ask the owner first. It does so through the owner's load function from the manifest, and the
  shared loader makes that free. Executed as a defect check.
- **A subscription keeps one context for its whole life**, so request-scoped loaders serve stale
  objects on later events. The context needs a read scope that a subscription renews per event. This
  changes the request-context pattern and is the main input to plan 4.
- **A generator waiting on a signal does not see the client disconnect.** Its wait must end on the
  request's abort signal, or the listener leaks.
- **`@pothos/plugin-federation` 4.5.4 does not load with `@apollo/subgraph` 2.15 or later** (FRIC-1).
  Madoguchi's specification lists 2.17.0.
- **The in-process seam needs less than planned.** `transports` may be a function, and upstream tests
  already run `createGatewayRuntime` with schema-backed executors
  (`packages/runtime/tests/subgraph.test.ts`, `packages/plugins/prometheus/tests/prometheus.spec.ts`).
  A subgraph needs a placeholder URL at composition, or it has no transport entry.
- **The book covers federation** (DOC-6, from plan 2), so the adapter pattern diverges from a passage,
  not from silence.
- **Hive Gateway ships a query-planner handler** (`unifiedGraphHandler` from
  `@graphql-hive/router-runtime`) with a `useQueryPlan` plugin. The harness ran it through the same
  local executors with the same result. Plan 5 decides whether to recommend it.
- The package manager's release-age rule blocked the releases the corpus holds (FRIC-2). The harness ran
  one major version behind for the gateway runtime.


## Decision Log

- Decision: Build an executed harness in this repository (`fixtures/serving-harness/`), although the
  MasterPlan excluded a proof of concept and this plan allowed one only if the user authorized it.
  Rationale: the user asked for the patterns to be right because two platforms will use them, and
  source reading could not settle the hub, context and subscription questions. The harness then found
  three designs that were wrong as planned. It is evidence, not Madoguchi's proof of concept. Recorded
  as [ADR 0003](../adr/0003-keep-an-executed-harness-as-the-evidence-for-patterns.md).
  Date: 2026-11-26
- Decision: The in-process pattern's relationship is `supplements`, not `gap`.
  Rationale: the behavior is executed at gateway runtime 2.14.1 and read at 3.0.0. What remains open
  (3.0.0 in execution, overhead, Node.js) is listed in the pattern's Evidence section.
  Date: 2026-11-26
- Decision: Do not bypass the seven-day release-age rule. Run the newest allowed versions and label
  them.
  Rationale: the rule is the user's supply-chain guardrail. Evidence one major version back, stated
  plainly, is better than evidence obtained by weakening it.
  Date: 2026-11-26
- Decision: The adapter pattern's baseline is DOC-6, and its relationship is `diverges`.
  Rationale: the book's federation passage is the nearest baseline, and the pattern departs from its
  central assumption that services expose GraphQL.
  Date: 2026-11-26


## Outcomes & Retrospective

Completed 2026-11-26. Three composition patterns are published, each with upstream commits and files
and with named harness checks. The harness (25 checks) is the larger outcome: it turned the planned
`gap` into executed evidence, and it corrected the design in three places before any platform built on
it. The patterns now differ from Madoguchi's draft specification in those three places (the hub asks
the owner, a subscription renews its read scope, and waits end on abort), and on the
`@apollo/subgraph` pin.

Still open, and stated in the patterns: execution on gateway runtime 3.0.0 (possible from 2026-11-30),
the overhead of planning and merging against a single schema, Node.js, and the architecture checks,
which are described and not implemented.

Friction: FRIC-1 (Pothos federation plugin and `@apollo/subgraph` 2.15+) accepted with a pin and a
guard check. FRIC-2 (release-age rule) accepted, with the re-run date recorded. ADR 0003 records the
harness decision.


## Context and Orientation

This repository is a documentation catalog. Before starting, the bootstrap plan
`docs/plans/1-bootstrap-the-okf-catalog-contract-and-source-to-baseline-coverage-map.md` must be
Complete. It provides:

- the `serving-patterns/` bundle and the checker `just check-docs`;
- `serving-patterns/architecture/authoring-contract.md`, the required pattern sections and the
  `baseline` and `relationship` fields;
- `serving-patterns/architecture/source-map.md`, whose `composition/…` rows this plan fills.

Read the authoring contract and ADR `docs/adr/0001-ground-serving-patterns-in-the-book-and-upstream-sources.md`
first. The book grounds the catalog but does not bind it. Depart from it with `diverges` where it does
not fit. Book notes from `docs/plans/2-page-check-the-book-s-graphql-and-live-query-passages.md` are
useful but not required. This plan's few book claims are covered by the Keiro catalog's notes, for
example `mori://shinzui/keiro-runtime-business-application-patterns/docs/book-implementation-translation`
(DOC-14), which shows the book uses one GraphQL-Java service.

Terms in plain language:

- **Federation**: a way to build one GraphQL schema from several smaller schemas called *subgraphs*.
  Each subgraph declares the *entities* it owns, identified by a *key* such as `@key(fields: "id")`.
  The gateway plans each client operation across subgraphs and asks an owning subgraph for an entity's
  fields through a special `_entities` query, passing *representations* such as
  `{ __typename: "Note", id: "…" }`.
- **In-process**: the subgraphs are not network servers. The gateway calls each subgraph's executable
  schema directly inside the same TypeScript process, with no HTTP and no JSON encoding between them.
- **Relay**: Meta's GraphQL client. It expects a `Node` interface with globally unique `id`s, a
  `Query.node(id)` field that returns any object by its global ID, and cursor *connections* for lists.

The upstream sources, read on disk through Mori:

- **Hive Gateway**, `mori://graphql-hive/gateway`, checkout `/Users/shinzui/Keikaku/hub/graphql/gateway-project/gateway`,
  revision `01e2ea4e` on 2026-11-25 (a corpus wrapper commit; the upstream commit is `61ba30d4`). Its transport interface is in
  `packages/transports/common/src/types.ts`: a transport is a `getSubgraphExecutor(opts)` function
  returning an `Executor`, and `opts` carries `subgraphName` and the subgraph schema. The `transports`
  and `transportEntries` options are documented in `packages/runtime/src/types.ts` (around lines
  660–690). Federation supergraphs default to the `http` kind (`packages/fusion-runtime/src/utils.ts`,
  around line 721). Its own tests use in-process federation:
  - `packages/federation/tests/subscription.test.ts` passes `getStitchedSchemaFromSupergraphSdl` an
    `onSubschemaConfig` that sets `executor = createDefaultExecutor(localSchema)`;
  - `packages/federation/tests/getStitchedSchemaFromLocalSchemas.ts` composes local schemas with
    `@theguild/federation-composition`.

  This is source evidence for in-process execution at the stitching level. Execution through
  `createGatewayRuntime` with a custom transport is **not** yet shown.
- **Pothos**, `mori://hayes/pothos`, checkout `/Users/shinzui/Keikaku/hub/graphql/pothos-project/pothos`,
  revision `ddd8d00c` (a corpus wrapper commit; the upstream commit is `ea2666f3`):
  - `packages/plugin-federation/README.md` and `src/schema-builder.ts`: `asEntity`, `externalRef`,
    `toSubGraphSchema` adds the Federation v2 `@link`, `_service` and `_entities`. `_entities` calls
    `resolveReference` once per representation, and it imports `@apollo/subgraph/dist/types.js`;
  - `packages/plugin-relay/README.md`: `nodeQueryOptions` and `nodesQueryOptions` can be set to
    `false`, and `encodeGlobalID` / `decodeGlobalID` are available;
  - `packages/plugin-dataloader/README.md`.

  No Pothos test combines federation with the relay or dataloader plugins.
- **Grats**, `mori://captbaritone/grats` (0.0.37): no federation support. Cite it only in the
  alternatives section of the adapter pattern.

The application example is Madoguchi's specification, `mori://shinzui/madoguchi/docs/initial-spec`,
sections 3 to 6, and its ADR (`mori://shinzui/madoguchi`, project-relative
`docs/adr/0001-compose-pothos-subgraphs-in-process-under-hive-gateway.md`, artifact-level URI
pending). It applies these patterns to Kikan and is a worked example, not an authority. Generalize
Kikan-specific names (`kikan-en`, Meibo) as "an authorization decision service" and "a principal
directory", with Kikan named as an example.

No local ADR besides 0001 and 0002 from the bootstrap applies.


## Plan of Work


### M1 — Entity ownership, the node hub, and request context

First correct the revision rule in `serving-patterns/architecture/authoring-contract.md`. Its example,
Hive Gateway at `01e2ea4e`, is a commit of the local corpus wrapper repository, which vendors upstream
as a Git subtree. Nobody can look that hash up upstream. Change the rule so that evidence names the
upstream commit and may add the wrapper commit. Find the upstream commit in the wrapper's subtree
history, for example:

```bash
git -C /Users/shinzui/Keikaku/hub/graphql/gateway-project log --format='%h %s' --grep="^Add '" --grep="^Merge commit '" -3
```

On 2026-11-25 that gave `61ba30d4e2d197ab3840f69dfd24e8d5cb9b5439` for Hive Gateway,
`ea2666f3b4accd13efeaee2857006f67437c3e1a` for Pothos and `d450b6ea2acb7594dc4135c359a8989bd85ba2ba`
for GraphQL Yoga. Add an entry to `serving-patterns/architecture/log.md` with `okf log add`, and run
`just check-docs`. This strengthens the contract; do not change the checker's existing rules.

Write `serving-patterns/composition/entity-ownership-and-the-node-hub.md`. It recommends the
following:

- Each entity has exactly one owning subgraph and is keyed by its global `id` alone. `@requires`,
  `@provides`, `@override`, `@interfaceObject` and compound keys need a recorded decision first,
  because a single key keeps plans shallow and entity glue generic.
- Global IDs are opaque encodings of a canonical typed reference.
- A `node` subgraph is the only one to emit `node` and `nodes`. It decodes the type from the reference,
  finds the GraphQL type in a registry built from subgraph manifests, and returns an entity reference
  that the gateway resolves in the owner. It declares an id-only stub entity per `Node` type, generated
  from the manifests.
- Shared value types (`PageInfo`, scalars, the `Node` interface, error types) have one owner, a shared
  runtime package. They are emitted identically and marked `@shareable`, and a composition check fails
  on a mismatch.

Relationship: `supplements` the Pothos federation and relay plugins. The `Failure and recovery`
section covers an unknown type in a global ID, an owner returning null, and two subgraphs claiming one
type.

Write `serving-patterns/composition/in-process-execution-and-request-context.md`. It covers:

- one request context built at the edge and passed by reference to every subgraph execution;
- what may live in it: only what could be rebuilt from `Authorization`, a decision-token header,
  `traceparent` and a request ID if a subgraph were extracted;
- loaders keyed by backend operation, not by subgraph, so one principal lookup per request is shared;
- one authorization batcher per request, flushed once per gateway execution step;
- cancellation through an `AbortSignal`;
- the split between gateway-level Envelop plugins, which see only the client operation, and
  per-subgraph concerns, which attach to the in-process executor.

Relationship: `gap` at the gateway-runtime level until in-process execution through
`createGatewayRuntime` is shown. The fallback is the stitching-level seam that Hive Gateway's tests
use. The gap closes with recorded evidence: Madoguchi's proof-of-concept, or an executed fixture
here if the user authorizes one.

Add both DocRefs, set the rows to `published`, add log entries, regenerate indexes and run
`just check-docs`. Tell the owner of `docs/plans/4-document-query-first-read-and-live-screen-subscription-patterns.md`
(by updating this plan's Progress) that M1 is accepted, because that plan's live-screen milestone
consumes these definitions.


### M2 — Subgraphs as context adapters

Write `serving-patterns/composition/subgraphs-as-context-adapters.md`. It covers:

- a subgraph adapts one bounded context's services; it is not itself a bounded context;
- business rules stay in the owning service;
- the public schema is designed for client use cases;
- generated wire types never appear in it;
- one schema builder per subgraph;
- a subgraph manifest declaring owner, backends, owned and extended entities;
- an architecture lint, under which a subgraph never imports another subgraph.

State why federation is worth its delegation cost here: boundaries enforced by composition,
cross-context references, and one process for page-wide batching. State when it is not: one team, one
context, few cross-context references. Then a modular single schema is simpler.

Relationship: `diverges` from the book's single GraphQL service (DOC-14), with the reason, the cost
(planning and merging overhead, which needs a benchmark against a direct Yoga baseline), and the
guarantee kept (one coherent schema for the client). Alternatives: a single schema, Mesh-generated
schemas from OpenAPI (rejected because they mirror REST resources), Grats (rejected for lack of
federation), and distributed subgraphs (deferred until a scaling or isolation reason exists).


## Concrete Steps

From the repository root:

```bash
mori registry show graphql-hive/gateway --full
git -C /Users/shinzui/Keikaku/hub/graphql/gateway-project log -1 --format='%h'
git -C /Users/shinzui/Keikaku/hub/graphql/pothos-project log -1 --format='%h'
okf log add serving-patterns composition/entity-ownership-and-the-node-hub -m 'Publish the node hub pattern.'
okf index serving-patterns --write --okf-version 0.2
just check-docs
```

If a corpus revision has moved since planning, re-read the cited files at the new revision and cite
that revision. Do not cite a revision you did not read.


## Validation and Acceptance

`just check-docs` passes with the three patterns. Each has all seven sections, a `baseline`, a
`relationship`, and an Evidence section naming the exact files and revisions read. A reviewer opening
`packages/federation/tests/subscription.test.ts` and `packages/transports/common/src/types.ts` at the
cited revision finds what the patterns claim. No pattern claims that in-process execution through the
gateway runtime is demonstrated. The node-hub pattern explains, without Madoguchi open, how
`node(id: "<opaque id>")` reaches the owning subgraph.


## Idempotence and Recovery

Edits are additive documents. If an upstream revision changes behavior, update the pattern and its
log, and note the change in Surprises & Discoveries. Do not modify upstream checkouts.


## Interfaces and Dependencies

Hard dependency: `docs/plans/1-bootstrap-the-okf-catalog-contract-and-source-to-baseline-coverage-map.md`
Complete. Soft dependency: `docs/plans/2-page-check-the-book-s-graphql-and-live-query-passages.md`.
This plan owns the definitions of the `node` hub, global IDs, entity ownership, shared value types and
the shared request context. `docs/plans/4-document-query-first-read-and-live-screen-subscription-patterns.md`
consumes M1's definitions for its M2, and
`docs/plans/5-document-mutation-and-operation-governance-patterns-and-verify-a-worked-screen.md`
consumes the whole plan for its worked screen. Those plans link to these patterns and never restate
the definitions. Commits carry the `MasterPlan:` and `ExecPlan:` trailers.
