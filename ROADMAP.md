# Human Vault — Roadmap

*Where the project stands, what comes next and why. Principles and decisions are in [FOUNDATION.md](FOUNDATION.md).*

**Updated:** 2026-12-22 · local edition 0.3.0 · workspace schema 2

The bottleneck is people and evidence, not code. The order is: prove credibility with a reviewed pilot, then harden the data model, then serve makers, then open contributions, then scale AI assistance.

## Where it stands

**Software.** A single-user, local-first web app that stores everything in the browser (IndexedDB), with immutable revisions, provenance on every claim, a prerequisite graph, one-claim-at-a-time review, source checks, validated backup and import, and FAIR publication exports. The [user guide](App/README.md) lists what it does; the [architecture](App/docs/ARCHITECTURE.md) says how. There are no accounts, shared database, synchronisation or AI pipeline yet.

**Content.**

| | Local app | Public demo |
|---|---:|---:|
| Nodes | 66 | 20 |
| Glossary terms | 158 | 52 |
| Sources (cited + related standards) | 135 | 78 |

- 65 nodes are AI drafts; PE000001 (identifying bast fibres) was written by a person and is still a draft.
- 1,726 AI-drafted claims, all `ai-inferred`: 1,673 at `low` confidence and 53 explicit unknowns. **No claim has been accepted by a named human yet.**
- 412 steps, one action each. 199 have no sensory cue yet and 280 have no failure mode. The validator lists each one.
- **One of 135 sources has been checked by a person.** All 24 DOIs and ISBNs match their registries ([source check report](App/docs/SOURCE_CHECK.md)), but a registry match is not a check (FOUNDATION §3.9).
- The demo hides 46 nodes: 45 higher-risk drafts under the written checklist in [excluded-nodes.json](App/demo/excluded-nodes.json), and PE000001 at its author's choice. Its review panel is read-only.

**Checks.** `npm run check` (lint, 152 unit tests, build, artifact verification) and 71 Playwright browser workflows run in CI on every push to `main`; the Pages deploy runs only after CI passes. The release data has zero validation errors; its 2,981 warnings (mostly claims awaiting acceptance, and steps without a cue or failure mode) are held under a budget in `App/scripts/warning-budget.json`.

**Forge.** The `forge` branch holds Human Vault Forge, a separate experiment in which AI agents check and attack the drafted claims and people make the final ruling. It reads the app's data and never writes to `main`.

## Phases

### Phase 0 — Foundation and repository (done, except two items)
Licences, README, CONTRIBUTING with the sign-off rule, CI, the static demo, honest AI labels in the data, one copy of each generated file, personal paths removed from history. **Still open:** settle the open questions as they start to block (FOUNDATION §11) and name maintainers.

### Phase 1 — Local web app (done)
React, Vite, TypeScript and Tailwind; IndexedDB behind a `Repository` interface so a server can replace it later.

### Phase 2 — Reviewed pilot (next)
Turn the ten pilot topics (R01–R10 in [CONTENT_PILOT.md](App/docs/CONTENT_PILOT.md)) into the first canonical content: every claim accepted or corrected by a named human with a written rationale, one named expert review per node, safety assessments, and at least one documented physical replication tied to an exact revision. Publish it as the first versioned release. Grow toward about 100 nodes only after the pilot's schema and review findings are resolved.

### Phase 3 — Schema 3 and Build Mode
The schema 3 additions the pilot proves necessary (FOUNDATION §5). A maker-facing Build Mode that hides IDs and provenance unless asked: prerequisite readiness, bill of materials, atomic steps with expected observations and failure explanations, safety limits and stop-work criteria, printable build sheets, offline use and replication reports.

### Phase 4 — Public platform and contributions
Server storage and validation, authentication, reviewer authorisation, contribution and moderation workflows, evidence storage and operations. The AI drafting pipeline becomes a review queue with checks for unsupported claims. Offline synchronisation and conflict handling are designed explicitly; swapping the repository alone does not solve collaboration. ORCID linking where useful, with reviewer qualifications assessed separately.

### Phase 5 — Partnerships
A DOI per release, JSON-LD export building on the Wikidata alignment, course modules, a venue for replication papers, museum, university and NGO partnerships.

