# Human Vault implementation status

Updated 2026-12-17 · Local edition 0.2.0 · Workspace schema 2

The [public demo](https://kenvesul.github.io/human-vault-project/) has a searchable preview of 26 draft nodes in five branches, 51 glossary terms, 31 cited sources and 18 related international standards. It excludes 39 [higher-risk nodes](App/demo/excluded-nodes.json) under a written checklist, and its review panel is read-only. Browsing titles leaves the workspace empty. Loading the collection adds it to the current browser. The local app retains all 65 nodes. The demo and local builds use separate output folders, offline caches and IndexedDB databases.

## Delivered local release

The local edition includes atomic IndexedDB persistence, unsaved-draft protection and private draft parking, exact displayed-revision evidence binding, bounded multipart large-archive recovery (`> 20 MiB`), idempotent no-op detection, two-pass reference-preserving import conflict resolution, AI claim re-assessment on material edits, FAIR publication v2 exports with privacy allowlists and schema validation, deterministic longest-path prerequisite graphs, per-revision BOM aggregation, pre-tokenized curation performance, responsive accessibility across `320px–1440px+`, and automated release artifact + Draft 2020-12 schema checks in CI. [Start the application](App/README.md), read the [architecture](App/docs/ARCHITECTURE.md), inspect the [JSON Schema v2 artifact](App/schema/human-vault-v2.schema.json) and [FAIR Publication Schema v2](App/schema/human-vault-publication-v2.schema.json), or use the [human-authored pilot templates](App/docs/CONTENT_PILOT.md). Fresh workspaces still start empty by design; a validated 65-node curated reference knowledge database sourced from reputable public institutions and peer-reviewed papers is bundled at [App/data/human-vault-knowledge-base.json](App/data/human-vault-knowledge-base.json) (and served for one-click import from the app UI), with every AI-distilled claim transparently marked `ai-inferred` and awaiting human review.

| Area | Implemented behavior |
|---|---|
| Domain and evidence | Shared runtime validation; explicit unknowns, confidence rationale, and source provenance; AI provenance rules (unaccepted AI claims capped at `low`, AI contributors never labelled `human`) that are errors in release data and warnings in workspaces; per-source human check (`verifiedBy`, `verifiedAt`); retained AI lineage; four derived tiers; exact-revision expert/replication attestations with optional observation dates, uncertainty, and contextual ORCID iDs; taxonomy proposal queue (`tag`, `epoch`, `sub-block`); persisted legacy ID alias ledger. |
| Analysis & curation | The review dashboard groups decisions by record, shows acceptance and citation progress, and supports search, sorting and pagination across all queues. It preserves the reviewer's place during record inspection. Additional tools include duplicate detection, prerequisite order, reverse dependents, a full-chain Bill of Materials, revision diffs and citation copying. Named reviewers can accept individual claims with a note while preserving AI lineage. |
| Revision comparison | Search and filter field changes between any two saved versions of a node. Trace current direct and indirect dependencies, distinguish pins and improvement links, and view claim decisions and attestations by revision. Preview a private draft before saving to see which claims need renewed review and which records follow the latest version. The same views work offline. |
| Storage and history | Atomic IndexedDB saves; immutable node/glossary/taxonomy revisions and source/evidence/alias records; archive/restore; stale-tab protection; one previous recovery snapshot. |
| Backup integrity and recovery | JSON and multipart downloads are checked against saved records before delivery. **Test a restore** reopens backups in memory, checks history and shows searchable node titles, record counts and warnings. It also runs from the startup error screen. A separately saved SHA-256 checksum lets readers detect a changed file. |
| Authoring | Nested claim editor with confidence rationale; inputs/outputs, tools, cues, failures, safety and success claims; glossary and taxonomy proposals; source library with rights filtering and BibTeX export; revision reader and structured diff comparison. |
| Exploration | Search with `/`, filter by branch, epoch or tier, and switch between list and graph views. Jump to a card, use arrow keys to navigate, follow a pinned revision or focus on direct connections. Drag or use Alt + arrow keys to save positions in the full graph. |
| Transfer & publication | Full version-2 JSON backups with real diagnostics; separate FAIR publication export (`CC BY 4.0` metadata + exact dependency/glossary revision manifests + tier/AI filters); formal JSON Schema Draft 2020-12 artifact; BibTeX export; previewed atomic merge with human-readable conflict identification, side-by-side field diffing, direct links to affected workspace records, and append-only conflict resolution (keep existing, adopt as new version, or import copy); legacy migration with persisted alias ledger; 20 MiB import limit. |
| Curated reference database | 65 interconnected nodes across all 7 major branches (`P`: 11, `A`: 8, `F`: 7, `M`: 12, `C`: 12, `E`: 8, `S`: 7), held in 69 revisions because two misfiled nodes moved to new IDs on 2026-12-16 (EA000001 → CB000003, EA000002 → FD000003) and their old IDs stay as archived records with aliases. The nodes cover the 10 pilot topics (R01–R10), First Aid & Emergency Care, DC & AC Electricity Production/Transformation/Safety, Electronics & Motors, Transportation & Mobility, Mechanics/Foundry/Metrology, Applied Chemistry & Food Preservation, Resilient Agriculture & Water, and Computing/Radio/Instrumentation/Cryptography; 136 Wikidata-aligned glossary concepts (137 revisions including `G-00028` v2); 55 cited primary sources and 23 international standards (ISO, IEC, EN, JCGM, ERC, WHO) recorded beside the 16 US sources they parallel but cited by no claim yet; 16 sources carry a DOI or ISBN compared against Crossref or Open Library by `npm run check:sources` (15 match), and none has yet been checked by a person (WHO, UNICEF, ACS, CDC, USDA, USGS, FAO, EPA, DOE/NREL, NASA, U.S. Navy/Army, USCG, OSHA, NIST, Library of Congress, MIT OCW & D-Lab, Eawag, CAWST, RWSN/Skat, TWDB, Aprovecho, Corning Museum of Glass, OpenStax CC BY 4.0, Smithsonian, and peer-reviewed DOIs); and 6 taxonomy proposals. Generated reproducibly via `npm run generate:kb`. |
| Local product | Introduction with "start here" records; shareable record links (`#/node/ID`, `#/node/ID/vN`); graph, editor and catalogue loaded on demand; responsive layout, skip-to-content accessibility link, unsaved-navigation guards, accessible labels and native dialogs, selected remote media, production offline application shell caching the app, schema, and reference database. |

### Citation and review updates

The reader links each citation to the Sources screen, which shows where it is used and filters by check status, DOI or ISBN, text and reuse rights. Local reviewers can record a match or a discrepancy against an existing citation. Full backups preserve these entries, including their notes. Publication exports omit the check history. The demo permits browsing these filters with check entry disabled.

Edited claims with an outdated acceptance stay pending through unrelated revisions until explicitly reviewed again. The reader and publication filters use the same claim paths as validation. The source, glossary and evidence screens load separately, and the node editor loads when a draft opens.

## Verification evidence

Run from `App` with Node 24 (`.nvmrc`) and installed Chrome:

```text
npm run check
npm run test:e2e -- --workers=2
```

- **144 unit tests passed**, including backup checksums, damaged file detection, recovery of mixed histories, draft review effects, nested field comparison, bounded word highlighting, revision-specific review history, deep prerequisite chains, complete queue pagination, graph navigation, source check history, import conflicts, selective reapproval, exact revision links, filtered demo metadata, source and standards links across upgrades from three earlier reference packs, publication redaction, AI provenance, source checking, revision identity, approval order and stale claims.
- **62 local Chrome workflows and six Pages demo workflows passed**, covering the crash screen, refused draft writes, the storage request, the content security policy, offline restore simulations, startup recovery with inaccessible storage, preservation of both saved snapshots and pending choices, private draft previews and recovery, offline revision comparison, dependency impact, review history, review filters and return navigation, pinned graph links, saved layouts, late file reads, repeated conflict inspections, source checks, discrepancy history, nested approvals, fixed revision links, missing versions, cancelled navigation, review notes and attribution, redacted exports, branch previews, private draft recovery, graph fitting, offline updates, imports, mobile layouts and the read-only demo review panel.
- Both packs validate with zero errors under the release policy. The full pack has 2,040 warnings across all revisions (1,733 claims awaiting acceptance, 268 glossary review findings and 39 explicit unknowns). The demo has 724. CI fails if any type rises above the budget in `App/scripts/warning-budget.json`. It separately flags the 16 DOI or ISBN records awaiting a named human check.
- The built-in JSON Schema validator and Ajv agree on the knowledge base and the publication export. An axe scan of the library, explorer, reader, glossary and sources screens reports no violations.
- ESLint, TypeScript (`tsc -b`), Vite production build, and offline service worker generation passed with zero errors.

## Scope limits and remaining refinements

GitHub Pages serves a static, single-user application. There are no accounts, shared database, synchronization service or AI ingestion pipeline. The app records local attestations without verifying identities, qualifications or results. Expert review of the sample collection is still outstanding.

Browser data is separate from the project folder and is tied to browser profile and origin. Export backups; unsaved forms and linked videos, papers, and evidence files are not included. Recovery holds one previous committed snapshot. Imports preserve existing history. Branches with the same logical ID and version require an explicit choice to keep the local record or append the incoming revision.

Historical node content is immutable, but unpinned dependencies and glossary references can follow newer context. Preserve a complete review backup and glossary/dependency manifest. The reader distinguishes an unreviewed AI confidence estimate from a human assessment. Workspaces imported from packs released before 2026-12-16 keep their original AI estimates in history; the current pack has none above `low`.

Chrome desktop and mobile viewport checks are complete. Physical devices, additional browser engines and screen readers remain unverified. The CI workflow runs lint, unit tests, build, artifact checks and Playwright tests on pushes and pull requests to main.

## Next sequence

1. Assign human authors, reviewers, and a maintainer; inspect topic-specific primary sources for the proposed 10-node pilot. Methodological references do not support physical claims by themselves.
2. Author the pilot under the foundation's human-only Genesis rule, preserving claim/source ledgers and exact review packages. Record actual independent evidence when available; do not infer it from software tests.
3. Resolve pilot schema and usability findings, then expand toward 100 nodes. Define public hosting, operating ownership, and contributor/source-rights arrangements.
4. Build the public API, authentication/authorization, moderated workflows, evidence storage, synchronization and operational recovery. Evaluate AI assistance on the accepted human corpus before wider use.
5. Advance institutional distribution and commercial features only when their rights and operating requirements are established.

[COMPLETION_PLAN.md](COMPLETION_PLAN.md) retains the full staged plan. [FOUNDATION.md](FOUNDATION.md) reflects the local contract and corrected evidence/identity assumptions; its original version is preserved in the documentation archive.
