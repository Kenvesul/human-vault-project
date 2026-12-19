# The Human Vault — Foundation Document

*Living document. Captures decisions made, principles agreed, and questions still open. Update as choices are locked in.*

**Last revised:** 2026-12-15
**Status:** Local edition 0.2.0 implemented and verified. A 66-node reference knowledge base is bundled: 65 AI drafts, none of whose claims is human-accepted yet, and one record written by a person. The reviewed pilot and the public platform remain outstanding.

Implementation and verification are tracked in [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md). The actual schema is [App/src/model.ts](App/src/model.ts), with behavior documented in [App/docs/ARCHITECTURE.md](App/docs/ARCHITECTURE.md). The [original 2026-05-30 foundation](App/docs/FOUNDATION-2026-05-30.md) is preserved for decision history. Organizational and commercial proposals below remain proposals; software completion does not establish their legal or operational readiness. Three independent repository reviews (15 December 2026) were assessed; what was accepted, deferred and rejected is recorded in §14.

---

## 1. Vision

The Human Vault is a structured, dependency-mapped knowledge base of human tool-making and physical-engineering knowledge, spanning primitive technology through advanced computation. Each entry is an explicit node listing exact material inputs, tools, processes, step-level failure modes, sensory cues, and replication evidence.

The project has two faces, and the order matters:

**Primary face — Practical & Educational.** A working reference for makers, students, educators, NGOs, off-grid communities, and the appropriate-technology movement to actually build things: simple solar water heaters, earth-cooling food stores, lever and pulley load systems, hand tools, basic forges, low-cost agricultural implements. Real recipes that work, with prerequisite chains so a user knows what they need to build first.

**Secondary face — Causal Dataset.** Because the data is structured (typed inputs, explicit dependencies, step-level failure modes and sensory cues), it doubles as a high-quality corpus for training embodied AI agents on physical causality, troubleshooting, and procedural reasoning. The dataset itself is open (CC BY 4.0, see §8); revenue comes from services around it, such as curated releases, custom extracts, guarantees and support. This is a research contribution and a service line, not the headline.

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
| AI research labs and data buyers | Causally-structured, provenance-tagged procedural data with failure modes and sensory cues | Use the open dataset; pay for curated extracts, guarantees and support |

---

## 3. Core Architectural Principles

These are locked in.

### 3.1 Dependency graph
Knowledge is organized as a directed graph of nodes where edges represent "X is a prerequisite for Y." Strictly acyclic for prerequisite edges; a second edge type ("improves" / "feedback") is permitted for nodes that loop back to refine earlier ones, but does not count as a prerequisite for ordering or unlocking.

### 3.2 Glossary separation (normalization)
Materials, tools, processes, and specialized terms live in a separate glossary table. Nodes reference glossary entries by ID, never by free-text name. This is non-negotiable — it's what makes the data queryable and translation-friendly.

### 3.3 Provenance is mandatory
Every knowledge claim in a node — a step description, a failure mode, a sensory cue, a safety warning — must carry a provenance record: source type (video, paper, comment, field report, expert testimony, ai-inferred), source identifier, and confidence band. **AI-inferred claims are always visibly second-class** and require named human acceptance before they appear in the canonical record. There is no invisible AI authorship anywhere in the dataset.

Three rules make this enforceable:

- **AI does not grade its own work.** An unaccepted AI-inferred claim carries confidence `low` or `unknown`, never `medium` or `high`. Confidence above `low` is set by the human who accepts the claim, with a rationale written for that claim, not a shared boilerplate line.
- **AI output is reproducible.** `model_version` holds the exact model identifier, not a descriptive label. Each AI-drafted claim also records the prompt or pipeline version and the exact source passage it was drawn from.
- **Placeholders are labelled honestly.** An explicit-unknown entry produced by an AI pipeline carries origin `ai-inferred`, not `human`.

### 3.4 "Unknown" is a first-class value
Empty or explicitly-unknown fields are more valuable than fabricated ones. The pipeline rewards refusal. A node that says `sensory_cue: null, reason: "no clear audio cue in available sources"` is correct; a node that confabulates a cue is corrupt data.

### 3.5 Dropdown discipline with a proposal path
Taxonomy fields (epoch, tags, materials, tools, categories) are populated only from dropdowns to prevent semantic drift. But contributors can propose new dropdown values through an in-UI "propose new term" flow, which enters a pending queue for maintainer review. This prevents both drift and bootstrap deadlock.

