---
type: Pattern
title: "Entity ownership and the node hub"
description: "Give every entity one owning subgraph keyed by its global ID, and route node lookups through one hub that asks the owner before it answers."
generated:
  by: process:claude-code
  at: "2026-11-26T00:20:00Z"
resource: mori://shinzui/graphql-serving-patterns/docs/composition-entity-ownership-and-the-node-hub
tags: [graphql, serving, composition, federation, relay]
status: current
relationship: supplements
baseline: mori://hayes/pothos/packages/@pothos/plugin-federation
sources:
  - resource: mori://hayes/pothos/packages/@pothos/plugin-federation
  - resource: mori://hayes/pothos/packages/@pothos/plugin-relay
  - resource: mori://graphql-hive/gateway/packages/@graphql-tools/federation
  - resource: https://specs.apollo.dev/federation/v2.6
  - resource: https://relay.dev/docs/guides/graphql-server-specification/
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-federation-and-graphql-between-systems
  - resource: mori://shinzui/graphql-serving-patterns/docs/composition-subgraphs-as-context-adapters
---

# Entity ownership and the node hub

## Problem and applicability

Relay expects every object it can refetch to implement a `Node` interface with a globally unique `id`,
and expects `Query.node(id)` to return that object. Federation expects every entity to have a key and
an owning subgraph. With several subgraphs, three questions need one answer each:

- which subgraph owns a type, and what is its key;
- what a global ID contains, and who may read it;
- which subgraph answers `node(id)` when the ID could belong to any of them.

This pattern applies to any schema built as
[subgraphs that adapt owners](subgraphs-as-context-adapters.md) and consumed by a Relay client. It
defines four terms that other patterns use: **entity ownership**, **global ID**, **node hub** and
**shared value type**.

## Book principle and source layer

The book does not discuss global object identification, Relay, or entity keys. Its federation passage
shows one service exposing a field whose type another service owns, joined by an identifier
([DOC-6](../../book-notes/federation-and-graphql-between-systems.md), pp. 174–175). That is the idea
of an entity reference, and this pattern follows it. Everything else here comes from the upstream and
specification layers.

## Upstream baseline

