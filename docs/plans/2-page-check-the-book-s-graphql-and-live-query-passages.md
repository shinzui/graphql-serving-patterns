---
id: 2
slug: page-check-the-book-s-graphql-and-live-query-passages
title: "Page-check the book's GraphQL and live-query passages"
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
      at: 2026-11-25T23:28:05Z
      mode: "update"
      note: "Add source-map rows per published note instead of flipping reserved rows."
    - model: "claude-fable-5-2"
      harness: "claude-code"
      at: 2026-11-25T23:43:54Z
      mode: "implement"
      note: "Implement M1 and M2: five page-checked notes, validation record, source-map rows; add chapter 15."
---

# Page-check the book's GraphQL and live-query passages

This ExecPlan is a living document. The sections Progress, Surprises & Discoveries,
Decision Log, and Outcomes & Retrospective must be kept up to date as work proceeds.
If durable project context changes, update or create ADRs in docs/adr/ in the same change.
Record friction met while implementing in the friction-log bundle as it occurs (see FRICTION.md).


## Purpose / Big Picture

After this plan, every claim the serving catalog makes about what Peter Royal's *Building Modern
Business Applications* says on GraphQL, mutations and live queries is backed by a short, rewritten
note in `book-notes/`. Each note cites the printed page and the PDF page it was checked against. A
reader can see exactly where the book stands, and where this catalog departs from it, without the PDF.
A pattern author has a `DOC-N` handle to cite instead of paraphrasing the book from memory.


## Progress

- [x] M1: Notes for the GraphQL interface constraint and the command-result passages (chapters 7, 8
      and 10) are written, checked against the PDF, and recorded in the validation record. Accepted
      2026-11-25: DOC-2 and DOC-3 pass `just check-docs HEAD`.
- [x] M2: Notes for the live-query and change-communication passages (chapter 11) and the book's
      GraphQL implementation and infrastructure (chapters 13 and 14) are written and checked. The
      validation record lists every checked page, the corrections, and the places where the book does
      not fit a federated edge. Accepted 2026-11-25: DOC-4, DOC-5 and the added DOC-6 (chapter 15) pass
      `just check-docs HEAD` (9 concepts, 41 source-map rows). Printed p. 112 was read as a page image
      (PDF page 116) and matches the extracted text.


## Surprises & Discoveries

- The book does discuss federation. Chapter 15 (printed pp. 173–175) describes Apollo Federation over
  services that each expose GraphQL, behind a router, for a query. This plan's Context, the MasterPlan
  and ADR 0001 said the book had none. ADR 0001 was corrected, and the composition patterns now have a
  book passage to diverge from (DOC-6).
- The book states the attach-before-act order only for the mutation result (p. 95). For a live query
  it points to the message-log pattern (pp. 160–161) and does not state the order. The live-screen
  patterns must state it themselves.
- A subscription tick per view change is explicitly not guaranteed (p. 141), and a notification is a
  signal to re-run the query. Both support the catalog's signal-then-reread design.
- The printed-to-PDF offset is +6, +5, +4, +4, +4, +3, 0 and 0 for chapters 7, 8, 10, 11, 12, 13, 14 and
  15. The validation record lists each range as observed.
- Chapter 14 names no subscription transport. Chapter 7 names Server-Sent Events and WebSockets and
  chooses neither.


## Decision Log

- Decision: Add a fifth note, `book-notes/federation-and-graphql-between-systems.md` (DOC-6), for
  chapter 15, and cite two pages of chapter 12.
  Rationale: chapter 15 holds the book's only words on federation and on GraphQL between systems. The
  composition patterns depart from it, so they need a page-checked handle. This is the mechanism this
  plan already gives for a passage a later plan needs.
  Date: 2026-11-25
- Decision: The source-map rows for DOC-3, DOC-4 and DOC-6 are `diverges`, and those for DOC-2 and
  DOC-5 are `supplements`. The content plans own the final disposition when they publish.
  Rationale: the validation record's "does not fit" table shows which passages the patterns depart
  from.
  Date: 2026-11-25


## Outcomes & Retrospective

Completed 2026-11-25. Five notes (DOC-2 to DOC-6) cover the GraphQL interface, mutation results, live
queries, the book's stack, and federation between systems. The validation record lists eight checked
page ranges with their offsets, twelve corrections, and seven assumptions that do not fit a federated
edge. Five source-map rows were added (41 in total). The most useful result is the corrections table:
it overturned the assumption that the book has no federation, and it shows that the book's
notification is a wake-up signal with no delivery guarantee.

