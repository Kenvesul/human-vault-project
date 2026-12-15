# Regression cases

[Implementation path](01-Improvement-Path.md) · [Fixture definitions and comparison rules](02-Test-Method.md) · [Review form](04-Recheck.md)

These are acceptance specifications for future changes. A check against the baseline may reproduce a known failure. The “Pass” column always describes the intended candidate behavior. Prefix a new test title with its case ID so an independent reviewer can run it by name. Pair browser observations with actual saved data when identity or persistence matters.

## HV-01

**Unsaved edits and asynchronous navigation**

| ID and layer | Exercise | Pass |
|---|---|---|
| 01A · Browser | Save source S. Download a backup and change only S's title in a test copy. Start a new node titled “Keep this text”. Open Back up / import, load the copy and choose Open S in Sources. Dismiss the discard prompt, then repeat and accept. | Dismissal leaves the draft, file and resolution choices recoverable. No write occurs. Acceptance opens S and permits return to the same conflict. Repeat for glossary, taxonomy, node and review inspection. |
| 01B · Browser | Start a new node, import an unrelated valid record and confirm discard. Then start a second draft, type, navigate away and decline discard. Repeat from a source form and with Load latest workspace. | The discarded editor closes or resets. The next edit says Unsaved changes, prompts again and survives cancellation. No lingering editor incorrectly reports Saved locally. |
| 01C · Browser and storage | Open two tabs. Edit in B, save in A, then attempt a stale import or save in B. Repeat with a simulated quota failure. Check the saved and recovery snapshots before retry. | B retains the typed fields and guard, reports the failure and can recover. A's committed contents and both snapshots survive unchanged. A later retry requires current data. |
| 01D · Browser | Delay a pack request. Choose a second file before the first response, then release the delayed request. Repeat with the one-click pack load while starting a draft. Cancel once, then retry. | Only the active selection can supply the preview. A late response cannot replace a newer file or bypass a fresh draft decision. Exactly one commit for a successful operation. |

## HV-02

**Exact revision and evidence**

| ID and layer | Exercise | Pass |
|---|---|---|
| 02A · Browser | Use History. Open A v1 through Read revision and copy the citation. Open Evidence → Record attestation. Save a synthetic changes-requested record, reload and download a backup. | Citation, initial selection, saved review target and v1 evidence all match A v1's revision ID. A v2 has zero reviews. The form displays enough information to identify v1 before saving. |
| 02B · Browser | Open B's pinned link to A v1. Inspect its title, archive indicator and evidence target. Return and open C's follow-latest link. Pin C to v1 before archiving A as v3. Reopen B. | B labels and opens Alpha v1 before and after the archive. C originally opens Beta v2. A current archive label cannot be mistaken for an archived v1. |
| 02C · Browser and domain | From A v1 choose Edit latest revision. Save a note. Start Evidence without a prior selection in a fresh context. Exercise a stale selection on reload. | The edit starts from Beta v2 and appends v3 with a new ID and no inherited evidence. A missing review target prompts for an explicit choice. |

## HV-03

**Restore limits, atomicity and recovery**

