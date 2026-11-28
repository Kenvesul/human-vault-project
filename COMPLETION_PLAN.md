# Human Vault — Inspection and Completion Plan

Prepared: 2026-09-20. Updated: 2026-09-26. Status: local edition 0.1.0 delivered; content pilot and later platform milestones remain open.

## Implementation checkpoint

The local sandbox now has transactional IndexedDB storage, immutable revisions, provenance-aware authoring, truthful derived evidence tiers, glossary proposals, reference management, versioned prerequisites, graph/list exploration, validated backup/import, legacy migration, recovery download, responsive forms, and a production offline shell. The new [README](App/README.md) contains setup and operating instructions.

Verification: **53 domain/storage/import tests and 12 Chrome browser workflows pass**, along with lint and the production build. The dependency audit reported zero vulnerabilities after compatible updates. A synthetic 300-record badge calculation improved from approximately 1,192 ms for the previous repeated passes to 3 ms for the consolidated pass in this environment; this is a focused computation check, not an end-to-end rendering benchmark.

Milestones 1–3 have a usable local release. Remaining refinements from their original broader bullet lists include a separate publication export, a formal machine-readable schema artifact, persisted legacy aliases, richer claim-confidence rationale, and more complete keyboard/accessibility and cross-browser review. [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md) records boundaries and next work. Milestone 4 has an outline and human-authorship/review/replication templates; the actual source-grounded corpus and human evidence are still outstanding. Milestones 5–7 have not been implemented.

The inspection baseline and code paths below describe the original prototype and are preserved as historical findings, not the current implementation.

## Recommended outcome and sequence

Complete a dependable local-first authoring and reference application first, validate it with a small human-authored corpus, then build the public contribution platform and research/commercial distribution features. This follows FOUNDATION.md while giving each stage an independently usable outcome.

Keep React, TypeScript, Vite, and Tailwind. Put the domain rules and storage behind explicit interfaces so UI work, validation, and later server work share one contract. The immediate problem is consistency and missing functionality, not the choice of frontend framework.

The full project includes software, a reviewed knowledge corpus, and an operating organization. Software milestones can be implemented and tested here. Expert approval, independent physical experiments, partnerships, and signed agreements remain real-world deliverables with named human owners.

## Original inspection baseline (2026-09-20)

Inspected FOUNDATION.md, all application source components, data/types/utilities, package/configuration files, and the README. Ran the production build, lint, and a direct fixture-validation check. Browser interaction and deployment testing are future validation work, not completed checks.

| Check | Result |
|---|---|
| Production build | Pass: `npm run build` |
| Lint | Fail: 9 errors across 4 source files |
| Initial dataset | 5 nodes and 16 glossary entries |
| Fixture ID validation | All 5 node IDs fail the current shared validator |
| Fixture evidence status | All 5 are stored as `Complete`; recalculation flags all 5 |
| Automated tests | No test script or test suite found |
| Persistence/backend | No durable storage, repository, or server found |
| Version control | Workspace is not currently a Git repository |

The existing UI implements basic node and glossary editing, graph dragging, search, connection toggling, YouTube display, and JSON download. It is a useful prototype, but it does not yet meet the foundation's local sandbox requirements.

## Original findings that determined priority

