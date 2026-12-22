# Human Vault local architecture

This document describes the implementation in `App`; plans are in the [roadmap](../../ROADMAP.md). The local app uses workspace schema `2`, backup envelope version `2`, and IndexedDB database version `1`; these are different version counters.

## Responsibility map

| File | Responsibility |
|---|---|
| [`src/model.ts`](../src/model.ts) | Canonical TypeScript contract, controlled vocabularies, evidence-tier names. |
| [`src/domain.ts`](../src/domain.ts) | Public domain API used by the UI, repository, transfer modules and scripts. |
| [`domain/revisions.ts`](../src/domain/revisions.ts), [`equality.ts`](../src/domain/equality.ts) | ID allocation, history grouping, pinned and latest revision lookups and shared record comparison. |
| [`revisionChanges.ts`](../src/domain/revisionChanges.ts), [`revisionImpact.ts`](../src/domain/revisionImpact.ts), [`revisionReviews.ts`](../src/domain/revisionReviews.ts) | Match saved fields using claim lineage keys, trace current prerequisite dependencies through exact revisions, and group decisions and attestations by revision. |
| [`domain/claims.ts`](../src/domain/claims.ts), [`lineage.ts`](../src/domain/lineage.ts), [`acceptance.ts`](../src/domain/acceptance.ts) | Claim paths, provenance history, material changes and explicit human acceptance. |
| [`domain/validation/`](../src/domain/validation) | Structural checks followed by history, claim, reference, graph and review validation. |
| [`domain/evidence.ts`](../src/domain/evidence.ts), [`audit.ts`](../src/domain/audit.ts) | Evidence tiers, review queue and workspace audit counts. |
| [`domain/dependencies.ts`](../src/domain/dependencies.ts), [`duplicates.ts`](../src/domain/duplicates.ts), [`legacy.ts`](../src/domain/legacy.ts) | Prerequisite chains, dependents, bills of materials, duplicate detection and migration. |
| [`src/repository.ts`](../src/repository.ts) | Asynchronous storage interface, transactional IndexedDB, isolated memory storage for tests and restore simulations, immutable-record checks. |
| [`src/transfer.ts`](../src/transfer.ts) | Public transfer API for the UI, CLI scripts and tests. |
| [`transfer/backup.ts`](../src/transfer/backup.ts), [`multipart.ts`](../src/transfer/multipart.ts), [`encoding.ts`](../src/transfer/encoding.ts) | Backup envelopes, import sessions, bounded recovery, UTF-8 sizes and SHA-256 checksums. |
| [`transfer/recovery.ts`](../src/transfer/recovery.ts) and [`recovery.worker.ts`](../src/components/backup/recovery.worker.ts) | Compare generated backups with saved records and test imports in isolated storage. |
| [`transfer/imports/preview.ts`](../src/transfer/imports/preview.ts) | Coordinates history comparison, conflict decisions, reference checks, collection merges and validation. |
| [`transfer/publication/`](../src/transfer/publication) | Selects revisions, applies privacy filters, builds FAIR manifests and validates publication packages. |
| [`transfer/citations.ts`](../src/transfer/citations.ts), [`bibtex.ts`](../src/transfer/bibtex.ts) | Collects cited source IDs and reads or writes BibTeX. |
| [`src/App.tsx`](../src/App.tsx) | Page navigation, record selection, editor transitions and save actions. |
| [`src/workspace/`](../src/workspace/) | `useWorkspace` owns IndexedDB startup, serialized commits, stale-tab detection and recovery. `useWorkspaceSummary` derives counts and evidence tiers. The shell, draft prompts, private draft storage, startup screen and field guide are separate modules. |
| [`src/routes.ts`](../src/routes.ts), [`useNodeRouting.ts`](../src/useNodeRouting.ts) | Resolve links against local revisions and the filtered reference index, handle moves, synchronize browser history and respect the unsaved-changes guard. |
| [`src/components/AiReviewPanel.tsx`](../src/components/AiReviewPanel.tsx), [`useReviewerProfile.ts`](../src/components/useReviewerProfile.ts) | Source links, review notes and the profile used for node and glossary acceptance. |
| [`NodeWorkbench.tsx`](../src/components/NodeWorkbench.tsx) and [workbench components](../src/components/workbench/) | Selection, drafts, immutable saves and review actions. The reader composes revision history, resources, procedure, dependencies and evidence. Editing loads a separate form and field groups. |
| [Revision dialog](../src/components/workbench/revisions/) | The dialog keeps its comparison pair separate from the routed reader. It loads on demand and renders plain text with bounded word highlighting. Only explicit record links navigate. |
| [`CatalogPanel.tsx`](../src/components/CatalogPanel.tsx) and [catalogue components](../src/components/catalog/) | Loads glossary, sources and evidence separately. The source catalogue links citations to the latest claims. The evidence catalogue separates the review queue from the attestation form. |
| [`src/components/ClaimEditor.tsx`](../src/components/ClaimEditor.tsx) | Claim text or explicit unknown, provenance entry and display. |
| [`catalog/reviewQueue.ts`](../src/components/catalog/reviewQueue.ts) and [`CurationQueue.tsx`](../src/components/catalog/CurationQueue.tsx) | Group pending decisions by record and work type. Search, sort and paginate all rows with view state retained in App while inspecting records. |
| [`Explorer.tsx`](../src/components/Explorer.tsx) and [graph components](../src/components/graph/) | Explorer filters and sorts records. The diagram and connection list share resolved edges. The viewport manages zoom, centering and keyboard focus. Only the full graph saves positions. |
| [`BackupDialog.tsx`](../src/components/BackupDialog.tsx) and [backup components](../src/components/backup/) | The dialog owns the current import session and commit guard. File reads, preview, resolution controls, diagnostics and exports are separate. Paused imports keep the revision they were previewed against until the user acknowledges a change. |
| [`src/components/WorkbenchMedia.tsx`](../src/components/WorkbenchMedia.tsx) | Typed media references, selected players, timestamps and external fallbacks. |
| [`src/seed.ts`](../src/seed.ts) | Empty initial workspace; optional neutral graph helper, not an installed research corpus. |
| [`src/schemaValidator.ts`](../src/schemaValidator.ts), [`scripts/verify-artifacts.mjs`](../scripts/verify-artifacts.mjs) | Draft 2020-12 JSON Schema validation and automated release artifact verification. |
| [`src/main.tsx`](../src/main.tsx), [`src/serviceWorkerStatus.ts`](../src/serviceWorkerStatus.ts), [`scripts/build-offline.mjs`](../scripts/build-offline.mjs) | Production service-worker registration, waiting update lifecycle, and generated asset cache. |

