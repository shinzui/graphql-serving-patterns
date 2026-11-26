---
id: 1
slug: bootstrap-a-book-aligned-graphql-serving-pattern-catalog
title: "Bootstrap a book-aligned GraphQL serving pattern catalog"
kind: master-plan
created_at: 2026-11-25T23:06:27Z
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-25T23:06:27Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-25T23:28:05Z
      mode: "implement"
      note: "EP-1 Complete; registry and progress updated; EP-2 source-map rule cascaded."
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-25T23:30:33Z
      mode: "update"
      note: "Remove the CI workflow before the first push; CI deferred by the user."
    - model: "claude-fable-5-2"
      harness: "claude-code"
      at: 2026-11-25T23:37:04Z
      mode: "implement"
      note: "Re-verify EP-1 against the tree; fix field name and chapter drift; map corpus wrapper commits to upstream commits."
---

# Bootstrap a book-aligned GraphQL serving pattern catalog

This MasterPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.


## Vision & Scope

Create a discoverable, validated Open Knowledge Format (OKF) catalog of patterns for serving a
GraphQL product API over GraphQL-agnostic backend services. Two sources ground it. The principles
come from Peter Royal's *Building Modern Business Applications*, whose read side is GraphQL with
live subscriptions. The runtime behavior comes from the upstream GraphQL ecosystem, cited at exact
source revisions: Hive Gateway, GraphQL Yoga, Pothos, Relay, and the GraphQL and Apollo Federation
specifications. A reader building a gateway such as `mori://shinzui/madoguchi` should be able to
start from a screen or a command, choose the composition, read, live-update and mutation patterns
that apply, see which upstream behavior each pattern relies on, and follow a worked screen from query
to mutation to subscription, including its failure and recovery behavior.

The catalog's subject is the **serving edge**:

- in-process federation of logical subgraphs, and the request context they share;
- entity ownership, the `node` hub and shared value types;
- query-first screens, connections, batching and authorization fan-in;
- live screens through GraphQL subscriptions, with Relay-normalizable node and edge payloads;
- mutations that report disposition separately from read visibility;
- persisted operations, execution-plan artifacts and performance regression.

Event-sourcing mechanics stay with their owners. Command processing and materialization belong to
`mori://shinzui/keiro-runtime-patterns` and `mori://shinzui/keiro-runtime-business-application-patterns`.
This catalog cites them and adds only what the GraphQL edge decides.

Included:

- the shared OKF pattern profile and a book-notes bundle for the GraphQL passages of the book;
- Mori registration, an authoring contract and a checker (CI deferred);
- a finite source map from book passages and upstream baselines to patterns;
- four groups of patterns, and one worked screen with recorded evidence.

Excluded:

- the Madoguchi implementation and its proof-of-concept spike, which stay in `mori://shinzui/madoguchi`.
  The catalog does keep a small executed harness of its own as evidence (ADR 0003);
- upstream library changes, a UI project and deployments;
- a new shared OKF profile, and re-validating book chapters already checked elsewhere.

Illustrative code is labeled as such. A pattern never claims a running implementation it has not
observed.

**The book grounds the catalog. It does not bind it.** Where the book's choice does not fit a
federated GraphQL edge over separately owned services, a pattern follows the better choice and records
`diverges`, naming the book passage, the changed decision, when to choose it, its cost, and the
business guarantee it keeps. Examples include the book's single command processor, its Java and
Spring implementation, and its snapshot-only live query versus query-first screens. Following the book
is never a reason on its own, and departing from it is never hidden.

## Decomposition Strategy

Five work streams. EP-1 bootstraps the catalog contract: profile binding, manifest, checker, source
map and authoring rules. EP-2 grounds the book's GraphQL-specific passages in page-checked notes,
because three content streams cite them. EP-3, EP-4 and EP-5 follow the three questions a gateway
author asks:

- how the schema is composed and executed (EP-3);
- how a screen reads and stays live (EP-4);
- how a screen changes state and how the operation set is governed (EP-5).

