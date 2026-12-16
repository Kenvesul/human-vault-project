# Human Vault — HUMAN-AUTHORED content pilot

This is a proposed research and editorial plan for ten nodes, with blank recording templates. It is not the Genesis corpus, evidence that ten nodes exist, a completed source review, or a physical procedure. No experimental outcomes, measurements, authors, reviewers, qualifications, or permissions are supplied here. All are to be entered by the humans responsible for the work.

The local application starts empty. Its technical checks cannot establish scientific correctness or human authorship. The [completion plan](../../COMPLETION_PLAN.md) requires a human-authored pilot before scaling toward approximately 100 P/F-branch nodes or evaluating an AI assistance pipeline. Read the [architecture](ARCHITECTURE.md) for the narrower limits of the implemented schema and evidence badges.

## Ownership and authorship rule

Assign real people to corpus maintainer, node author, domain reviewer, independent replication reporter, and evidence/archive custodian roles. Keep names, relevant competence, scope, conflicts of interest, and acceptance dates in the pilot record. Roles listed here are responsibilities to assign, not appointments already made.

**Every Genesis knowledge claim and physical procedure must be written by a human from inspected sources and their documented expertise.** An outline, empty template, imported demonstration fixture, or AI-generated wording is not a completed human-authored node. Human acceptance does not convert AI-derived material into human origin. Keep any AI-assisted candidates outside the Genesis submission and retain their model/source/acceptance provenance if stored in a separate working collection. Do not relabel AI-derived content to meet the rule.

The software can record `human`, `ai-inferred`, or `legacy` origin; it cannot verify the author's process or automatically enforce a Genesis-only collection. Human authorship declarations, editorial scrutiny, and retained supporting records remain necessary. No generated physical steps should be copied from this documentation; none are provided.

## Proposed ten-node research outline

The codes below are **planning labels**, not canonical node IDs and not records already created. Let the application allocate actual IDs and maintain the mapping in the pilot manifest. Branches indicate the proposed P/F scope. Authors must establish whether each dependency is justified before recording it in the graph; this table is an editorial research order, not a proven technological sequence.

| Planning label | Candidate subject | Branch | Candidate prerequisite topics | Questions for human research and review |
|---|---|---|---|---|
| R01 | Lithic raw-material identification | P | None proposed | Which identifications and property descriptions are supported, and under what regional/material limits? |
| R02 | Stone-tool production and maintenance | P | R01 | Which claims concern original production, maintenance, or interpretation of artifacts, and what evidence distinguishes them? |
| R03 | Plant-fiber characterization | P | None proposed | Which botanical/material identifications are substantiated, and which variation is unmeasured? |
| R04 | Fiber cordage | P | R03 | What evidence supports material compatibility and output assessment, and what remains context dependent? |
| R05 | Wood joining and shelter components | P | R02, R04 | What is supported for individual components, and what has not been established for complete structures? |
| R06 | Clay and temper characterization | P | None proposed | Which material descriptions are directly observed, inferred, or unknown? |
| R07 | Unfired ceramic forms | P | R06 | Which documented properties can be assessed before firing, and what assumptions require evidence? |
| R08 | Fuel characterization | F | None proposed | How do sources define and measure fuel properties, and where is applicability uncertain? |
| R09 | Fire and thermal-context documentation | F | R08 | Which contextual observations and measurements are necessary to interpret a published result? |
| R10 | Ceramic firing and output assessment | F | R07, R09 | Which output claims are supported for the exact recorded conditions, and which are broader extrapolations? |

The proposed prerequisite outline is acyclic. Any eventual feedback relationship should be justified and recorded separately as `improves`; it must not be inserted as a prerequisite cycle. Pin accepted dependency versions for review/replication packages. An expert can change or reject any subject or edge before authoring proceeds.

No topic-specific publication has been selected or claimed to support these nodes. For each topic, human researchers should locate and actually inspect relevant primary papers, institutional technical reports, museum research, and appropriate government references, then record their scope and limits. Do not invent a bibliography or copy the design sources below as evidence for physical claims they do not address.

## Research-to-record workflow