The normal write path is **editor → `useWorkspace` commit → shared validation → repository transaction → saved workspace → React state**. An import produces a candidate for this same path. The repository independently enforces validation and history retention, so correctness does not depend solely on a form's controls.

## Canonical identity and immutable history

| Identity | Contract |
|---|---|
| Node `id` | Stable logical identifier. Two-letter prefix followed by six decimal digits, then letter-plus-five-digit overflow: `PA000001` through `PA999999`, then `PAA00000` through `PAZ99999`. Decimal serial `000000` is excluded. |
| Prefix | Major in `P, A, F, M, C, E, S`, then any `A–Z` sub-block. Seven majors yield 182 prefixes. IDs allocate monotonically within a prefix, not in a global cross-branch timeline. |
| Glossary `id` | `G-` followed by at least five digits representing a positive safe integer; the UI begins with `G-00001`. |
| `revisionId` | Immutable content-revision identity. The app generates UUIDs; runtime validation requires nonempty, globally unique revision IDs across nodes and glossary rather than enforcing UUID syntax. |
| Node/glossary `version` | Consecutive integer sequence starting at 1 per logical ID, with no gaps or duplicate versions. Revision timestamps may not run backward. |
| `workspaceId` | Identity of the destination workspace, retained across saves and imports. |
| Workspace `revision` | Repository save counter used for optimistic concurrency; independent of any content version. |
| Source, source check or review `id` | Immutable record identity, unique within its collection. Sources and reviews do not have a separate version sequence. |

New node and glossary content appends a revision. Old records cannot change or disappear during a repository save. Archive and restore append revisions with the new archive state; historical references remain present. Source corrections append new source records, with explanatory notes and new claim links; review corrections likewise retain the earlier evidence.