Spot checks against the PDF: the live-query passage (p. 112, read as an image), the mutation success
type (p. 98), and the federation example (pp. 174–175). No PDF text is committed beyond schema names
and short phrases. No friction entries were recorded. ADR 0001 was corrected in the same change.


## Context and Orientation

This repository is a documentation catalog of GraphQL serving patterns. The bootstrap plan
`docs/plans/1-bootstrap-the-okf-catalog-contract-and-source-to-baseline-coverage-map.md` must be
Complete before this one starts. It creates the `book-notes/` OKF bundle, governed by
`okf/book-notes.dhall` (the shared `documentation.userDocumentation` profile), a stub
`book-notes/validation.md`, the `just check-docs` checker, and `serving-patterns/architecture/authoring-contract.md`.
Read the authoring contract first. It defines how book claims are cited and that the book grounds the
catalog without binding it.

Terms used here:

- An **OKF bundle** is a folder of Markdown concepts with validated YAML frontmatter, generated
  `index.md` files and a hand-maintained `log.md`.
- A **`DOC-N` handle** is the stable identifier a note carries in its `docId` field. Ask OKF for the
  next free one with `okf id next book-notes --profile okf/book-notes.dhall DOC`. Never count files to
  pick one.
- **Printed page** is the number printed on the page. **PDF page** is the physical page index in the
  file. They differ, and the offset changes within this PDF.

The book is Peter Royal, *Building Modern Business Applications: Reactive Cloud Architecture for Java,
Spring, and PostgreSQL*, Apress, 2023, ebook ISBN 978-1-4842-8992-1. The PDF is in
`mori://shinzui/event-sourcing-full-app-patterns`, project-relative `ebook.pdf`. Its local checkout is
`/Users/shinzui/Keikaku/business-application-applications`, which `mori registry show
shinzui/event-sourcing-full-app-patterns --full` confirms. Its SHA-256 must be
`0a502d60ba9c1a58ac8ae871dc53def9a3d1b94ea01c01768658742271e9810b`. If it differs, stop and record
the mismatch, because all page references assume this edition. `pdftotext` and `pdfinfo` are
installed. **Never commit the PDF, extracted text or long quotations.** Notes are concise rewritten
explanations with page citations.

The general chapters of this same edition are already checked. They are the Keiro catalog's book notes,
`mori://shinzui/keiro-runtime-business-application-patterns/docs/book-*` (DOC-1 to DOC-17), whose
validation record is `…/docs/book-validation`. Do not redo them. Read in particular:

- `…/docs/book-constraints-and-principles` (DOC-7): GraphQL and real-time updates are chosen
  constraints;
- `…/docs/book-high-level-data-flow` (DOC-8);
- `…/docs/book-command-generator` (DOC-10);
- `…/docs/book-event-materializer` (DOC-11): the preferred live query sends an initial snapshot, then
  new snapshots when results change, pp. 111–112;
- `…/docs/book-required-technologies` (DOC-13);
- `…/docs/book-implementation-translation` (DOC-14);
- `…/docs/book-adaptations` (DOC-16).

This plan adds depth only where the serving catalog needs more than those summaries give: the
mechanics of the GraphQL surface, mutation results, live queries and change communication, and the
book's own GraphQL stack. Check the Keiro validation record's corrections table before writing,
because several common misreadings are already corrected there. For example, subscriptions *can* load
initial state in the book, and success does not imply immediate visibility.

The application guides in `mori://shinzui/event-sourcing-full-app-patterns` (for example
`…/docs/screen-data-query-first-rationale`) are adaptations, not book claims. Where a guide disagrees
with the book, record both positions and attribute each correctly.

The book is a single Java, Spring and PostgreSQL application with one GraphQL service. It has no
federation, no separately owned backend services and no Relay. For each passage, note whether its
principle transfers to a federated edge, transfers with translation, or does not fit. The content
plans use these notes to justify `diverges`.

No local ADR yet covers the book layer beyond `docs/adr/0001-ground-serving-patterns-in-the-book-and-upstream-sources.md`,
created by the bootstrap. Follow it. The Keiro catalog's ADR 0004
(`mori://shinzui/keiro-runtime-business-application-patterns`, project-relative
`docs/adr/0004-own-book-explanations-in-a-separate-documentation-bundle.md`, artifact-level URI
pending) is the precedent for separate, rewritten notes.