EP-5 also owns the worked screen that integrates the other two.

One plan per book chapter was rejected: the chapters do not map onto serving decisions, and the plans
would be tightly coupled. Folding the book notes into the bootstrap was also rejected. Page-checking
is separately verifiable work with its own evidence, and the bootstrap must stay small enough to prove
the toolchain before content grows. Live screens stay in the same stream as reads, because a
subscription in this catalog is defined by the query it keeps fresh.

**Reuse, not duplication, of the book layer.** The edition is the same one the Keiro catalog already
validated: the PDF's SHA-256 is
`0a502d60ba9c1a58ac8ae871dc53def9a3d1b94ea01c01768658742271e9810b`, matching
`mori://shinzui/keiro-runtime-business-application-patterns/docs/book-validation`. That catalog's
chapter notes (`…/docs/book-*`, handles DOC-1 to DOC-17) are cited for general claims. EP-2 adds notes
only for the GraphQL passages those notes summarize briefly or label as adaptations: chapters 7, 8,
10, 11, 13 and 14, and the federation passage of chapter 15.

No local ADRs existed at creation. EP-1 has since recorded
[ADR 0001](../adr/0001-ground-serving-patterns-in-the-book-and-upstream-sources.md) (catalog boundary,
source layers, the book stance) and [ADR 0002](../adr/0002-source-relay-guidance.md) (Relay sourcing).
These cross-repository decisions were consulted:

- `mori://shinzui/keiro-runtime-patterns/okf/adrs/concepts/ADR-6`: one normative owner per topic;
- `mori://shinzui/keiro-runtime-patterns/okf/adrs/concepts/ADR-8`: an isolated catalog, a shared
  profile, and generated indexes and logs;
- the Keiro business-application catalog's local ADRs, which are not OKF concepts: `mori://shinzui/keiro-runtime-business-application-patterns`,
  project-relative `docs/adr/0002-separate-command-disposition-from-read-visibility.md`,
  `docs/adr/0003-reconcile-live-screens-through-authorized-read-contracts.md` and
  `docs/adr/0004-own-book-explanations-in-a-separate-documentation-bundle.md` (artifact-level URIs
  pending). ADR 0003 matters most here: it records that a query followed by a later attachment loses
  updates in between, and that the book's initial-snapshot subscription is valid;
- Madoguchi's stack decision: `mori://shinzui/madoguchi`, project-relative
  `docs/adr/0001-compose-pothos-subgraphs-in-process-under-hive-gateway.md` (artifact-level URI
  pending). Madoguchi is the first consumer and an example. It is not an authority for book or upstream
  claims.

## Exec-Plan Registry

| # | Title | Path | Hard Deps | Soft Deps | Status |
|---|-------|------|-----------|-----------|--------|
| 1 | Bootstrap the OKF catalog contract and source-to-baseline coverage map | docs/plans/1-bootstrap-the-okf-catalog-contract-and-source-to-baseline-coverage-map.md | None | None | Complete |
| 2 | Page-check the book's GraphQL and live-query passages | docs/plans/2-page-check-the-book-s-graphql-and-live-query-passages.md | EP-1 | None | Complete |
| 3 | Document schema composition and in-process execution patterns | docs/plans/3-document-schema-composition-and-in-process-execution-patterns.md | EP-1 | EP-2 | Complete |
| 4 | Document query-first read and live-screen subscription patterns | docs/plans/4-document-query-first-read-and-live-screen-subscription-patterns.md | EP-1; EP-2; EP-3 M1 for M3 only | None | Complete |
| 5 | Document mutation and operation-governance patterns and verify a worked screen | docs/plans/5-document-mutation-and-operation-governance-patterns-and-verify-a-worked-screen.md | EP-1; EP-4 M3 for M1; EP-3 and EP-4 for M2 | EP-2 | Not Started |