Record equality sorts object keys recursively (ignoring omitted `undefined` optional fields) and preserves array order. Reordered JSON object properties and absent vs `undefined` optional fields are therefore equal, while a changed value, `null`, or reordered array is a changed immutable record. This comparison is not a cryptographic signature, content-addressed ID, external audit service, or defense against direct modification of browser storage.

Every save retains historical nodes, glossary revisions, sources, and reviews. Layout positions and workspace metadata can change. Latest views select the highest version before applying archive/rejection filters; archiving does not expose an earlier record as though it were current.

## Claims, sources, and controlled data

A `Claim` records `text` or an explicit `unknownReason`, `sourceIds`, origin (`human`, `ai-inferred`, `legacy`), confidence (`unknown`, `low`, `medium`, `high`), contributor, model version, and human acceptance. Unknown is represented by `text: null` with a nonempty reason. A reason is also a statement: one written by AI awaits acceptance and is held back by the publication filter, like claim text ([`awaitsAcceptance`](../src/domain/claims.ts)). Only the app's own "Not yet documented" asserts nothing. Unsupported nonempty claims produce warnings rather than fictional evidence.

A source records title, URL, kind, authors, precise locator, license/permission text, rights status, access timestamp, and notes. Its existence is not proof that it supports the linked claim. The validator checks reference existence and basic completeness, not document retrieval, source reliability, rights validity, or semantic entailment. Source URLs and evidence URLs must use HTTP(S) without embedded credentials when provided. Books may use bibliographic locators without a URL for provenance completeness.

Nodes contain input/output quantities and units as strings, glossary IDs for tools, steps with stable nested IDs, sensory cues, failure description/cause/resolution claims and severity, safety and success claims, output specifications, typed media, author, and revision notes. Quantities have no dimensional analysis or unit conversion. Glossary categories are Material, Tool, Process, and Concept; tool references must target the Tool category. Glossary entries have definition/substitution claims, aliases, regional variants, proposal state, and local maintainer attribution.

Confidence rationale (`confidenceRationale`), observed review dates (`observedAt`), measurement uncertainty (`uncertainty`), and contextual unverified ORCID iDs (`orcid`) are optional fields in schema 2 alongside taxonomy proposals (`taxonomyProposals`) and persisted legacy alias mappings (`legacyAliases`). Detailed claim-to-source applicability and signed author acceptance remain recorded outside the local app in [CONTENT_PILOT.md](CONTENT_PILOT.md).

AI origin is lineage, separate from who last edited or accepted a claim. Claims carrying model provenance must stay AI-inferred and retain prior model identifiers (replacement models append via `prior -> next`). A model is identified by its name without a trailing description in brackets, so a later revision may drop or reword that description (`Gemini 4 Neon (Reputable-Source Distillation)` → `Gemini 4 Neon`) but not the model. Across revision histories the validator tracks AI ancestry by field location, stable step/failure IDs, resource identities, and moved matching text; later human editing cannot remove the label or erase existing model provenance. Material edits to an accepted AI claim clear `acceptedBy` (and any historical carried-over acceptance on changed wording is flagged and treated as pending human review by the tier check, queue, and strict publication export). No model is called by this app.

Accepting a claim records the reviewer's name, their confidence and, as `confidenceRationale`, the note on what they checked. An optional `acceptanceId` on each selected claim identifies the decision that recorded acceptance. A carried reviewer name on a materially changed claim remains pending until a fresh decision. This also works for a reviewer checking the same claim again. The reader excludes stale decisions from its history of accepted wording. Publication snapshots remove the local decision ID and clear superseded approvals because snapshots omit earlier revisions.

### Comparing revisions

The quick summary and comparison dialog use the same field list. Steps and failures have stable IDs. Inputs and outputs match by glossary ID within their list. Unkeyed lists such as safety claims match by slot. Version numbers, timestamps, revision IDs and change notes belong to history and stay out of field comparisons.

[`previewNodeRevision`](../src/domain/revisionPreview.ts) applies the same claim acceptance rules as Save to a copy of the draft. The preview checks review history for that node, including the proposed revision, and traces incoming links in the current workspace. It shares the field comparison and dialog with the reader. Previewing does not write to the repository, change the selected revision or bypass the editor's validation.

Dependency impact uses the **current** workspace graph. A reverse traversal starts with revisions whose prerequisite follows the selected ID's latest version. It follows incoming prerequisite edges by resolved revision ID, including a pin to an older intermediate revision that still follows the selected ID. Only active latest records appear in the results. Each appears at its shortest distance. Pins directly to the selected ID and improvement links do not propagate through this traversal.

