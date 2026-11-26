# Keep an executed harness as the evidence for patterns

Status: Accepted
Date: 2026-11-26

## Context

The catalog was planned as documentation only. Its MasterPlan excluded a proof of concept, and left it
to `mori://shinzui/madoguchi` to show that the patterns run. A pattern was to cite upstream source and
label anything it had not observed as a gap.

Reading the source was not enough to get the patterns right. Three designs that read well were wrong
when run:

- a `node` hub that routes by type and returns an entity reference invents objects for IDs that are
  missing or hidden;
- a request-scoped loader cache, shared by reference, serves stale objects on every subscription event
  after the first, because a subscription's context lives as long as its connection;
- a pub/sub iterator that has been created but not yet read is not listening, so a change published
  before the first read is lost.

None of these appears in an upstream test or document. Two platforms will build on these patterns.

## Decision

Keep a small executed harness in this repository, at `fixtures/serving-harness/`, and treat it as the
only meaning of "executed" in a pattern's Evidence section. Its recorded transcript is
`docs/validation/serving-harness.md`, and `just verify-harness` runs it.

The harness is evidence, not a product:

- it uses fake owner services and four small subgraphs, and nothing in it is meant to be copied into a
  platform;
- every wrong design it guards against has a check, named "defect", that switches the safeguard off and
  asserts the wrong result;
- its dependency versions are pinned exactly, and the transcript states them. When they differ from the
  upstream source a pattern cites, the pattern says so;
- it proves behavior only. A claim about cost needs its own measurement.

The harness obeys the machine's package-manager policy. When a minimum release age blocks the version a
pattern cites, the harness runs the newest allowed version, and the difference is recorded. The rule is
not bypassed.

`just check-docs` does not run the harness, because it needs a package install. Run it before changing
a pattern's Evidence section, and after changing a pinned version.

## Consequences

A pattern can now say that a behavior was observed, and a reviewer can run the check. A change to a
pattern's recommendation that the harness covers needs a change to the harness in the same commit.

The repository holds TypeScript that must keep running as its dependencies move. Re-run it when the
Mori corpus moves, and whenever a platform reports that a pattern did not hold. Madoguchi's own proof
of concept is still needed for what the harness leaves out: cost, a production runtime, real owners and
a Relay client.