Status values: Not Started, In Progress, Complete, Cancelled.
Hard Deps and Soft Deps reference other rows by their # prefix (e.g., EP-1, EP-3).
A whole-child hard dependency requires that child to be Complete. If only a milestone's
accepted output is needed, name it explicitly (e.g., EP-1 M1) and explain it below.

## Dependency Graph

EP-1 comes first, and every other child hard-depends on it. Its profile binding, manifest, checker,
source map and authoring contract are the shape all content must pass.

EP-2 may start once EP-1 is Complete. EP-4 hard-depends on EP-2, because its live-screen patterns
rest on the book's subscription passages (chapter 11, pp. 107–114) and must cite page-checked notes.
EP-3 and EP-5 only soft-depend on EP-2. Their book claims are mostly covered by the existing Keiro book
notes, and any new passage they need is added through EP-2's bundle.

EP-3 and EP-4 M1 can run in parallel after their hard dependencies. EP-4 M3 (live screens) needs EP-3
M1's accepted definitions of the `node` hub and the shared request context, because `nodeUpdated` is
owned by the hub and every event is resolved with the subscriber's context. EP-5 M1 (mutations and
operations) needs EP-4 M3's `visibleAsOf` and live-boundary definitions. EP-5 M2, the worked screen,
needs EP-3 and EP-4 Complete. The order by default is EP-1, EP-2, EP-3, EP-4, EP-5. The graph has no
cycle.

## Integration Points

**Catalog contract (owner EP-1).** EP-1 owns:

- `mori.dhall`, the profile descriptors `okf/serving-patterns.dhall` and `okf/book-notes.dhall`;
- `scripts/check-serving-patterns` and the `just check-docs` recipe. CI is deferred by the user
  (2026-11-25), so the checks run locally;
- `README.md`, `serving-patterns/getting-started.md`, `serving-patterns/architecture/source-map.md`
  and `serving-patterns/architecture/authoring-contract.md`.

Later children add concepts, DocRefs and source-map rows through that contract. They never redefine
metadata or weaken the checker.

**Pattern relationships.** Every pattern names its nearest baseline in the `baseline` frontmatter
field (a `mori://` URI or a specification URL; the checker enforces it), and a `relationship` of
`supplements`, `diverges` or `gap`. A baseline is either an upstream source at an exact revision or a
Keiro catalog pattern. Inherited topics stay as source-map rows only.

**Upstream revisions.** The Mori corpus holds each upstream project as a Git subtree inside a local
wrapper repository. The short hashes the plans cite are wrapper commits, which nobody can look up
upstream. Evidence must name the upstream commit, and may add the wrapper commit:

| Source | Upstream commit | Corpus wrapper commit | Source root in the wrapper |
|---|---|---|---|
| `mori://graphql-hive/gateway` | `61ba30d4e2d197ab3840f69dfd24e8d5cb9b5439` | `01e2ea4e` | `gateway/` |
| `mori://hayes/pothos` | `ea2666f3b4accd13efeaee2857006f67437c3e1a` | `ddd8d00c` | `pothos/` |
| `mori://graphql-hive/graphql-yoga` | `d450b6ea2acb7594dc4135c359a8989bd85ba2ba` | `b15e9cbd` | `graphql-yoga/` |

The upstream commits come from each wrapper's subtree history (`git log --grep "Add '"` and the latest
subtree merge), read on 2026-11-25. Re-read them if a wrapper moves. The authoring contract still gives
a wrapper commit as its example; see Progress.

**Relay.** Relay's source is not in the Mori corpus. ADR 0002 settles it: server expectations cite
Relay's specifications by URL with the date read, and a pattern that needs client-runtime behavior is
a `gap` until the user adds `facebook/relay` to the corpus.

**Book layer (owner EP-2).** EP-2 owns `book-notes/` and its validation record. Others cite its `DOC-N`
handles, or the Keiro catalog's, never the PDF directly.

**Shared vocabulary.** Each term has one owner:

