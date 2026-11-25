---
id: 1
slug: bootstrap-the-okf-catalog-contract-and-source-to-baseline-coverage-map
title: "Bootstrap the OKF catalog contract and source-to-baseline coverage map"
kind: exec-plan
created_at: 2026-11-25T23:07:47Z
master_plan: "docs/masterplans/1-bootstrap-a-book-aligned-graphql-serving-pattern-catalog.md"
provenance:
  created_by:
    model: "claude-opus-5-5"
    harness: "claude-code"
    at: 2026-11-25T23:07:47Z
  revisions:
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-25T23:23:20Z
      mode: "implement"
      note: "Implement M1: profiles pinned at okf-profiles v0.25.0, manifest, checker, rejection fixtures, CI, local Mori registration."
    - model: "claude-opus-5-5"
      harness: "claude-code"
      at: 2026-11-25T23:30:33Z
      mode: "update"
      note: "Remove the CI workflow before the first push; CI deferred by the user."
    - model: "claude-fable-5-2"
      harness: "claude-code"
      at: 2026-11-25T23:37:04Z
      mode: "update"
      note: "Correct the application-guide count to seven."
---

# Bootstrap the OKF catalog contract and source-to-baseline coverage map

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

After this plan, a GraphQL serving pattern catalog exists in this repository and can be found through
Mori. An author can add a valid pattern and run one command, `just check-docs`, that rejects broken
metadata, broken links, missing pattern sections and stale indexes. A reader can open the source map
and see, for every source this catalog draws on, which owner keeps it and what this catalog adds:

- book passages;
- the application guides written about the book;
- upstream library sources and specifications.

Nothing in this plan writes serving guidance itself. The plan builds the shape that all later
content has to fit, and proves that shape on one real concept before anything grows.


## Progress

- [x] M1: A small profiled catalog with two bundles (`serving-patterns/` and `book-notes/`) is
      discoverable through Mori and passes `just check-docs`. Accepted 2026-11-25: two concepts pass
      strict validation, both URIs resolve with `mori path`, and eight rejection fixtures (including
      missing field, broken link, stale index, unlogged change, and direct PDF citation) fail for the
      expected reason. Evidence: `docs/validation/catalog-bootstrap.md`.
- [x] M2: The source map gives every listed source a disposition. The authoring contract defines the
      pattern shape and the book-versus-upstream rules. Local ADRs 0001 and 0002 are accepted.
      Accepted 2026-11-25: 36 source-map rows (9 book, 7 adaptation, 20 upstream, of which 6 inherited);
      every first-party URI resolves with `mori path`; `just check-docs` passes; `--complete` fails on
      the planned rows as intended; all ten rejection fixtures pass. Evidence:
      `docs/validation/catalog-bootstrap.md`.


## Surprises & Discoveries

- The v0.25.0 pattern profile requires the `getting-started` concept to be type `Navigation` at the
  bundle root, and every other pattern concept to live in a subdirectory (`pathPattern "*/**"`).
  M1 used that shape.
- A fixture that edits `mori.dhall` must re-run `dhall format`, or `dhall freeze --check` rejects the
  manifest before the check under test runs. `scripts/test-catalog-checks.py` does this.
- Scoped upstream package URIs (for example
  `mori://graphql-hive/gateway/packages/@graphql-hive/gateway-runtime`) are the registry's canonical
  form, but the installed `mori path` cannot resolve them yet. The source map uses them anyway and
  says so.
- Hive Gateway ships `@graphql-hive/router-runtime`, a runtime backed by the Hive Router query
  planner. That may answer plan 5's question about plan artifacts better than stitching delegation
  traces. The source map routes it to the operations pattern.


## Decision Log

- Decision: Rows for this repository's own book notes are added to the source map when each note is
  published, not reserved in advance as `planned`.
  Rationale: the checker requires every local source in the map to exist, which prevents citing
  notes that have not been written. Plan 2 was updated to say so.
  Date: 2026-11-25
