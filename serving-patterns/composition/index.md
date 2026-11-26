# Pattern

- [Entity ownership and the node hub](entity-ownership-and-the-node-hub.md) - Give every entity one owning subgraph keyed by its global ID, and route node lookups through one hub that asks the owner before it answers.
- [In-process execution and request context](in-process-execution-and-request-context.md) - Run every subgraph inside the gateway's process through a local executor, and share one request context whose caches last for one read, not for one connection.
- [Subgraphs as context adapters](subgraphs-as-context-adapters.md) - Compose one product schema from logical subgraphs that each adapt one owner's services, and keep the owner's rules, model and wire types out of the graph.