1. **Edits are lost on reload.** `App/src/App.tsx:13` initializes records in React state from fixtures. Persistence and recovery must precede real content entry.
2. **Identity rules disagree.** `App/src/components/InspectorPanel.tsx:79` generates legacy IDs and line 105 validates them; `App/src/utils.ts:35` requires the new format. Migration must update records and every reference atomically.
3. **Completeness is presented as verification.** `App/src/components/InspectorPanel.tsx:145` marks filled forms complete and line 278 labels that verified. No review or replication evidence is required.
4. **Graph integrity depends on the editing route.** The connection toggle checks cycles, but the form save path in `App/src/App.tsx:57` does not. All writes need the same domain validation.
5. **History is destroyed.** `App/src/App.tsx:63` replaces records; line 79 deletes nodes and removes dependent links. Both conflict with immutable versions and preserved citations.
6. **Export gives false assurance.** `App/src/components/JsonExporter.tsx:29` hard-codes `integrityCheck: "PASS"`. There is no import, checked-in schema, migration envelope, or complete backup contract.
7. **Core knowledge fields are absent.** `App/src/types.ts` lacks provenance, explicit unknown reasons, structured cues, failure causes/resolutions, safety and output criteria, versioning, and typed feedback edges. Quantities, units, and tool/material distinctions also need modeling.
8. **Demonstration content is not a seed corpus.** Fixtures have no claim-level provenance or review records. One internal mismatch maps Copper Smelting's output to the Bronze Alloy glossary entry. Preserve examples as visibly unreviewed fixtures; do not carry their `Complete` flags into the new system.
9. **Essential interface work remains.** Prerequisite chips can remove links when clicked; graph navigation is mouse-oriented; narrow-screen layout and dialog focus behavior need work. Alternate step videos and seeks to zero are incomplete.

## Milestone 1 — Domain contract and truthful evidence states

Deliverables:

- Record small architecture decisions: glossary IDs, logical node versus revision identity, dependency revision references, content versus graph-layout storage, and schema versioning.
- Proposed glossary default: retain `G-00001` to minimize unnecessary migration. Centralize allocation and validation rather than scattering formats through components.
- Implement the confirmed foundation schema: claims and sources; confidence with rationale; explicit unknowns; sensory cues; failure causes and resolutions; safety warnings; success conditions; output specifications; polymorphic media; glossary aliases and regional variants.
- Add typed tool/material/process references, quantities and units where known, and explicit unknown explanations where they are not known. Keep controlled vocabularies and proposal states centralized.
- Separate four evidence tiers from completeness and hazard information. Automated checks can establish only structural consistency. Human review and physical replication require evidence records bound to a particular revision.
- Preserve AI origin, model version, source links, and human acceptance as separate facts. Human acceptance must not erase AI origin.
- Implement shared, deterministic validation for IDs, duplicates, references, required data/unknown reasons, prerequisite cycles, and allowed transitions. Permit feedback cycles only on the separate `improves` relation.
- Migrate legacy IDs and references together. Preserve originals/aliases for traceability, handle collisions explicitly, and reject the excluded decimal serial `000000`.

Completion gate: representative valid and invalid fixtures exercise every integrity rule; every write route uses the same validator; no field-completeness check can grant expert-reviewed or replicated status.

## Milestone 2 — Durable storage, history, and recovery

Deliverables:

- Build a small asynchronous Repository interface and IndexedDB implementation with transactional saves and schema migrations.
- Store immutable content revisions, source records, glossary revisions, review/proposal records, and separate layout preferences. Use archive/supersede operations and preserve historical references.
- Prevent silent overwrites between browser tabs; detect stale writes and surface recoverable storage errors.
- Add a versioned full-backup format and a separate publication export where their purposes differ. Include actual validation diagnostics and all data required for a lossless restore.
- Implement import preview, duplicate/conflict reporting, legacy migration, and an atomic commit. Failed imports must leave the previous workspace intact.
- Make save state and backup/recovery actions visible. Include documented browser-storage limitations and recovery instructions.

Completion gate: create/edit/reload retains records and layout; history remains readable; export into a fresh workspace restores references, provenance, revisions, and proposals; malformed imports and failed transactions cause no partial writes.

## Milestone 3 — Complete the local product

Deliverables:

- Refactor the large inspector into focused editor, reader, evidence, and history views using the shared domain contract.
- Complete node authoring, glossary proposals, source management, explicit unknowns, revision comparison, and local review recording. Clearly distinguish locally recorded attestations from server-authorized reviewer actions.
- Make prerequisite clicks navigate; give link changes deliberate controls. Add prerequisite-chain inspection, graph fit/reset, useful placement, filtered edges, and search that reveals results.
- Provide graph and list views, readable evidence badges, responsive detail panels, keyboard navigation, accessible forms/dialogs, pointer capture, and reduced-motion support.
- Complete media handling, including source changes between steps, zero-second seeking, and readable external-source/search fallbacks.
- Add an offline application shell and locally available essential assets. Remote media can remain unavailable offline with an explicit fallback.
- Replace the template README, reconcile visible branding/version labels, and provide setup, editing, backup, and troubleshooting instructions.

Completion gate: core authoring, glossary, search, graph/list, history, and backup workflows pass browser checks on desktop and a narrow viewport, including keyboard-only use and offline reload after initial installation/load.

**Milestones 1–3 produce the first complete release:** the local sandbox promised by FOUNDATION.md. Build, lint, domain tests, storage/import integration tests, and essential browser workflows must pass before calling this release complete.

## Milestone 4 — Scientific content pilot and Genesis corpus

Deliverables:

- Prepare a source registry, citation conventions, authorship/originality checklist, review rubric, and replication-report template.
- Build a proposed dependency outline for the first 10 primitive-technology nodes. Collect primary papers, institutional technical reports, museum research, and appropriate government references for human authors; record applicability and source rights separately.
- Have human authors and qualified reviewers write and assess the first 10 nodes under the foundation's human-only Genesis rule. Do not substitute generated procedural text for that corpus.
- Record exact revisions, materials/substitutions, conditions, measurements, uncertainty, deviations, failures, and evidence for independent build attempts.
- Use the pilot to correct schema gaps before expanding to approximately 100 P/F-branch nodes. Document unresolved contradictions rather than silently choosing a claim.

Completion gate: each canonical claim has traceable support and human acceptance; review badges have qualifying records; replication badges have independent evidence for the referenced revision. The 10-node pilot must pass before scaling authoring effort.

## Milestone 5 — AI assistance after the content pilot

Deliverables:

- Add source/transcript ingestion, candidate extraction, duplicate suggestions, and evidence-linked completeness suggestions behind replaceable provider adapters.
- Preserve source locations and model/version information. Keep all extracted claims and suggested taxonomy changes in a human review queue.
- Evaluate on the human-authored pilot: citation accuracy, unsupported-claim rate, handling of unknowns, and reviewer correction effort.
- Use deterministic software for structural checks. Route scientific disagreement to qualified reviewers; an AI consistency result cannot settle conflicting evidence.

Completion gate: AI output cannot publish itself or promote a node to expert-reviewed/replicated, and evaluation results justify any expansion beyond a small pilot.

## Milestone 6 — Public platform and community contributions

Deliverables:

- Implement the API Repository, server-side domain validation, a transactional database, media/evidence storage, and controlled data migration.
- Add contributor accounts, authentication, permissions, contribution queues, taxonomy proposals, comments, replication reports, and moderation/audit history.
- Design offline synchronization, stale-edit conflicts, duplicate identities/IDs, and retry behavior explicitly. A Repository abstraction reduces coupling; replacing one class does not itself solve collaboration.
- Support the chosen contributor identity model through established authentication libraries. Stage additional key methods behind an interface; define recovery before launch.
- Authenticate ORCID linkage and separately record reviewer qualifications and maintainer authorization.
- Add staging, deployment configuration, backup/restore drills, monitoring, rate limits, secrets management, authorization tests, and an operational runbook.

Completion gate: a contributor can submit a revision, an authorized reviewer can assess it, the public can inspect its history/evidence, and unauthorized publication or tier promotion is rejected by the server. Restore and deployment rollback must be demonstrated.

Dependencies to resolve before launch: hosting/budget, operating maintainer, reviewer roster, contributor terms, content/source rights process, and moderation ownership. These do not block the local software milestones.

## Milestone 7 — Institutional and commercial readiness

Deliverables:

- Stable public revision citations, release manifests, documented dataset exports/API, attribution and rights metadata, and curriculum/module packaging.
- Translation-ready content and glossary workflows, institutional pilot documentation, and partner onboarding materials.
- Versioned commercial dataset delivery and entitlements when actual licensing terms and a customer need exist.
- Prepare contributor-agreement, governance, licensing-FAQ, and commercial-contract requirements for the operator and appropriate legal review. Track software and content licenses separately.

Completion gate: an institution can cite and reproduce access to a specific release; delivery honors the agreed rights and access rules. Signed partnerships, legal entity formation, funding, and commercial sales are organizational outcomes, not automatic consequences of shipping software.

## Scientific and technical grounding

These sources guide the proposed design; the implementation choices below are project recommendations rather than claims that the publications mandate a particular stack.

| Primary source | Application to Human Vault |
|---|---|
| Wilkinson et al., [FAIR Guiding Principles](https://www.nature.com/articles/sdata201618), Scientific Data (2016) | Persistent identifiers, searchable metadata, qualified references, provenance, and explicit reuse terms. Start with these fields in the JSON contract; publish stable revision URLs in the server phase. |
| W3C, [PROV-O](https://www.w3.org/TR/prov-o/) | Connect claims and revisions to sources, authoring/review activities, responsible actors, and timestamps. Compatible concepts can be represented in TypeScript/JSON without adding an RDF service now. |
| W3C, [SHACL](https://www.w3.org/TR/shacl/) | Use explicit graph constraints and structured validation reports. Implement the relevant principles in deterministic validators for the current JSON model. |
| National Academies, [Reproducibility and Replicability in Science](https://www.nationalacademies.org/read/25303/chapter/3) (2019) | Distinguish replication from generalization. Store conditions, exact versions, deviations, and unsuccessful attempts; one successful build is evidence under recorded conditions. |
| Kleppmann et al., [Local-first software](https://www.inkandswitch.com/essay/local-first/), Onward! (2019) | Prioritize offline operation, user ownership, portability, and longevity. Treat verified restore as part of the product; design collaboration conflicts separately. |
| ORCID, [Does an ORCID iD assure my identity?](https://support.orcid.org/hc/en-us/articles/360006972413-Does-an-ORCID-iD-assure-my-identity) | ORCID states that it is not an identity-verification system. Use authenticated linkage plus separate qualification and authorization records. |

Foundation corrections applied on 2026-09-26: replace the ORCID identity-verification claim; separate expert review from any safety assessment; bind replication evidence to revisions and recorded conditions. Also clarify that seven allowed major letters permit 182 prefixes, while 676 requires 26 majors, and that lexicographic IDs preserve allocation order within a prefix rather than global creation order.

## Efficient execution and verification

- Freeze the small domain contract first. Then parallelize persistence/import work and editor/exploration work against shared interfaces; keep one integration owner.
- Preserve the existing stack and useful UI. Split components where required by the new behaviors instead of rebuilding the entire application.
- Use deterministic checks for integrity. Introduce paid AI ingestion, distributed collaboration, and commercial delivery only at their milestones.
- Add high-value regression tests alongside each domain/storage change: migrations, immutable revisions, cycles, broken references, tier rules, import rollback, and complete backup round trips.
- Use focused browser tests for user journeys, not broad tests of low-impact styling. Measure graph behavior with a realistic synthetic dataset before choosing a new graph renderer.
- Establish version control and reproducible package scripts at implementation kickoff. Add CI once a remote repository is selected; local checks work beforehand.
- Maintain a milestone checklist with evidence of completion. Re-estimate effort after the first schema/persistence slice; public-platform and corpus dates depend on contributor availability and deployment decisions.

First implementation slice: one migrated draft node with provenance and explicit unknowns, edited through the UI, saved as an immutable IndexedDB revision, surviving reload, and restored from a validated backup. This exercises the riskiest contracts before scaling the rest of the application.
