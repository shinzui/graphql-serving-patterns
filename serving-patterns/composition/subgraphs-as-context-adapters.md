---
type: Pattern
title: "Subgraphs as context adapters"
description: "Compose one product schema from logical subgraphs that each adapt one owner's services, and keep the owner's rules, model and wire types out of the graph."
generated:
  by: process:claude-code
  at: "2026-11-26T00:10:00Z"
resource: mori://shinzui/graphql-serving-patterns/docs/composition-subgraphs-as-context-adapters
tags: [graphql, serving, composition, federation]
status: current
relationship: diverges
baseline: mori://shinzui/graphql-serving-patterns/docs/book-federation-and-graphql-between-systems
sources:
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-federation-and-graphql-between-systems
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-graphql-as-the-interface-constraint
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-constraints-and-principles
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-implementation-translation
  - resource: mori://hayes/pothos/packages/@pothos/core
  - resource: mori://hayes/pothos/packages/@pothos/plugin-federation
  - resource: https://specs.apollo.dev/federation/v2.6
  - resource: mori://shinzui/madoguchi/docs/initial-spec
---

# Subgraphs as context adapters

## Problem and applicability

A product has one GraphQL API for its people and interfaces. Behind it are several services, each
owned separately, each with its own data and rules, and none of them speaks GraphQL. Someone has to
decide where the schema's code lives, who owns each type, and how a type in one context refers to a
type in another.

This pattern applies when:

- there are several bounded contexts, and types refer to each other across them often;
- the owner services expose their own interfaces (HTTP and OpenAPI, for example) and will not add
  GraphQL;
- one team, or a few, builds the whole edge.

It does not pay for itself with one context, or with a few cross-context references. A single schema
split into modules is simpler then. See the alternatives.

## Book principle and source layer

The book makes GraphQL the interface constraint. The schema is a designed contract, not a projection of
an internal model, and all its top-level names share one namespace
([DOC-2](../../book-notes/graphql-as-the-interface-constraint.md)). This pattern follows both.

The book's core design is one application with one GraphQL service. Its only words on several systems
are in chapter 15 ([DOC-6](../../book-notes/federation-and-graphql-between-systems.md)): each domain
service already exposes GraphQL, and Apollo Federation joins those endpoints behind a router. **This
pattern departs from that passage.** Here a subgraph is a part of the edge, and the owner never sees
GraphQL. The departure is set out under "Alternatives and divergences".

The book also says that modules are a matter of structure, and that deploying them is a separate
decision
([`book-constraints-and-principles`](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-constraints-and-principles)).
That principle is what lets a subgraph be a logical boundary without being a server.

## Upstream baseline

