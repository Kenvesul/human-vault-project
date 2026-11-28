# The Human Vault — Foundation Document

*Living document. Captures decisions made, principles agreed, and questions still open. Update as choices are locked in.*

**Last revised:** 2026-05-30
**Status:** Pre-seed. Architecture and positioning being locked down before content seeding begins.

---

## 1. Vision

The Human Vault is a structured, dependency-mapped knowledge base of human tool-making and physical-engineering knowledge, spanning primitive technology through advanced computation. Each entry is an explicit node listing exact material inputs, tools, processes, step-level failure modes, sensory cues, and replication evidence.

The project has two faces, and the order matters:

**Primary face — Practical & Educational.** A working reference for makers, students, educators, NGOs, off-grid communities, and the appropriate-technology movement to actually build things: simple solar water heaters, earth-cooling food stores, lever and pulley load systems, hand tools, basic forges, low-cost agricultural implements. Real recipes that work, with prerequisite chains so a user knows what they need to build first.

**Secondary face — Causal Dataset.** Because the data is structured (typed inputs, explicit dependencies, step-level failure modes and sensory cues), it doubles as a high-quality corpus for training embodied AI agents on physical causality, troubleshooting, and procedural reasoning. This is a revenue stream and a research contribution, not the headline.

**Why the order matters:** The maker framing has a real funded ecosystem (cultural preservation grants, sustainability foundations, educational institutions, NGOs in the appropriate-technology space). Leading with it gives the project legitimacy, contributors, and funding paths that the AI-data framing alone does not. The data quality serves both audiences from the same well.

---

## 2. Audiences

| Audience | What they want | How they engage |
|---|---|---|
| Makers, hobbyists, homesteaders | Working recipes with parts lists and replication evidence | Browse, build, comment with results |
| Educators (secondary, university) | Citable, curated curriculum modules | License course packages, assign student projects |
| Students, researchers (history of tech, archaeology, materials, anthropology, engineering) | Citable contributions, publication credit, structured data to query | Contribute nodes, verify replications, co-author replication papers |
| NGOs, appropriate-tech orgs | Field-deployable instructions, translation-ready | Use, translate, contribute field reports |
| Cultural preservation / resilience community | Long-term archive of know-how | Donate, advocate, contribute regional knowledge |
| AI research labs and data buyers | Causally-structured, provenance-tagged procedural data with failure modes and sensory cues | License the dataset under commercial terms |

---

## 3. Core Architectural Principles

These are locked in.

### 3.1 Dependency graph
Knowledge is organized as a directed graph of nodes where edges represent "X is a prerequisite for Y." Strictly acyclic for prerequisite edges; a second edge type ("improves" / "feedback") is permitted for nodes that loop back to refine earlier ones, but does not count as a prerequisite for ordering or unlocking.

### 3.2 Glossary separation (normalization)
Materials, tools, processes, and specialized terms live in a separate glossary table. Nodes reference glossary entries by ID, never by free-text name. This is non-negotiable — it's what makes the data queryable and translation-friendly.

### 3.3 Provenance is mandatory
Every knowledge claim in a node — a step description, a failure mode, a sensory cue, a safety warning — must carry a provenance record: source type (video, paper, comment, field report, expert testimony, ai-inferred), source identifier, and confidence band. **AI-inferred claims are always visibly second-class** and require human acceptance before they appear in the canonical record. There is no invisible AI authorship anywhere in the dataset.

### 3.4 "Unknown" is a first-class value
Empty or explicitly-unknown fields are more valuable than fabricated ones. The pipeline rewards refusal. A node that says `sensory_cue: null, reason: "no clear audio cue in available sources"` is correct; a node that confabulates a cue is corrupt data.

### 3.5 Dropdown discipline with a proposal path
Taxonomy fields (epoch, tags, materials, tools, categories) are populated only from dropdowns to prevent semantic drift. But contributors can propose new dropdown values through an in-UI "propose new term" flow, which enters a pending queue for maintainer review. This prevents both drift and bootstrap deadlock.

### 3.6 Versioning, never delete
Nodes have `version` and `superseded_by` fields. Corrections create new versions; old versions persist (read-only) so graph links and external citations never rot.

