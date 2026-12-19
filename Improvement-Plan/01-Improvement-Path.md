# Improvement path for the implementation agent

[Baseline and sequence](README.md) · [Test method](02-Test-Method.md) · [Regression cases](03-Regression-Cases.md) · [Recheck](04-Recheck.md)

Start from the reviewed revision, or record how your starting revision differs. The observed behavior below was reproduced unless labeled as a code observation. The design choices and priorities are recommendations. In each change, capture the failing case first, make the smallest complete correction, then run the assigned tests and the shared checks. Keep unrelated formatting and component rewrites out of corrective changes.

**P0** marks a blocker for the affected workflow. **P1** covers correctness, usability and release checks needed before scaling the local edition. A publication blocker applies when distributing a package. Authors can continue working in isolated draft collections while those checks are built.

## What must survive every change

- Keep a fresh workspace empty. Loading examples remains an explicit action.
- Preserve the [repository contract](../App/src/repository.ts). A commit compares the expected revision and writes current and previous snapshots in one transaction. A failed or stale write changes neither snapshot. Broadcast messages are advisory.
- Preserve immutable history, archive/restore, local layout precedence and the destination workspace identity. Keep logical ID, revision ID, content version, workspace revision, schema version and file format version separate.
- Keep the four derived evidence tiers. Exact-revision expert and replication records stay attached to the assessed revision. Keep negative evidence visible. A successful import, form completion or AI acceptance grants no expert status.
- Continue reading existing schema-2 workspaces. If a change introduces persistent fields or new rejection rules, test a real prior workspace before enabling them on startup. Keep an export route for older data. Document recovery before any irreversible migration.

## Delivery 1 · Protect work and review targets

### HV-01 Protect unsaved work

