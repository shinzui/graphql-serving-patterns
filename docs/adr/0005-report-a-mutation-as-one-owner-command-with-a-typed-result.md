# Report a mutation as one owner command with a typed result

Status: Accepted
Date: 2026-11-26

## Context

The book's mutation returns a typed failure or a single position, takes a caller's request identifier,
and waits on the application's own processed-command log
([DOC-3](../../book-notes/mutation-results-and-visibility.md)). The Keiro business-application catalog
keeps a command's disposition apart from its read visibility
(`mori://shinzui/keiro-runtime-business-application-patterns/docs/commands-outcomes-and-visibility`).

An edge over separately owned services cannot see an owner's logs, has several owners and therefore
several position spaces, and serves a client with a normalized store.

## Decision

- **One mutation calls one command of one owner.** The edge coordinates no writes. Work across owners
  belongs to an owner, which exposes it as one command.
- **The result is a union**: a success member, and one typed member for each rejection a person can act
  on. Everything else is a GraphQL error with a public code. A target the caller may not see is
  reported as one that does not exist.
- **The caller supplies a `requestId`**, which the edge passes to the owner as its idempotency key. A
  repeat of the same request returns the original outcome, marked as replayed. The same identity with
  a different request is a caller error.
- **Success carries a position** in the owner's read model, as a value with a scope and a sequence. It
  carries the changed nodes only when they are known to reflect the write.
- **A mutation gets its own authorization decision**, never one made for a read.

Three of these depart from the book, and the pattern records each: the owner reports the disposition,
a repeat returns the original outcome where the book prefers a failure with a lookup, and success may
carry nodes where the book returns a position only.

## Consequences

An owner that serves mutations must offer a command that reports a disposition and keeps receipts for
a stated period. An owner without receipts can still be served, and its schema must say that a repeat
is a new attempt.

Positions from different owners never compare. A screen that depends on two owners after one write
waits on the owner that was written to.

The edge holds no command state, so it has nothing to recover after a restart.

Pattern: [single-owner mutations](../../serving-patterns/commands/single-owner-mutations.md).
