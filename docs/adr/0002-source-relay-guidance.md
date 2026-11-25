# Source Relay guidance from its specifications until its code is in the corpus

Status: Accepted
Date: 2026-11-25

## Context

Several patterns depend on what Relay expects of a server:

- global object identification and `Query.node`;
- cursor connections;
- persisted queries, including subscriptions;
- semantic nullability.

Relay's source is not in the Mori corpus, so a pattern cannot cite a Relay revision the way it cites
Hive Gateway or Pothos.

## Decision

For server-facing expectations, cite Relay's published specifications by URL: the GraphQL Server
Specification (`https://relay.dev/docs/guides/graphql-server-specification/`) and the Cursor
Connections Specification (`https://relay.dev/graphql/connections.htm`). Record the date each cited
passage was read. Those documents are the contract Relay states for servers, and they are what a
serving pattern needs.

A pattern that depends on Relay *client* runtime behavior, such as how the store applies a subscription
payload, `@connection` edge handling, or semantic-nullability directives, needs Relay's source at a
known release. Do not assert that behavior from documentation or memory. Ask the user to add
`facebook/relay` to the Mori corpus first. Until it exists, record such a pattern as a `gap`.

## Consequences

Server-side Relay requirements can be cited now. Client-side claims wait for the corpus, and the plan
that first needs one records the request. Specification URLs can change, so the date read is the
reproducibility anchor.