The review timeline uses effective claim decisions from the lineage checks. It counts carried acceptances separately, marks stale decisions as pending and attaches local reviews only by exact `revisionId`.

### Citation checks

The optional `Vault.sourceChecks` array stores append-only local decisions with a unique ID, source ID, reviewer name, calendar date, outcome and note. Older schema 2 workspaces can omit it. [Source status](../src/sourceStatus.ts) combines the original citation's confirmation fields with these decisions. A reported discrepancy takes precedence over any positive check on the same immutable citation. These checks leave evidence tiers and claim provenance unchanged.

Full backups round-trip the history. The [source merger](../src/transfer/imports/sources.ts) follows a remapped source ID when importing a copy. It reports skipped checks if a different citation is retained or if the same check ID has conflicting contents. Publication exports and the bundled demo omit check histories. The publication preview warns about disputed citations and strips their original confirmation from the exported copy.

## Dependency semantics and historical context

Each edge contains `nodeId`, `type`, and `version`. `version: null` follows the latest target; an integer pins a target version. Only `prerequisite` edges participate in cycle detection. The validator resolves targets to revisions and performs iterative graph traversal across the revision records. Missing targets, duplicate same-type edges, self prerequisites, and prerequisite cycles fail validation. `improves` can form feedback loops.

An active node cannot point to an archived target revision. Pinning an available earlier target is a supported way to retain a justified dependency when its latest version is archived. Active node references also prevent use of archived or rejected glossary terms.

**Immutable node content does not freeze its entire reading context.** Unpinned dependencies resolve against later workspace state. Glossary references use logical IDs and their latest entries; there is no per-resource glossary-version pin. Derived evidence/completeness can therefore change when related glossary content changes even though a node revision is immutable. For a reproducible pilot record, pin dependency versions and keep the full backup plus an external manifest naming relevant glossary revision IDs. A future publication snapshot must address these context boundaries explicitly.

The reader resolves exact pinned dependency targets (`resolveNodeRevision`), displays their pinned title/archive state, and navigates directly to the pinned version; the Explorer graph is labeled as a latest-record overview. `getPrerequisiteChain` computes iterative longest-path depths deterministically independent of edge order, and `getChainBillOfMaterials` keys usages by exact source `revisionId` and role. Graph positions are keyed by logical node ID in `vault.positions`, so moving a card creates a workspace save without a content revision. Filters and zoom are transient UI state.

The reader and the attestation form use the same selection (`id`, `version`). A null version follows the latest record. A pinned version must exist. The reader can copy either its address or a link pinned to the displayed version. The build includes only enough archived metadata to offer the correct pack before loading. Archived entries stay out of search. The demo excludes held-back IDs before generating any of this metadata.

## Validation and evidence tiers

`validateVault` checks the shape of the data before following references. Each diagnostic includes a severity, path and message. Errors block storage and export. Warnings identify gaps that a contributor can address later. The [artifact verifier](../scripts/verify-artifacts.mjs) also checks release data against the published JSON schemas, with both the built-in validator and Ajv, and holds each type of warning to a budget.

The [AI provenance rules](../src/domain/validation/provenance.ts) take a policy. Under `{ policy: 'reference' }`, used by the knowledge-base generator, the demo pack builder and the tests, an unaccepted AI claim above `low` confidence, or a claim labelled `human` whose contributor or model names an AI pipeline, is an error. Under the default `workspace` policy the same findings are warnings, because revisions are immutable and a workspace imported from an older pack must still load and save. Sources may carry `verifiedBy` and `verifiedAt`, set only when a named person has opened the source and confirmed the record; both or neither must be present. An international standard may carry `counterpartOf`, the IDs of the national sources it parallels; each must exist and differ from the standard itself. The reader lists such standards before the cited sources, and publication packages and the demo keep them whenever they keep one of those national sources. A counterpart is a pointer, not a citation: claims cite a standard only through `sourceIds`.

The domain modules import each other directly. Storage and evidence checks share [record comparison](../src/domain/equality.ts) so that a change of property order cannot invalidate a review. The domain has no dependency on the repository.