- Decision (user): publish the repository. Seihou's `git-init` module was re-applied with
  `git.createGithub=true` and `git.initialCommit=false` (the repository already had history, and the
  module's commit step would otherwise have committed with a non-conventional message). It created
  the private `shinzui/graphql-serving-patterns` and pushed `master`. `mori.dhall` now names the
  GitHub repository.
  Date: 2026-11-25
- Decision (user): no CI for now. The workflow `.github/workflows/serving-patterns.yml` was removed
  before the first push, so nothing runs on GitHub. Run `just check-docs` and `just test-checks`
  locally.
  Rationale: the CI setup is not decided yet.
  Date: 2026-11-25
- Decision: Cite Relay's server specifications by URL with a date read. Client-runtime claims wait for
  `facebook/relay` to be added to the Mori corpus, and are recorded as gaps until then (ADR 0002).
  Rationale: Relay's source is not in the corpus, and the server specifications are the contract a
  serving pattern needs.
  Date: 2026-11-25


## Outcomes & Retrospective

Completed 2026-11-25. The catalog exists with two pinned profiles (`okf-profiles` v0.25.0), a valid
and locally registered manifest (stable ID `project_01m8ag8tmrehpbmtw8m7n92842`), and four concepts:
the getting-started entry, the authoring contract, the source map and the book validation record. One
command, `just check-docs`, enforces the shape, and ten disposable fixtures prove it rejects each kind
of breakage. The source map is a 36-row coverage boundary whose planned destinations are owned by plans
3 to 5. Durable decisions are in [ADR 0001](../adr/0001-ground-serving-patterns-in-the-book-and-upstream-sources.md)
and [ADR 0002](../adr/0002-source-relay-guidance.md).

Gaps: there is no CI. The user deferred it, and the workflow was removed before the first push. The
`unfinished coverage` fixture is weak until some row is published: today `--complete` fails on any
planned row regardless. No friction entries were recorded.


## Context and Orientation

This repository, `/Users/shinzui/Keikaku/bokuno/graphql-serving-patterns`, was created on 2026-11-25
with Seihou's `git-init` module (a local repository only, with no GitHub remote) and the
`agent-gitignore`, `exec-plan` and `master-plan` modules. It contains planning skills under
`agents/skills/`, this plan, its siblings in `docs/plans/`, and the parent MasterPlan
`docs/masterplans/1-bootstrap-a-book-aligned-graphql-serving-pattern-catalog.md`. It has no
`mori.dhall`, no catalog and no ADRs yet. Run every command below from the repository root.

Some terms used throughout:

- **Open Knowledge Format (OKF)** stores Markdown documents called *concepts*, with YAML frontmatter
  that tools validate. A folder of concepts is a *bundle*. Each bundle has generated `index.md` files
  and hand-maintained `log.md` change logs. The `okf` command line tool is installed (version
  v0.13.0.0 at planning time). Read `okf --help`, `okf validate --help`, `okf index --help` and
  `okf log --help` before using an option.
- A **profile** is a shared, versioned validation contract for a kind of bundle, written in Dhall and
  published by `mori://shinzui/okf-profiles`. Two of its profiles matter here:
  `documentation.patternCatalog` for patterns and `documentation.userDocumentation` for explanatory
  notes. The latest upstream tag on 2026-11-25 was `v0.25.0` (commit `db3e638`), checked with
  `gh api repos/shinzui/okf-profiles/tags`. Re-check before pinning, and record the date you checked.
- **Mori** is the local registry that resolves canonical `mori://` URIs to files. `mori.dhall`
  declares a project's identity, bundles, documents (*DocRefs*) and dependencies. `mori validate`
  checks it and `mori register --local` records it in the local registry only. Madoguchi's
  `mori.dhall` pins the current schema import: `mori://shinzui/madoguchi`, project-relative
  `mori.dhall`, which uses mori-schema commit `1ed7527a9132dd3f4f2251c2ab7891fadb7006e8` with hash
  `sha256:30f64b8cbeb90ab5afa76a523b05da707006bc31e886eec0aeb79e36f8b0afa1`. Using `mori schema
  upgrade` is the supported way to refresh it.

The template for everything in this plan is the Keiro business-application catalog,
`mori://shinzui/keiro-runtime-business-application-patterns` (checkout
`/Users/shinzui/Keikaku/keiro-business-applicataion-patterns`; the directory name is misspelled
upstream). Read its project-relative files `mori.dhall`, `okf/business-patterns.dhall`,
`okf/book-notes.dhall`, `scripts/check-business-patterns.ts`, `scripts/test-catalog-checks.py`,
`justfile` and `.github/workflows/business-patterns.yml`. Also read its concepts
`mori://shinzui/keiro-runtime-business-application-patterns/docs/architecture-authoring-contract`
and `…/docs/architecture-source-map`. Adapt them; do not copy their constants. Its checker
hard-codes a URI prefix, bundle names, pattern headings and a source count. All four differ here.

The catalog draws on three source layers, and keeping them apart is the point of the source map:

1. **The book.** Peter Royal, *Building Modern Business Applications* (Apress, 2023; ebook ISBN
   978-1-4842-8992-1). Its general chapters are already page-checked in the Keiro catalog's
   `book-notes/` bundle, handles DOC-1 to DOC-17, with URIs such as
   `mori://shinzui/keiro-runtime-business-application-patterns/docs/book-event-materializer`. This
   catalog's own `book-notes/` bundle is created here empty except for a validation record stub. The
   sibling plan `docs/plans/2-page-check-the-book-s-graphql-and-live-query-passages.md` fills it.
2. **Application guides written about the book.** These are in
   `mori://shinzui/event-sourcing-full-app-patterns` (checkout
   `/Users/shinzui/Keikaku/business-application-applications`), for example
   `…/docs/frontend-relay-patterns`, `…/docs/screen-data-subscription-mental-model`,
   `…/docs/screen-data-query-first-rationale`, `…/docs/subscription-flow-implementation-typescript`
   and `…/docs/ideal-platform-architecture`. They are adaptations, not book claims.
3. **Upstream runtime sources and specifications**, cited at exact revisions:
   - Hive Gateway, `mori://graphql-hive/gateway` (corpus revision `01e2ea4e` on 2026-11-25);
   - Pothos, `mori://hayes/pothos` (revision `ddd8d00c`);
   - GraphQL Yoga, `mori://graphql-hive/graphql-yoga` (revision `b15e9cbd`);
   - Grats, `mori://captbaritone/grats`, which matters only for the record of why it was not chosen;
   - the GraphQL, Apollo Federation v2, GraphQL-over-SSE and Relay specifications, by URL.

   Relay's own source is **not** in the Mori corpus. M2 decides how to cite it (see the Decision Log
   once made).

