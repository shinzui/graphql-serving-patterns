---
type: Pattern
title: "In-process execution and request context"
description: "Run every subgraph inside the gateway's process through a local executor, and share one request context whose caches last for one read, not for one connection."
generated:
  by: process:claude-code
  at: "2026-11-26T00:35:00Z"
resource: mori://shinzui/graphql-serving-patterns/docs/composition-in-process-execution-and-request-context
tags: [graphql, serving, composition, federation, batching, authorization]
status: current
relationship: supplements
baseline: mori://graphql-hive/gateway/packages/@graphql-hive/gateway-runtime
sources:
  - resource: mori://graphql-hive/gateway/packages/@graphql-hive/gateway-runtime
  - resource: mori://graphql-hive/gateway/packages/@graphql-mesh/transport-common
  - resource: mori://graphql-hive/gateway/packages/@graphql-tools/federation
  - resource: mori://hayes/pothos/packages/@pothos/plugin-dataloader
  - resource: mori://shinzui/event-sourcing-full-app-patterns/docs/ideal-platform-architecture
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-expansion-points-and-beyond
  - resource: mori://shinzui/graphql-serving-patterns/docs/book-the-books-graphql-stack
  - resource: mori://shinzui/graphql-serving-patterns/docs/composition-subgraphs-as-context-adapters
---

# In-process execution and request context

## Problem and applicability

A federated gateway normally reaches each subgraph over HTTP. When the subgraphs are
[adapters inside the edge](subgraphs-as-context-adapters.md), that hop is pure cost: a serialization
and a network call from a process to itself. It also splits per-request work that should be shared.
Each subgraph would batch its own owner calls and make its own authorization calls, so a page that
touches four subgraphs pays four times.

This pattern says how the gateway executes subgraphs without leaving the process, what the one shared
request context contains, and how long each part of it lives. It defines two terms that other patterns
use: the **shared request context** and a **read scope**.

It applies to any gateway that runs its subgraphs in its own process. It does not apply to a subgraph
that has been extracted. The last section says what extraction costs.

## Book principle and source layer

The book's resolvers read one view directly, and its design does not have a gateway
([DOC-5](../../book-notes/the-books-graphql-stack.md), p. 161). It does ask for the two properties
this pattern protects. Its stack makes a deadline for each request straightforward (DOC-5, p. 159). And
splitting the system is a
later expansion, not the starting point
([`book-expansion-points-and-beyond`](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-expansion-points-and-beyond)),
which is why extraction is priced at the end of this pattern and not assumed.

