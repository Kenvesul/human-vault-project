# Human Vault — Foundation

*The project's principles, decisions and open questions. Plans and progress are in [ROADMAP.md](ROADMAP.md).*

**Last revised:** 2026-12-22 · **Status:** local edition 0.3.0. The bundled collection holds 66 nodes: 65 AI drafts, none of whose claims has been accepted by a named human yet, and one record written by a person (PE000001). The reviewed pilot and a public platform are still to come.

The schema in force is [App/src/model.ts](App/src/model.ts); how the app behaves is in [App/docs/ARCHITECTURE.md](App/docs/ARCHITECTURE.md). Organisational and commercial ideas below are proposals until §10 records them as decided.

---

## 1. Vision

Human Vault is a structured, dependency-mapped knowledge base of how people make things, from primitive technology to modern engineering and computing. Each node lists its exact inputs, tools, steps, sensory cues, failure modes and evidence, and links to the nodes it depends on.

It has two faces, and the order matters.

**Primary: practical and educational.** A working reference for makers, students, educators, NGOs, off-grid communities and the appropriate-technology movement: solar water heaters, earth-cooled food stores, lever and pulley systems, hand tools, forges, low-cost farm implements. Recipes that work, with prerequisite chains that show what to build first.

**Secondary: a causal dataset.** Because the data is structured, it is also a corpus for research on physical causality, troubleshooting and procedural reasoning, including for embodied AI. The dataset is open (CC BY 4.0, §8); any income comes from services around it, not from the data.

Leading with the maker face gives the project funders (cultural-preservation, sustainability and education grants), contributors and legitimacy that the data framing alone would not.

---

## 2. Audiences

| Audience | What they want | How they engage |
|---|---|---|
| Makers, hobbyists, homesteaders | Working recipes with parts lists and replication evidence | Browse, build, report results |
| Educators | Citable, curated course material | Use modules, assign projects |
| Students and researchers (history of technology, archaeology, materials, engineering) | Citable contributions and structured data | Contribute nodes, replicate, co-author papers |
| NGOs and appropriate-technology groups | Field-ready, translatable instructions | Use, translate, send field reports |
| Cultural-preservation and resilience community | A long-term archive of know-how | Donate, advocate, add regional knowledge |
| Researchers and data users, including AI labs | Provenance-tagged procedural data with failure modes and cues | Use the open dataset; pay for curated extracts or support |

---

## 3. Core principles

### 3.1 Dependency graph
Nodes form a directed graph where an edge means "X is a prerequisite for Y". Prerequisite edges must be acyclic. A second edge type, "improves", lets a later node refine an earlier one without counting as a prerequisite.

### 3.2 Glossary separation
Materials, tools, processes and terms live in a separate glossary. Nodes refer to glossary entries by ID, never by free text. This keeps the data queryable and translatable.

### 3.3 Provenance is mandatory
Every claim (a step, a cue, a failure mode, a safety warning) carries a provenance record: its origin, its sources, its confidence and who is responsible for it. There is no invisible AI authorship. Three rules make this enforceable:

- **AI does not grade its own work.** An unaccepted AI-inferred claim is `low` or `unknown` confidence, never higher. Only the human who accepts it can raise it, with a reason written for that claim. The acceptance form asks for both.
- **AI output is traceable.** `modelVersion` holds the exact model identifier. Each AI-drafted claim should also record the prompt or pipeline version and the source passage it came from (not recorded yet; see the roadmap).
- **Placeholders are honest.** An explicit unknown produced by an AI pipeline is `ai-inferred`, not `human`. Its reason says only that something is not known. A fact belongs in a sourced claim, and an AI-written reason waits for acceptance like any other AI statement.

The validator treats breaking these rules as an error in release data and as a warning in personal workspaces, so old backups still open.

### 3.4 "Unknown" is a first-class value
An explicit unknown with a reason is better than an invented value. `sensory cue: unknown, reason: "no clear audio cue in available sources"` is correct data; a made-up cue is corrupt data.

### 3.5 Controlled vocabularies with a proposal path
Epochs, tags and categories come from fixed lists to prevent drift. Contributors can propose a new value; it waits in a queue for a maintainer to decide.

### 3.6 Versioning, never delete
Each node has a stable `id`, an immutable `revisionId` and a consecutive `version`. Corrections add revisions; nothing is overwritten or deleted. A dependency can pin an exact version; unpinned links follow the latest one.

### 3.7 Polymorphic media
Media references are typed: YouTube, self-hosted, Internet Archive, partner embeds, or a search query when no single source can be linked.

### 3.8 ID system
`[Major][Sub-block][6-character serial]`, eight characters, no separator, e.g. `PA000001`.