### 3.7 Polymorphic media source
Video / image / audio references use a polymorphic source field. YouTube is the day-one provider, but the schema accommodates self-hosted clips, Internet Archive links, museum/university partner embeds, and a fallback "search query" mode (for nodes where we can't link a specific source but want the user to find one).

### 3.8 ID system
`[Major Category Letter][Sub-Block Letter][6-char serial]` — eight characters, no separator. E.g., `PA000001`.

- **Char 1 — Major category:** one of P, A, F, M, C, E, S (as defined in the original spec). Allowlist; expands only by maintainer approval. Max 26 majors.
- **Char 2 — Sub-block:** A–Z. Together the two letters identify the sub-category (e.g., `PA` = Primitive → sub-block A). 26 × 26 = 676 possible prefixes.
- **Chars 3–8 — serial**, counted in two phases:
  - Phase 1 (decimal): `000001` → `999999` (999,999 IDs)
  - Phase 2 (overflow): the first serial character becomes a letter, the rest stay decimal — `A00000`→`A99999`, `B00000`→`B99999`, … `Z00000`→`Z99999` (26 × 100,000 = 2,600,000 IDs)
  - Capacity per prefix: ~3.6 million records. Total across 676 prefixes: ~2.4 billion.

**Nice property:** because ASCII digits sort before letters, a plain string sort puts IDs in creation order — no custom sort logic needed.

**Validation regex (see `validateNodeId` in `App/src/utils.ts`):**
`^[PAFMCES][A-Z](\d{6}|[A-Z]\d{5})` followed by end-anchor. Phase 1 is the 6-digit branch; phase 2 is the letter-plus-5-digits branch.

**Migration from old scheme:** the former hyphenated `P-A00001` form maps directly to `PA000001` (drop the hyphen, widen the counter from 5 to 6 digits).

**Glossary IDs** keep their own scheme. NOTE: there is a pre-existing inconsistency to resolve — the original spec used `GLOS-T0043` / `GLOS-M0012`, but the current `types.ts` uses `G-XXXXX` (e.g. `G-00001`). Pick one before glossary seeding begins.

### 3.9 Sourcing & licensing hygiene
Every definition, description, and claim that enters the Vault must be license-clean for both CC-BY-NC distribution and commercial sublicensing. Sources fall into three tiers.

**Reuse-OK (public domain / CC0 / permissive).** Text may be adapted or quoted with attribution.
- **Wikidata (CC0)** — primary source for *structured* glossary data: canonical names, aliases, subclass / part-of relationships, cross-identifiers, short descriptions. Queryable via SPARQL or REST.
- **Getty Art & Architecture Thesaurus (AAT)** — controlled vocabulary for materials, tools, and processes (open attribution license). Good for canonical terminology and disambiguation.
- **Public-domain & government works** — field/survival/engineering manuals, USDA / NIST, Smithsonian open-access, pre-public-domain encyclopedias and trade manuals.

**Reference-only (copyleft / ShareAlike).** May be read to learn facts; never copied or closely paraphrased.
- **Wikipedia, Wiktionary (CC BY-SA).** ShareAlike is incompatible with CC-BY-NC + commercial licensing — copying or light rewording would contaminate the dataset's license and break the commercial path. Facts learned here must be re-expressed in fully original wording.

**Original (the default).** Glossary definitions and node text are authored originally under the project's license, informed by multiple sources, with those sources recorded in the provenance field. Preferred path: best quality, consistent voice, zero licensing risk.

Rule of thumb: *facts are free, expression is not.* Learn anywhere; copy only from the reuse-OK tier; write original wherever possible. Because LLMs can regurgitate source phrasing verbatim, AI-drafted definitions get a human **originality** check, not just a correctness check, before acceptance.

---

## 4. AI vs Human Division of Labor

**AI does janitorial work. Humans make all knowledge claims.**

| AI can | AI cannot |
|---|---|
| Transcribe video and audio | Originate a knowledge claim that appears in canonical text |
| OCR documents and old manuals | Decide taxonomy or create new categories autonomously |
| Extract candidate sensory cues and failure modes from sources for human review | Mark a node verified |
| Suggest prerequisite links between nodes | Decide between conflicting expert testimonies |
| Detect duplicates and near-duplicates | Auto-publish anything to the canonical dataset |
| Flag incomplete or inconsistent nodes | Moderate community disputes |
| Propose new glossary entries with evidence | Approve glossary entries |
| Distill structured data from filtered community comments | Decide what's worth distilling |
| Run completeness and consistency checks | |

Every AI-generated artifact carries a `source_type: "ai-inferred"` tag and a `model_version` field, and lives in a pending state until a human accepts it.

### Pre-2023 corpus + channel whitelist
For video distillation, the source pool is biased toward content predating widespread AI-generated content (rough cutoff: pre-2023), and further filtered to a curated whitelist of trusted channels and institutional archives (Primitive Technology, Townsends, How To Make Everything, museum demonstrations, university archive footage, regional craft channels). The date filter is the coarse first pass; channel reputation is the real filter.

### Comment distillation
Community comments (on partner videos and on the platform's own nodes-as-tried-by-users) are filtered before any AI sees them: like ratio, comment age, creator response, presence of multiple corroborating comments, and absence of dispute replies. Raw comments are never fed to a distiller.

---

## 5. Data Schema — Confirmed Additions

The current `src/types.ts` is a good base. The following changes bring it back in line with the spec and lock in the principles above. To be implemented before content seeding begins.

- **Provenance record** on every claim-bearing field (steps, failure modes, sensory cues, safety warnings). Shape: `{ source_type, source_id, confidence, contributor_id, reviewed_by? }`.
- **Structured sensory cues** per step: `{ visual?, auditory?, tactile?, olfactory?, kinesthetic? }` instead of a single string.
- **Failure modes** carry `cause` and `resolution` (currently only description + criticality).
- **Node-level fields restored from spec:** `safety_warnings[]`, `success_conditions[]`, `output_specification`.
- **Versioning fields:** `version`, `superseded_by`, `created_at`, `revised_at`.
- **Polymorphic media source:** `{ type: "youtube" | "self_hosted" | "archive_org" | "partner_embed" | "search_query", ref: string, timestamp_seconds?: number }`.
- **Edge type on prerequisites:** distinguish `prerequisite` from `improves` (the feedback-loop edge).
- **Glossary expansion:** each glossary entry gets `aliases[]` (for search), `regional_variants[]` (for translation), and `how_to_find_or_substitute[]` (for makers in different regions).

---

## 6. Validation Tiers

Replaces the binary "Pending / Verified Gold" model. A node moves through tiers as evidence accumulates.

1. **Draft** — Created, not yet reviewed. Visible but flagged.
2. **Internally Consistent** — Passes automated checks: all referenced glossary entries exist, all prerequisites resolve, no empty required fields without an explicit "unknown" reason. Done by AI checker, no human required.
3. **Expert Reviewed** — A subject-matter contributor (verified academic or recognized practitioner, real-identity via ORCID) has read and approved. Node now safe for student/educational use.
4. **Physically Replicated** — At least one independent contributor has built/performed the technique using only the preceding nodes on the graph, and submitted photo/video evidence. Highest tier.

A node never "skips" tiers, but it can sit at any tier indefinitely. The maker-facing UI shows the current tier prominently so users know what they're trusting.

---

## 7. Governance

- **Maintainer team** (initially small, eventually a foundation board): final authority on taxonomy additions, dispute resolution, license changes, partner agreements.
- **Academic advisors:** named contributors with subject-matter authority in their domains; their reviews carry weight in expert-reviewed tier promotions.
- **Community contributors:** anyone with an account. Contribute nodes, propose glossary terms, submit replication evidence.
- **Dispute resolution:** disagreements on a node's content are resolved by (a) AI consistency check first, (b) academic advisor in the relevant domain if AI doesn't settle it, (c) maintainer vote if advisors disagree. Each step is logged and visible on the node's history.
- **Taxonomy changes** (new sub-blocks, category boundary shifts) require a maintainer vote with a published rationale.

---

## 8. Licensing

**Decision: CC-BY-NC 4.0 + Commercial Use License.** See §12 for the full decision record.

Two documents are required:

- **Contributor License Agreement (CLA).** Every contributor signs this. Grants the project the right to publish their contribution under CC-BY-NC 4.0 *and* the right to sublicense it under commercial terms. Without the CLA the project owns its compilation but cannot relicense individual contributions for sale.
- **Commercial Use License.** The contract paying customers (AI labs, data buyers) sign. Defines scope of use, exclusivity (or non-exclusivity), pricing, term, audit rights. Can be drafted later, when a buyer materializes.

**"Non-commercial" must be defined in a project FAQ.** CC-BY-NC has known ambiguity. Suggested interpretation to draft: free for individuals, students, public-school teachers, non-profit NGOs, public libraries, museums, and personal/community projects; commercial license required for for-profit companies including AI labs, paid private course platforms, and commercial publishers. Edge cases (teachers selling course materials, NGOs taking government contracts) get explicit treatment in the FAQ.

---

## 9. Revenue Model

Diversified, not single-source.

| Stream | Realism | Effort |
|---|---|---|
| Donations (Patreon, GitHub Sponsors, one-off) | Modest but reliable with a strong narrative | Low |
| Grants — cultural preservation, sustainability, resilience, education | Strong if positioned well | Medium (grant writing) |
| Educational institution licensing — course modules | Real, growing | Medium |
| Curated retailer / affiliate links for prerequisite tools | Small per-click; needs traffic | Low |
| Print / PDF compilations (themed books) | Surprisingly profitable in this niche | Medium |
| Workshops & events (in-person or virtual replication sessions) | Cash-positive but not scalable | High |
| Commercial database license to AI labs | High value if dataset quality holds; long sales cycle | Medium (sales effort) |
| Sponsored content from sustainability-aligned brands | Possible once traffic exists | Low |

Don't bet the project on any single stream. The first 12 months are likely donations + a launch grant.

---

## 10. Revised Phased Roadmap

### Phase 0 — Foundation lock-in (current)
Resolve the open questions in §11 below. Update `types.ts` with the schema changes in §5. Draft the CLA. Set up the maintainer structure (even if it's just one or two people initially).

### Phase 1 — Local web sandbox
Web app (existing React + Vite + TS + Tailwind stack — no Tauri). All data persists to IndexedDB on the user's machine. `Repository` abstraction in place so the same code can later point at a server API. Single user, no backend. Working node creation, glossary management, graph view, JSON import/export.

### Phase 2 — Genesis seeding (~100 nodes in P and F branches)
Architect-and-advisors do the first 100 nodes by hand under the locked schema. This is the gold-standard example dataset and the proof that the schema works. No AI in this phase yet — humans only, so the schema gets stress-tested against real edge cases.

### Phase 3 — AI janitorial pipeline
Once the schema is proven, introduce the AI pipeline strictly for janitorial work: transcript ingestion, candidate extraction for human review, completeness checking, duplicate detection. Every AI output sits in a review queue until a human accepts it.

### Phase 4 — Public web platform + community contributions
Same codebase deploys to a server; swap `IndexedDBRepository` for `ApiRepository`, add user accounts, contribution workflow, comment/replication-report system, validation-tier display. Open the door to community contributors and academic partners. Launch the proposal-new-term workflow. Activate ORCID verification for tier 3 reviewers.

### Phase 5 — Institutional partnerships and academic integration
Citable persistent IDs, course-module packaging, partner journal for replication papers, museum/university media partnerships, NGO field-deployment partnerships.

### Phase 6 — Commercial licensing
Once the dataset has critical mass and provenance is airtight, approach AI labs and data brokers with the structured database under commercial license.

---

## 11. Open Questions

These need answers before Phase 0 closes.

1. **Hosting model long-term.** Self-hosted, foundation-hosted, or decentralized (IPFS/Arweave for archive copies)?
2. **Maintainer structure on day one.** Solo architect with advisors, or small founding team? Legal entity (foundation, nonprofit, LLC) needed before grant applications.
3. **First academic partner.** Which department, which institution? One named partner unlocks credibility for the rest. (History of technology programs, MIT D-Lab, Practical Action, or a regional institution near the founder?)
4. **First 100 nodes — who writes them?** Architect alone, architect + paid expert contractor, or volunteer-academic for a co-authorship credit?
5. **Languages.** English-first is obvious; what's the translation path? Start with the glossary entries' `regional_variants`, then community translation later?
6. **Funding source for Phase 2.** Genesis seeding (100 hand-built nodes by experts) takes real time. Funded how? Founder bootstrap, micro-grant, or crowdfund?
7. **Brand / project name.** "Human Vault Project," "Civilization Kernel," or something else? Affects domain, trademark, narrative.

---

## 12. Decisions Made So Far
- **AI footprint:** AI for janitorial work only; humans make all knowledge claims.
- **Provenance:** Mandatory on every claim-bearing field; AI-inferred is visibly second-class.
- **Schema:** Will be updated to restore sensory cues (structured), cause/resolution on failures, safety, success conditions, versioning, polymorphic media source.
- **Dropdown discipline + proposal path:** Locked.
- **Validation tiers:** Four tiers (Draft → Internally Consistent → Expert Reviewed → Physically Replicated) instead of binary verified/pending.
- **DAG with feedback edges:** Prerequisites strictly acyclic; "improves" edges allowed but don't count for ordering.
- **Pre-2023 + curated channel whitelist** for video source pool.
- **Diversified revenue model**, donations + grants first, AI-data license later.
- **No hard deletes; versioning instead.**
- **License:** CC-BY-NC 4.0 for the content + a separate Commercial Use License for AI labs and other commercial data users. A Contributor License Agreement (CLA) is required from every contributor so the project can sublicense contributions under commercial terms. "Non-commercial" defined explicitly in a project FAQ to remove ambiguity (teachers charging for courses, NGOs with government funding, etc.).
- **Build approach:** Web-based local-first. IndexedDB for client-side storage on day one (universal browser support); optional File System Access API for Chrome/Edge users who want JSON files on disk. No Tauri. Code uses a `Repository` abstraction so the day-one `IndexedDBRepository` can be swapped for an `ApiRepository` when the platform deploys to a server — one class swap, no component rewrites.
- **Identity model:** Pseudonymous accounts backed by public cryptographic keys for general contributors (drafts, failure modes, replication logs). Default key type Ed25519; also accept GitHub SSH keys, GPG keys, and WebAuthn passkeys to lower onboarding friction. Optional email-backed recovery flow for users who want it; crypto-purists can skip it and accept that lost key = lost account. **Tier 3 (Expert Reviewed) approvals require real-identity verification via ORCID** — free, already standard in academic identity infrastructure, ties to publication record, doesn't expire when affiliations change.
- **ID system:** `[Major][Sub][6-char serial]`, 8 chars, no separator (e.g. `PA000001`). Major = P/A/F/M/C/E/S allowlist; Sub = A–Z. Serial counts decimal `000001`–`999999`, then overflows to letter-prefixed `A00000`–`Z99999`. ~3.6M per prefix, ~2.4B total. Plain string sort = creation order. Old `P-A00001` maps to `PA000001`.
- **Sourcing policy:** Three tiers (see §3.9). Reuse-OK: Wikidata (CC0), Getty AAT, public-domain/government works. Reference-only: Wikipedia/Wiktionary (CC BY-SA) — learn facts, never copy. Default: original authorship with provenance recorded. Protects both the NC content license and the commercial sublicense path.

---

## 13. Immediate Next Steps

In order:

1. Answer the remaining open questions in §11, especially maintainer structure and first academic partner.
2. Update `src/types.ts` to match §5.
3. Update mock data and existing components (`InspectorPanel`, `JsonExporter`, `GlossaryManager`) to handle the new schema fields.
4. Build the `Repository` abstraction and the IndexedDB implementation.
5. Begin Genesis seeding plan: pick the first 10 P-branch nodes and write them by hand against the new schema. This is the smoke test.

---

*Edit this document freely as decisions are made. Decisions move from §11 to §12 once locked.*
