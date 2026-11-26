# Govern operations by a persisted set and a recorded trace

Status: Accepted
Date: 2026-11-26

## Context

The edge serves clients built by the same organization. It composes each operation across several
subgraphs and owners, so the cost of an operation is not visible in the operation's text.

Hive Gateway executes a federation supergraph in one of two ways. Its default handler delegates
through schema stitching and has no plan object. A query-planner handler from
`@graphql-hive/router-runtime` produces a plan for each operation, and upstream marks the option that
selects it as experimental.

## Decision

- **Only persisted operations run in production**, subscriptions included. The client build produces
  the set, and the edge refuses anything else.
- **Every persisted operation has a committed artifact** that records how it executes: under the
  default handler a delegation trace from a fixture run, and under the planner handler a query plan.
  Either one also records the owner calls of that run. A change to an artifact is reviewed like a
  change to the schema.
- **A delegation trace is never called a query plan.**
- **Start with the default handler.** A platform adopts the planner handler after running its own
  operations under both and recording the comparison.
- **The overhead of in-process federation is measured per platform**, against the same resolvers served
  as one schema. This catalog makes no claim about that overhead.

## Consequences

The operation set becomes the record of which fields are in use, which is what makes a field safe to
deprecate and remove. Old client versions keep their operations until they are gone.

A build needs fixture owners to produce the artifacts. That is the same fixture a system test uses.

The largest open question in the catalog is cost. Until a platform measures it, in-process federation
is a design with behavior shown and overhead unknown, and the single-schema alternative stays the
fallback.

Pattern:
[persisted operations and plan artifacts](../../serving-patterns/operations/persisted-operations-and-plan-artifacts.md).