`getTier` checks an edited node independently. For a saved workspace, [the evidence calculation](../src/domain/evidence.ts) uses the validation result and its stale claim paths together. It indexes complete reviews by revision ID. Both `getRecordedTiers` and `getAuditSummary` use this calculation. A workspace-wide error keeps every tier at Draft.

1. Structural errors or failing content/provenance requirements yield **Draft**. Required coverage includes title, author, tags, steps, outputs, safety, success criteria, and step-level cues/failures; resource quantities and units must be nonempty. Asserted claims need sources, contributor, confidence, and sufficient source metadata. Referenced proposed glossary terms and legacy assertions prevent promotion.
2. Explicit unknowns are still reported as warnings during normal validation, but their warnings are suppressed for the tier's documented-field calculation. Thus **Internally consistent** can include unknown content. This label cannot establish correctness, completeness of scientific knowledge, or suitability for an experiment.
3. Expert/replication evidence counts only for an exactly matching stored node revision. An edited in-memory object cannot inherit evidence just by retaining a `revisionId`.
4. A qualifying expert record needs a nonblank reviewer, qualifications and notes, declared independence, and `approved` outcome. Expert evidence URL is optional. These are local completeness checks, not verification of expertise.
5. Replication records require a prior complete, independent expert approval for that exact revision at or before the replication timestamp. This applies to successful and unsuccessful submissions. Qualifying replication additionally needs nonblank conditions, measurements and deviations, a safe evidence URL, and independence; `successful` may grant **Physically replicated**.
6. A qualifying `changes-requested` expert record or `unsuccessful` replication caps the otherwise consistent revision at **Internally consistent**. All qualifying negatives are retained and block promotion even after another positive record. There is no resolution/supersession field for clearing a negative on the same revision. Incomplete or non-independent attestations do not enter this tier decision.

A new content revision begins with no review records attached. Neither the local app nor a backup can authenticate authors, qualify reviewers, establish genuine independence, verify linked measurements, or certify safety. The badge algorithm is narrower than the human pilot acceptance criteria.

## Storage, concurrency, and recovery

`VaultRepository` exposes `load`, `save(next, expectedRevision)`, `loadRecovery`, and `close`. `IndexedDBRepository` adds `loadUnchecked`, which returns the current workspace without validation so the startup error screen can offer it as a raw download. The default IndexedDB database is `human-vault`, version 1, with one `snapshots` object store holding `current` and `previous`. Each value is a complete workspace. The separate schema-2 payload is validated on read and write.

For each save, the repository:

1. Clones and validates the candidate before asynchronous work.
2. Opens one read/write transaction, reads and validates the stored current workspace, and compares its revision against `expectedRevision` (`null` for initialization).
3. Rejects stale expectations with `ConflictError`; checks immutable record retention and stable workspace identity; computes the next save counter and timestamp; validates the resulting workspace.
4. Writes old current to `previous` and the candidate to `current` in the same transaction. If only graph positions changed, `previous` is written only when it is empty. Only transaction completion reports success; an abort leaves both snapshots unchanged.

The UI permits only one in-flight commit per tab. A `BroadcastChannel` named `human-vault-updates` announces newer revisions to other tabs; this is a notification mechanism, not the concurrency guarantee. The transaction comparison works without it. Unsaved form transitions require explicit confirmation before discarding edits, and authors can privately park an in-progress node draft in `localStorage` (keyed by destination `workspaceId` plus a slot for each open editor, so drafts never replace one another; never included in backups or exports) while creating a missing source or glossary term. If the browser refuses that write, a warning says the draft exists only in the current tab.

`prepareImport` (and `createImportSession`) limits ordinary single-file input to `20 MiB` (`20,971,520` UTF-8 bytes); bounded multipart and large-archive recovery supports verified archives up to `128 MiB` with per-part SHA-256 checksums. Interactive conflict resolution runs a two-pass merge that remaps adopted dependency pins, copied source IDs, and ambiguous dependent/citation contexts without mutating existing records, skips incoming reviews whose targets changed or were kept local, and reports true no-op imports as `Already up to date` without rotating the recovery snapshot. Separate FAIR publication packages (`publicationVersion` 1 and 2) enforce AI exclusion filters across both nodes and glossary terms, close prerequisite chains by exact revision, support personal-identifier redaction and field allowlists, and are rejected if fed into workspace backup restore.