The application guide
[`ideal-platform-architecture`](mori://shinzui/event-sourcing-full-app-patterns/docs/ideal-platform-architecture)
describes deployed gateway services. It is an adaptation, not a book claim, and this pattern departs
from it: the subgraphs run in process.

## Upstream baseline

Hive Gateway's runtime (`createGatewayRuntime`) takes two options that together decide how a subgraph
is reached:

- `transports`: a map from a transport kind to an implementation, **or a function** that returns an
  implementation for any kind. An implementation has one member, `getSubgraphExecutor`, which receives
  the subgraph's name and schema and returns an executor;
- `transportEntries`: per-subgraph or per-kind additions to the transport entry.

Three details of the runtime's source decide the design:

- **A subgraph gets a transport entry only if the supergraph gives it a URL** on its `join__graph`
  value, or names it in a `@transport` directive. `transportEntries` is merged into existing entries
  and does not create one. A federation supergraph's entries default to the `http` kind.
- **The gateway hands its own context object to the subgraph executor** as the execution request's
  `context`. An executor made with `createDefaultExecutor(schema)` passes that object to the subgraph's
  resolvers as their context.
- **The runtime's handler is replaceable.** The default one delegates through schema stitching. The
  `unifiedGraphHandler` option, marked experimental, accepts another, and
  `@graphql-hive/router-runtime` supplies one built on a query planner.

Pothos' dataloader plugin states the lifetime problem this pattern solves: its loaders are stored on
the context object, so in a subscription "values are cached across the full lifetime of the
subscription", and `clearAllDataLoaders(context)` resets them.

Upstream tests already execute through local executors: the federation package's subscription test at
the stitching level, the fusion runtime's test helpers at the graph-manager level, and two runtime
tests through `createGatewayRuntime` itself. None of them runs a multi-subgraph federation supergraph
through `createGatewayRuntime` with a shared context. The harness does.

## Serving recommendation

### The in-process seam

Pass `transports` as a function that ignores the kind and returns a local executor for the named
subgraph:

```ts
// Illustrative. The executed version is in fixtures/serving-harness/gateway.ts.
createGatewayRuntime({
  supergraph,
  transports: () => ({
    getSubgraphExecutor({ subgraphName }) {
      const schema = subgraphSchemas.get(subgraphName);
      if (!schema) throw new Error(`Unknown subgraph: ${subgraphName}`);
      return createDefaultExecutor(schema); // from @graphql-mesh/transport-common
    },
  }),
});
```

**Give every subgraph a placeholder URL when composing**, such as `in-process://documents`. It is never
fetched. Without it the subgraph has no transport entry. Wrap the returned executor to add what is
specific to a subgraph: a span, error mapping to public codes, and a count of owner calls.

### One context, built once

Build the serving context in a gateway plugin's `onContextBuilding` hook and attach it under one key.
Every subgraph resolver then receives the same object, by reference. Subgraphs do not verify the token
again: in one process, the context is trusted because the edge built it.

The context has two parts with different lifetimes.

**Identity** lasts as long as the operation, which for a subscription is the whole connection:

- the verified caller and the resolved principal;
- the credentials to forward to owners;
- a request identifier and the trace context;
- the request's `AbortSignal`.

Put nothing in it that could not be rebuilt from request headers. That is the test for whether a
subgraph could still be extracted.

**A read scope** lasts for one read:

- the loader registry;
- the authorization batcher and the decisions it has made.

A query or a mutation has one read scope. **A subscription starts a new read scope before each event
it emits.** If a subgraph also uses the dataloader plugin's own loadable types, starting a scope calls
`clearAllDataLoaders(context)` as well. A subscription's context object lives as long as its connection, so anything cached in it
is served again on the next event. With one scope for the whole subscription, an event announcing a
change carries the object as it was when the client attached.

### Loaders are keyed by owner operation

A loader belongs to an owner operation, such as "directory: get principals by ID", not to a subgraph.
The registry lives in the shared runtime. The dataloader plugin's loadable types are scoped to one
builder, so they cannot be shared between subgraphs. Use them only for data one subgraph alone reads. A principal that three subgraphs need is fetched once per
read scope, whichever subgraph asks first. A subgraph still uses only the owner clients its manifest
declares: sharing the cache does not widen what a subgraph may call.

Every owned entity's `resolveReference` uses a loader, because `_entities` resolves one representation
at a time.

### One authorization batcher

All subgraphs queue their checks on one batcher in the read scope. It sends the checks queued in the
same turn of the event loop as one call to the authorization service, and it remembers each decision
for the rest of the scope. A page then costs one authorization call per wave of dependent resolvers,
not one per subgraph or per object.

A mutation is its own operation, so it has its own read scope and gets fresh decisions. Never carry a
decision from a read into a write.

### Cancellation

Take the `AbortSignal` from the incoming request, keep it in the identity part, and pass it to every
owner call. A subscription must also end its own waits on it. A subscription written as an async
generator that is waiting for a change signal is not paused at a `yield`, so it does not see the
client's disconnect until that wait ends. Without the abort, its listener leaks until the next signal.

### Where each concern runs

| Concern | Where |
|---|---|
| Authentication, persisted operations, error masking, depth and cost limits, the operation span | Gateway plugins. They see the client's operation |
| A span per subgraph execution, error mapping, owner-call accounting | The wrapper around the in-process executor, or the gateway's `onSubgraphExecute` hook |
| Resolver spans, typed errors, field costs | The subgraph's own Pothos plugins |

Process-wide state is limited to the composed schema, parsed and validated documents, plans, and keys.
None of it holds a caller's data.

## Alternatives and divergences

**Divergence from the application guide: no deployed subgraph services.**
[`ideal-platform-architecture`](mori://shinzui/event-sourcing-full-app-patterns/docs/ideal-platform-architecture)
places GraphQL services behind a gateway over the network. Here they are executed locally. Choose this
when one team owns the edge and sharing batching across contexts matters. The cost is one shared event
loop and heap. The guarantee kept is that a subgraph can still be extracted, because its context holds
only what headers can carry.

**The stitching-level seam.** `getStitchedSchemaFromSupergraphSdl` with an `onSubschemaConfig` callback
that sets a local executor, as the upstream federation tests do. It works without the gateway runtime,
and so without its plugins, persisted operations and transports. Keep it as the fallback.

**An HTTP loopback.** Run each subgraph as an in-memory HTTP handler and give the gateway a custom
fetch. Many upstream tests do this. It keeps a real serialization boundary, which makes it a useful
rehearsal for extraction, and it cannot pass a context by reference, so the shared loaders and batcher
are lost.

**A `transports` map with a custom kind.** Name a kind such as `local` in `transportEntries` for every
subgraph and register it in a map. It is equivalent to the function form and says more in
configuration. The function form needs less, and cannot be defeated by a missed entry.

**The query-planner handler.** Passing `unifiedGraphHandler` from `@graphql-hive/router-runtime` swaps
stitching delegation for a planner. In the harness both handlers returned the same result for the same
screen through the same local executors. The planner also yields a plan for each operation. The option
is marked experimental upstream, so the choice is recorded in the operations pattern, not made here.

## Failure and recovery

- **A subgraph has no placeholder URL.** By the runtime's source, it then has no transport entry and
  the transport is asked for an empty kind: the function form still finds the executor by name, and a
  map fails on first use. This case was read, not run. Compose with a URL for every subgraph, and check
  it in the build.
- **A subgraph name has no schema.** The executor factory throws on that subgraph's first use, and
  operations that touch it fail. The runtime does not cache the failure, so it retries on the next
  request. Build the name-to-schema map from the same manifests that drive composition.
- **A subscription serves stale data.** The symptom is an event whose position is new and whose fields
  are old. The cause is one read scope for the whole subscription. Start a scope before each event.
- **Listeners accumulate.** The symptom is growing memory, and change signals fanned out to clients
  that left. The cause is a wait that does not end on the request's abort.
- **An owner call hangs.** Give every owner call the request's signal and a deadline, so that a caller
  who disconnects aborts its own in-flight calls. The harness shows the signal aborting in the context.
  Its fake owners do not take a signal, so an aborted owner call was not run.
- **One subgraph blocks the event loop.** Every subgraph slows. This is the standing cost of one
  process, and the measurable reason to extract.

**What extraction costs.** A subgraph moved to its own process receives headers, not the context
object. It rebuilds the identity part from them. It loses the shared loader cache and the shared
batcher, so its owner calls and authorization checks are no longer merged with the other subgraphs'.
The [node hub](entity-ownership-and-the-node-hub.md) can no longer call that owner's load function
directly. Record these costs with the reason for extracting.

## Evidence

Upstream source, Hive Gateway at upstream commit `61ba30d4e2d197ab3840f69dfd24e8d5cb9b5439` (corpus
wrapper `01e2ea4e`, gateway runtime 3.0.0), read on disk through Mori:

- `packages/transports/common/src/types.ts`: the `Transport` interface and the options given to
  `getSubgraphExecutor`. `packages/transports/common/src/index.ts` re-exports `executorFromSchema` as
  `createDefaultExecutor`.
- `packages/fusion-runtime/src/utils.ts`: `Transports` may be a function;
  `getTransportEntryMapUsingFusionAndFederationDirectives` creates an entry from a `join__graph` URL or
  a `@transport` directive and merges additions only into existing entries; `getOnSubgraphExecute`
  builds the executor lazily and does not cache a failed load.
- `packages/runtime/src/types.ts`: the `transports`, `transportEntries` and `unifiedGraphHandler`
  options. `packages/runtime/src/createGatewayRuntime.ts` passes them to the graph manager.
- Local executors in upstream tests: `packages/federation/tests/subscription.test.ts`,
  `packages/fusion-runtime/tests/utils.ts`, `packages/runtime/tests/subgraph.test.ts` and
  `packages/plugins/prometheus/tests/prometheus.spec.ts`. These are source evidence: they were read,
  not run here.
- `packages/router-runtime/src/handler.ts` and `src/executor.ts`: the planner-based handler, which
  passes the execution request's context to each subgraph request.

Pothos at upstream commit `ea2666f3b4accd13efeaee2857006f67437c3e1a` (corpus wrapper `ddd8d00c`):
`packages/plugin-dataloader/README.md`, section "Subscriptions", for the loader lifetime and
`clearAllDataLoaders`.

Executed, in the [serving harness transcript](../../docs/validation/serving-harness.md), on Hive
Gateway runtime **2.14.1**, one major version behind the source above:

- "in-process: a federated supergraph runs through createGatewayRuntime with local executors";
- "request context: one object is built per operation and reaches every subgraph by reference";
- "batching: loaders keyed by owner operation and one authorization batcher are shared across
  subgraphs";
- "per-subgraph hook: onSubgraphExecute sees each local execution by subgraph name";
- "subscription defect: one read scope for the whole subscription serves a stale object";
- "nodeUpdated: a snapshot on attach…", which ends with no listeners after the client disconnects;
- "cancellation: a client that disconnects aborts the request signal held in the context";
- "plan artifact: the query-planner handler yields a plan per operation and still executes locally".

The context, loader registry and batcher in
[`fixtures/serving-harness/runtime.ts`](../../fixtures/serving-harness/runtime.ts) are
**illustrative** code that those checks exercise.

Not shown, and still open:

- execution on gateway runtime 3.0.0. The package manager's release-age rule blocked it until
  2026-11-30 ([FRIC-2](../../docs/friction-log/2-release-age-rule-blocks-running-the-harness-at-the-cited-hive-gateway-release.md));
- the overhead of planning and merging against a single schema;
- Node.js as the runtime. The harness ran on Bun;
- an owner call aborted by the request's signal, and a deadline on one;
- a listener left behind when a wait ignores the abort. The harness shows only the corrected form;
- token expiry during a long subscription.
