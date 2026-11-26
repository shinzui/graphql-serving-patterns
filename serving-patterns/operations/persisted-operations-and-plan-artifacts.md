---
type: Pattern
title: "Persisted operations and plan artifacts"
description: "Run only the operations the clients were built with, and keep a reviewable record of how each one is executed across subgraphs and owners."
generated:
  by: process:claude-code
  at: "2026-11-26T02:50:00Z"
resource: mori://shinzui/graphql-serving-patterns/docs/operations-persisted-operations-and-plan-artifacts
tags: [graphql, serving, operations, persisted-operations, observability]
status: current
relationship: supplements
baseline: mori://graphql-hive/gateway/packages/@graphql-hive/gateway-runtime
sources:
  - resource: mori://graphql-hive/gateway/packages/@graphql-hive/gateway-runtime
  - resource: mori://graphql-hive/gateway/packages/@graphql-hive/router-runtime
  - resource: mori://graphql-hive/gateway/packages/@graphql-hive/plugin-opentelemetry
  - resource: mori://graphql-hive/graphql-yoga/packages/@graphql-yoga/plugin-persisted-operations
  - resource: mori://hayes/pothos/packages/@pothos/plugin-complexity
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-testing-monitoring-observability
  - resource: https://relay.dev/docs/guides/persisted-queries/
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-graphql-as-the-interface-constraint
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-the-books-graphql-stack
  - resource: mori://shinzui/graphql-serving-patterns/docs/composition-in-process-execution-and-request-context
---

# Persisted operations and plan artifacts

## Problem and applicability

A GraphQL endpoint accepts any document a caller can write. For a product API with its own clients,
that openness buys nothing and costs a lot: every field is public surface, any caller can compose an
expensive query, and nobody can say which operations exist. Behind a federated edge there is a second
unknown, which is what each operation costs once it is split across subgraphs and owners.

This pattern applies to an edge whose clients are built and shipped by the same organization. It
covers which documents may run, and what is recorded about how each one runs.

## Book principle and source layer

The book values GraphQL because a caller must name every field, so the use of each field can be
tracked and a field can be deprecated safely
([DOC-2](../../book-notes/graphql-as-the-interface-constraint.md), pp. 61, 73). A fixed set of
operations is that idea carried through: the tracked usage is known before deployment.

The book tests the system through its GraphQL contract, calling the implementation directly and
testing the HTTP edge apart from it
([DOC-5](../../book-notes/the-books-graphql-stack.md), p. 120;
[`book-testing-monitoring-observability`](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-testing-monitoring-observability)).
The fixture run this pattern asks for is that kind of test.

The book says nothing about persisted operations, query plans or federation overhead. Nothing here
departs from a book statement.

## Upstream baseline

- **Hive Gateway's runtime** takes a `persistedDocuments` option. With a custom store, it takes the
  options of GraphQL Yoga's persisted-operations plugin, and `allowArbitraryDocuments`, which defaults
  to `false`.
- **Yoga's persisted-operations plugin** looks an operation up with `getPersistedOperation`. By default
  it reads the identifier from `extensions.persistedQuery.sha256Hash`, and
  `extractPersistedOperationId` replaces that.