`MemoryRepository` implements the same save contract for tests and restore simulations. Blocked storage and invalid saved data surface as errors. Startup leaves the damaged workspace in place.

Recovery exposes the previous validated snapshot as a downloadable backup on the startup error screen. It does not rewrite a damaged current snapshot and is not an undo function. The next save that changes a record advances this single recovery slot; a save that only moves graph cards does not. If current cannot load, download its raw data, then restore a valid recovery/external file into a fresh browser profile. See the [operating workflow](../README.md).

### Backup verification and simulation

`verifyBackupExport` reads the prepared JSON or reassembles every multipart file before download. It validates the workspace, checks the revision and identity, compares the stored records and returns the SHA-256 digest of the JSON bytes. The startup error screen retains a checked copy of the previous snapshot for testing and download even if the browser's recovery slot changes. No checksum or simulation report is written to the workspace.

The simulator runs a dedicated worker per attempt. File sizes are bounded before reading. UTF-8 decoding rejects invalid bytes and preserves a single file's byte order mark for the digest. Multipart checks cover part sizes, payload hashes, assembly order, total size and the assembled hash. A checksum saved separately allows an independent byte comparison.

`simulateRecovery` takes only archive data. It previews the normal import into a new empty workspace, saves changes in a fresh `MemoryRepository`, reloads and validates the result. It checks the migrated input against the recovered records. Histories are compared by revision ID because the importer groups revisions by record. Destination workspace identity, save counter and save time belong to the temporary workspace. Only the inventory, latest node labels, diagnostics and file metadata return to the UI. Changing files or leaving the simulator terminates the worker. The live import session and its conflict decisions stay separate.

## Transfer and migration contract

Application code and scripts import from [`src/transfer.ts`](../src/transfer.ts). The implementation modules import their dependencies directly. This keeps the public exports stable and avoids circular imports.

`serializeBackup` recomputes validation and rejects any error. The version 2 envelope contains the complete workspace, export time and diagnostics. A publication package contains selected revisions and may omit private data. The backup reader rejects publication packages. A reviewer’s name and ORCID can appear in an acceptance change note. Publication redaction therefore overrides `includePrivateNotes` in both export versions. It also replaces the free text in review records (qualification, notes, conditions, deviations) with placeholders and keeps measurements and uncertainty. The preview and serialized privacy settings reflect the effective options. Free text and external links still need human inspection.

### How an import preview works

1. [Backup parsing](../src/transfer/backup.ts) checks the byte limit, identifies the format and validates the incoming workspace. A session preserves the incoming identities across repeated previews. [Multipart recovery](../src/transfer/multipart.ts) verifies and joins parts before parsing.
2. [History comparison](../src/transfer/imports/history.ts) matches records by revision ID and logical ID plus version. It also recognizes previously adopted revisions and source copies. [Conflict detection](../src/transfer/imports/conflicts.ts) builds field comparisons for the dialog. [Resolution checks](../src/transfer/imports/resolutions.ts) apply the same choices to version predictions and merges, including older branch and revision keys.
3. [Source merging](../src/transfer/imports/sources.ts) allocates or reuses copy IDs before resolving citations. It redirects incoming standards to those copies regardless of file order, leaving stored sources immutable. Workspace and publication validation share the [counterpart checks](../src/domain/validation/counterparts.ts). [Reference checks](../src/transfer/imports/references.ts) ask for explicit decisions when a kept source changes a citation or a skipped revision affects a pin. A skip can affect other dependents, so [the node plan](../src/transfer/imports/nodePlan.ts) assigns final versions after these decisions settle.
4. [The preview](../src/transfer/imports/preview.ts) merges each collection, retains local workspace metadata and layout on overlap, and validates the combined history. Rewritten nodes receive new revision IDs. [Reviews](../src/transfer/imports/reviews.ts) follow only unchanged target revisions. The UI recomputes the preview before committing through the repository.

A node that was filed under the wrong branch moves to a new ID, because the branch is part of the ID (FOUNDATION §3.8). The old ID gains an archived revision whose change note names the new ID, and `legacyAliases` maps old to new. A link to the old ID opens the new record, while a link to an exact old version (`#/node/EA000002/v1`) still opens that version. The build passes the reference aliases to the app, so these links work before the pack is loaded; the demo build leaves out aliases that name a hidden record.