- EP-3 defines the `node` hub, global IDs, entity ownership, shared value types, the shared
  request context and a read scope;
- EP-4 defines `visibleAsOf` (a position with a scope and a sequence), a live boundary, a change
  signal, attachment (attach, then read), the attach snapshot, and the end codes `RESYNC_REQUIRED` and
  `FORBIDDEN`;
- EP-5 defines the mutation payload, which reports disposition separately from read visibility, by
  consuming EP-4's `visibleAsOf` and the Keiro catalog's
  `mori://shinzui/keiro-runtime-business-application-patterns/docs/commands-outcomes-and-visibility`.

A later child links to the owner and never restates a definition.

**Early representative check (owner EP-4).** EP-4 M2 must close the query-to-subscription gap before
it adds variants. It first traces one `nodeUpdated` subscription through the upstream source evidence:
Hive Gateway's `packages/federation/tests/subscription.test.ts`, where the root field and the entity
fields live in different subgraphs with in-process executors. Then it records a finite ordering model
of query, attachment and change, showing that initial-snapshot attachment loses no update. The Keiro
catalog's `scripts/check-screen-handoff.py` is the precedent.

**ADRs.** EP-1 recorded the catalog boundary and source layering (ADR 0001) and the Relay sourcing
choice (ADR 0002). EP-4
records the live-screen attachment rule. At completion, EP-5 distills the remaining durable decisions.

## Progress

EP-1 is Complete as of 2026-11-25, and its acceptance was re-verified against the working tree the
same day:

- `just check-docs` passes (4 concepts across 2 bundles, 36 source-map rows), with and without a Git
  base, and `mori validate` reports no violations;
- `just test-checks` passes all ten rejection fixtures;
- `just check-docs --complete` fails on the first planned row, as intended until EP-3 to EP-5 publish;
- the four concept URIs and all 19 first-party `mori://shinzui/…` URIs in the source map resolve with
  `mori path`. Scoped upstream package URIs still do not resolve with the installed Mori;
- `okf-profiles` v0.25.0 is still the latest tag, and the corpus revisions are unchanged;
- the 30 planned source-map rows point at the nine destination files that EP-3, EP-4 and EP-5 name;
- `master` matches `origin/master` on the private GitHub repository. There is no CI.

One correction is open before any pattern cites upstream evidence: the authoring contract's example
revision (`01e2ea4e`) is a corpus wrapper commit. EP-3 M1 is the first consumer, so it changes the
contract to require the upstream commit (see Integration Points) before it publishes its first
pattern. That strengthens the contract and does not weaken the checker.

EP-2 is ready to start: the PDF's SHA-256 matches, and `pdftotext` and `pdftoppm` are installed. EP-3
can also start, since it only soft-depends on EP-2. Nothing in EP-2 to EP-5 has been started, and no
friction entries exist.

## Surprises & Discoveries

- 2026-11-25 (EP-1): the checker requires a cited local source to exist, so EP-2 adds a source-map row
  per note when it is published, rather than flipping reserved rows. EP-2's plan was updated.
- 2026-11-25 (EP-1): Hive Gateway ships `@graphql-hive/router-runtime`, backed by the Hive Router query
  planner. EP-5's operations pattern should check whether it provides real plan artifacts before
  settling for stitching delegation traces.

- 2026-11-25 (verification): the revisions cited for Hive Gateway, Pothos and Yoga (`01e2ea4e`,
  `ddd8d00c`, `b15e9cbd`) are commits of the local corpus wrapper repositories, not upstream commits.
  Each wrapper vendors upstream as a Git subtree one directory down. Integration Points now maps each to
  its upstream commit, and plans 3 to 5 were updated. This affects every Evidence section in EP-3 to
  EP-5.
- 2026-11-25 (verification): three statements had drifted from what EP-1 built, and were corrected. This
  plan named the baseline field `runtime_baseline` (the contract and checker use `baseline`). It omitted
  chapter 10 from EP-2's scope (EP-2 and the validation record include it). EP-1's plan said eight
  application guides, where seven exist and seven are mapped.