**P0 · First change · [Cases 01A–01D](03-Regression-Cases.md#hv-01)**

**Observed.** With an unsaved node open, I inspected a conflicting source through the backup dialog. The node form disappeared without confirmation. In a second run, I agreed to discard an unsaved node while importing an unrelated record. The original draft stayed on screen, further edits still showed “Saved locally”, and navigating away lost the edits without a prompt.

**Where.** [App.tsx](../App/src/App.tsx#L38) clears the dirty flag in `mayLeave`. Source and glossary inspection change pages directly in `inspectConflictTarget`. Import and reload can leave the same form mounted. [useUnsavedChanges.ts](../App/src/components/useUnsavedChanges.ts) reports changes when its boolean changes, so a form that stays dirty may never signal again.

1. Separate permission to leave from actually discarding a form. Make one navigation path cover inspection, normal navigation, selection, import, stale reload and the one-click reference load. Run the decision before closing the dialog or changing the paused import.
2. If the user cancels, preserve the draft, file, resolutions, focus and visible status. If they confirm, reset or remount the correct editor after a successful transition. Preserve input and restore the guard after validation or storage failure.
3. Check state again when a delayed file read or pack request completes. Ignore superseded responses. Prevent an outstanding fetch from applying a pack after the user has moved on to a different draft.
4. Keep errors and stale state visible alongside save status. Tie “Saved locally” to the displayed content. A saved workspace and an unsaved form can coexist.

**Exit.** Every editor survives a cancelled transition. Confirmed discard has a visible effect. Subsequent edits always restore the guard. A failed commit leaves the original text recoverable and both snapshots intact.

### HV-02 Bind evidence to the displayed revision

**P0 · After HV-01 · [Cases 02A–02C](03-Regression-Cases.md#hv-02)**

**Observed.** With A v1 and A v2 stored, both the history selector and a pinned dependency opened v1. Opening Evidence → Record attestation preselected v2. The dependency button also displayed v2's title next to “Pinned to version 1”. A reviewer could submit a record against the wrong version.

**Where.** [NodeWorkbench.tsx](../App/src/components/NodeWorkbench.tsx#L33) owns `viewRevision`. [App.tsx](../App/src/App.tsx#L159) derives `selected` from the latest node and passes that revision to [ReviewCatalog.start](../App/src/components/CatalogPanel.tsx#L173). The dependency label separately uses the latest target.

1. Give the shell an explicit displayed revision, separate from the latest editable revision. Resolve an exact pin once and use the result for title, archive state, citation, visible evidence and review target. Show when a newer version exists.
2. Carry that revision into Evidence. Show logical ID, version, title and a readable revision identifier before submit. With no explicit valid target, require a selection. Never silently substitute the first node or newest version for a missing target.
3. Preserve the explicit “Edit latest revision” behavior. An edit from the historical view still appends to the latest version. Keep that distinction visible when returning from Evidence or reloading another tab's work.

**Exit.** Reading A v1, copying its citation and recording evidence all identify the same stored revision. A v2 has no new evidence. The next edit appends A v3 from v2.

## Delivery 2 · Make backup and merge reliable

### HV-03 Make every backup recoverable

**P0 · Independent of graph work · [Cases 03A–03D](03-Regression-Cases.md#hv-03)**

**Observed.** [serializeBackup](../App/src/transfer.ts#L264) exported a valid 21,327,977-byte archive in a synthetic run with 65 nodes and 14 revisions each. [prepareImport](../App/src/transfer.ts#L888) rejects anything above 20,971,520 bytes. [BackupDialog](../App/src/components/BackupDialog.tsx#L189) repeats the limit. A single large text field produced the same failure. Recovery uses the same serializer.

1. Measure the exact encoded bytes of the final envelope, including diagnostics and formatting. Use one definition of the input limit and consistent MiB units. Show size and restore compatibility before download, including on the recovery screen.
2. Deliver an immediate warning for oversized files. Keep a way to preserve the full raw archive even above the current limit. A warning alone leaves the recovery problem open.
3. Provide a bounded recovery path. One approach is a versioned multipart export with a manifest, ordered parts, byte counts and content digests. Verify all parts, assemble and validate the entire candidate before a single commit. Keep the ordinary v2 import. Include an explicit bounded path for existing oversized v2 files, such as a local conversion flow. A different design is acceptable if it passes the same restore and failure cases.
4. Do not truncate diagnostics, remove old revisions, silently lift all limits or save partial chunks as a recovery strategy. Preserve the original healthy profile during restore. If migration changes the envelope, keep workspace schema and IndexedDB versions independent.

**Exit.** The app can recover the reproduced oversized workspace into a fresh profile and compare it record by record. It explains unsupported limits before claiming success. A missing part, corrupt input, cancellation or quota failure leaves the destination intact.

### HV-04 Make duplicate imports harmless

**P1 · Before HV-05 · [Cases 04A–04C](03-Regression-Cases.md#hv-04)**

**Observed.** A tag proposal created in the UI conflicted with its own unmodified JSON backup after reload. The comparison had zero changed fields. Separately, importing an exact duplicate that added zero records advanced the workspace revision from 3 to 4. That redundant save rotates the single recovery snapshot.

**Where.** [CatalogPanel.tsx](../App/src/components/CatalogPanel.tsx#L68) persists `branch: undefined` for a tag or epoch. Structured cloning retains the property. JSON drops it. [sameRecord](../App/src/repository.ts#L44) compares the keys. [prepareImport](../App/src/transfer.ts#L1077) counts only four collections in its summary and the UI still calls the repository.

1. Omit absent optional fields consistently on new writes. Define equality for already-saved optional undefined fields and their missing JSON equivalents. Preserve distinctions between a real branch, missing data, null, array order and changed content. Keep historical stored records untouched.
2. Compute semantic additions and skips for all six record collections plus layout. Include proposal-only, alias-only and position-only imports. Avoid writing when the effective result equals the destination. Apply this rule to file, resolved, legacy where applicable and bundled imports.
3. Report “Already up to date” for a true no-op. Keep the previous snapshot, counter and unsaved form. Skip the remote-tab notification. Do not suppress an actual conflict or use summary text to decide whether data changed.

**Exit.** Reimporting a backup of the same workspace or a previously loaded identical pack has zero side effects. A different taxonomy decision or source still triggers review.

### HV-05 Preserve references through conflicts

**P0 · After HV-04 · [Cases 05A–05F](03-Regression-Cases.md#hv-05)**

**Observed.** Local A v1 contained “LOCAL”. Incoming A v1 contained “INCOMING” under a different revision ID, and new B pinned incoming A v1. Adopting A as v2 left B pointing to **LOCAL**. Validation returned zero errors because a v1 existed. Replaying a legacy file exposed another failure. Of 42 conflict decisions, 21 keys changed on the next preview. Choosing “Keep existing” for all still raised an unresolved conflict.

**Where.** [transfer.ts](../App/src/transfer.ts#L781) assigns new versions and IDs per collection and remaps source IDs. It does not map incoming dependency pins to adopted revisions. [migrateLegacy](../App/src/domain.ts#L409) creates fresh identities. [BackupDialog.tsx](../App/src/components/BackupDialog.tsx#L133) repeatedly prepares the same text on preview, resume and apply.

1. Parse, validate and, if necessary, migrate once per selected input. Keep a stable incoming snapshot for the session, including pause/resume. Bind user choices to the actual input and destination revision. Revalidate the candidate at commit and retain the repository's optimistic revision check. If the destination changes, show the new differences and require reconfirmation.
2. Allocate final IDs and consecutive versions using the chosen actions in a first pass. Track each incoming logical ID, version and revision ID against its exact destination or an explicit skip. Keep generated IDs stable for the displayed plan. Handle nodes, glossary, sources, proposals, reviews and aliases.
3. Resolve incoming edges against the incoming snapshot first. For an adopted pin, rewrite the **incoming dependent** to the mapped version. Assign a fresh revision identity when its contents change. Apply the rule to both edge types, multi-level chains, copied source references and nested claims. Existing stored references stay unchanged.
4. If the user skips a different target, never silently interpret its number as equivalent. Show the affected dependents and ask for an explicit destination or skip them. Show changes in context for floating dependencies and logical glossary references. Preserve intentional “follow latest” semantics.
5. Keep evidence only on the unchanged exact assessed snapshot. List skipped reviews individually, including a review invalidated indirectly by a source or pin rewrite. Never retarget an approval to newly created content. Flag a changed source or glossary context even if the referencing node's bytes stayed the same.
6. Validate the complete resolved graph, aliases, source links, evidence and chronology. A missing target, ambiguous mapping, cycle or stale preview blocks the whole commit. Preserve older ambiguous alias records for inspection if stricter new checks would strand a saved workspace.

**Exit.** Following B's pin after save, reload and fresh restore reaches the incoming content the user chose. An unresolved reference cannot be silently substituted. Preview, selected actions and saved results agree.

### HV-06 Make conflict choices inspectable

**P1 · Use the plan from HV-05 · [Cases 06A–06D](03-Regression-Cases.md#hv-06)**

**Observed.** Changing just a failure's cause produced a “Step 1” diff with identical visible values. A contributor/model change also yielded identical values. With local v1 and v2, keeping the first conflict and adopting the second displayed proposed v4 while the merge actually created v3.

**Code observation.** [Diff formatting](../App/src/transfer.ts#L285) truncates or omits fields. [Conflict detection](../App/src/transfer.ts#L493) predicts version numbers before decisions. The [dialog](../App/src/components/BackupDialog.tsx#L466) displays only the first 100 notes and can bury skipped reviews behind ordinary warnings.

1. Compare full data first. Present differences by field path and stable nested ID, including failure causes and resolutions, cue provenance, timestamps, media, model, contributor, confidence rationale and review targets. Provide expansion for long values and a full-record fallback if a difference lacks a formatter.
2. Derive versions, copied IDs, skipped reviews and all collection counts from the actual plan. Describe bulk actions accurately when some records must be copied or kept. Make the exact reviewed record reachable from a conflict.
3. Put blocking errors and skipped evidence above ordinary warnings. Provide access to every diagnostic through paging or filters. On file replacement or close, discard obsolete requests and session choices. Use keyboard-operable choices with a visible focus indicator.

**Exit.** Every conflict exposes the actual difference. Saving mixed choices produces exactly the reviewed result. The user sees skipped evidence before confirmation even on the full reference pack.

## Delivery 3 · Keep review and publication trustworthy

### HV-07 Reassess edited AI claims

**P0 for review · After HV-02 and HV-05 · [Cases 07A–07D](03-Regression-Cases.md#hv-07)**

**Observed.** I accepted a claim in a disposable copy, revised its text and validated the workspace. The old `acceptedBy` name remained, validation reported zero errors and the changed claim was absent from the queue. That name describes a decision on different wording.

**Where.** [reviseNode](../App/src/domain.ts#L52) clones the record. [ClaimEditor](../App/src/components/ClaimEditor.tsx#L14) carries acceptance through field patches. [NodeWorkbench](../App/src/components/NodeWorkbench.tsx#L120) accepts all pending claims even though [acceptAiClaimsInNode](../App/src/domain.ts#L724) supports selected paths.

1. Define which changes require renewed acceptance. Recommended minimums are text or unknown state, cited sources, origin, contributor, model, confidence, rationale and relevant claim context. Keep an unchanged claim's acceptance through a title-only edit or stable-ID reorder. Treat ambiguous movements conservatively.
2. Centralize this rule for node and glossary edits, substitutions, imported changes and conflict copies. Preserve AI origin and historical model attribution. Represent any replacement model explicitly. Avoid relying on a single editable name as proof of renewed review.
3. Show the prior and current claim with citations. Allow selection of individual claims, a reviewer and a note. Make bulk acceptance explicit about scope and count. Distinguish accepting a term from accepting its AI definition or substitutions. Keep the two higher evidence tiers independent.
4. Preserve prior records exactly. For older histories where renewed acceptance cannot be established, flag the uncertainty for human inspection. Avoid silently revoking or fabricating prior decisions. If a new event record is needed, design the read, migration and backup contract first.

**Exit.** An edited claim is pending until explicitly accepted again. Previous decisions remain inspectable. The queue, reader, tier computation and export agree about the changed claim.

### HV-08 Make publication scope explicit

**P0 before distribution · After HV-05 and HV-07 · [Cases 08A–08D](03-Regression-Cases.md#hv-08)**

**Observed.** With “Exclude unaccepted AI claims” enabled, a human-only node could still export an unaccepted AI glossary definition. A separate package resolved a pin to A v1 in the manifest while including only A v2 in the node payload. The default reference export included 65 drafts, 128 referenced terms and all 55 sources. These behaviors matter when a recipient expects to reconstruct a record from the package alone.

**Where.** [serializePublicationExport](../App/src/transfer.ts#L160) filters latest nodes before collecting terms and emits full matching source and review objects. [BackupDialog.tsx](../App/src/components/BackupDialog.tsx#L116) initially selects Draft and leaves the AI filter off.

1. Describe the existing v1 format as a selection with a context manifest. For a self-contained package, traverse prerequisites by exact revision, then include each necessary glossary revision, source and eligible review once. Identify improvement links separately, including cycles. Record external references explicitly when offering a manifest-only mode.
2. Apply the chosen filters to every included claim, including glossary definitions and substitutions. If a mandatory prerequisite or term is excluded, show the dependent record and reason. Omit that root or block self-contained export. Never relax the filter to fill a gap.
3. Preview counts, excluded roots, missing context, draft and AI status, recorded rights flags, personal identifiers, source notes, evidence links and other free text. Use an allowlist for fields meant for distribution. Keep full private backup available separately. A license label or source flag cannot replace the project's human permissions review.
4. Version a changed publication contract separately. Provide a schema and a package validator that checks internal references, filters and counts. Keep publication input out of the workspace restore route. For citations, avoid guessing publication year from unrelated numbers in notes or producing duplicate BibTeX keys after normalization.

**Exit.** A recipient can identify included revisions and all excluded context. Strict packages contain no pending AI assertion in any collection. The full backup remains lossless. Publication requires a separate intentional action.

## Delivery 4 · Reproduce releases and scale the local workflow

### HV-09 Add compatibility checks to the release process

**P1 · Establish the baseline job first, expand with each fix · [Cases 09A–09D](03-Regression-Cases.md#hv-09)**

**Observed.** The 20-node pack from `0b5b0f2` upgraded cleanly. The next pack from `c44c06c` produced 20 node, seven glossary, four source and one taxonomy conflict against the current pack. Bulk adoption validated, but retrying the current file after that choice raised 33 conflicts. This is a real case of published identities carrying different data in Git history. Whether those files were deployed to users is unknown.

The committed [schema](../App/schema/human-vault-v2.schema.json) and [runtime](../App/src/domain.ts#L66) also disagree on some simple values. The schema accepts `G-00000`, null claim text with a blank reason and a sub-block proposal missing its branch. The runtime rejects each. Import tolerates a wrapped vault without the schema-required export time and diagnostics.

1. Maintain a versioned compatibility matrix for raw v2, v2 backup, legacy input, publication and reference releases. Keep strict output requirements. Explicitly document accepted older input forms, including omitted envelope metadata. Continue recomputing validation. Use runtime rules for cross-record references, time ordering, graph cycles and evidence eligibility.
2. Add Draft 2020-12 validation to automated checks. Generate or copy the served schema from one source. Compare both distributed knowledge files, all referenced data, stable IDs and diagnostic totals. Test actual prior-release inputs. Increment content versions when a released record changes. New source content needs a new source ID, with affected claim links revised.
3. For the already divergent pack, offer an explicit one-time reconciliation preview keyed to a known pack and matching content. Do not assume all similar user records came from that pack. Preserve previous records and user-added revisions. Ensure a retry cannot keep adding equivalent versions or copies.
4. Verify generator output in an isolated directory. I reproduced the same content with a changed `exportedAt`. Pin a release timestamp for reproducible bytes or compare after removing just that envelope field. Keep real user backup times accurate.
5. Promote the [example CI file](../App/docs/ci-workflow-example.yml) into the repository's actual CI configuration when implementing. Run a clean install, lint, type checks, tests, production build, schema and pack comparisons, and the browser suite. Type-check browser tests and Playwright config explicitly. Current TS projects include `src` and `vite.config.ts`.
6. Reconcile the 0.2.0 package with the lockfile's two 0.1.0 version fields, README and foundation headers. Update [architecture](../App/docs/ARCHITECTURE.md) and [implementation status](../IMPLEMENTATION_STATUS.md) for conflict choices, pin navigation, aliases, taxonomy, schema, publication and optional fields. Preserve dated historical findings. A Git remote named `origin` exists. No active workflow file was tracked in this baseline.

**Exit.** A clean checkout can reproduce test results and identify any unintended data change. The historical packs have an explicit, tested path. Human-authored pilot acceptance stays outside CI.

### HV-10 Use exact revisions throughout the graph

**P1 · After HV-02 and HV-05 · [Cases 10A–10C](03-Regression-Cases.md#hv-10)**

**Observed.** In a shared chain, changing only the order of a root's prerequisites changed the displayed depth of an ancestor from 2 to 3. In a second valid graph, two paths required A v1 and A v2 with identical input amounts. The chain contained both revisions, but the materials table collapsed the uses into one.

1. Define depth as the longest prerequisite path from the selected revision. Compute a revision-level ordering, then propagate depths over it. Retain each direct parent and its pin information. Prefer iterative traversal for deep chains, following the existing cycle validator.
2. Key bill-of-materials usage by source revision and resource role. Show the source version and link to it. Deduplicate a shared exact revision, retain distinct revisions and keep unknown quantities or incompatible units separate.
3. Share target resolution across [domain.ts](../App/src/domain.ts#L465), [Explorer](../App/src/components/Explorer.tsx#L22), the reader, export and import checks. Label the graph as a latest-record overview if it collapses historical versions. Show hidden or archived context and the exact chain in the reader. Exclude `improves` from prerequisite depth and materials.

**Exit.** Edge order does not change depth or membership. The table and reader distinguish two revisions of one logical node. A long valid chain can be inspected without a recursion failure.

### HV-11 Make the review queue usable at scale

**P1 · After HV-07 · [Cases 11A–11D](03-Regression-Cases.md#hv-11)**

**Observed.** The first bundled node showed 163 validation findings, 140 with workspace glossary paths. In the 520-node synthetic fixture the three Evidence calculations took a median 798 ms in Node. [ReviewCatalog](../App/src/components/CatalogPanel.tsx#L169) invokes them again on renders, including form edits. That timing excludes rendering and IndexedDB.

**Code observation.** The sidebar adds claims, terms and taxonomy proposals. Evidence shows a node-only audit alongside the larger queue and links only to nodes. The queue panel is hidden when no active nodes exist. A glossary-only workspace can therefore have pending tasks with no corresponding Evidence list.

1. Label counts by scope. Provide filters and links for node claims, glossary definitions and substitutions, term decisions, taxonomy and data-quality findings. Show remaining tasks when there are zero nodes. Preserve a curator's filters, page and return position.
2. Link a finding to its exact field and show the relevant source locator, lineage and decision history together. Keep global warnings in the workspace audit. Preserve all errors that can block the current edit. Avoid hiding findings behind an arbitrary first page.
3. Cache audit, queue and duplicate calculations per saved content snapshot. Precompute normalized tokens once per entity and reuse revision, glossary, source and review indexes. Move heavy work off the typing path if measurements still warrant it. Check output parity before and after optimization.
4. Avoid double validation and repeated graph walks during [workbench renders](../App/src/components/NodeWorkbench.tsx#L52). Retain full validation on commit and at the repository boundary. Separate reading and editing components as touched. Defer repository redesign until storage and rendering are measured separately.
5. Give authors a way to retain a draft while adding a missing citation or term. If implementing automatic draft recovery, store private drafts separately from committed history, keyed by workspace and base revision. Offer restore, compare and discard. Never publish a draft or merge one across a stale base without review.

**Exit.** Every counted item is reachable, relevant warnings are identifiable and typing into a review form does not run a full duplicate scan. Attach before/after results using the [measurement method](02-Test-Method.md#performance-measurement).

### HV-12 Cover accessibility and offline updates

**P1 · Can start after HV-01 · [Cases 12A–12E](03-Regression-Cases.md#hv-12)**

**Observed.** Chrome's accessibility snapshot at 900 pixels showed five unnamed navigation buttons. At a 320-pixel viewport the document was 340 pixels wide. The existing browser suite checks 390 pixels. A warmed production worker did load all 65 records offline and allowed an archive download.

1. Give every navigation control a persistent accessible name. [index.css](../App/src/index.css#L13) hides the text at intermediate widths. Remove the body-width constraint and handle long IDs, diagnostic text, tables and dialog columns on small screens. Preserve keyboard focus across modal close, inspect, return and errors.
2. Provide native radio controls or complete keyboard behavior for conflict choices. Test the shortcut inside forms and dialogs, zoom, focus order, reduced motion and a list equivalent to graph navigation. Add a keyboard way to reset or adjust saved positions.
3. Distinguish network state, worker readiness and save state. The [worker registration](../App/src/main.tsx) currently logs a failure to the console. Surface a failed or waiting installation, prevent disruptive activation mid-edit, and identify the active release. Keep external media opt-in with readable offline fallbacks.
4. Exercise two successive builds of the [offline shell](../App/scripts/build-offline.mjs) at the same origin. Check the shell, data and schema as one release. Include a failed update and both open and closed tabs. Preserve workspace data during cache recovery.

**Exit.** Keyboard and narrow-screen users can complete authoring, inspection and restore. A failed update preserves the last usable installation and the saved workspace. Report any device or assistive technology gaps explicitly.

## Human pilot and later releases

These stages follow the project's [existing roadmap](../COMPLETION_PLAN.md). Keep long-term work separate from the local fixes. Start assigning people and collecting review requirements while local defects are addressed.

| Stage | Deliverable and owner | Evidence needed to advance |
|---|---|---|
| 1. Rehearse the pilot | Maintainer and author use an isolated profile for one neutral practice record. Test citations, explicit unknowns, dependency pins, glossary context, review and fresh restore. | Another person reconstructs the same revision and context from the retained package. Record missing fields and confusing steps. |
| 2. Run the ten-node Genesis pilot | Human authors and qualified reviewers use the [R01–R10 templates](../App/docs/CONTENT_PILOT.md). Keep the AI reference pack in a different workspace. Assign a custodian for source and evidence records. | For each of ten records retain author declaration, claim-to-source ledger, applicability and rights review, exact IDs and versions, independent findings, unknowns and a successful restore. Report replication only where real evidence supports it. |
| 3. Decide schema and corpus expansion | Maintainer groups pilot findings by frequency and impact. Assess claim-specific locators, explicit acceptance history, review-context snapshots and disagreement resolution. | A proposed extension has representative fixtures, migration and backwards-read tests, and a recovery drill. Expand toward 100 human-authored P/F records only after the human pilot decision. |
| 4. Evaluate assistance | Curators compare candidate extraction to a held-out human set. Track unsupported suggestions, correct citations, preservation of unknowns and reviewer time. | Agree the evaluation thresholds before running it. Human reviewers can reject every suggestion. No automatic publication, category approval or evidence promotion. |
| 5. Plan a public platform | Operator defines hosting, funding, permissions, moderation and contributor agreements. Engineers pilot a transactional API repository with durable evidence, authenticated roles and explicit offline reconciliation. | In staging demonstrate submission, independent authorized review, rejection of unauthorized state changes, retry without duplication, concurrent edits, backup restore and release rollback. |
| 6. Institutional delivery | Maintainer and partners define stable citations, versioned releases, translations and permitted uses. | A recipient can retrieve and reproduce a specific approved release. The operator documents the applicable permissions and agreements before distribution. |

**Decision point after each delivery.** Use the [recheck form](04-Recheck.md). A passing software review clears only the tested software scope. Human owners decide corpus acceptance, publication rights and public operations.

## Possible improvement · Risk field (not scheduled)

**Status: idea only, added 19 December 2026.** Nothing in the app, schema or data changes yet. Revisit after the human pilot, when schema 3 is decided.

**Idea.** Give each node a field that says whether the skill is still practised, or survives only in records and reconstructions. A reader could then tell a living craft from a lost one at a glance, and the project could point reviewers and funders at the skills most at risk.

**Model to follow.** The Heritage Crafts *Red List of Endangered Crafts* (UK, https://heritagecrafts.org.uk/categories-of-risk/) marks each craft with one of four statuses:

| Status | Meaning on their list |
|---|---|
| Extinct in the UK | No longer practised in the UK (they count only crafts lost within the past generation) |
| Critically endangered | Serious risk of no longer being practised: shrinking practitioner base, little training, poor financial viability |
| Endangered | Enough practitioners to pass skills on now, but serious concerns about the future |
| Currently viable | Enough practitioners to pass skills to the next generation; not the same as risk-free |

Their method adapts the IUCN Red List approach. A review panel of staff, trustees and craft-sector experts updates the list every two years, using practitioner counts, interviews and surveys (https://heritagecrafts.org.uk/redlistfaqs/).

**How it could fit the Vault.**

1. A controlled value with an explicit `unknown`, like every other Vault field (FOUNDATION §3.4), plus a region (their list covers only the UK) and an "assessed on" date, because a status goes stale.
2. The status is a claim like any other: it needs a source and counts only after a named human accepts it. AI may draft it; it may not set it.
3. Add a fifth value the Red List does not need: **documented only**, for skills known from texts or archaeology with no living practitioner anywhere (for example Roman concrete). That separates "lost in one country" from "lost everywhere".
4. Show it as a badge on the node and as a filter in the catalogue and graph.

**Licence caution.** Heritage Crafts says its list is "freely available for anyone to use" but gives no open licence, and its pages carry "Copyright 2025 Heritage Crafts Association". Cite and link their profiles as sources; do not copy their text into CC BY 4.0 Vault content without written permission.

**Scope limits.** UK only; food, farming and mechanical trades are largely outside their list. Other regions need other sources (for example UNESCO's Intangible Cultural Heritage lists).

**Possible partner.** Their makers directory links to living practitioners, who could act as named human reviewers for craft nodes, alongside EXARC. Outreach stays paused until the maintainer decides otherwise.