Legacy migration assigns version 2 identities and records old-to-new ID mappings in `legacyAliases`. It remaps references, valid positions and media, labels legacy text with `origin: legacy`, and discards former evidence labels. Save a version 2 backup after migration so future imports can reuse the assigned identities.

A restore into an empty workspace preserves content identities and history. The destination keeps its own workspace ID and save counter. Backups include media links. Media files, unpublished form drafts and browser caches remain outside the archive.

## Offline application shell

The build script walks `dist`, hashes its assets into a cache name, and writes `sw.js`. Production `main.tsx` registers that worker after page load. Installation precaches the production assets. Navigation uses network first with cached `index.html` on network failure; known same-origin build assets use the cache. Cross-origin requests are not cached. Activation removes older Human Vault shell caches and claims clients; no forced immediate `skipWaiting` update is used.

The worker and IndexedDB have separate responsibilities. The shell makes an already initialized installation usable without a network; local edits persist through the repository. External papers, evidence, searches and videos remain remote. Development mode, an uninstalled/evicted cache, a different origin, and a fresh profile have no guaranteed offline shell. Service workers require an appropriate secure context, such as the documented loopback preview or HTTPS.

The application uses a full in-memory workspace and full-snapshot writes. After the first save it requests persistent storage in the local edition, which the browser may refuse. It does not claim demonstrated large-corpus performance, media mirroring, persistent-storage guarantees against browser eviction, or multi-device collaboration.

Production builds carry a [content security policy](../scripts/content-security-policy.ts) as a `<meta>` tag, because GitHub Pages cannot send headers. Scripts, styles, workers and requests must come from the app's own origin. Embedded YouTube players and remote video files are the only exceptions. Update that file when a feature needs another origin. [`CrashScreen`](../src/workspace/CrashScreen.tsx) wraps the app. If a screen throws or fails to load, it offers a reload and a download of the stored workspace, read without validation.

## Design grounding and remaining work

These sources guide the design. Their application below is a project design choice, not a claim of standards certification:

| Established source | Application and boundary |
|---|---|
| Wilkinson et al., [The FAIR Guiding Principles for scientific data management and stewardship](https://www.nature.com/articles/sdata201618), Scientific Data (2016) | Motivates identifiers, metadata, provenance, and explicit reuse terms. Local IDs and JSON do not supply a globally discoverable public catalog or permanent revision URLs. |
| W3C, [PROV-O: The PROV Ontology](https://www.w3.org/TR/prov-o/) (2013) | Informs separation of records, authoring/review activities, actors, sources, and timestamps. Current JSON is not an RDF/PROV-O serialization or conformance implementation. |
| W3C, [Shapes Constraint Language (SHACL)](https://www.w3.org/TR/shacl/) (2017) | The plan uses graph constraints and validation reports as design guidance. The app implements TypeScript validators, not SHACL processing. |
| National Academies, [Reproducibility and Replicability in Science](https://www.nationalacademies.org/read/25303/chapter/3) (2019) | Supports distinguishing repeatable analysis, independent data/evidence, and generalizability. The local replication tier records an attested result under stated conditions, not universal validity. |
| Kleppmann et al., [Local-first software: You own your data, in spite of the cloud](https://www.inkandswitch.com/essay/local-first/), Onward! (2019) | Informs local ownership, offline operation, portability, and longevity. The app has no collaborative synchronization; a repository interface does not solve distributed conflicts. |
| ORCID, [Does an ORCID iD assure my identity?](https://support.orcid.org/hc/en-us/articles/360006972413-Does-an-ORCID-iD-assure-my-identity) | An ORCID iD is not identity verification. Future authenticated linkage must remain distinct from qualification assessment and reviewer authorization; none is implemented locally. |

The public API/server repository, server-side authorization and validation, accounts, authenticated ORCID integration, submission/moderation queues, stable public citations, managed evidence storage, remote backup operations, and conflict-aware synchronization remain future platform work. AI source/transcript ingestion, extraction, deduplication suggestions, review queues and evaluation on human-accepted claims are also future work; provenance fields alone do not constitute that pipeline. A human-accepted, independently reviewed and replicated corpus, institutional agreements, and commercial delivery remain separate research and organizational deliverables.

Validation commands and recovery procedures are in [README.md](../README.md).