1. **Scope and assign.** Record the question, intended audience/context, exclusions, human author, reviewer needs, and unresolved dependencies. Keep each unfinished node Draft.
2. **Build a source registry.** Inspect original sources, record precise locators and retrievable references, and distinguish source applicability from source rights. Record negative findings and conflicting sources as well as supporting ones.
3. **Map claims.** Identify the exact node field and source passage/data behind each assertion. Explain uncertainty and confidence in the research ledger. Missing facts remain explicit unknowns with a reason and a human owner for follow-up.
4. **Author independently.** The named human writes the node and glossary content. Save claim origin/contributor/source links, and preserve the outside-app originality/acceptance record. Physical procedures, safety assessment, and experimental planning belong to qualified humans; this document provides only the record structure.
5. **Freeze a review package.** Save the intended content revision, record its canonical ID, version and `revisionId`, pin dependencies, name the glossary revisions used, and download a complete backup. This fixes the review target even while the working collection evolves.
6. **Review against the rubric.** A qualified independent human assesses the exact package, records evidence and disagreements, and chooses the truthful outcome. Changed content requires a new revision and a new assessment; a form-completeness badge does not satisfy this stage.
7. **Record independent evidence.** When a real, appropriately overseen attempt has occurred, use the report template to preserve conditions, measurements, uncertainty, deviations, failures and supporting artifacts. Record unsuccessful attempts. Nothing in this plan instructs an experiment or supplies operating parameters.
8. **Curate and restore.** Check the evidence-to-revision links, reconcile unresolved findings without deleting history, preserve permitted supporting artifacts, and perform the README restore drill. Document schema gaps before expanding the corpus.

## Source registry and claim citation template

Create each inspected source in **Sources → Add source**. A saved source is immutable; corrections require another source ID. A claim can reference multiple source IDs. When different passages need different applicability notes, use clearly identified source records/locators and the claim ledger; the current model has no dedicated per-claim source-locator object.

| App field | Human-entered value |
|---|---|
| `id` | Application-generated source ID; copy it into the ledger after saving. |
| `title` | [Exact title and edition/version, where relevant.] |
| `authors` | [Actual authors or responsible institution.] |
| `kind` | [paper / book / video / field-report / expert-testimony / standard / other.] |
| `url` | [Verified retrievable HTTP(S) reference, where available.] |
| `locator` | [DOI or ISBN as appropriate, plus precise page/section/figure/table/timestamp.] |
| `accessedAt` | [Actual access date; do not imply a source was inspected if it was not.] |
| `rights` | [unknown / reference-only / reuse-permitted.] |
| `license` | [Observed license or actual permission reference; leave uncertain rights explicit.] |
| `notes` | [Scope, studied context, evidence type, limitations, contradictions, applicability, and any correction to an earlier source ID.] |

Copy this research ledger alongside the full backup; it is not an additional schema object imported by the app:

```text
Pilot planning label:
Canonical node ID / version / revisionId:
Claim location (field path; stable step/failure ID if applicable):
Human-authored assertion, or explicit unknown and reason:
Source ID(s) and precise locator(s):
Evidence inspected and what it supports:
Applicability to this node and limits of extrapolation:
Conflicting or unsuccessful evidence:
Confidence selection and rationale:
Human contributor and date:
Human acceptance decision, person and date:
Rights/quotation/attribution check and supporting permission record:
Unresolved question, responsible person and next research action:
```

Use a local citation such as `Human Vault: [node ID], version [number], revisionId [ID], [backup filename]`, with source IDs and locators for claims. These identifiers currently have no public resolution service. Include the full retained backup when sharing a review package, along with permitted evidence artifacts and their file manifest. The JSON alone does not contain the linked documents.

## Human authorship and originality checklist

The author and maintainer should complete this against a particular saved revision; unchecked items are outstanding work, not implicit approval.

- [ ] A named human wrote each Genesis assertion and procedure from inspected evidence; origin labels match the actual history.
- [ ] Each assertion has a claim location, source ID/locator, responsible contributor, and an evidence-specific confidence rationale in the ledger.
- [ ] Unknowns have substantive reasons. Placeholder text, guessed values, invented measurements, and unsupported generalizations have not been promoted into facts.
- [ ] Where an international standard (ISO, IEC, EN) covers the same ground as a national source, the reviewer read it first; claims cite it only where it supports them, and differences in limits between the two are written down (FOUNDATION §3.9).
- [ ] Quotations and paraphrases are distinguished in supporting notes; attribution, source rights and permission records have been reviewed separately.
- [ ] Inputs, outputs, tool classifications, glossary definitions, aliases and substitutions reflect inspected evidence; proposed glossary entries receive a recorded human decision.
- [ ] Safety, failure modes, sensory claims, success criteria and output specifications were assessed by appropriate humans, with limitations preserved. A documentation check is not a safety clearance.
- [ ] Dependencies have a justified relationship type and exact versions where needed; the manifest records the glossary context too.
- [ ] Contradictions and unsuccessful evidence are retained, with no selective deletion to obtain a stronger badge.
- [ ] Human acceptance, contributor roles/conflicts, and the exact revision/backup package are recorded outside the narrow automatic completeness checks.
- [ ] A fresh-profile restore preserves the package's revision identities, source links, and evidence records.