### Phase 6 — Capability mapping and data services
"What can I build with what I have?": pick the tools and materials you own and see feasible projects, missing prerequisites and the safe next step, once dependency and resource data are reliable. Paid data services only once provenance is airtight.

## Next steps

In order.

1. **Start the pilot.** Name a reviewer for each of R01–R10, accept or correct every claim with a written rationale, fill in the missing cues and failure modes or confirm that they are unknown, and complete one physical replication. The steps are already split into single actions; the reviewer should check that nothing was lost.
2. **Check sources by hand.** Open each source behind the pilot claims, confirm it supports them, and record `verifiedBy` and `verifiedAt`. Read the international standards listed beside US sources and cite them only where they support a claim. The New Mexico earthen code and the US soil, compost and canning sources still have no international counterpart listed.
3. **Record AI lineage.** Store the prompt or pipeline version and the source passage for each AI-drafted claim (FOUNDATION §3.3). The model that wrote the first drafts is recorded. Later AI edits are labelled by task and date, not by exact model.
4. **Real reviewer identity.** Reviewer profiles are only a name stored in the browser. Real accounts belong to Phase 4; until then, keep acceptance local and say so.
5. **One European partner.** One content partner (experimental archaeology) and one research-data librarian, approached together once steps 1 and 2 are under way. *Outreach is paused until the maintainer restarts it.*
6. **First release.** Settle hosting (FOUNDATION §11), then archive the cleaned release on Zenodo and add its DOI to [CITATION.cff](CITATION.cff).
7. **Keep backups honest.** Run a fresh-profile restore from the [user guide](App/README.md#test-a-restore) before relying on a browser workspace.

## Known limits

- Single user; records live in one browser profile and origin. Export backups; linked videos, papers and evidence files are not included.
- Attestations are stored without verifying identity, qualifications or results.
- Unpinned dependencies and glossary references can follow newer context; keep a full review backup with its manifest.
- Checked in Chrome on desktop and mobile viewports only; other engines, physical devices and screen readers are unverified.

## What the December 2026 reviews changed

Four outside reviews (three of the repository on 15 December, one of the demo and code on 16 December) were checked against the repository.

**Adopted and done:** licence files; the AI rule changed to "AI may draft, a named human accepts" with enforceable provenance rules instead of deleting the drafts; AI self-ratings (541 `high`, 841 `medium`) and 37 AI unknowns labelled `human` fixed in the generator and blocked by the validator; seven wrong source records corrected against Crossref and Open Library; bulk acceptance replaced by one claim at a time with a note, read-only in the demo; the demo safety screen written down as a checklist; duplicate data and schema files removed; the JSON Schema validator cross-checked against Ajv; a warning budget; two misfiled nodes moved to new IDs with aliases (EA000001 → CB000003, EA000002 → FD000003); international standards listed first.

**Adopted for later:** evidence links, separate safety assessment, typed quantities and reproducibility manifests (schema 3); Build Mode; capability mapping.

**Changed:** keeping a CLA was dropped with the move to CC BY 4.0 (FOUNDATION §8). Starting the pilot with first aid and water disinfection was not adopted: they are the highest-consequence topics and need medical and public-health reviewers the project does not have yet.

**Rejected:** moving storage to Markdown files (schema 2 JSON with validation is already plain-text and diffable); adding cycle detection, build order or a graph view (all exist); a personal local-AI bridge as a priority (out of scope until there is reviewed content).

## History

- **May 2026:** first foundation document.
- **September 2026:** inspection and completion plan; local edition 0.1.0 (storage, revisions, provenance, graph, backup).
- **December 2026:** 0.2.0; public repository, licences, CI and GitHub Pages demo; the AI rule and licence decisions (15 December); four outside reviews and their fixes (15–19 December); source corrections and a person-written record (PE000001).
- **22 December 2026:** 0.3.0. Procedures split from 132 steps into 412 single actions. Dead and homepage-only source links replaced, with the claims that rest on them corrected. Six records with structural loads taken out of the demo. AI-written reasons for unknowns now need acceptance. Reviewers set their own confidence when they accept a claim. Unsaved drafts no longer replace one another, and moving graph cards no longer uses up the recovery copy.

Earlier plans and the original foundation are in the git history.
