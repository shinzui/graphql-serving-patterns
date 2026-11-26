---
type: Friction Entry
title: "Pothos federation plugin fails to load with @apollo/subgraph 2.15 or later"
description: "The federation plugin imports three names from an internal @apollo/subgraph path that 2.15.0 removed, although its peer range allows them, which cost a failed first run and a version bisect."
generated:
  by: "claude-code/claude-fable-5-2"
  at: "2026-11-26T00:05:00Z"
frictionId: FRIC-1
status: "accepted"
impact: detour
kind: interface
origin: "mori://shinzui/graphql-serving-patterns"
affects: "mori://hayes/pothos"
affectedVersion: "4.5.4"
plan: "docs/plans/3-document-schema-composition-and-in-process-execution-patterns.md"
workaround: "Pin @apollo/subgraph to 2.14.4 exactly, and guard the pin with a harness check"
tags:
  - "federation"
resolution: "The catalog pins @apollo/subgraph at 2.14.x for @pothos/plugin-federation 4.5.4 and guards the pin with a harness check; reporting it to Pothos upstream is left to the user."
amended:
  - by: "claude-code/claude-fable-5-2"
    at: "2026-11-26T00:11:28Z"
    change: "Accepted with a pin: the plugin's peer range cannot be changed from here, and the pattern documents the constraint."
---
# Pothos federation plugin fails to load with @apollo/subgraph 2.15 or later

## Attempted

Building a subgraph schema with @pothos/plugin-federation 4.5.4 and @apollo/subgraph 2.17.0 (bun fixtures/serving-harness/verify.ts)

## Encountered

The module failed to load before any schema was built

```text
SyntaxError: Export named 'EntityType' not found in module '@apollo/subgraph/dist/types.js'. 2.13.3 and 2.14.0 export EntityType, entitiesField and serviceField; 2.15.0 and 2.16.0 do not. The plugin declares peer @apollo/subgraph ^2.0.0 and develops against 2.13.3.
```

## Workaround

Pin @apollo/subgraph to 2.14.4 exactly, and guard the pin with a harness check