The first consumer is Madoguchi, `mori://shinzui/madoguchi/docs/initial-spec`, which already applies
many of these patterns. Treat it as an application example. It is never the authority for a book or
upstream claim.

**The book grounds the catalog. It does not bind it.** The user directed on 2026-11-25 that patterns
depart from the book where it does not fit a federated GraphQL edge over separately owned services.
The authoring contract must make that a first-class outcome (`diverges`, with reasons), not an
exception.

No local ADRs exist. Relevant cross-repository decisions:

- `mori://shinzui/keiro-runtime-patterns/okf/adrs/concepts/ADR-6` keeps one normative owner per
  topic;
- `mori://shinzui/keiro-runtime-patterns/okf/adrs/concepts/ADR-8` isolates a catalog, consumes a
  shared profile, and generates indexes;
- the Keiro catalog's ADR 0004 (`mori://shinzui/keiro-runtime-business-application-patterns`,
  project-relative `docs/adr/0004-own-book-explanations-in-a-separate-documentation-bundle.md`,
  artifact-level URI pending) sets the precedent of a separate book-notes bundle.


## Plan of Work


### M1 — A working, discoverable catalog

Pin both profiles. Write `okf/serving-patterns.dhall` importing `documentation.patternCatalog`, and
`okf/book-notes.dhall` importing `documentation.userDocumentation`, both from the same verified
`okf-profiles` tag with a Dhall integrity hash (`dhall freeze`). Read the profile source at that tag
(`profiles/documentation/pattern-catalog.dhall` and its sibling) to learn the required frontmatter
rather than assuming the Keiro catalog's older v0.20.0 shape.

Write `mori.dhall`:

- project `graphql-serving-patterns`, namespace `shinzui`;
- type `Other "Documentation"` and language `TypeScript` (the checker is TypeScript and the subject
  is a TypeScript edge);
- domains `GraphQL` and `API`;
- a repo entry with `localPath = Some "."` and no GitHub remote;
- both OKF bundles with local profile bindings;
- dependencies on the source projects named above;
- one DocRef per concept.

Mint a stable identity with `mori identity mint --write`, run `mori schema upgrade` if
`mori validate` reports a stale schema hash, and register with `mori register --local`.