- **Relay's server specification** requires the `Node` interface with a non-null `id`, and a `node`
  root field that returns the object for an ID
  ([specification](https://relay.dev/docs/guides/graphql-server-specification/), read 2026-11-25).
- **Apollo Federation 2**: `@key(fields: "id")` marks an entity. `resolvable: false` on a key says
  that this subgraph refers to the entity and cannot resolve it
  ([specification](https://specs.apollo.dev/federation/v2.6), read 2026-11-25).
- **Pothos federation plugin**: `asEntity` attaches a key and a `resolveReference` to an object type.
  `externalRef` declares another subgraph's entity, and its `implement` accepts interfaces. The
  `_entities` field calls `resolveReference` once for each representation, so batching has to come
  from a loader inside it.
- **Pothos relay plugin**: by default each builder adds its own `node` and `nodes` query fields.
  `nodeQueryOptions: false` and `nodesQueryOptions: false` omit them. `encodeGlobalID` and
  `decodeGlobalID` replace the default codec.

No upstream test combines the federation plugin with the relay plugin, and nothing upstream says which
subgraph should answer `node` in a federated graph. That is the decision this pattern adds.

## Serving recommendation

### Entity ownership

- **Every entity has exactly one owning subgraph**, the one that adapts the service holding its data.
- **The key is the global `id`, alone**: `@key(fields: "id")`. `@requires`, `@provides`, `@override`,
  `@interfaceObject` and compound keys each need a recorded decision first. One key keeps plans shallow
  and lets the entity glue be generated.
- **A reference to another owner's entity is an `id` and nothing else.** The referring subgraph
  declares the type with `externalRef` and returns `{ id }`. The gateway asks the owner for every
  other field.
- **The owner's `resolveReference` goes through a request-scoped loader**, and returns `null` when the
  object is missing *or* when this caller may not see it. The two cases look the same to the caller.
  Whether to tell them apart is the owner's decision, not the edge's.

### Global IDs

A global ID is an opaque encoding of a typed reference: a type key and the owner's own identifier.
One codec lives in the shared runtime and is given to every builder, so no subgraph encodes IDs its
own way. Clients never parse an ID.

Use a type key that will outlive a rename of the GraphQL type. An ID is stored by clients and appears
in URLs, so the key inside it is a public contract.

### The node hub

**One subgraph, the `node` hub, defines `node` and `nodes`. No other subgraph does.** Turn the relay
plugin's own fields off in every builder, the hub's included, and define the two fields in the hub by
hand.

The hub adapts no owner and holds no domain knowledge. It is generated from the subgraph manifests:

1. For every `Node` type, the hub declares an id-only stub that implements `Node`, with
   `@key(fields: "id", resolvable: false)`.
2. To answer `node(id)`, the hub decodes the type key from the ID and looks the type up in a registry
   built from the manifests.
3. **It then asks the owner whether this caller may have the object**, by calling the load function
   the owner's manifest registered for that type. That function runs the owner's own authorization and
   fetch, through the request's shared loaders.
4. If the owner returns nothing, the hub returns `null`. Otherwise it returns `{ __typename, id }`, and
   the gateway resolves the selected fields from the owning subgraph.

Step 3 costs no extra owner call. The hub's check and the owner's entity resolution use the same
loader in the same request, so the object is fetched once.

`nodes` resolves each ID on its own, as a list of independent results. One owner being down then fails
only the nodes it owns.

Step 3 is not optional. A hub that returns the stub without asking invents objects: for an ID that is
missing or hidden it returns `{ __typename, id }` as if the object existed. The gateway cannot correct
this, because the hub is entitled to answer for `__typename` and `id`.

The hub also owns the generic live field `nodeUpdated`, for the same reason. See the live-screen
patterns.

### Shared value types

Some types belong to no owner: the `Node` interface, `PageInfo`, the custom scalars, and the interface
that mutation rejections implement. They have one definition, in the shared runtime, and every builder
gets it from the factory. Object types among them are marked `@shareable`. Interfaces compose without
it. A composition check fails the build if two subgraphs ever emit different definitions.

## Alternatives and divergences

**Each subgraph keeps the relay plugin's `node` field.** Rejected. Every subgraph would define
`Query.node`, and the planner could send an ID to a subgraph that does not own its type.

**A hub that only routes.** Rejected, on executed evidence: it returns an object for a missing or
hidden ID. Selecting a non-null owner field turns that into `null` with a "Cannot return null for
non-nullable field" error, which is the wrong answer for an object that simply does not exist, and
selecting only `id` returns the invented object with no error at all.

**`@interfaceObject` for `Node`.** The hub could declare `Node` once as an interface object and avoid
a stub per type. It needs `Node` to be an entity interface with its own key in an owner, which falls
outside the id-only profile. The stubs are generated, so they cost nothing to maintain. Revisit only
with a recorded decision.

**The typed reference itself as the ID.** Relay needs only that clients treat an ID as opaque. An
encoded ID discourages parsing, and a plain one is easier to debug. Either works. Pick one per
platform, in the codec, and never mix.

## Failure and recovery

| What happens | What the client sees | Recovery |
|---|---|---|
| The ID's type key is unknown | `null` for that node, no error | None needed. An unknown type is a missing object |
| The ID cannot be decoded | An error with code `BAD_USER_INPUT` at that field | Fix the caller. IDs are never built by clients |
| The object is missing, or hidden from this caller | `null`, no error, the same in both cases | None. The owner decides whether they differ |
| A reference field points at a missing or hidden object | The reference with its `id`. Selecting a non-null owner field makes the reference `null` with an error | Make reference fields nullable. A referring subgraph cannot vouch for another owner's object |
| The owner is unavailable | An error at that node's path, and `null` there. Other nodes in `nodes` still resolve | Retry. The hub adds no state to recover |
| Two subgraphs claim one type | The build fails at composition | Decide the owner |
| A new `Node` type has no stub or registry entry | `node` returns `null` for its IDs | Generate the hub from the manifests in the build, and check that every `Node` implementer in the supergraph has a registry entry |

**If the hub is ever extracted** into its own process, step 3 can no longer call the owner's function
or share its loader. The hub would have to ask the owner over the wire. Record that cost before
extracting.

## Evidence

Upstream sources, read on disk through Mori:

- Pothos, upstream commit `ea2666f3b4accd13efeaee2857006f67437c3e1a` (corpus wrapper `ddd8d00c`):
  `packages/plugin-federation/src/schema-builder.ts` (`asEntity`, `externalRef`, and `_entities` built
  from `@apollo/subgraph`'s field); `packages/plugin-federation/src/external-ref.ts` (`implement`
  takes interfaces, and adds `@extends` and the key); `packages/plugin-relay/README.md`
  (`nodeQueryOptions`, `nodesQueryOptions`, custom global ID encoding).
- Hive Gateway, upstream commit `61ba30d4e2d197ab3840f69dfd24e8d5cb9b5439` (corpus wrapper `01e2ea4e`):
  `packages/federation/tests/subscription.test.ts` resolves an entity's fields from a second subgraph
  with in-process executors.

Executed, in the [serving harness transcript](../../docs/validation/serving-harness.md), with
`@pothos/plugin-federation` 4.5.4 and `@pothos/plugin-relay` 4.9.0 (the cited versions) under Hive
Gateway runtime 2.14.1 (one major version behind the cited source):

- "composition: four Pothos subgraphs compose…": `Node` is declared in four subgraphs and composes as
  one interface, and the hub's `resolvable: false` stubs compose;
- "node hub: node(id) is routed by type and resolved by the owner, with one owner fetch";
- "node hub: unknown, missing and hidden objects are null, without errors";
- "node hub defect: a hub that returns a stub without asking the owner invents objects";
- "node hub: a malformed ID is an input error, and an unavailable owner fails only its own nodes";
- "references: a reference to a missing object keeps its id, and is null with an error once an owner
  field is selected".

The hub in [`fixtures/serving-harness/subgraphs.ts`](../../fixtures/serving-harness/subgraphs.ts)
(`nodeHubSubgraph`) is **illustrative** code that those checks exercise.

Not shown: a reference to a hidden object as distinct from a missing one, a build check that compares
shared type definitions, what a Relay client's store does with these results, a type key that differs from the
GraphQL type name, and the hub on Hive Gateway runtime 3.0.0.