| ID and layer | Exercise | Pass |
|---|---|---|
| 03A · Transfer and browser | Download Full restore, import into a new context, reload, export again and compare using the [restore method](02-Test-Method.md#4-compare-actual-persistence-and-restoration). Repeat into a populated workspace with overlapping positions. | All histories, review targets, terms, proposals, aliases, citations and material usage match. Local positions win only on overlap. Saved destination identity is retained. |
| 03B · Transfer and browser | Try valid input at 20,971,519, 20,971,520 and 20,971,521 UTF-8 bytes. Repeat with multibyte text. Test file selection and direct transfer. Try an oversized plain export obtained from an older build. | The ordinary 20 MiB route accepts the first two inclusive. Above the boundary it directs the user to a bounded large-archive route and preserves both snapshots. Older large archives can be recovered. If the limit changes, repeat around the documented new boundary too. |
| 03C · Transfer and storage | Clone each of the 65 node revisions through v14, preserving content and creation times. For each extra revision append a hyphen and its version to the original revision ID. Serialize, then recover into an empty workspace. Try interrupted input, a corrupt byte and, for multipart, missing, repeated and reordered parts. | The reviewed build produced 910 revisions and 21,327,977 bytes. The candidate restores all 910 or the documented equivalent from a changed fixture. Corruption or incomplete input cannot commit partial data. Order is reconstructed from verified metadata or explicitly rejected. |
| 03D · Storage and browser | Commit two distinct snapshots. In an isolated test database corrupt only current and launch. Download recovery into a fresh context. Repeat with no previous record, then force a failure between queued writes in a healthy database. | Startup explains the problem, allows recovery of the exact previous snapshot when available and never seeds over corrupt data. Missing recovery is explicit. Both original snapshots survive an aborted save. |

## HV-04

**Equality and no-op imports**

| ID and layer | Exercise | Pass |
|---|---|---|
| 04A · Browser and repository | In Glossary → Propose taxonomy, save a tag, reload, download JSON and reimport that exact file. Repeat for epoch, sub-block with a branch, and a pre-fix record with an explicit undefined branch. | Zero false conflicts or writes, including for existing saved records. A genuine changed branch or reviewer under an old revision ID still conflicts. |
| 04B · Browser and storage | Save two versions. Record current, previous and another tab's state. Import the exact current backup, a property-reordered copy and the same pack twice. Repeat using Keep existing for every conflict where no new data remains. | No effective change means no commit, recovery rotation or stale notification. Test array reordering as a substantive change where order carries meaning. |
| 04C · Transfer | Import one missing proposal, one valid missing alias and one new position in separate runs. Test a position already set locally. | Each effective addition is counted by type, stored once and retained on reload. A conflicting local position remains unchanged. A summary of zero node additions never suppresses valid metadata. |

## HV-05

**Merge mapping and legacy identity**

| ID and layer | Exercise | Pass |
|---|---|---|
| 05A · Transfer, repository and browser | Use Collision. Adopt incoming A as v2. Compare A v1, A v2 and B's exact target in preview, after reload and after restoring a new backup. Run with both branch and same-revision collisions. | A v1 stays LOCAL. A v2 is INCOMING. B pins the actual adopted v2 and opens INCOMING. B receives a fresh revision identity if rewritten. No old stored record changes. |
| 05B · Transfer | Repeat 05A, keeping local A. Add C following latest A and D pinning B. Include both an improvement and a prerequisite example. Attempt to apply before resolving the resulting ambiguity. | The preview lists each affected record. A pinned incoming dependent cannot silently point to a different snapshot. An explicit remap or skip is required. Latest links retain their semantics with the context change visible. |
| 05C · Transfer and storage | Give source S different metadata on the two sides. Incoming S is cited by a new step, cue, failure cause, resource, glossary definition and substitution. Copy S, including a case where the first proposed copy ID is occupied. Repeat with Keep existing. | Existing citations stay on S. Every imported reference selected for the copy uses its fresh ID. Changed records receive new identities. Keeping S exposes any change in citation meaning for a decision. |
| 05D · Transfer | Add positive and negative reviews to an adopted incoming node, another to an unchanged node, and another to a node rewritten only because of 05C. Include a colliding review ID. | Historical local evidence remains byte-equivalent by field. Only unchanged exact targets receive valid incoming reviews. Skipped reviews and reasons are listed. No copied or rewritten approval is assigned to different content. |
| 05E · Browser and transfer | Import Legacy, then reselect the original file. Choose Keep all existing, inspect a conflict, resume and apply. Separately reimport the migrated v2 backup. Supply aliases with a missing target, a mismatched kind and one legacy ID mapping ambiguously to two targets. | The first migration yields 5 nodes, 16 terms and 21 aliases with no inherited evidence. All repeated-file choices remain usable. Ambiguous mappings require explicit resolution. The v2 copy is idempotent. |
| 05F · Browser and repository | Pause a resolved preview, save a new version in another tab and try to apply. Separately create an invalid combined graph from two valid branches, for example by adopting A→B and B→A latest prerequisites. | A stale plan must be reviewed against the new destination. A new cycle blocks the whole merge. In either failure neither snapshot changes, and the user can recover the choices that still apply. |

## HV-06

**Conflict transparency**

| ID and layer | Exercise | Pass |
|---|---|---|
| 06A · Transfer and browser | Hold IDs fixed. Change only a failure cause, then only a resolution, cue source, media timestamp, contributor, model, confidence rationale or review target. Finally change a suffix after 400 identical characters. | Each conflict exposes the precise changed path and distinguishable complete values. Truncation can be expanded. A changed identity without a text change is explained. |
| 06B · Browser | Supply competing A v1 and v2 on both sides. Keep incoming v1 out and adopt incoming v2. Change the first decision, then change it back. | With one adoption the final proposal and result both say v3. With two they say v3 and v4. The resulting IDs, counts and destination match the last confirmed preview. |
| 06C · Browser | Mix node, source, review, proposal and alias conflicts. Use both bulk options and then override a single action. Include a skipped review and a blocking error after more than 100 ordinary warnings. | Bulk behavior is explicit for each collection. All skipped evidence and blockers are reachable before commit. A blocker disables apply, and the full set of notes is accessible. |
| 06D · Browser | Inspect a nonlatest node, review, source, term and taxonomy proposal. Return, then replace the file and reopen the dialog. | Inspection opens the intended entity and version or names the precise unavailable target. Returning retains decisions for the original file. Replacement never reuses old choices. |

## HV-07

**Acceptance, lineage and evidence tiers**

| ID and layer | Exercise | Pass |
|---|---|---|
| 07A · Domain and browser | In a synthetic copy set two sourced claims to AI origin with a model. Accept just the summary, then the remaining claim. Record the reviewer and reload. | Each action appends one revision. Only selected claims leave the queue. Original model, origin, sources and prior versions remain. No expert or replication review is invented. |
| 07B · Domain and transfer | Revise accepted text, then its source set, model and confidence independently. Repeat via an import conflict and a glossary substitution. As controls, change only a node title and reorder stable steps. | A material change requires renewed acceptance. Historical facts stay visible. An unchanged claim retains a traceable decision across unrelated edits. A model swap cannot erase the earlier model. |
| 07C · Domain and repository | Use Complete. Try replication before expert approval, then add incomplete and non-independent reports, exact approval, a later qualifying success, a complete negative and another positive. Append a new node revision. | Premature replication is rejected. Ineligible reports cannot raise tiers. The exact revision progresses from Internally consistent to Expert reviewed to Physically replicated, then falls to Internally consistent on a qualifying negative. A later positive cannot erase the negative. No evidence carries to the new version. |
| 07D · Domain and browser | Declare a proposed glossary term accepted while its definition or substitution still has pending AI text. Open the queue, resolve just the definition and inspect the term again. Repeat with explicit unknowns. | Term state and claim decisions remain distinct. The pending substitution is reachable and still subject to export filters. Explicit unknowns stay visible. No local decision changes AI origin to human. |

## HV-08

**Publication and citations**

| ID and layer | Exercise | Pass |
|---|---|---|
| 08A · Transfer | Construct a human node citing a term with a pending AI definition. Repeat with only a pending substitution, a nested failure and an excluded prerequisite. Enable the strict AI filter and inspect every emitted claim. | No unaccepted AI assertion remains anywhere in the strict output. Missing required context blocks the root or is reported according to the chosen package mode. No silent filter relaxation. |
| 08B · Transfer and browser | Export History with both latest and pinned dependencies. Filter by tier and archive state. Include two improvement links that form a loop. Compare the manifest with actual records independently. | Every required resolved revision appears once in a self-contained package. A manifest-only package clearly lists external context. Pins, term revisions, citation IDs, filters and counts match. Traversal terminates. |
| 08C · Transfer and browser | Insert recognizable synthetic private notes, a reviewer identifier and evidence link. Include reference-only and unknown-rights sources. Compare private backup and publication preview/output. Try restoring a publication as a backup. | The private backup preserves all fields. Distribution discloses permitted fields and flags unresolved decisions. Unselected private fields are absent from the whole publication, including metadata. Workspace import rejects publication without writing. |
| 08D · Transfer | Export BibTeX for two source IDs that normalize to the same key, an institution with punctuation, a URL with special characters, non-English text and a source whose note contains an unrelated year. Parse with a citation reader. | Entries parse independently, keys are stable and unique, text is preserved and unrelated numbers do not become a publication date. |

## HV-09

**Released data, file contracts and CI**

| ID and layer | Exercise | Pass |
|---|---|---|
| 09A · Transfer and repository | Load each frozen pack into its own fresh destination. Upgrade to the candidate. Run keep and adopt paths in separate copies of the divergent fixture. Reopen and retry. Repeat with one independent local edit. | For the reviewed 20→65 upgrade the initial additions are 45 nodes, 91 glossary revisions, 33 sources and zero reviews. The divergent 65→65 input has 32 initial conflicts before reconciliation. No existing history or user edits are overwritten, and a repeated reconciled import cannot append equivalent records indefinitely. |
| 09B · Schema and domain | Validate the schema, both shipped data files, raw v2 and a real downloaded backup. Mutate one field at a time with `G-00000`, blank unknown reason for null text, missing sub-block branch, bad timestamp, repeated tags and an unsupported version. Include the minimal wrapper lacking validation metadata. | Basic field rules agree across validators or have an explicit input compatibility rule. Outputs comply with their schema. Missing references, chronology, cycles and evidence checks still run at runtime. Imported diagnostics cannot override them. |
| 09C · Generator and browser | Generate twice in an isolated checkout, compare to frozen data using [the artifact checks](02-Test-Method.md#5-verify-release-artifacts), build and load the served pack. Inspect all assertions and lineage, then import it a second time. | Committed and served artifacts agree. Expected baseline counts match [the inventory](README.md#what-the-bundled-pack-contains). Changed released content has new identities. No fabricated human claims or evidence. Second load is harmless. |
| 09D · Clean checkout | Run clean install, lint, type checks including tests/config, unit tests, production build, asset verification and browser suite. Inspect actual configured CI and current-version instructions. | All applicable jobs run on a clean checkout and fail on an intentional broken fixture in a disposable run. Documentation, package and lockfile agree. Any unexecuted hosted CI remains marked unverified. |

## HV-10

**Version-aware graph and materials**

| ID and layer | Exercise | Pass |
|---|---|---|
| 10A · Domain | Use X→A, Y→X and root→X plus root→Y where the arrow means “requires”. Reverse only the root's dependency list. | A has depth 3, X depth 2 and Y depth 1 both times. Each prerequisite precedes its dependent. X lists both direct parents. |
| 10B · Domain and browser | Make A v1 and A v2 each use the same item and amount. B pins A v1, root pins A v2 and requires B. Add a second path to the same A v1. | Two distinct A revision uses appear, with version and correct navigation. The extra path to v1 adds no third use. Unknown or unlike units are not silently totaled. |
| 10C · Domain and browser | Build a long valid chain starting at 1,000 synthetic nodes, a diamond, an archived latest node with an available earlier pin and a feedback loop. Filter a prerequisite out of the graph, drag at two zoom levels, reload, reset and retry offline. | Traversal completes, the reader explains hidden context, feedback adds no prerequisite, positions persist and reset, and layout-only saves never change content revision IDs. A real prerequisite cycle still fails. |

## HV-11

**Curation and performance**

| ID and layer | Exercise | Pass |
|---|---|---|
| 11A · Browser | Load the reference pack, compare sidebar, Evidence and Glossary counts, and follow one of each pending task. Repeat with only glossary and taxonomy records and zero active nodes. | Baseline counts reconcile to 1,245 node claims, 139 glossary claims, 136 term decisions and six taxonomy decisions. Each task type has a working destination, including with zero nodes. |
| 11B · Domain and browser | Open the first bundled node. Add an unrelated proposed term with a warning, then introduce an error that blocks the selected edit. Use source and review filters, follow a result and return. | Global findings remain available in the audit. Unrelated term warnings stay out of the node panel. Blocking errors remain visible with a reachable field. Filters and position survive the round trip. |
| 11C · Performance | Run the [65, 260 and 520-node measurements](02-Test-Method.md#performance-measurement) before and after. Type 30 characters into an attestation form while recording calls to duplicate detection. Change a relevant saved node and check again. | No duplicate scans on unchanged-content keystrokes. A relevant change invalidates cached results. Candidate pairs, tiers and task membership match the expected rules. Supply raw timings, median and browser p95. |
| 11D · Browser | Begin a long draft that needs a new source and glossary term. Add them through the supported workflow, return, attach them and save. If draft persistence is added, simulate reload, discard, a newer base revision and a separate workspace. | No silent loss or accidental publication. The saved node references both new records. Recovered drafts remain private, require explicit action on a stale base and never appear in a different workspace. |

## HV-12

**Accessibility, offline use and updates**

| ID and layer | Exercise | Pass |
|---|---|---|
| 12A · Browser | Exercise 320, 390, 780, 781, 900, 1050, 1051 and 1440 CSS pixels. Capture the main navigation accessibility tree. Open a populated node, long conflict comparison and materials table. Repeat with browser zoom. | All five navigation controls have distinct accessible names. No page-wide horizontal overflow beyond one pixel at normal zoom. Wide tables scroll locally. Actions and focused fields remain reachable. |
| 12B · Keyboard and assistive technology | Use only keyboard controls to skip to content, search with slash, edit, switch view, select a conflict choice, inspect, return, cancel and download. Test with reduced motion, then with a screen reader. | No keyboard trap. Focus is visible, stays inside open dialogs and returns predictably. Radio choices support expected navigation. Shortcut input never intercepts typed text. Record the actual device and assistive technology tested. |
| 12C · Browser | Load production online, wait for an active controlling worker, go offline and reload. Load the reference pack, open schema, save a draft, reload and perform JSON export/import. Inspect media without choosing a player, then request an unavailable player. | Essential assets and saved data remain available. No external player request before selection. Offline media has a readable fallback. A fresh uninstalled profile is never promised offline readiness. |
| 12D · Browser and release | Serve build A at a fixed origin with two tabs. Save a marker, leave a second edit open, serve a visibly distinct build B at the same origin and request an update. Close tabs after preserving work. Repeat while withholding one required B asset. | Editing survives the waiting phase. After successful activation the shell, pack and schema match B, including offline reload. A failed installation preserves A and its workspace. No recovery step clears site data. |
| 12E · Browser matrix | Run core create/edit, conflict resolution, fresh restore, offline reload and a two-tab stale save with Chrome, another supported browser engine and a physical narrow device. Repeat the stale test with BroadcastChannel unavailable. | Record separate outcomes per platform. IndexedDB still rejects stale writes without a notification. Emulation alone earns only viewport coverage. Unsupported environments have an explicit, honest limitation. |

For browser matrix expansion, the current configuration selects a Chromium channel. Add actual Playwright browser projects before running Firefox or WebKit suites. A different Chromium channel does not establish a second engine's behavior.