## Review rubric and template

This is an editorial rubric; it does not automatically score scientific validity. Use **supported**, **changes required**, or **not assessable**, with a reason and source location for each dimension. Do not replace qualified judgment with a numeric completeness score.

| Dimension | Reviewer records |
|---|---|
| Traceability | Whether each claim is supported by the cited passage/data for this context; any unsupported claims. |
| Authorship and rights | Evidence of human authorship, attribution, originality, and separately documented source permissions. |
| Definitions and resources | Terminology, material/tool distinctions, unknowns, units, and unproven substitutions. |
| Dependencies and context | Exact prerequisite versions, glossary context, and any unjustified ordering or feedback claim. |
| Observation and uncertainty | What is observed versus inferred, missing information, confidence rationale, and limits of sensory indicators. |
| Output and failure evidence | Whether criteria are assessable, failure evidence is represented, and proposed explanations have support. |
| Safety and applicability | Scope of the reviewer's competence, unresolved hazards, context restrictions, and questions needing separate assessment. |
| Disagreement and conclusions | Contradictory sources, limitations, required changes, and justification for the outcome. |

Complete the following only after an actual review:

```text
Review report identifier / actual assessment date:
Reviewer name:
Relevant qualifications and experience:
Independence from authorship, relationship/conflicts, and basis of declaration:
Canonical node ID / version / revisionId:
Backup filename and dependency/glossary revision manifest:
Scope assessed and exclusions:
Source/claim ledger examined:
Rubric findings (each dimension; claim locations and evidence):
Unresolved disagreements and required corrections:
Outcome: approved / changes-requested
Reasons, limitations, and matters not assessed:
Evidence/report URL (if available) and retained artifact location:
```

In **Evidence → Record attestation**, select the exact saved revision, `expert`, the truthful outcome, reviewer, qualifications, independence declaration, and findings in `notes`; link the report through `evidenceUrl` where available. The app timestamps the record when the form is created. Keep the actual assessment date in the report/notes rather than implying it is automatically the event date. The local app does not authenticate these entries.

A complete independent changes-requested record blocks higher tiers for its revision. Another approval does not resolve that negative automatically. Preserve the findings, revise the content and request assessment of the new revision. There is currently no same-revision negative-resolution workflow.