Create `serving-patterns/getting-started.md` (type `Guide`). It states the catalog's purpose, its
three source layers and the book stance, and links to the Keiro catalogs for event-sourcing mechanics.
Create `book-notes/validation.md` (type `Reference`). It records the edition, the PDF location
(`mori://shinzui/event-sourcing-full-app-patterns`, project-relative `ebook.pdf`) and its SHA-256
`0a502d60ba9c1a58ac8ae871dc53def9a3d1b94ea01c01768658742271e9810b`, and states that no passages have
been checked yet. Generate the indexes with `okf index … --write --okf-version 0.2` and start each
bundle's `log.md` with `okf log add`.

Write `scripts/check-serving-patterns` (a shell wrapper) and `scripts/check-serving-patterns.ts`
(run with `bun`), adapted from the Keiro checker. They run:

- `dhall freeze --check` and `dhall type` on every Dhall file;
- strict `okf validate` per bundle with `--profile-enforce --log-enforce`;
- index regeneration in a temporary copy, failing if any index would change;
- uniqueness of each concept's `resource` URI under `mori://shinzui/graphql-serving-patterns/docs/`,
  and its match with exactly one DocRef;
- every local Markdown link resolves;
- for `type: Pattern`, the required sections (defined in M2) and a `relationship` in `supplements`,
  `diverges`, `gap`;
- optionally, given a Git base ref, that every changed concept has a change to its nearest `log.md`;
- with `--complete`, that no source-map row is still `planned`.

Add a `justfile` recipe `check-docs`, and a `test-checks` recipe for the rejection fixtures. A CI
workflow was written at first, then removed before the first push at the user's direction (CI is
deferred). The checks run locally.

Prove the shape on the one real concept before going further. In a temporary copy, delete a required
frontmatter field and confirm a nonzero exit, then break a link and confirm another. Add those
fixtures to `scripts/test-catalog-checks.py`, so the rejection behavior is itself checked. Confirm
`mori path mori://shinzui/graphql-serving-patterns/docs/getting-started` resolves to this checkout.


### M2 — Source ownership and authoring rules

Write `serving-patterns/architecture/authoring-contract.md` (type `Guide`). It defines the pattern
shape. Every `Pattern` has these sections:

- `Problem and applicability`;
- `Book principle and source layer`;
- `Upstream baseline`;
- `Serving recommendation`;
- `Alternatives and divergences`;
- `Failure and recovery`;
- `Evidence`.

Its frontmatter names the nearest baseline in a `baseline` field (a `mori://` URI or a specification
URL) and a `relationship`. The relationships mean:

- **supplements**: adds a serving decision the baseline leaves to its consumer;
- **diverges**: deliberately departs from a named baseline *or from the book*. It names the departed
  passage or source, the changed decision, when to choose it, its cost, and the guarantee it keeps;
- **gap**: a needed behavior without evidence. It gives a supported fallback and says what evidence
  would close the gap;
- **inherits**: the upstream or Keiro owner already covers the topic. This is a source-map row, never
  a pattern.

Evidence names the exact source revision and file, and labels each example as illustrative,
statically checked or executed. A cited upstream test is source evidence unless its execution in this
repository is recorded.

Book claims cite a `DOC-N` handle from this repository's or the Keiro catalog's book notes, never the
PDF directly. Upstream claims cite the corpus revision. A different language or framework from the
book's (Java, Spring, GraphQL-Java) is an implementation translation, not a divergence of principle.
Update the checker so it enforces these section names and the `baseline` field.

Write `serving-patterns/architecture/source-map.md` (type `Reference`), modelled on the Keiro source
map. It is a structured `coverage` list in frontmatter plus a readable table. Its rows are the finite
coverage boundary:

- the relevant Keiro book notes: DOC-7, DOC-8, DOC-10, DOC-11, DOC-13, DOC-14 and DOC-16, at minimum;
- the planned notes of this repository's `book-notes/` bundle;
- the seven application guides about the book (the five named in Context, plus
  `…/docs/subscription-flow-implementation` and `…/docs/service-architecture-blueprint`);
- one row per upstream area: gateway runtime and transports, federation and stitching delegation,
  gateway subscriptions, Pothos core and plugins (federation, relay, dataloader, errors, complexity,
  tracing), Yoga transports (SSE, WebSocket), persisted documents, and the four specifications.