## Plan of Work


### M1 — The GraphQL interface and command results

Extract the text of chapters 7, 8 and 10 (`pdftotext -f <first> -l <last> -layout ebook.pdf -` into
the session scratch directory, not the repository). Write two Explanation notes:

- `book-notes/graphql-as-the-interface-constraint.md`: why the book makes GraphQL and real-time UI
  updates constraints; what it puts in queries, mutations and subscriptions; how semantic mutations
  map to commands.
- `book-notes/mutation-results-and-visibility.md`: what a mutation returns; how the command generator
  reports outcomes; why acceptance and read visibility are separate.

Each note has the frontmatter the profile requires, with a `docId` from `okf id next`. Each claim cites
printed and PDF pages. Each note ends with a short "Fit for a federated edge" paragraph. Add the checked
pages to `book-notes/validation.md`, add DocRefs to `mori.dhall`, add log entries, regenerate the
indexes, and run `just check-docs`.


### M2 — Live queries, change communication, and the book's stack

Extract chapter 11 (at minimum pp. 107–114) and chapters 13 and 14. Render the live-query page (printed
p. 112) as an image and inspect it visually, because layout can garble the text there. Write:

- `book-notes/live-queries-and-change-communication.md`: initial snapshot then updates; what triggers
  an update; how the materializer communicates change; ordering and positions (pp. 107–108); rebuild
  behavior (pp. 109–114);
- `book-notes/the-books-graphql-stack.md`: GraphQL-Java, Spring and the transport for subscriptions,
  as an implementation translation, with what the book requires of any infrastructure.

Complete `book-notes/validation.md` with a table: claim, local treatment, book evidence (printed pages).
Include a section listing where the book does not fit a federated GraphQL edge over separately owned
services, with the page that shows the book's assumption. Examples: a single GraphQL service, one
command processor, and a snapshot-only live query versus query-first screens. Add one source-map row
per published note (layer `book`, owner `mori://shinzui/graphql-serving-patterns`), pointing at the
pattern that will use it. The checker requires a cited local note to exist, so rows cannot be reserved
before the note is written.


## Concrete Steps

From the repository root of this catalog, with `BOOK` set to the PDF path that Mori reports:

```bash
BOOK=/Users/shinzui/Keikaku/business-application-applications/ebook.pdf
shasum -a 256 "$BOOK"
pdfinfo "$BOOK" | grep Pages
pdftotext -f 116 -l 118 -layout "$BOOK" - | less
okf id next book-notes --profile okf/book-notes.dhall DOC
okf log add book-notes <concept-id> -m 'Add page-checked note on live queries.'
okf index book-notes --write --okf-version 0.2
just check-docs
```

`shasum` prints `0a502d60…e9810b`. The PDF page numbers above are illustrative. Find the real range by
searching the extracted text for the chapter heading, and record the printed-to-PDF offset you observe
for each chapter in the validation record.


## Validation and Acceptance

`just check-docs` passes with the four new notes. Every note has a `docId`, page citations for each
claim, and a fit paragraph. `book-notes/validation.md` names the edition, the PDF hash, every checked
printed and PDF page range, the corrections, and the "does not fit" list. A reviewer can pick any claim
in a note and find its passage on the cited page. Spot-check at least three, including the live-query
passage on printed p. 112. No PDF text beyond short phrases is committed (`git grep` for a long phrase
from the PDF returns nothing). Where the Keiro notes already cover a claim, the new note links to the
Keiro handle instead of restating it.


## Idempotence and Recovery

Extraction is read-only and goes to the scratch directory. If a note is wrong, correct it and add a
log entry. Never rewrite history. If the PDF hash does not match, stop. Do not adjust page numbers to a
different edition.


## Interfaces and Dependencies

Hard dependency: `docs/plans/1-bootstrap-the-okf-catalog-contract-and-source-to-baseline-coverage-map.md`
Complete. This plan owns the four notes and `book-notes/validation.md`. The plans
`docs/plans/3-document-schema-composition-and-in-process-execution-patterns.md`,
`docs/plans/4-document-query-first-read-and-live-screen-subscription-patterns.md` (a hard dependency)
and `docs/plans/5-document-mutation-and-operation-governance-patterns-and-verify-a-worked-screen.md`
cite the notes by `DOC-N` handle. If a later plan needs another passage, it is added here through the
same bundle and validation record. Commits carry the `MasterPlan:` and `ExecPlan:` trailers.
