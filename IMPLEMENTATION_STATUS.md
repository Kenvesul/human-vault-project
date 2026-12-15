# Human Vault implementation status

Updated 2026-12-14 · Local edition 0.2.0 · Workspace schema 2

## Delivered local release

The local edition includes atomic IndexedDB persistence, unsaved-draft protection and private draft parking, exact displayed-revision evidence binding, bounded multipart large-archive recovery (`> 20 MiB`), idempotent no-op detection, two-pass reference-preserving import conflict resolution, AI claim re-assessment on material edits, FAIR publication v2 exports with privacy allowlists and schema validation, deterministic longest-path prerequisite graphs, per-revision BOM aggregation, pre-tokenized curation performance, responsive accessibility across `320px–1440px+`, and automated release artifact + Draft 2020-12 schema checks in CI. [Start the application](App/README.md), read the [architecture](App/docs/ARCHITECTURE.md), inspect the [JSON Schema v2 artifact](App/schema/human-vault-v2.schema.json) and [FAIR Publication Schema v2](App/schema/human-vault-publication-v2.schema.json), or use the [human-authored pilot templates](App/docs/CONTENT_PILOT.md). Fresh workspaces still start empty by design; a validated 65-node curated reference knowledge database sourced from reputable public institutions and peer-reviewed papers is bundled at [App/data/human-vault-knowledge-base.json](App/data/human-vault-knowledge-base.json) (and served for one-click import from the app UI), with every AI-distilled claim transparently marked `ai-inferred` and awaiting human review.

| Area | Implemented behavior |
|---|---|
| Domain and evidence | Shared runtime validation; explicit unknowns, confidence rationale, and source provenance; retained AI lineage; four derived tiers; exact-revision expert/replication attestations with optional observation dates, uncertainty, and contextual ORCID iDs; taxonomy proposal queue (`tag`, `epoch`, `sub-block`); persisted legacy ID alias ledger. |
| Analysis & curation | Topological prerequisite build-chain inspection, reverse dependents, full-chain Bill of Materials (BOM) aggregator, structured revision diffs, one-click citation copy, deterministic near-duplicate detector, workspace integrity/audit dashboard, and human review queue for accepting AI-inferred claims while preserving AI lineage. |
| Storage and history | Atomic IndexedDB saves; immutable node/glossary/taxonomy revisions and source/evidence/alias records; archive/restore; stale-tab protection; one previous recovery snapshot. |
| Authoring | Nested claim editor with confidence rationale; inputs/outputs, tools, cues, failures, safety and success claims; glossary and taxonomy proposals; source library with rights filtering and BibTeX export; revision reader and structured diff comparison. |
| Exploration | Search (`/` shortcut), branch/epoch/evidence-tier filters, archived records, list/graph views, deliberate dependency edits, pinned-version navigation, graph edge filters, chain highlighting, custom drag positioning, zoom, and layout reset. |
| Transfer & publication | Full version-2 JSON backups with real diagnostics; separate FAIR publication export (`CC BY 4.0` metadata + exact dependency/glossary revision manifests + tier/AI filters); formal JSON Schema Draft 2020-12 artifact; BibTeX export; previewed atomic merge with human-readable conflict identification, side-by-side field diffing, direct links to affected workspace records, and append-only conflict resolution (keep existing, adopt as new version, or import copy); legacy migration with persisted alias ledger; 20 MiB import limit. |
| Curated reference database | 65 interconnected nodes across all 7 major branches (`P`: 11, `A`: 8, `F`: 6, `M`: 12, `C`: 11, `E`: 10, `S`: 7) covering the 10 pilot topics (R01–R10), First Aid & Emergency Care, DC & AC Electricity Production/Transformation/Safety, Electronics & Motors, Transportation & Mobility, Mechanics/Foundry/Metrology, Applied Chemistry & Food Preservation, Resilient Agriculture & Water, and Computing/Radio/Instrumentation/Cryptography; 136 Wikidata-aligned glossary concepts (137 revisions including `G-00028` v2); 55 verified primary sources (WHO, UNICEF, ACS, CDC, USDA, USGS, FAO, EPA, DOE/NREL, NASA, U.S. Navy/Army, USCG, OSHA, NIST, Library of Congress, MIT OCW & D-Lab, Eawag, CAWST, RWSN/Skat, TWDB, Aprovecho, Corning Museum of Glass, OpenStax CC BY 4.0, Smithsonian, and peer-reviewed DOIs); and 6 taxonomy proposals. Generated reproducibly via `npm run generate:kb`. |
| Local product | Responsive layout, skip-to-content accessibility link, unsaved-navigation guards, accessible labels and native dialogs, selected remote media, production offline application shell caching the app, schema, and reference database. |

