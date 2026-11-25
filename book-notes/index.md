---
okf_version: "0.2"
---

# Explanation

- [Federation and GraphQL between systems](federation-and-graphql-between-systems.md) - What the book says about joining several systems into one graph: mapped event streams between systems, and Apollo Federation over services that each expose GraphQL.
- [GraphQL as the interface constraint](graphql-as-the-interface-constraint.md) - What the book requires of the GraphQL surface: the two constraints, how to model a schema, and how mutations, queries and subscriptions map onto commands, views and events.
- [Live queries and change communication](live-queries-and-change-communication.md) - How the book keeps a caller current: a subscription that sends a snapshot and then new snapshots, driven by change notifications that carry no guarantee of one tick per change.
- [Mutation results and visibility](mutation-results-and-visibility.md) - What a mutation returns in the book: a typed disposition, a request identity for retries, and a position that says when the change becomes visible to reads.
- [The book's GraphQL stack](the-books-graphql-stack.md) - The capabilities the book requires of its infrastructure, and the Java, Spring and PostgreSQL products it uses for them, read as an implementation translation.

# Reference

- [Book edition and validation record](validation.md) - Record the book edition, its PDF identity, every page-checked passage, the corrections, and where the book does not fit a federated GraphQL edge.