- **Major:** one of P, A, F, M, C, E, S. New majors need maintainer approval.
- **Sub-block:** A–Z. The two letters together name the sub-category. Seven majors give 182 prefixes.
- **Serial:** `000001`–`999999`, then `A00000`–`Z99999`: 3,599,999 records per prefix. Because digits sort before letters, a plain string sort keeps allocation order within a prefix (not across prefixes; use timestamps for that).
- **Validation:** `^[PAFMCES][A-Z](\d{6}|[A-Z]\d{5})$`, with `000000` excluded ([validate.ts](App/src/domain/validation/validate.ts)).
- **The branch is part of the ID,** so a refiled node gets a new ID. The old ID stays as an archived revision with an alias that points to the new one.
- **Old form:** `P-A00001` maps to `PA000001`.
- **Glossary IDs** are `G-00001` (five or more digits); the category is stored separately.

### 3.9 Sourcing and licence hygiene
Everything in the Vault must be clean to publish under CC BY 4.0. *Facts are free, expression is not.*

- **Reuse allowed** (public domain, CC0, CC BY): Wikidata (structured glossary data), the Getty Art & Architecture Thesaurus (terminology), public-domain government and archive works (field manuals, USDA, NIST, Smithsonian open access). Text may be adapted with attribution.
- **Reference only** (ShareAlike, non-commercial or all rights reserved): Wikipedia, Wiktionary, CC BY-NC-SA textbooks, copyrighted papers and standards. Read them for facts; write in your own words.
- **Original** (the default): node and glossary text is written fresh, informed by several sources, with the sources recorded.

**International standards first.** Where an ISO, IEC or EN standard covers the same ground as a national source, the reader lists the international one first (`counterpartOf` on its source record). Listing is not citing: a claim cites a standard only after a reviewer has read it and confirmed it supports the claim, because limits differ (European installations use 30 mA residual-current devices where the US rule is about 5 mA). Node titles name the technique, never a standard or agency.

Because language models can reproduce source wording, AI-drafted text gets a human **originality** check as well as a correctness check before acceptance.

**A registry match is not a check.** `npm run check:sources` confirms that a DOI or ISBN leads to the cited work. A person must still open the source, confirm it supports the claims that cite it, and record `verifiedBy` and `verifiedAt`.

---

## 4. AI and humans

**AI may draft. A claim counts only once a named human accepts it.**

The bundled collection was drafted by AI from cited sources. The project keeps that order on purpose and keeps the human gate absolute. Size is not progress; the measure is how many claims a named person has checked.

| AI can | AI cannot |
|---|---|
| Draft claims, steps, cues and failure modes from cited sources | Make a claim count without named human acceptance |
| Transcribe video and audio; OCR documents | Set its own confidence above `low` |
| Suggest prerequisite links and glossary entries | Decide taxonomy or approve glossary entries |
| Detect duplicates and flag incomplete or inconsistent nodes | Mark a node reviewed, replicated or safe |
| Distil structured data from filtered comments | Decide between conflicting experts, moderate disputes or publish anything itself |

Acceptance is one claim at a time, by a named reviewer, with a note on what was checked. Acceptance keeps the AI origin and model on record.

**Visibility of drafts.** Unaccepted AI drafts ship as opt-in sample data behind a visible banner. Higher-risk drafts (first aid, water treatment, electricity, pressure, toxic or flammable materials, structural loads) stay out of the public demo until a qualified person has reviewed them; the written checklist is in [App/demo/excluded-nodes.json](App/demo/excluded-nodes.json).

**Video and comment sources.** Video distillation favours material made before widespread AI-generated content (roughly before 2023) from a whitelist of trusted channels and archives; channel reputation is the real filter. Community comments are filtered (age, corroboration, creator response, absence of disputes) before any AI reads them.

---

## 5. Data schema

Schema 2 is defined in [model.ts](App/src/model.ts) and checked by the [runtime validator](App/src/domain/validation/shape.ts) and the [JSON Schema](App/schema/human-vault-v2.schema.json). It holds:

- Claims with text or an explicit unknown reason, sources, origin, confidence, contributor, model version and separate human acceptance.
- Visual, auditory, tactile, olfactory and kinesthetic cues; failures with causes, resolutions and severity.
- Safety and success claims, output specification, quantities and units, glossary references for resources and tools.
- Immutable node and glossary revisions with timestamps, change notes and archive state; graph positions stored separately.
- Atomic steps: one action per step, each with its own cues and failure modes. This is a rule for authors, not a separate field.
- Typed media references with timestamps; prerequisite and improvement edges with optional version pins.
- Glossary aliases, regional variants, substitutions and proposals; immutable source records and exact-revision review and replication evidence.

**Planned for schema 3, adopted only as the pilot proves the need:**

- **Evidence links:** the exact location in a source, the supporting excerpt, conditions and a rationale, typed `supports`, `contradicts`, `qualifies` or `independently-reproduces`.
- **Safety assessment, separate from evidence:** a status (`unassessed`, `hazards-identified`, `reviewed-under-conditions`, `restricted`) with hazards, protective equipment, limits and stop-work criteria.
- **Typed quantities:** value, unit, tolerance, uncertainty and conditions instead of free strings.
- **Reproducibility manifest:** a snapshot of every node, glossary and source revision a procedure relied on.

Other ideas waiting for that decision, such as a field for whether a craft is still practised, are kept in the maintainer's improvement notes.

