---
type: Explanation
title: "GraphQL as the interface constraint"
description: "What the book requires of the GraphQL surface: the two constraints, how to model a schema, and how mutations, queries and subscriptions map onto commands, views and events."
docId: DOC-2
generated:
  by: process:claude-code
  at: "2026-11-25T23:41:53Z"
resource: mori://shinzui/graphql-serving-patterns/docs/book-graphql-as-the-interface-constraint
tags: [book-notes, graphql]
status: stable
sources:
  - resource: https://doi.org/10.1007/978-1-4842-8992-1_7
  - resource: https://doi.org/10.1007/978-1-4842-8992-1_8
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-constraints-and-principles
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-high-level-data-flow
---

# GraphQL as the interface constraint

Chapters 7 and 8 of Peter Royal's *Building Modern Business Applications* (2023). Checked passages:
printed pp. 59–62 (PDF pages 65–68), printed pp. 72–78 (PDF pages 77–83), and the recap on printed
p. 137 (PDF page 140). See the [edition and validation record](validation.md).
The Keiro notes [`book-constraints-and-principles`](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-constraints-and-principles) and
[`book-high-level-data-flow`](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-high-level-data-flow) summarize the same chapters for the whole
design. This note adds the GraphQL detail.

## Two constraints, both about the interface

The book imposes two constraints, and both concern how the application presents itself to a user
interface: support real-time updates of data, and use GraphQL to drive the interface (p. 59). They are
requirements. The eight principles that follow are guidance (p. 62).

The reasons given for GraphQL:

- A schema describes the graph, and a field can take arguments, so the graph is one of functions, not
  of plain data. The `Query` type's fields are the entry points. Writes are fields of the `Mutation`
  type (pp. 60–61).
- A caller must name every field it wants. There is no wildcard. That lets the usage of each field be
  tracked, and with deprecation it gives what schema evolution needs (pp. 61, 73).
- The `Subscription` type returns a stream of values. With a streaming transport, GraphQL is one
  solution for queries, mutations and real-time updates (p. 62). The book names two transports,
  Server-Sent Events (push only) and WebSockets (bidirectional), and does not choose between them.

## Modelling the schema

The schema is a contract between the provider and its consumers. Author it as the truest
representation of the model, not as a projection of an existing internal model (p. 72). The detailed
advice:

- **One namespace.** Top-level names share a namespace. That matters when consumers compose the schema
  with other schemas, because names can collide (p. 73).
- **Value types.** Use custom scalars for the model's own value types instead of `String` (p. 73).
- **Output nullability.** Use non-null sparingly on output fields. An execution error nulls the
  response from the failing field up to the nearest nullable field, so non-null widens the blast radius.
  Turning a non-null field nullable later is a breaking change (p. 74). Declare list *values* nullable,
  so the other values survive one failure (p. 74).
- **Input nullability.** Mark required inputs non-null. For inputs, the breaking change is the other
  direction, nullable to non-null (p. 74).
- **Inputs and outputs are separate on purpose.** Interfaces and unions do not exist for inputs
  (p. 75). Output types are not reused as mutation inputs (pp. 76–77).

## Reads, writes and streams

- **Queries** may resolve several root fields in parallel. Side effects in a query or subscription
  field are bad practice, by convention and not by enforcement (pp. 75–76).
- **Subscriptions** select exactly one root field and return a sequence of that field's type. A union
  as the type lets each tick vary (pp. 75–76).
- **Mutations** resolve root fields serially, in request order (p. 76). For reads the caller is in
  charge of what is returned. For mutations the receiver is: the schema states exactly what must be
  supplied (p. 76).
- **Mutations are specific and semantic.** The example is `approveAndPayInvoice`: approving is the
  action, and it sets the status field. It is not a status update that triggers an action as a side
  effect (pp. 76–77).

Input types stand to commands as output types stand to events, and that symmetry joins GraphQL to
event sourcing and CQRS (pp. 77–78):

- a mutation maps to a command, one command per mutation, though several mutations may produce the
  same command (p. 78);
- events are materialized into a view that corresponds to the schema's query side;
- the same events drive subscriptions, because they say precisely what changed (p. 78).

Clients observe with queries and change with mutations. The exterior is GraphQL, and the interior is
message passing (p. 78). Because reads and writes are separate fields with separate types, the read
and write paths stay separate inside the system (p. 137).

## Fit for a federated edge

**Transfers.** Both constraints, semantic mutations, the input and output split, the nullability
advice, and a GraphQL exterior over a message-passing interior.

**Transfers with translation.** The book's view "corresponds to the schema" because one service owns
both. At a federated edge, each owner's read model backs its part of one schema. The shared namespace
(p. 73) stops being a footnote: every subgraph contributes names to one graph. "Author the schema, do
not project a model" still holds when the schema is built in code: the product schema is designed,
and a backend's transport types are not exposed as it.

**Does not fit as written.** Nothing in these chapters. The assumptions that break are in the
[mutation](mutation-results-and-visibility.md) and [live-query](live-queries-and-change-communication.md)
passages.
