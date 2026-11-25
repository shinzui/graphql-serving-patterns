---
type: Explanation
title: "Federation and GraphQL between systems"
description: "What the book says about joining several systems into one graph: mapped event streams between systems, and Apollo Federation over services that each expose GraphQL."
docId: DOC-6
generated:
  by: process:claude-code
  at: "2026-11-25T23:41:53Z"
resource: mori://shinzui/graphql-serving-patterns/docs/book-federation-and-graphql-between-systems
tags: [book-notes, graphql]
status: stable
sources:
  - resource: https://doi.org/10.1007/978-1-4842-8992-1_15
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-expansion-points-and-beyond
---

# Federation and GraphQL between systems

Chapter 15 of Peter Royal's *Building Modern Business Applications* (2023), with the related passage
of chapter 11. Checked passages: printed pp. 170–175 (PDF pages 170–175) and pp. 108–109 (PDF pages
112–113). See the [edition and validation record](validation.md). The Keiro note
[`book-expansion-points-and-beyond`](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-expansion-points-and-beyond) mentions these sections in
one clause. This note records them, because they are the book's only words on federation.

The book's core design is one application with one GraphQL service. Chapter 15 presents what follows
as expansion points, not as part of that design.

## Two ways to join data across systems

**At materialization time.** A system's materializer can consume another system's changes and store
what it needs in its own view. Reads then do not depend on the other system being up or fast
(pp. 108–109). The other system should expose a *mapped* stream under its own contract, not its
internal event log, so that the two evolve independently (p. 172). The stream can be a GraphQL
subscription (pp. 109, 172).

**At request time, by federation.** The example has three systems, for customers, suppliers and
regions. Each is a bounded context in the sense of domain-driven design (p. 173). The reasoning runs
as follows:

- an interface that calls each system itself does more work as relationships grow;
- moving that work into a backend built for one interface (a "backend for frontend") repeats it for
  each interface;
- Apollo Federation removes the repetition. Each service is a **subgraph**, and a **router** combines
  them into one **supergraph** and delegates each request (p. 173).

In the example, the customer service manages only a region identifier. Federation lets its schema
expose a `region` field of the `Region` type, which the region service owns. The router loads the
customer and the region identifier from one service, and then asks the other for the region. The
caller cannot tell that two systems answered (pp. 174–175).

The book values two things in this: a single entry point for all users of all systems, and what
connecting the schemas shows about the quality of the organization's data model (p. 175).

## What the passage assumes and omits

- Each domain service **already exposes its own GraphQL endpoint** (p. 173). Federation is described
  as a way to connect those endpoints.
- The router is a separate service that makes requests to the subgraph services (pp. 173, 175).
- The passage covers a query. It does not discuss subscriptions or mutations through a router, entity
  keys or directives, authorization, or batching.

## Logs as subscriptions are not a contract

The book also exposes the internal command and event logs as GraphQL subscriptions, for read-only
inspection and for regression tests. It says plainly that these stay implementation details and are
not a contract for collaborators (pp. 170–172).

## Fit for a federated edge

**Transfers.** One graph over bounded contexts, one entry point, an owner per type, a reference across
contexts by identifier that the composition layer resolves, and a caller that cannot see the seams.
Also the choice between the two joins: copy at materialization time when a read must not depend on
the other owner, and resolve at request time when it may.

**Transfers with translation.** A router as a deployed service calling subgraph services is one
deployment of the idea. The same composition can run inside one process.

**Does not fit as written.** The book's subgraphs are the domain services themselves, each speaking
GraphQL. Where backend services are GraphQL-agnostic, a subgraph is a part of the edge that adapts one
owner's interface, and the owner never sees GraphQL. The book gives no guidance for subscriptions or
mutations across subgraphs, so the catalog takes that from upstream sources.