---

## 6. Validation tiers

A node moves through tiers as evidence builds up. It never skips one, and may stay at any tier indefinitely.

1. **Draft:** created, not yet reviewed.
2. **Internally consistent:** passes automated checks (references resolve, required fields filled or explicitly unknown). This shows structure, not scientific correctness.
3. **Expert reviewed:** a qualified, independent reviewer approves the exact revision. The local app stores these attestations without verifying identity; an ORCID iD gives context but is not identity verification.
4. **Physically replicated:** an independent, complete report of a successful build against the exact revision, with conditions, measurements and deviations. Failed attempts are kept and can block promotion.

**Tiers measure evidence, not safety.** No tier, including replication, means a procedure is safe outside its recorded conditions. Safety gets its own field (§5).

---

## 7. Governance

- **Maintainers** (small at first, later a board): final say on taxonomy, disputes, licences and partner agreements. Proposed start: the architect plus two or three named advisors under a one-page governance note that also says how the architect can be replaced.
- **Academic advisors:** named people whose reviews carry weight for expert-reviewed promotions in their field.
- **Contributors:** anyone may contribute nodes, glossary proposals and replication evidence.
- **Disputes:** settled by an advisor in the field, then by maintainer vote if advisors disagree. An automated consistency check can inform but never settle a dispute. Each step is logged on the node's history.
- **Taxonomy changes** need a maintainer vote with a published reason.

---

## 8. Licensing

Decided 15 December 2026.

- **Content:** [CC BY 4.0](LICENSE-CONTENT) for nodes, glossary and other original text. Attribution is the only duty; provenance records are the attribution trail.
- **Code:** [MIT](LICENSE).
- **No contributor licence agreement.** Contributors publish under the licence that applies and confirm with a commit sign-off that they had the right to. Pseudonyms are fine.
- **Third-party material** keeps its own licence; only the reuse-allowed tier in §3.9 may be copied.
- **AI-drafted text:** its copyright status is unsettled in several jurisdictions. Human acceptance plus original wording is the safeguard; get legal advice before any paid data service.

The earlier plan (CC BY-NC plus a commercial licence plus a CLA) was dropped because the non-commercial clause shut out funders and partners who require open licences, and a CLA signed by pseudonymous contributors gave weak proof of rights.

---

## 9. Funding

Several small sources rather than one large one: donations, grants (cultural preservation, sustainability, education), course modules for institutions, printed or PDF compilations, workshops, and later paid services for data users (curated extracts, guarantees, support). The first year is likely founder time, donations and a first grant. No funder pays for an idea without reviewed content: the pilot is the grant application.

---

## 10. Decisions made

- **AI footprint (15 Dec 2026):** AI may draft; a claim counts only once a named human accepts it. Unaccepted AI claims stay at `low` or `unknown`. The existing 65 AI-drafted nodes stay, visibly marked.
- **Provenance** on every claim; AI-inferred is visibly second-class.
- **Licence (15 Dec 2026):** CC BY 4.0 for content, MIT for code, no CLA.
- **Language (15 Dec 2026):** English first, to reach international academia; other languages later through the glossary's Wikidata labels.
- **Working name (15 Dec 2026):** "Human Vault" until a legal entity is registered.
- **Validation:** four tiers, separate from safety.
- **Graph:** acyclic prerequisites plus "improves" edges.
- **Vocabularies:** fixed lists with a proposal queue.
- **History:** no hard deletes; revisions only.
- **IDs:** the eight-character scheme in §3.8.
- **Sources:** the three tiers in §3.9; international standards listed first.
- **Build:** a local-first web app (React, TypeScript, Vite, IndexedDB) behind a `Repository` interface, so a server can replace browser storage later. Server work still needs its own validation, authorisation and synchronisation.
- **Identity (proposal, not built):** pseudonymous contributor accounts with public keys (Ed25519, GitHub SSH or GPG keys, passkeys), optional email recovery. Expert approvals need separately established qualifications.

---

## 11. Open questions

Each has a recommendation that is not yet decided. Settle each one when it starts to block.

1. **Hosting.** Recommended: versioned JSON releases in the public Git repository, each deposited on Zenodo (with a DOI) and mirrored to the Internet Archive; the app stays local-first; a live server only with the public platform. Not IPFS or Arweave: content that cannot be taken down is a liability for copyright claims, dangerous procedures and personal data. *Needed before the first release.*
2. **Legal entity and timing.** Recommended: architect plus two or three named advisors now; a Turkish association (dernek) when the first grant needs an applicant, or a partner university as host for academic grants. A foundation (vakıf) or a company fits poorly. *Needed before the first grant.*
3. **First academic partner.** Recommended: one person whose own work gains from the pilot, such as an experimental archaeologist or historian of technology, with European partners first. *Outreach is paused until the maintainer restarts it.*
4. **Funding for the pilot.** Recommended: founder time, then a small grant with the pilot as evidence, crowdfunding last.
5. **Final name.** Decide before registering an entity, domain or trademark; check registries for a shortlist of three.