An optional ORCID iD can be recorded as contextual information in the external report; there is no dedicated ORCID field or authenticated ORCID connection here. Do not use an iD as evidence of identity, competence, independence, or authorization. ORCID explicitly distinguishes its identifier from identity verification. [ORCID guidance](https://support.orcid.org/hc/en-us/articles/360006972413-Does-an-ORCID-iD-assure-my-identity).

## Independent replication report template

This template records work that actually occurred. It contains no experimental method, physical instructions, operating conditions to follow, or invented result. A successful attempt supports a conclusion only within the recorded evidence and scope. The National Academies distinguishes reproducibility using the same data/computation, replication involving independent data, and generalizability beyond a study's context. [Reproducibility and Replicability in Science](https://www.nationalacademies.org/read/25303/chapter/3).

```text
Report identifier / actual observation or attempt date(s):
Experimenter(s), roles, relevant qualifications and experience:
Independence from authorship and original work; relationships/conflicts:
Canonical node ID / version / revisionId assessed:
Prior expert approval record ID and scope:
Backup filename; pinned dependencies; relevant glossary revision IDs:
Research question and previously defined output/success criteria:
Conditions actually observed:
Materials, documented properties, origins/lots and substitutions actually used:
Tools/equipment identifiers and relevant measurement/calibration records:
Operator/context information relevant to interpretation:
Sample/attempt count and selection; records of all attempts:
Measurements with units, method references, raw-data locations and uncertainty:
Results against each stated criterion:
Deviations from the referenced revision, or explicit statement that none occurred:
Unsuccessful outcomes, anomalies, missing observations, and contrary evidence:
Outcome: successful / unsuccessful
Scope of the conclusion, limitations and unsupported generalizations:
Evidence/report URL:
Artifact manifest (files, authors, dates, access/permission information):
Reviewer/custodian checks and remaining research questions:
```

Map actual conditions/materials to `conditions`, results/uncertainty to `measurements`, departures to `deviations`, and conclusions/limitations to `notes`. Put the supporting report URL in `evidenceUrl`. Detailed data, manifests and event dates remain in the external report; there is no dedicated attachment store or structured measurement schema in the app. Preserve permitted artifacts separately from the JSON backup.

The software requires a complete independent expert approval for the same revision before any replication record can be saved, including an unsuccessful one. Do not invent or backdate approval to enter an observation. Preserve observations made before that prerequisite as source/field reports and outside-app research records; address the model limitation with the maintainer. A non-independent report can be retained once prerequisites are met but cannot raise the tier. An incomplete attempt should not be described as a successful physical replication merely to fill a form.

Only complete, independent local replication records with conditions, measurements, deviations and a valid evidence URL participate in the higher-tier calculation. An unsuccessful qualifying record blocks promotion. Links and declarations are not independently checked by the software, and a badge never supplies safety certification.

## Pilot manifest and acceptance gate

Maintain this manifest outside the application and bundle it with each pilot backup. The app has no dedicated corpus-release or author-signoff object.

```text
Pilot package label and date:
Corpus maintainer / evidence custodian:
Application version and workspace schema:
Backup filename and exported workspace revision:
R01–R10 mapping to canonical node ID, version and revisionId:
Per-node human author, acceptance record, reviewer and qualification record:
Pinned dependency versions and relevant glossary revision IDs:
Source/claim ledgers, report IDs and artifact manifest:
Outstanding unknowns, disagreements, rights questions and schema gaps:
Restore drill date, browser/profile/origin and observed result:
Pilot decision, responsible humans, reasons, and remaining work:
```

The pilot can advance only when humans have checked all ten canonical records for traceable claims, genuine human acceptance, attributable source rights, and appropriate independent review. Any claimed replication tier needs actual independent evidence for that exact revision. Record unresolved contradictions and unsuccessful attempts; do not present the corpus as uniformly replicated unless all corresponding evidence exists. Separately confirm backup restoration and that reviewers can reconstruct the relevant reading context.

Passing software tests does not satisfy this content gate. A node with explicit unknowns may be internally consistent but still unsuitable for pilot acceptance. The reviewer and corpus maintainer must decide which unknowns are acceptable for the stated scope and document their reasons. Resolve schema gaps and this pilot gate before scaling authoring. Public publication, authenticated reviewer permissions, and an AI pipeline remain unimplemented and do not become available when this template is filled.

## Established design references

These are the plan's existing methodological/design references. They do not establish any physical claim in R01–R10.

- Wilkinson et al., [The FAIR Guiding Principles for scientific data management and stewardship](https://www.nature.com/articles/sdata201618), Scientific Data (2016): motivates identifiable, discoverable, interpretable records with provenance and explicit reuse conditions. Apply that guidance through source metadata, the claim ledger, and retained packages; the local workspace has no public discoverability service.
- W3C, [PROV-O: The PROV Ontology](https://www.w3.org/TR/prov-o/) (2013): motivates keeping entities, activities, responsible actors and derivation explicit. The templates distinguish authorship, source evidence, review and replication; they do not claim a formal PROV serialization.
- National Academies, [Reproducibility and Replicability in Science](https://www.nationalacademies.org/read/25303/chapter/3) (2019): informs the distinction among reproducibility, replication and generalizability, and the importance of interpreting evidence in its recorded context.
- Kleppmann et al., [Local-first software: You own your data, in spite of the cloud](https://www.inkandswitch.com/essay/local-first/), Onward! (2019): informs keeping usable local records and portable archives. A complete package includes separately preserved source/evidence artifacts, not just browser data.
- ORCID, [Does an ORCID iD assure my identity?](https://support.orcid.org/hc/en-us/articles/360006972413-Does-an-ORCID-iD-assure-my-identity): informs separating identifier linkage, identity assurance, qualifications and reviewer authority. None should be inferred from a locally entered name or identifier.