Each row records the source URI, its layer (book, adaptation or upstream), its owner, a disposition,
a destination (a planned file path while the content children are unwritten), the state (`planned`,
`published` or `inherited`) and a one-line reason. The content children own these planned
destinations:

- EP-3 owns `composition/…`;
- EP-4 owns `reads/…` and `live/…`;
- EP-5 owns `commands/…`, `operations/…` and `examples/…`.

Use the destination file names given in those plans.

Write two local ADRs in the plain format of the Keiro catalog's `docs/adr/` (no OKF profile; do not
invent one):

- `docs/adr/0001-ground-serving-patterns-in-the-book-and-upstream-sources.md`. It records the catalog
  boundary (the serving edge only; event-sourcing mechanics stay with their owners), the three source
  layers, and the rule that the book grounds but does not bind.
- `docs/adr/0002-source-relay-guidance.md`. It chooses between asking the user to add Relay's source
  to the Mori corpus and citing relay.dev and the Relay specifications by URL with a retrieval date.
  If you choose the corpus, ask the user rather than adding it yourself, and record the URL fallback
  until it exists.

Update `README.md` with purpose, prerequisites (OKF, Dhall and `dhall-to-json`, Bun, Git, Just and,
for discovery only, Mori) and the validation commands.


## Concrete Steps

From the repository root:

```bash
gh api repos/shinzui/okf-profiles/tags --jq '.[0].name'
mori registry show shinzui/okf-profiles --full
mori registry show shinzui/keiro-runtime-business-application-patterns --full
mori registry docs shinzui/event-sourcing-full-app-patterns
okf validate --help
```

After writing the descriptors, manifest and first concepts:

```bash
dhall freeze --check okf/serving-patterns.dhall
dhall freeze --check okf/book-notes.dhall
mori validate
okf index serving-patterns --write --okf-version 0.2
okf index book-notes --write --okf-version 0.2
just check-docs
python3 scripts/test-catalog-checks.py
mori identity mint --write
mori register --local
mori path mori://shinzui/graphql-serving-patterns/docs/getting-started
```

`just check-docs` prints the checker's success line and exits 0. `mori path` prints this checkout's
`serving-patterns/getting-started.md`. Record the release check and the negative-fixture results in
`docs/validation/catalog-bootstrap.md`.


## Validation and Acceptance

From a clean checkout with the prerequisites:

- `just check-docs` passes, and regenerating the indexes changes no file;
- `python3 scripts/test-catalog-checks.py` shows the missing-field and broken-link fixtures failing as
  intended;
- `just check-docs --complete` fails while the source map still has `planned` rows, and that failure
  is expected at this stage;
- plans, ADRs and validation evidence never appear as concepts;
- Mori resolves the getting-started URI to this checkout;
- every source-map row has a disposition and a reason. Spot-check three rows against their sources:
  the live-query passage (DOC-11), the query-first guide, and the Hive Gateway subscriptions area.
  Confirm the layer and disposition are honest.


## Idempotence and Recovery

Every step is additive. Regenerate indexes rather than editing them. Run negative fixtures only in a
temporary copy. If `mori register --local` fails, keep the intended `mori://` URIs, record the exact
error in Surprises & Discoveries, and do not substitute file paths. Re-running `mori identity mint
--write` after an identity exists is a mistake: check `mori.dhall` for a `stableId` first. Do not
create a GitHub repository or push. The user decides when the repository is published.


## Interfaces and Dependencies

No prerequisite. This plan owns the profile descriptors, `mori.dhall`, the checker and its tests, the
`check-docs` and `test-checks` recipes, `README.md`, the getting-started guide, the authoring contract, the source
map, the empty `book-notes/` bundle with its validation-record stub, and ADRs 0001 and 0002. The
validation interface is `just check-docs [BASE_REF] [--complete]`. Later plans must not weaken it.
The sibling plans `docs/plans/2-page-check-the-book-s-graphql-and-live-query-passages.md`,
`docs/plans/3-document-schema-composition-and-in-process-execution-patterns.md`,
`docs/plans/4-document-query-first-read-and-live-screen-subscription-patterns.md` and
`docs/plans/5-document-mutation-and-operation-governance-patterns-and-verify-a-worked-screen.md`
consume these artifacts. Commits carry the `MasterPlan:` and `ExecPlan:` trailers; there is no
intention.
