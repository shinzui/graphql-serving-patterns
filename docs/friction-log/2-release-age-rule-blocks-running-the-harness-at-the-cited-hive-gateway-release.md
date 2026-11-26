---
type: Friction Entry
title: "Release-age rule blocks running the harness at the cited Hive Gateway release"
description: "The package manager's seven-day minimum release age refused Hive Gateway 3.0.0 and four other current releases, so executed evidence is one major version behind the source the patterns cite."
generated:
  by: "claude-code/claude-fable-5-2"
  at: "2026-11-26T00:05:01Z"
frictionId: FRIC-2
status: "accepted"
impact: detour
kind: environment
origin: "mori://shinzui/graphql-serving-patterns"
affects: "mori://shinzui/graphql-serving-patterns"
affectedVersion: "unknown"
plan: "docs/plans/3-document-schema-composition-and-in-process-execution-patterns.md"
workaround: "Left the rule in place. Ran the newest releases it allows (gateway-runtime 2.14.1, router-runtime 1.6.13, @pothos/core 4.18.0, composition 0.27.1, graphql-yoga 5.24.6) and labelled the evidence with those versions. Re-run at 3.0.0 on or after 2026-11-30"
tags:
  - "evidence"
resolution: "The release-age rule is a deliberate guardrail and stays. Evidence is labelled with the versions that ran; re-run the harness at the cited releases on or after 2026-11-30."
amended:
  - by: "claude-code/claude-fable-5-2"
    at: "2026-11-26T00:11:29Z"
    change: "Accepted: the rule was not bypassed, and the gap is recorded in the transcript and in each pattern's Evidence section."
---
# Release-age rule blocks running the harness at the cited Hive Gateway release

## Attempted

bun install with @graphql-hive/gateway-runtime 3.0.0, @graphql-hive/router-runtime 2.0.0, @pothos/core 4.18.1, @theguild/federation-composition 0.27.3 and graphql-yoga 6.1.1, the versions in the Mori corpus

## Encountered

Resolution failed for each: blocked by minimum-release-age: 604800 seconds. They were published on 2026-11-20 to 2026-11-23

## Workaround

Left the rule in place. Ran the newest releases it allows (gateway-runtime 2.14.1, router-runtime 1.6.13, @pothos/core 4.18.0, composition 0.27.1, graphql-yoga 5.24.6) and labelled the evidence with those versions. Re-run at 3.0.0 on or after 2026-11-30