### 3.6 Versioning, never delete
Nodes have a stable logical `id`, immutable `revisionId`, and consecutive `version`. Corrections append revisions; the latest version is derived without changing a historical `superseded_by` field. Dependencies can pin an exact version. Unpinned dependencies and glossary references follow current workspace context; retain a complete backup and revision manifest for reproducible review packages.

### 3.7 Polymorphic media source
Video / image / audio references use a polymorphic source field. YouTube is the day-one provider, but the schema accommodates self-hosted clips, Internet Archive links, museum/university partner embeds, and a fallback "search query" mode (for nodes where we can't link a specific source but want the user to find one).

### 3.8 ID system
`[Major Category Letter][Sub-Block Letter][6-char serial]` — eight characters, no separator. E.g., `PA000001`.

- **Char 1 — Major category:** one of P, A, F, M, C, E, S (as defined in the original spec). Allowlist; expands only by maintainer approval. Max 26 majors.
- **Char 2 — Sub-block:** A–Z. Together the two letters identify the sub-category (e.g., `PA` = Primitive → sub-block A). The seven allowed majors yield 7 × 26 = 182 current prefixes; 676 would require all 26 major letters.
- **Chars 3–8 — serial**, counted in two phases:
  - Phase 1 (decimal): `000001` → `999999` (999,999 IDs)
  - Phase 2 (overflow): the first serial character becomes a letter, the rest stay decimal — `A00000`→`A99999`, `B00000`→`B99999`, … `Z00000`→`Z99999` (26 × 100,000 = 2,600,000 IDs)
  - Capacity per prefix: 3,599,999 logical records. The current 182 prefixes permit 655,199,818 records; 676 prefixes would permit approximately 2.4 billion.

**Nice property:** because ASCII digits sort before letters, a plain string sort preserves allocation order within one prefix. It does not represent global creation order across branches; use timestamps for that.

**[Runtime validation](App/src/domain/validation/validate.ts)**
`^[PAFMCES][A-Z](\d{6}|[A-Z]\d{5})` followed by end-anchor. Phase 1 is the 6-digit branch; phase 2 is the letter-plus-5-digits branch. A separate numeric check excludes decimal `000000`.

**Migration from old scheme:** the former hyphenated `P-A00001` form maps directly to `PA000001` (drop the hyphen, widen the counter from 5 to 6 digits).

**Glossary IDs** use `G-00001` with at least five decimal digits and a positive safe-integer serial. Category is stored separately. This is the resolved local contract; legacy imports remap supported references atomically.

### 3.9 Sourcing & licensing hygiene
Every definition, description, and claim that enters the Vault must be license-clean for distribution under CC BY 4.0. Sources fall into three tiers.

**Reuse-OK (public domain / CC0 / CC BY / permissive).** Text may be adapted or quoted with attribution.
- **Wikidata (CC0)** — primary source for *structured* glossary data: canonical names, aliases, subclass / part-of relationships, cross-identifiers, short descriptions. Queryable via SPARQL or REST.
- **Getty Art & Architecture Thesaurus (AAT)** — controlled vocabulary for materials, tools, and processes (open attribution license). Good for canonical terminology and disambiguation.
- **Public-domain & government works** — field/survival/engineering manuals, USDA / NIST, Smithsonian open-access, pre-public-domain encyclopedias and trade manuals.

**Reference-only (copyleft / ShareAlike).** May be read to learn facts; never copied or closely paraphrased.
- **Wikipedia, Wiktionary (CC BY-SA).** ShareAlike would force derived text to carry CC BY-SA, which conflicts with the project's CC BY license — copying or light rewording would contaminate the dataset's license. Facts learned here must be re-expressed in fully original wording.

**Original (the default).** Glossary definitions and node text are authored originally under the project's license, informed by multiple sources, with those sources recorded in the provenance field. Preferred path: best quality, consistent voice, zero licensing risk.

**International standards first.** Where an international standard (ISO, IEC, or a European EN) covers the same ground as a national one, cite the international standard first and the national one, often a US agency manual, second. Node titles name the technique, never a standard or an agency; the sources carry those. The collection records an international standard beside the national source it parallels (`counterpartOf` on the standard's source record), and the reader lists it first. Listing is not citing: standards can set different limits (European installations use 30 mA residual-current devices where the US rule is about 5 mA), so a claim cites a standard only after a reviewer has read it and confirmed that it supports that claim.

Rule of thumb: *facts are free, expression is not.* Learn anywhere; copy only from the reuse-OK tier; write original wherever possible. Because LLMs can regurgitate source phrasing verbatim, AI-drafted definitions get a human **originality** check, not just a correctness check, before acceptance.

---

## 4. AI vs Human Division of Labor

**AI may draft. A claim counts only once a named human accepts it.**

The original rule (humans write, AI arrives in Phase 3) was reversed in practice: the bundled reference knowledge base was AI-drafted from cited sources. The project adopts that order deliberately and keeps the human gate absolute. Size is not progress; the measure is how many claims a named person has checked.

| AI can | AI cannot |
|---|---|
| Draft candidate claims, steps, cues and failure modes from cited sources, for human review | Make a claim count without named human acceptance |
| Transcribe video and audio; OCR documents and old manuals | Set its own confidence above `low` |
| Suggest prerequisite links between nodes | Decide taxonomy or create new categories autonomously |
| Detect duplicates and near-duplicates | Mark a node reviewed, replicated or safe |
| Flag incomplete or inconsistent nodes; run completeness checks | Decide between conflicting expert testimonies |
| Propose new glossary entries with evidence | Approve glossary entries |
| Distill structured data from filtered community comments | Auto-publish anything to the canonical dataset |
| | Moderate community disputes |

Every AI-generated artifact carries `source_type: "ai-inferred"`, an exact `model_version`, the prompt or pipeline version and its source passage, and stays pending until a named human accepts it. Accepted AI-drafted text also passes the originality check in §3.9.

**Default visibility of unreviewed drafts.** Unaccepted AI drafts ship as opt-in sample data behind a visible banner, never as the default view. Safety-critical drafts (first aid, water treatment, electrical, pressure, toxic or flammable materials, structural loads) stay hidden from the maker view until an appropriate expert has reviewed them.

### Pre-2023 corpus + channel whitelist
For video distillation, the source pool is biased toward content predating widespread AI-generated content (rough cutoff: pre-2023), and further filtered to a curated whitelist of trusted channels and institutional archives (Primitive Technology, Townsends, How To Make Everything, museum demonstrations, university archive footage, regional craft channels). The date filter is the coarse first pass; channel reputation is the real filter.

### Comment distillation
Community comments (on partner videos and on the platform's own nodes-as-tried-by-users) are filtered before any AI sees them: like ratio, comment age, creator response, presence of multiple corroborating comments, and absence of dispute replies. Raw comments are never fed to a distiller.

---

## 5. Data Schema — Confirmed Additions

Schema 2 defines these fields in [the data model](App/src/model.ts). The [runtime validator](App/src/domain/validation/shape.ts) checks them.

- Claim text or an explicit unknown reason; supporting source IDs, origin, confidence, contributor, model version, and separate human acceptance.
- Structured visual, auditory, tactile, olfactory, and kinesthetic cues; failure descriptions, causes, resolutions, and severity.
- Safety and success claims, output specification, input/output quantities and units, glossary references for resources and tools.
- Immutable node/glossary revisions, timestamps, change notes, archive state, and separately stored graph positions.
- Typed YouTube, self-hosted, Archive.org, partner, or search-query media references with timestamps.
- Prerequisite versus improvement edges, with optional exact-version pins.
- Glossary aliases, regional variants, substitution claims, proposal states, and local maintainer attribution.
- Immutable source and exact-revision expert/replication evidence records.

Confidence rationale, detailed uncertainty, signed acceptance, and corpus manifests currently use source/review notes and the external pilot templates. See the architecture document for those schema limits.

### Planned extensions (schema 3, driven by the pilot)

Adopt these only as the pilot proves the need; each is listed with the gap it closes.

- **Evidence links.** A source attached to a claim does not show the source supports it. Add an evidence relation holding the exact source location, the supporting excerpt or data, test conditions and a short rationale, typed as `supports`, `contradicts`, `qualifies` or `independently-reproduces`.
- **Safety assessment, separate from evidence.** A well-sourced, replicated procedure can still be unsafe outside narrow conditions. Each node gets a safety status (`unassessed`, `hazards-identified`, `reviewed-under-conditions`, `restricted`) with hazards, protective equipment, operating limits, contraindications, stop-work criteria and required qualifications.
- **Atomic steps.** One action per step, each with its own cues and failure modes. Steps that bundle several actions into a paragraph defeat both faces of the project.
- **Typed quantities.** Replace quantity-and-unit strings with a nominal value, canonical unit, tolerance or range, measurement uncertainty and conditions (temperature, moisture, material state), so dimensional checks and conversion become possible.
- **Reproducibility manifest.** An immutable snapshot recording every node, glossary and source revision a procedure depended on, plus conditions and schema version, so an old procedure stays reproducible after its prerequisites change.

---

## 6. Validation Tiers

Replaces the binary "Pending / Verified Gold" model. A node moves through tiers as evidence accumulates.

1. **Draft** — Created, not yet reviewed. Visible but flagged.
2. **Internally Consistent** — Passes automated checks: all referenced glossary entries exist, all prerequisites resolve, no empty required fields without an explicit "unknown" reason. Computed by deterministic validation. This establishes structural consistency, not scientific correctness.
3. **Expert Reviewed** — A qualified independent reviewer records approval for the exact revision. The local edition stores unauthenticated attestations; a public service must establish reviewer qualifications and authorization separately. ORCID linkage does not verify identity or competence, and expert review does not certify safety.
4. **Physically Replicated** — A complete independent successful report references the exact revision, prior expert approval, conditions, measurements, deviations, and supporting evidence. This supports the recorded conditions rather than universal applicability. Unsuccessful evidence is retained and can prevent promotion.

A node never "skips" tiers, but it can sit at any tier indefinitely. The maker-facing UI shows the current tier prominently so users know what they're trusting.

**Tiers measure evidence, not safety.** Safety status is a separate field (§5, planned extensions) shown beside the tier. No tier, including Physically Replicated, implies a procedure is safe outside its recorded conditions.

---

## 7. Governance

- **Maintainer team** (initially small, eventually a foundation board): final authority on taxonomy additions, dispute resolution, license changes, partner agreements. Proposed day-one form: the architect plus two or three named advisors, under a one-page written governance note (who decides what, and how the architect can be replaced). See §11.
- **Academic advisors:** named contributors with subject-matter authority in their domains; their reviews carry weight in expert-reviewed tier promotions.
- **Community contributors:** anyone with an account. Contribute nodes, propose glossary terms, submit replication evidence.
- **Dispute resolution:** disagreements on a node's content are resolved by (a) AI consistency check first, (b) academic advisor in the relevant domain if AI doesn't settle it, (c) maintainer vote if advisors disagree. Each step is logged and visible on the node's history.
- **Taxonomy changes** (new sub-blocks, category boundary shifts) require a maintainer vote with a published rationale.

---

## 8. Licensing

**Decision (15 December 2026): CC BY 4.0 for all original content.** This replaces CC-BY-NC 4.0 plus a Commercial Use License plus a CLA. See §12.

Why it changed: the NC licence narrowed the funders, academic partners and volunteers that §1 puts first, many of which require an open licence; and a CLA signed by pseudonymous key holders gave a commercial buyer weak proof of who granted the rights.

What follows:

- **Content license:** CC BY 4.0 for nodes, glossary definitions and other original text. Attribution is the only duty on reusers; the provenance records double as the attribution trail.
- **Code license (decided 2026-12-15):** MIT, separate from content. The repository holds `LICENSE` (MIT, code) and `LICENSE-CONTENT` (CC BY 4.0, content).
- **No CLA.** Contributors publish their contribution under CC BY 4.0 (content) or the code license (code) and confirm with a short sign-off that they had the right to. This works with pseudonymous accounts.
- **Third-party material** keeps its own license and is marked as such; only the reuse-OK tier in §3.9 may be copied.
- **AI-drafted text:** its copyright status is unsettled in several jurisdictions. Human acceptance plus original rewording (§3.9) is the project's safeguard; have a lawyer review this before any paid data service.
- **Revenue does not depend on exclusive rights.** Data users may take the free dataset; they pay for curated extracts, guarantees, support and convenience (§9).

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
| Paid data services for AI labs (curated extracts, quality guarantees, support) | Possible once dataset quality is demonstrated; long sales cycle | Medium (sales effort) |
| Sponsored content from sustainability-aligned brands | Possible once traffic exists | Low |

Don't bet the project on any single stream. The first 12 months are likely donations + a launch grant, and no funder pays for an idea without reviewed content: the pilot is the grant application.

---

## 10. Revised Phased Roadmap

The bottleneck is people and evidence, not code. Sequence: prove credibility, then harden the data model, then serve makers, then open contributions, then scale AI assistance.

### Phase 0 — Foundation, operating decisions and repository hygiene
The local technical contract is implemented. Resolve the remaining organizational questions in §11 and establish maintainers. Make the public repository usable: root README with a screenshot, content and code LICENSE files, CONTRIBUTING with the sign-off rule, CI in `.github/workflows/`, no machine-specific paths, one copy of each generated file, one consolidated status/changelog. Fix the AI provenance labelling in §3.3 in the existing knowledge base.

### Phase 1 — Local web sandbox (implemented, now 0.2.0)
Web app (React + Vite + TS + Tailwind — no Tauri). All data persists to IndexedDB on the user's machine. `Repository` abstraction in place so the same code can later point at a server API. Single user, no backend. Node creation, glossary management, graph view with cycle checks and topological prerequisite chains, JSON import/export, backup and restore.

### Phase 2 — Reviewed pilot (credibility)
Turn the 10 pilot topics (R01–R10 in [CONTENT_PILOT.md](App/docs/CONTENT_PILOT.md)) inside the existing drafts into the first canonical content: atomic steps, every claim accepted or corrected by a named human with a written rationale, one named expert review per node, safety assessments, and at least one documented physical replication tied to an exact revision. Publish it as the first versioned release. Expand toward ~100 nodes only after resolving the pilot's schema and review findings. AI may draft in this phase; nothing counts until a human accepts it (§4).

### Phase 3 — Engineering foundation and maker Build Mode
Schema 3 extensions proven by the pilot (§5): evidence links, safety assessment, typed quantities, reproducibility manifests. Stronger backup reminders and restore checks. A maker-facing Build Mode that hides IDs and provenance unless asked: prerequisite readiness, bill of materials, atomic steps with expected observations and failure explanations, safety limits and stop-work criteria, printable build sheets, offline use and replication reporting.

### Phase 4 — Public web platform + community contributions
Build an API repository, transactional server storage and validation, authentication, reviewer authorization, contribution/moderation workflows, evidence storage, and operations. Formalize the AI drafting pipeline as a review queue with evaluation for unsupported claims. Design offline synchronization, retries, collisions, and conflict resolution explicitly; a repository replacement alone does not solve collaboration. Extend the local glossary proposal flow into an authorized public workflow. Authenticate ORCID linkage where useful and separately assess reviewer qualifications; an ORCID iD is not identity verification.

### Phase 5 — Institutional partnerships and academic integration
Citable persistent IDs (DOIs per release), JSON-LD export building on the existing Wikidata alignment, course-module packaging, partner journal for replication papers, museum/university media partnerships, NGO field-deployment partnerships.

### Phase 6 — Capability mapping and data services
"What can I build with what I have?": select tools and materials owned, see feasible projects, missing prerequisites and the safe next step — only on reliable dependency and resource data. Paid data services for AI labs once provenance is airtight.

---

## 11. Open Questions

These need answers before Phase 0 closes. Each has a recommendation that is not yet decided.

1. **Hosting model long-term.** Recommended: versioned JSON releases in a public Git repository, each release deposited on Zenodo (DOI) and mirrored to the Internet Archive; the app stays local-first; a live server only in Phase 4. Not IPFS or Arweave: content that cannot be taken down is a liability for copyright claims, dangerous procedures and contributors' personal data.
2. **Maintainer structure and legal entity.** Recommended: architect plus two or three named advisors now, with a written governance note; form a Turkish association (dernek, seven founders) only when the first grant needs an applicant. A vakıf (high minimum endowment) and a company are poor fits. For academic grants, a partner university can host instead.
3. **First academic partner.** Recommended: one person, not an institution, whose own work gains from the pilot: an experimental archaeologist, historian of technology or engineering educator, starting regionally and through experimental-archaeology networks. Large institutions (MIT D-Lab, Practical Action) after the pilot and one replication.
4. **Funding source for Phase 2.** Recommended: founder time funds the pilot; then a small grant with the pilot as evidence; crowdfunding last.
5. **Final project name.** "Human Vault" is the working name. Decide the final name before registering an entity, domain or trademark; check trademark registries and domains for a shortlist of three.

---

## 12. Decisions Made So Far
- **AI footprint (revised 2026-12-15):** AI may draft; a claim counts only once a named human accepts it. Unaccepted AI claims are capped at low or unknown confidence and ship as opt-in sample data; safety-critical drafts stay hidden until expert-reviewed. The existing AI-drafted reference nodes stay, visibly marked.
- **Provenance:** Mandatory on every claim-bearing field; AI-inferred is visibly second-class.
- **Schema:** Local schema 2 implements the fields in §5; the human-authored pilot will test remaining gaps.
- **Dropdown discipline + proposal path:** Locked.
- **Validation tiers:** Four tiers (Draft → Internally Consistent → Expert Reviewed → Physically Replicated) instead of binary verified/pending.
- **DAG with feedback edges:** Prerequisites strictly acyclic; "improves" edges allowed but don't count for ordering.
- **Pre-2023 + curated channel whitelist** for video source pool.
- **Diversified revenue model**, donations + grants first, paid data services later.
- **No hard deletes; versioning instead.**
- **License (revised 2026-12-15):** CC BY 4.0 for all original content. No Commercial Use License, no CLA; contributors confirm their right to contribute with a sign-off. Code is licensed separately under MIT (decided 2026-12-15). Supersedes the earlier CC-BY-NC 4.0 + Commercial Use License + CLA decision.
- **Languages (2026-12-15):** English first, to reach international academia. Other languages later via the glossary's Wikidata-aligned multilingual labels.
- **Working name (2026-12-15):** "Human Vault" until an entity is registered; final name decided before registration.
- **Build approach:** Web-based local-first. IndexedDB for client-side storage on day one (requires available browser storage); optional File System Access API for Chrome/Edge users who want JSON files on disk. No Tauri. Code uses a `Repository` abstraction so the day-one `IndexedDBRepository` can be swapped for an `ApiRepository` when the platform deploys to a server — with additional server validation, authorization, synchronization, conflict handling, and operational work.
- **Identity model:** Pseudonymous accounts backed by public cryptographic keys for general contributors (drafts, failure modes, replication logs). Default key type Ed25519; also accept GitHub SSH keys, GPG keys, and WebAuthn passkeys to lower onboarding friction. Optional email-backed recovery flow for users who want it; crypto-purists can skip it and accept that lost key = lost account. **Tier 3 approvals require independently established reviewer qualifications and authorization.** Authenticated ORCID linkage may provide researcher context; it is not identity verification. These account and key methods remain future design proposals, not implemented capabilities.
- **ID system:** `[Major][Sub][6-char serial]`, 8 chars, no separator (e.g. `PA000001`). Major = P/A/F/M/C/E/S allowlist; Sub = A–Z. Serial counts decimal `000001`–`999999`, then overflows to letter-prefixed `A00000`–`Z99999`. ~3.6M per prefix, ~655.2M across current allowed prefixes. Plain string sort preserves allocation order within a prefix. Old `P-A00001` maps to `PA000001`.
- **Sourcing policy:** Three tiers (see §3.9). Reuse-OK: Wikidata (CC0), Getty AAT, public-domain/government works. Reference-only: Wikipedia/Wiktionary (CC BY-SA) — learn facts, never copy. Default: original authorship with provenance recorded. Keeps the dataset clean for CC BY 4.0 distribution.

---

## 13. Immediate Next Steps

In order. The first four are small and remove the issues every outside reviewer flagged first.

1. **Publish licence and entry files.** Completed 2026-12-15 with `LICENSE` (MIT, code), `LICENSE-CONTENT` (CC BY 4.0), the [README](README.md) with a screenshot and demo link, and CONTRIBUTING with the sign-off rule.
2. **Make the AI drafts honest.** Mostly done in the data on 2026-12-16, not only in the rule. The reference collection holds 1,425 AI-drafted claims, all `ai-inferred`: 1,372 at `low` confidence and 53 explicit unknowns at `unknown`, with no AI-written confidence rationales. Since 2026-12-19 it also holds PE000001, the first record written by a person; its claims are `human`, and it is still a draft. The validator enforces §3.3: in release data (the generator, the demo build and the tests) an unaccepted AI claim above `low`, or a `human` claim with an AI contributor, is an error; in personal workspaces it is a warning, so old backups still load. Acceptance is one claim at a time with a written note and a stored reviewer profile. The demo hides 39 drafts under a written checklist in [`excluded-nodes.json`](App/demo/excluded-nodes.json), and PE000001 at its author's choice. `modelVersion` now names the model the maintainer confirmed on 2026-12-16, Gemini 4 Neon; earlier packs recorded it with a description of the pipeline in brackets, and the lineage check treats the two as the same model. On 2026-12-19 the author label changed from "AI Research Distillation (reputable primary sources)" to "AI draft, sources not checked". Claims revised that day record a second AI assistant after the first model. **Still open:** no prompt or pipeline version or source passage is recorded yet, and the second assistant's exact version is not named.
3. **Check every cited source.** `npm run check:sources` compares each DOI and ISBN with Crossref and Open Library and writes [`SOURCE_CHECK.md`](App/docs/SOURCE_CHECK.md). Seven records were corrected on 2026-12-16: four wrong DOIs, one paper with the wrong title and authors, one wrong ISBN and one standard's title. On 2026-12-19 seven records and nine terms whose citations did not fit their topic (cordage, bicycle upkeep, digital preservation, distillation, fermentation, oral rehydration and food drying) received 22 sources that an AI assistant had opened, and the contradictory salt and storage figures in two of them were settled from those sources. Later that day ten more records and fifteen terms (logic gates, processors, radio, data logging, signatures, serial links, tool steel, gears and belts, metrology and titration) received 31 such sources in place of two entries that each combined unrelated works, and what no source supported became an explicit unknown or was removed. Five OpenStax sources that were recorded as CC BY 4.0 are now recorded as CC BY-NC-SA 4.0, for reference only, as their books state. The latest run matches 21 of the 23 DOIs and ISBNs; Open Library dates the Andrefsky ISBN to 2006 where the record says 2005, which someone holding the book must settle, and the source of PE000001 does not name its journal. That source is the only one a person has checked so far. A registry match only shows that the work exists. A person must still open each source, confirm it supports the claims that cite it, and record `verifiedBy` and `verifiedAt` on the source; the app shows "not yet checked by a person" until then, and CI warns while any DOI or ISBN source is unchecked. Do this before the pilot and before outreach.
4. **Repository hygiene.** The [transfer modules](App/docs/ARCHITECTURE.md#transfer-and-migration-contract) now separate backups, import previews, publication and BibTeX behind the existing public API. CI runs the browser suite on Node 24, pinned in `App/.nvmrc` and `engines`. Done on 2026-12-16: the knowledge base and both schemas have one committed copy each (`App/data`, `App/schema`) that the build serves; the import regression test reads compressed fixture packs instead of `git show`; CI cross-checks the built-in JSON Schema validator against Ajv, rejects schema keywords it does not enforce, and fails if validation warnings of any type rise above the budget in `App/scripts/warning-budget.json`. Remaining: align the status, roadmap and changelog.
5. **Start the reviewed pilot.** Name a reviewer for each of R01–R10; split their steps into atomic steps; accept or correct every claim with a written rationale; complete one physical replication.
6. **Maintain the [static demo](https://kenvesul.github.io/human-vault-project/).** GitHub Pages serves the filtered collection. The deployment workflow verifies the public pack before upload. CI tests the title index and offline loading. The demo's review panel is read-only: visitors can read the acceptance workflow but cannot accept claims. Records have shareable links (`#/node/PA000002`) for outreach and citation.
7. **One European partner early.** Bring one partner of §10 Phase 5 forward: approach one content partner (experimental archaeology) and one research-data librarian at the same time, once steps 2 and 3 are done. Many sources are US-only (NMAC, USCG, OSHA, USDA, NIST, US Army manuals). On 2026-12-16, 23 international standards (ISO, IEC, EN, the JCGM uncertainty guide, the ERC first-aid guidelines and the WHO drinking-water guidelines) were recorded beside the 16 US sources they parallel, and four titles that named a standard or an agency were renamed (§3.9). The content task left for the pilot: read each standard, cite it on the claims it supports and record the check; the New Mexico earthen code and the USDA soil, compost and canning sources still have no international counterpart listed. Archive the cleaned release on Zenodo and add its DOI to `CITATION.cff` (deferred by the maintainer).
8. **Settle §11** as each becomes blocking: hosting before the first release, entity and funding before the first grant, final name before registration.
9. Keep the backup discipline: run a fresh-profile restore from the [local setup and backup guide](App/README.md) before relying on the browser workspace.

---

## 14. December 2026 Repository Reviews — What Was Taken

Three independent reviews of the public repository (15 December 2026) were assessed against this document. Their verifiable claims were checked against the repository: the bundled knowledge base holds 1,422 claims, 1,385 AI-inferred and none human-accepted, with 541 AI claims self-rated `high`; there is no LICENSE, CONTRIBUTING or `.github` folder; the setup guide contains a personal Windows path; the knowledge base and schema are each committed twice.

**Accepted (now in §3.3, §4, §5, §6, §8, §10, §13):**
- The AI-drafted knowledge base contradicted the human-only Genesis rule. Resolved by changing the rule (§4) and adding enforceable provenance rules (§3.3), not by deleting the drafts. The data was brought in line with the rules on 2026-12-16 (see the next review below).
- Missing licence files; separate content and code licences.
- Credibility first: a small reviewed pilot before expanding content.
- Atomic steps with their own cues and failure modes.
- Evidence links that show *how* a source supports a claim.
- Safety assessed separately from evidence tiers.
- Typed quantities and reproducibility manifests (schema 3, driven by the pilot).
- A maker-facing Build Mode with printable sheets and offline use.
- Repository hygiene, CI, a root README and a static demo.
- Capability mapping ("what can I build with what I have?") as a late-phase feature.

**Changed from the reviews' advice:**
- *Keep a CLA for commercial licensing* — superseded: the licence is now CC BY 4.0 with no CLA (§8).
- *Start the pilot with first aid and water disinfection, which have strong public sources* — not adopted. These are the highest-consequence topics and need medical and public-health reviewers the project does not yet have. The pilot stays with the lower-hazard R01–R10 topics, which also fit an experimental-archaeology partner; safety-critical drafts are hidden until reviewed instead.

**Rejected:**
- *Move storage to Markdown files with frontmatter.* Schema 2 JSON with runtime validation is already plain-text and Git-friendly; versioned releases (§11) give the readable, diffable archive without losing typed validation.
- *Add cycle detection and build-order generation.* The application [checks prerequisite cycles](App/src/domain/validation/graph.ts) and [orders prerequisite chains](App/src/domain/dependencies.ts).
- *Add an interactive graph view.* A graph view exists; Build Mode (Phase 3) is the missing maker experience, not another visualization.
- *Bridge the Vault to a personal local-AI assistant as a priority.* Out of scope until the dataset has reviewed content; a JSON-LD export (Phase 5) serves any such tool later.

### Demo and code review, 16 December 2026

A fourth review tested the live demo and the code. It found that the data had not yet followed the rule change above, and several problems the earlier reviews missed. Its verifiable claims were checked and were correct.

**Accepted and done (§13 steps 2–4 and 6):**
- Wrong source metadata. Four DOIs were wrong: one did not exist, one led to an unrelated paper, and two came with the wrong authors or journal. One paper had the wrong title and authors, one ISBN was wrong, and one standard's title was wrong. Corrected against Crossref and Open Library; sources gained `verifiedBy` and `verifiedAt` for the human check that a registry cannot do.
- AI confidence and labels in the data: 541 `high` and 841 `medium` self-ratings, boilerplate rationales and 37 AI unknowns labelled `human`. Fixed in the generator and enforced by the validator.
- One-click bulk acceptance, open to any demo visitor. Replaced by one-claim-at-a-time acceptance with a required note and a reviewer profile; read-only in the demo; the review panel sits below the record so readers see the content first.
- Demo safety-screen gaps: the rule written down as a checklist and applied to every visible draft, which hid ten more (the review's seven for drinking water, boats, open flame, lead solder and radio transmission, plus three it did not list: a pressurised solar water heater, a battery-bank power supply and a titration using lye), and hidden-node text removed from taxonomy proposals and glossary-cited source notes.
- A test that read old packs from git history, duplicate data and schema files, a JSON Schema validator that silently skipped keywords, and an unbudgeted warning count.
- Quick wins: an introduction with three "start here" records, shareable record links, a cover image cut from 474 kB to 79 kB, a lazily loaded graph, editor and catalogue (script loaded by the first screen down from 489 kB to 349 kB, 142 kB to 110 kB gzipped), and an accessibility pass (no axe violations on the main screens).

**Done after the maintainer's decisions (16 December 2026):**
- *Move the thermosiphon water heater out of Electronics.* The branch is part of the permanent node ID, so the record moved to a new ID and the old one stays: EA000002 became FD000003 (Fire & thermal engineering), and solar water disinfection, filed in the same Electronics block, moved from EA000001 to CB000003 (water treatment). Each old ID gained an archived revision that says where the record went, and a `legacyAliases` entry; a link to the old ID opens the new record, and a link to an exact old version still opens that version. Both stay hidden from the demo.
- *International standards before US ones* — recorded beside the US sources and listed first in the reader; reading them against the claims is pilot work (§3.9, §13 step 7).
- *Record the model* — Gemini 4 Neon, as the maintainer confirmed (§13 step 2).

**Not yet done:**
- *Archive the release on Zenodo* — deferred by the maintainer.
- *Record the prompt or pipeline version and source passage* for each AI claim (§3.3).

---

*Edit this document freely as decisions are made. Decisions move from §11 to §12 once locked.*