- 2026-11-25 (verification): `examples/discussion-on-a-document.md` has no source-map row yet. EP-5 adds
  it with the worked screen. The `unfinished coverage` fixture stays weak until a row is first
  published, which EP-3 M1 will do.

- 2026-11-25 (EP-2): the book does discuss federation, in chapter 15 (pp. 173–175): Apollo Federation
  over services that each expose GraphQL, behind a router, for a query only. Earlier statements here and
  in ADR 0001 that it has none were wrong. EP-2 added DOC-6 for it, and EP-3's composition patterns
  diverge from that passage rather than from silence.
- 2026-11-25 (EP-2): the book states the attach-before-act order only for the mutation result (p. 95),
  and says a subscription tick per change is not guaranteed (p. 141). EP-4 must state the attachment
  order for live screens itself.

- 2026-11-26 (EP-3): running the designs found three that were wrong as planned. A routing-only `node`
  hub invents objects for missing or hidden IDs. A subscription keeps one context, so its loaders go
  stale after the first event. A waiting subscription does not see a disconnect. The patterns were
  corrected, and each has a harness check that reproduces the defect. EP-4 builds on the second and
  third.
- 2026-11-26 (EP-3): `@pothos/plugin-federation` 4.5.4 fails to load with `@apollo/subgraph` 2.15 or
  later (FRIC-1). Madoguchi's draft specification lists 2.17.0 and will need 2.14.x.
- 2026-11-26 (EP-3): the package manager's seven-day release-age rule blocked the releases the corpus
  holds (FRIC-2). Executed evidence is at gateway runtime 2.14.1, and the source cited is 3.0.0. Re-run
  on or after 2026-11-30.

- 2026-11-26 (EP-4): a snapshot on attachment does not close the query-to-subscription gap unless the
  listener is registered before the snapshot is read. The rule is "attach, then read". It is recorded
  in ADR 0004, proved over all orderings by `scripts/check-live-attachment.py`, and executed in the
  harness. EP-5's worked screen follows it.
- 2026-11-26 (EP-4): `visibleAsOf` is a structured position. EP-5's mutation payload returns the same
  type, so a caller can compare its write with a later event or page.

## Decision Log

- Decision: Cite the Keiro catalog's page-checked book notes and add notes only for the GraphQL
  passages, instead of re-validating the whole book.
  Rationale: same edition (matching PDF SHA-256), and its validation record already covers the
  chapters. Duplicate notes would drift.
  Date: 2026-11-25
- Decision: Live screens use GraphQL subscriptions, query first with initial-snapshot attachment. They
  are documented alongside reads.
  Rationale: the user's direction, the book's live-query model (chapter 11), and Madoguchi's adopted
  design. Keiro ADR 0003's query-to-attachment gap must be closed explicitly.
  Date: 2026-11-25

- Decision (user, 2026-11-25): no CI for now. The CI workflow was removed before the repository was
  first pushed, and `just check-docs` and `just test-checks` run locally.
  Rationale: the CI setup is not decided yet. A committed workflow would have run on the first push.
  Date: 2026-11-25
- Decision (user, 2026-11-25): the book is a grounding source, not a mandate. Patterns depart from it
  where it does not fit, and record the departure as `diverges` with its reason.
  Rationale: the book targets a single Java and PostgreSQL application. Federation, separately owned
  services and Relay change several of its decisions.
  Date: 2026-11-25

- Decision: keep an executed evidence harness in this repository
  ([ADR 0003](../adr/0003-keep-an-executed-harness-as-the-evidence-for-patterns.md)), revising the
  original exclusion of any proof of concept.
  Rationale: the user asked for the patterns to be right for two platforms, and three planned designs
  failed when run.
  Date: 2026-11-26

## Outcomes & Retrospective

(To be filled during and after implementation.)
