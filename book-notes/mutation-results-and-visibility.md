---
type: Explanation
title: "Mutation results and visibility"
description: "What a mutation returns in the book: a typed disposition, a request identity for retries, and a position that says when the change becomes visible to reads."
docId: DOC-3
generated:
  by: process:claude-code
  at: "2026-11-25T23:41:53Z"
resource: mori://shinzui/graphql-serving-patterns/docs/book-mutation-results-and-visibility
tags: [book-notes, graphql]
status: stable
sources:
  - resource: https://doi.org/10.1007/978-1-4842-8992-1_10
  - resource: https://doi.org/10.1007/978-1-4842-8992-1_11
  - resource: mori://shinzui/keiro-runtime-business-application-patterns/docs/book-command-generator
---

# Mutation results and visibility

Chapter 10 of Peter Royal's *Building Modern Business Applications* (2023), with the read-after-write
passages of chapters 11, 12, 13 and 15. Checked passages: printed pp. 91–102 (PDF pages 95–106);
pp. 106–107 (PDF pages 110–111); p. 119 (PDF page 123); p. 136 (PDF page 139); pp. 169–170 (PDF pages
169–170). See the [edition and validation record](validation.md). The Keiro note
[`book-command-generator`](mori://shinzui/keiro-runtime-business-application-patterns/docs/book-command-generator) covers command generation as a whole. This note
covers what the GraphQL caller sees.

## One mutation, one transaction, one disposition

A mutation does three things: turn its input into a command, append the command to the command log,
and wait for processing so it can return the disposition as its result (p. 91). A mutation is a single
transaction and produces at most one command. Composite commands are left out deliberately (pp. 91–92).

One request may select several mutation fields. They run serially, and the specification does not say
whether they succeed or fail together. The book finds a single mutation per request easier to reason
about (p. 92).

## Request identity

Every mutation takes a client request identifier, `requestId`, unique per logical request. A client
that wants the effect five times sends five identifiers. A client that lost the response resends the
same one (p. 94). The append to the command log is where a repeat is detected (p. 94).

For a repeat, the book leans toward returning a *failure* with a distinct code, and offering a query
that returns the disposition of any earlier `requestId`. The alternative it mentions is to return a
variation of success. How often repeats happen should guide the choice (pp. 94–95).

The envelope's own identifier, used to correlate the processed command, is a different value from the
`requestId` (pp. 95–96).

## Typed failures

Failures are returned through types in the schema, not through GraphQL's error mechanism, because
GraphQL errors have no declared structure. A person has to understand a business-rule violation well
enough to correct the input (p. 96). The shape the book prefers (pp. 96–98):

- the result is a union of a success type and a failure type;
- the failure carries an enumerated code for the class of failure. The example codes are a duplicate
  request, a business-rule violation and unknown;
- the failure carries a details field typed by an interface, with one concrete type per violation.

Two induced failures must be distinguishable from the rest. A stale-revision conflict needs a person to
decide what to do next (pp. 100–101). A timeout comes in two kinds: waiting for processing after a
confirmed submission, and submitting with an unknown outcome. The caller's recovery differs (p. 101).
If the command log cannot accept writes, report the system as unavailable so that the client retries
(p. 99).

## Success is a position, not data

A successful mutation returns one thing: the sequence number of the last event it produced, in a field
the book calls `visibleAsOfRevision` (p. 98). The book says this differs from other advice on mutation
design, and that it is intentional: the command succeeded, and the view may not have been updated yet
(p. 98).

How the caller sees its change:

- **Through an active subscription.** The mutation response does not need to carry the changed data.
  The subscription relays it when the view updates. The view model exposes sequence numbers, and the
  caller compares them with the returned position (p. 98).
- **Through a query.** The position is an optional query argument meaning "the view must have
  materialized at least this event" (pp. 107, 119).

Only the caller that made the change knows to wait. A second caller sees it only if the first shares
the position (p. 107). Returning a position steers callers toward subscriptions as the main way to
use the system (p. 136).

The view also exposes a per-item revision. A mutation may take it back as an "as of" revision, for
optimistic concurrency at whatever grain the domain needs (pp. 100, 106).

For a slow command, the disposition can be looked up by `requestId` with a query that the client
polls. A subscription with the same signature is the alternative, and its transport's keep-alive lets
the caller tell waiting from a dead system (pp. 101–102).

## Fit for a federated edge

**Transfers.** One semantic mutation with one disposition, a request identity owned by the caller,
failures as schema types, distinguishable conflict and timeout outcomes, and success that does not
imply read visibility.

**Transfers with translation.** `visibleAsOfRevision` is a single integer because the book has one
event log. Over separately owned services, a position belongs to one owner's log. The book says the
same when it adds processors: pair the revision with a value that names its log (pp. 169–170).

**Does not fit as written.**

- The command generator waits on the processed-command log (p. 95). An edge over GraphQL-agnostic
  services cannot see an owner's logs. It gets the disposition from the owner's command interface.
- A success that carries only a position suits a client that holds a live query for everything on
  screen. A client with a normalized store may need the changed objects, or a way to know which ones to
  refetch. The book does not discuss normalized clients.