## Verification evidence

Run from `App` with Node 24 and installed Chrome:

```text
npm run generate:kb
npm run check
npm run test:e2e -- --workers=2
```

- **60 domain, repository, and transfer unit tests passed** (including prerequisite chains, BOM aggregation, revision diffs, taxonomy proposals, legacy aliases, confidence rationale, ORCID validation, near-duplicate detection, FAIR publication export, BibTeX export, curated 65-node KB upgrade validation, and import conflict inspection/resolution).
- **14 Playwright Chrome E2E workflows passed**: durable drafts/history, glossary and sources, fresh-workspace restoration, legacy migration, invalid import, offline save/reload, mobile layout, stale tabs, desktop runtime, unsaved navigation, branch allocation and archive/restore, form cycle rejection, one-click loading of the 65-node reputable knowledge database, and end-to-end import conflict inspection, workspace navigation, side-by-side comparison, and new-version adoption.
- ESLint, TypeScript (`tsc -b`), Vite production build, and offline service worker generation passed with zero errors.

## Scope limits and remaining refinements

This is a single-user browser application. It has no server, accounts, authenticated reviewer authority, public publication, collaboration/sync, external evidence store, AI ingestion, or deployed website. Names, qualifications, independence and results in local evidence records are attestations; the app does not verify them. Structural consistency is not scientific correctness or safety certification.

Browser data is separate from the project folder and is tied to browser profile and origin. Export backups; unsaved forms and linked videos, papers, and evidence files are not included. Recovery holds one previous committed snapshot. Imports merge append-only history; they do not undo changes or reconcile independent branches with colliding logical IDs.

Historical node content is immutable, but unpinned dependencies and glossary references can follow newer context. Preserve a complete review backup and glossary/dependency manifest. Schema 2 has no dedicated confidence rationale, structured measurement uncertainty, publication manifest, or negative-review resolution. The pilot templates record these outside the application until a tested schema extension is justified.

The original milestone list also proposed a separate publication export, machine-readable schema artifact, persisted legacy alias map, broader taxonomy proposals, and deeper prerequisite-chain inspection. These remain refinements. Chrome desktop/mobile-viewport checks are complete; physical-device, additional-browser, screen-reader and full keyboard-accessibility audits remain unverified. The repository is on GitHub with CI (lint, unit tests, build, artifact checks and Playwright end-to-end tests) on every push to main.

## Next sequence

1. Assign human authors, reviewers, and a maintainer; inspect topic-specific primary sources for the proposed 10-node pilot. Methodological references do not support physical claims by themselves.
2. Author the pilot under the foundation's human-only Genesis rule, preserving claim/source ledgers and exact review packages. Record actual independent evidence when available; do not infer it from software tests.
3. Resolve pilot schema and usability findings, then expand toward 100 nodes. Define public hosting, operating ownership, and contributor/source-rights arrangements.
4. Build the public API, authentication/authorization, moderated workflows, evidence storage, synchronization and operational recovery. Evaluate AI assistance on the accepted human corpus before wider use.
5. Advance institutional distribution and commercial features only when their rights and operating requirements are established.

[COMPLETION_PLAN.md](COMPLETION_PLAN.md) retains the full staged plan. [FOUNDATION.md](FOUNDATION.md) reflects the local contract and corrected evidence/identity assumptions; its original version is preserved in the documentation archive.