- **Apollo Federation 2** defines a subgraph, an entity and its `@key`, and composition into a
  supergraph ([specification](https://specs.apollo.dev/federation/v2.6), read 2026-11-25).
- **Pothos** builds one schema per `SchemaBuilder`. Its federation plugin turns a builder into a
  subgraph schema with `toSubGraphSchema`, which adds the Federation 2 `@link`, `_service` and
  `_entities`. `asEntity` declares an owned entity, and `externalRef` declares a reference to an
  entity owned elsewhere.
- **`@theguild/federation-composition`** composes subgraph schemas with `composeServices`, and reports
  errors without producing a supergraph when they conflict.

Pothos' own federation tests run against Apollo Gateway over HTTP. They do not cover this
composition library, or the relay and dataloader plugins in the same builder. The harness does.

## Serving recommendation

**A subgraph adapts one owner. It is not a bounded context itself.** It translates the owner's
interface into the part of the product schema that owner is responsible for. The domain model, its
language and its rules stay in the owner service. A subgraph enforces no business rule. It reports what
the owner decided.

Each subgraph is a package with five things:

1. **A builder of its own**, made by a shared factory. The factory fixes the plugin list, the context
   type, the global ID codec and the shared value types, so every subgraph emits them identically. A
   builder is never shared between subgraphs.
2. **A manifest.** It names the subgraph, the owner it adapts, the `Node` types it owns with the
   function that loads each one, and the entities it extends. The
   [node hub](entity-ownership-and-the-node-hub.md), the ownership documentation and the architecture
   checks are generated from the manifests.
3. **Mappers** from the owner's wire types to the subgraph's view types. A wire type stops at the
   mapper. A Pothos backing model is always a view type.
4. **Resolvers** that reach the owner only through request-scoped loaders
   ([in-process execution and request context](in-process-execution-and-request-context.md)).
5. **Its printed schema**, committed, so that a schema change shows up in review.

Four rules keep the boundaries real. Check them in the build, not in review:

- a subgraph never imports another subgraph;
- a subgraph calls only the owner clients its manifest declares;
- a generated wire type never appears as a field type or a backing model;
- a relationship across contexts is an entity reference. A resolver never calls another owner's
  service to fill in another context's fields.

**The schema is designed for the screens.** Types are written by hand for what clients need. They are
not derived from the owner's resources. Generate the wire types, and design the view schema.

**Compose at build time.** Compose the subgraph schemas into a supergraph and a public schema, commit
both, and fail the build on a composition error. Composition is what turns the ownership rules into
something a machine checks: a second subgraph that defines an owned field is rejected.

**A page model lives with its use case.** A model that spans contexts lives in the subgraph whose use
case it is, and returns entity references for everything it does not own. It does not fetch another
context's data.

**The edge joins at request time only.** The book gives two ways to join data across systems: copy it
when materializing, or resolve it when asked (DOC-6). An edge that owns no data can only do the
second. When a read must not depend on a second owner being up, that is a reason for an *owner* to
keep its own copy in its read model. It is not a reason for the edge to cache.

## Alternatives and divergences

**Divergence from the book: subgraphs at the edge, in one process.**

- *Departed passage:* chapter 15, pp. 173–175 (DOC-6). Each domain service exposes its own GraphQL
  endpoint as a subgraph, and a separately deployed router composes them.
- *Changed decision:* the subgraphs are adapters inside the edge, one per owner, and they run in the
  edge's process. Owners keep their existing interfaces.
- *When to choose it:* the owners are GraphQL-agnostic, written in another language, or owned by people
  who should not carry a serving concern. Also when one process is wanted so that batching and
  authorization can be shared across contexts.
- *Cost:* the edge team writes and maintains every subgraph. The gateway still plans each operation and
  merges results per subgraph, in memory. That overhead against a single schema is **not measured
  here**, and it needs a benchmark on the platform's own operations before the choice is final. All
  subgraphs share one event loop and one heap, so one expensive subgraph slows the rest.
- *Guarantee kept:* one graph with one entry point, one owner per type, references across contexts
  resolved by the composition layer, and a caller that cannot see the seams.

**A single schema in modules.** One builder, one schema, the same packages as modules. It has no
planning or merging step. It loses two things: composition no longer enforces ownership, and a
cross-context relationship becomes a function call between modules. Choose it for one context or few
cross references. It is also the fallback if in-process federation fails on a platform: the packages,
manifests and rules stay, and only declarative composition goes.

**A schema generated from the owners' OpenAPI documents.** Rejected. A generated schema mirrors the
owners' resources, which is the projection the book warns against (DOC-2, p. 72), and it leaves no
place to design a view.

**Distributed subgraphs, as in the book.** Deferred. Extract a subgraph only for a stated reason:
scaling, isolation, ownership, security, release cadence or a different runtime. Record the reason,
and the cost named in
[in-process execution and request context](in-process-execution-and-request-context.md): an extracted
subgraph loses the shared loaders and the shared authorization batcher.

**Grats instead of Pothos.** Not usable for this pattern. Grats 0.0.37 has no federation support: no
file in its source mentions federation or `_entities`. It suits the single-schema alternative.

## Failure and recovery

- **Two subgraphs define the same field.** Composition fails and produces no supergraph. The build
  stops. Decide the owner, and make the other subgraph extend the entity or refer to it.
- **A subgraph imports another, or uses an undeclared client.** The architecture check fails the
  build. There is no runtime symptom, which is why it has to be a check.
- **A dependency drifts under a pinned plugin.** `@pothos/plugin-federation` 4.5.4 imports internal
  names that `@apollo/subgraph` removed in 2.15.0, although the plugin's peer range allows it. The
  process fails at start with a missing export. Pin `@apollo/subgraph` exactly, at 2.14.x for this
  plugin version, and keep a start-up check
  ([FRIC-1](../../docs/friction-log/1-pothos-federation-plugin-fails-to-load-with-apollo-subgraph-2-15-or-later.md)).
- **One subgraph is slow or broken at run time.** The others keep working for operations that do not
  touch it. An operation that does touch it returns the error at that field's path. Because the process
  is shared, a subgraph that blocks the event loop degrades all of them: keep owner calls asynchronous
  and bounded by the request's deadline.
- **An owner changes its wire contract.** The mapper is the only place that changes. Rebuild the
  generated client from the owner's published contract at a pinned revision, and fail the build when
  the two differ.

## Evidence

Upstream sources, read on disk through Mori:

- Pothos, upstream commit `ea2666f3b4accd13efeaee2857006f67437c3e1a` (corpus wrapper `ddd8d00c`):
  `packages/plugin-federation/src/schema-builder.ts` (`toSubGraphSchema`, `asEntity`, `externalRef`),
  `packages/plugin-federation/src/external-ref.ts`, `packages/plugin-federation/README.md`, and
  `packages/plugin-federation/package.json` (peer `@apollo/subgraph` `^2.0.0`, development dependency
  2.13.3).
- Grats, upstream commit `45b0805eec36f55803dabaa1b97d8b7774ff6336`, version 0.0.37: a search of the
  source for "federation" and "_entities" finds nothing.

Executed, in the [serving harness transcript](../../docs/validation/serving-harness.md):

- "composition: four Pothos subgraphs compose, with the federation, relay and dataloader plugins in one
  builder", using `@theguild/federation-composition` 0.27.1;
- "composition: a second subgraph that defines an owned field is rejected at build time";
- "pin guard: the installed @apollo/subgraph still exports what @pothos/plugin-federation imports".

The manifest and the builder factory in
[`fixtures/serving-harness/runtime.ts`](../../fixtures/serving-harness/runtime.ts) and the subgraphs in
[`subgraphs.ts`](../../fixtures/serving-harness/subgraphs.ts) are **illustrative**: they show the
shape and are exercised by the checks above. The architecture checks (imports, declared clients, wire
types) are described and not implemented here.

Not shown: the planning and merging overhead against a single schema, and one subgraph failing at run
time while the others answer, beyond the single-owner outages in the node hub checks. `mori://shinzui/madoguchi/docs/initial-spec`
applies this pattern to one platform. It is an example, not evidence.