- **Relay's compiler** persists operations when `persistConfig` is set. It replaces each operation's
  text with an identifier in the generated artifact, and can write a local map from identifier to text,
  with a hash algorithm of MD5, SHA256 or SHA1. Its guide sends the identifier as `doc_id`, as an
  example in the application's own fetch function. The guide covers queries and mutations and does not
  mention subscriptions
  ([guide](https://relay.dev/docs/guides/persisted-queries/), version v21.0.1, read 2026-11-26).
- **Hive Gateway has two handlers.** The default delegates through schema stitching, and has no plan
  object. `@graphql-hive/router-runtime` supplies a handler built on a query planner, selected with the
  runtime's `unifiedGraphHandler` option, which upstream marks experimental, or with the gateway CLI's
  `--hive-router-runtime` flag. Its `useQueryPlan` plugin hands each operation's plan to a callback and
  can expose it in the response's extensions.
- **Hive Gateway's OpenTelemetry plugin** creates a span for the operation, for parsing, validation and
  execution, and one for each subgraph execution.
- **Pothos' complexity plugin** limits complexity, depth and breadth for the schema of one builder.

## Serving recommendation

### Only persisted operations run in production

- The client build produces the set of operations, each with an identifier. For a Relay client, that
  is the compiler's persisted map.
- The edge loads that set at start and runs an operation only by its identifier.
  `allowArbitraryDocuments` stays `false` in production. Arbitrary documents are for development.
- **Subscriptions are persisted like queries.** Check that the client build includes them. Relay's
  guide does not say that it does.
- Match the identifier's position to the client. The client's fetch function is the application's own
  code, so either it sends the shape the gateway reads by default, or the edge sets
  `extractPersistedOperationId` to read the client's.
- Validate every persisted operation against the composed schema in the build, so that a schema change
  which breaks a shipped operation fails before deployment.
- Keep the operations of shipped client versions until those versions are gone. The set is the record
  of which fields are still in use, and it is what makes a field safe to remove.

### Limits are a backstop

With a fixed set, cost is reviewed before an operation ships. Keep limits anyway, for development and
as a guard against a mistake in the set. Two cautions apply:

- a limit declared with Pothos' complexity plugin applies to one subgraph's schema, so it sees the part
  of an operation that reaches that subgraph, not the client's whole operation;
- a limit on the client's operation belongs in a gateway plugin.

### One artifact per operation

For every persisted operation, keep a file in the repository that records how the edge executes it.
Review a change to that file as you would a change to the schema. It is how a reviewer sees that a
field moved to another subgraph, or that a screen now takes one more round trip.

Which artifact is available depends on the handler:

| Handler | Artifact | How it is obtained |
|---|---|---|
| Stitching (default) | A **delegation trace**: the subgraphs executed, in order, with the operation sent to each | Run the operation against fixture owners and record each execution in the in-process executor's wrapper or the `onSubgraphExecute` hook |
| Query planner | A **query plan**: the fetches by subgraph and how they depend on each other | The `useQueryPlan` plugin's callback, during the same fixture run |

No plan object exists under the default handler. Do not describe a delegation trace as a query plan.

`useQueryPlan` reports a plan when an operation is executed, which covers queries and mutations. It did
not report one for a subscription. A subscription's artifact is therefore a delegation trace under
either handler.

Add to either artifact the **owner calls** from the same run: which owner operations ran, how many
times, and with how many keys. Subgraph executions show the composition cost. Owner calls show what
the page costs the services, and they are what
[batching](../reads/batching-and-authorization-fan-in.md) is meant to bound.

**Choosing the handler.** Start with the default. The planner handler gives a better artifact and a
plan cache, and upstream marks the option that selects it as experimental. Adopt it per platform after
running the platform's own operations under both and comparing results and cost. Record the choice.

### Warm what can be warmed

Parse and validate every persisted operation at start. Under the planner handler, plans depend only on
the supergraph and the operation, so they can be prepared at start as well. Nothing warmed holds a
caller's data.

### Mask errors at the edge

Turn the gateway's error masking on in production. An unexpected error, such as an owner's connection
failure, then reaches the client as a generic message. A deliberate GraphQL error with a public code
passes through. Map each owner failure to a public code where the subgraph is executed, before
masking, so that clients get a code and never an owner's message.

### Detect breaking changes on the public schema

Compare the composed public schema with the previous one in the build. A removal or a type change
needs a dated deprecation first, and the persisted set shows whether any shipped operation still uses
the field.

### Measure against a single schema

Federation inside one process still plans and merges. Measure that cost on the platform's own
operations against the same resolvers served as one unfederated schema, with the same fixture owners.
For each persisted operation, record:

- latency at the median and the tail;
- the number of subgraph executions and of owner calls;
- the longest chain of owner calls that had to run one after another.

Run it before changing the runtime, the handler or the transport. A published benchmark is not a
substitute.

## Alternatives and divergences

**An open endpoint with limits only.** Right for a public API with unknown clients. For a product
edge it leaves the operation set unknown, so no field can be removed with confidence and cost is found
in production.

**Automatic persisted queries.** A client sends a hash, and the full text on a miss. It saves bytes
and is not an allowlist, because any client can register any document. Not a replacement.

**A second allowlist for tools and agents.** Tools that need operations the user interface does not
have get their own reviewed set, with its own identifiers and artifacts. Do not open the endpoint for
them.

**A registry service** for the operation set and schema checks. It adds usage reporting and a shared
view across teams. With one repository and one client, the committed files already give both. Revisit
when a second client appears.

**The planner handler from the start.** Reasonable if the platform has measured it. It is the better
artifact. The reason to wait is the experimental mark upstream, not a defect seen here.

## Failure and recovery

- **A client sends an unknown identifier.** The edge refuses with a "not found" error and runs
  nothing. It usually means a client was deployed before its operations were. Deploy the operation set
  first, and keep old sets.
- **A client sends a document's text.** The edge refuses it. In this harness the refusal came back
  with HTTP status 200 and an error, so a client must read the body and not the status.
- **A schema change breaks a shipped operation.** The build's validation of the persisted set fails.
  Deprecate the field instead of removing it.
- **An artifact changes unexpectedly.** A reviewer sees a new subgraph execution or more owner calls
  for an operation nobody meant to change. That is the artifact doing its job: find the resolver that
  moved or the loader that was bypassed.
- **An owner's error text reaches a client.** Masking is off, or an owner error was rethrown as a
  deliberate GraphQL error with its message. Map to a code, not to the owner's words.

## Evidence

Upstream source, Hive Gateway at upstream commit `61ba30d4e2d197ab3840f69dfd24e8d5cb9b5439` (corpus
wrapper `01e2ea4e`):

- `packages/runtime/src/types.ts`: `persistedDocuments` with `allowArbitraryDocuments` ("@default
  false"), and `unifiedGraphHandler` ("@experimental");
- `packages/router-runtime/src/useQueryPlan.ts` and `src/handler.ts` (planner version 0.0.56, and the
  comment that plans depend only on the supergraph and the operation);
- `packages/gateway/src/commands/supergraph.ts`: the `--hive-router-runtime` flag;
- `packages/plugins/opentelemetry/src/spans.ts`: the span names, including `subgraph.execute`.

GraphQL Yoga at upstream commit `d450b6ea2acb7594dc4135c359a8989bd85ba2ba` (corpus wrapper `b15e9cbd`):
`packages/plugins/persisted-operations/src/index.ts`.

Pothos at upstream commit `ea2666f3b4accd13efeaee2857006f67437c3e1a` (corpus wrapper `ddd8d00c`):
`packages/plugin-complexity/README.md`.

Executed, in the [serving harness transcript](../../docs/validation/serving-harness.md), on Hive
Gateway runtime 2.14.1 and router runtime 1.6.13, which are older than the sources above:

- "persisted operations: a known document runs by id, an arbitrary document is refused";
- "persisted operations: a subscription runs by id, and a client-chosen id field can be read";
- "plan artifact: the query-planner handler yields a plan per operation and still executes locally",
  which also shows the same result under both handlers;
- "planner handler: a subscription runs and each event is completed across subgraphs, but
  useQueryPlan reports no plan for it";
- "per-subgraph hook: onSubgraphExecute sees each local execution by subgraph name";
- "error masking: with masking on, an owner failure reaches the client without the owner message".

The transcript's "subgraph executions" and "owner calls" lines are small delegation traces. They are
**illustrative** of the artifact, not a file format.

Not shown, and still open:

- any measurement of overhead against a single schema. This is the largest open question in the
  catalog, and each platform has to answer it with its own operations;
- a Relay build's persisted map, and whether it includes subscriptions;
- OpenTelemetry spans from an in-process run;
- a complexity limit, a breaking-change check, and start-up warming;
- the planner handler at router runtime 2.0.0.
