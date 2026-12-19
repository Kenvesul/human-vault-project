# Human Vault — local edition

Human Vault is a local application for recording human-authored knowledge, its sources, dependencies, revision history, and evidence. The application uses React, TypeScript, Vite, Tailwind, and browser IndexedDB. A new workspace starts empty: it does not ship a reviewed research corpus.

This documentation describes the existing local application, version `0.2.0`, using workspace schema `2`. Public publishing, accounts, authentication, reviewer authorization, remote synchronization, and an AI ingestion pipeline are not implemented. Local evidence records are user-supplied attestations, not verified identities or safety certification.

- [Architecture and data contract](docs/ARCHITECTURE.md)
- [Human-authored 10-node research pilot and templates](docs/CONTENT_PILOT.md)
- [Project completion plan](../COMPLETION_PLAN.md) — staged project scope; its initial inspection describes the earlier prototype.

## Windows setup

Use **Node.js 24** with its bundled npm and a current desktop browser with IndexedDB and service-worker support. The Node tests import TypeScript source directly, so use the specified Node major. Install Node from [the official Node.js site](https://nodejs.org/), then open a new PowerShell terminal.

Run these commands from the `App` folder of your copy of the repository:

```powershell
Set-Location '<path to your copy>\human-vault-project\App'
node --version
npm --version
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

`node --version` should report `v24.x`. `npm ci` installs the lockfile's dependencies. The build type-checks the application, writes `dist`, and generates its offline service worker. Preview serves that production build; keep the terminal open and visit [Human Vault locally](http://127.0.0.1:4173/). Use Ctrl+C to stop the server. Rebuild before previewing source changes. Opening `dist/index.html` directly is not the supported workflow.

If PowerShell blocks `npm.ps1`, use `npm.cmd` for the same commands, for example `npm.cmd ci`; `npx.cmd` is available for the browser-install command below. If Node is not on PATH, its usual Windows executable is `C:\Program Files\nodejs\node.exe`. The corresponding WSL path is `/mnt/c/Program Files/nodejs/node.exe`. Prefer the Windows terminal for this setup and keep one Node/npm environment for installation and execution.

For source development, use `npm run dev`. Development usually runs on a different origin and **does not register the production offline worker**. Its browser workspace is separate from preview unless you deliberately use the same origin. Keep production preview on `127.0.0.1:4173` to avoid accidentally opening an empty workspace on a different port or hostname.

### Checks and browser tests

From `App`, run the same checks used in GitHub Actions:

```powershell
npm.cmd run check:release
```

This runs lint, unit tests, a fresh production build, release artifact validation, and the browser tests for both editions. The browser tests start their own preview servers on ports 4174 (demo) and 4175 (local app); they do not reuse the normal preview on 4173. Each test uses a separate browser workspace. For a quicker pass without browser tests, run `npm.cmd run check`. Use `npm.cmd run test:e2e` by itself only after building the local app.

The default browser channel is installed Google Chrome. To use Playwright's downloaded Chromium instead:

```powershell
npx playwright install chromium
$env:PLAYWRIGHT_CHANNEL = 'chromium'
npm run test:e2e
Remove-Item Env:PLAYWRIGHT_CHANNEL
```

Individual scripts are `npm run lint`, `npm test`, and `npm run build`. Browser checks cover durable authoring, history, source/glossary entry, backup/import, legacy import, invalid import, offline save/reload, stale tabs, and narrow-screen use.

### GitHub Pages demo

The [public demo](https://kenvesul.github.io/human-vault-project/) runs the same interface with a filtered collection. To build, test and preview it locally, run these commands from `App` with Chrome installed.

```sh
npm run build:demo
npm run test:demo
npm run preview -- --host 127.0.0.1 --port 4174 --strictPort --outDir dist-demo --base /human-vault-project/
```

Open [the demo preview](http://127.0.0.1:4174/human-vault-project/). The local demo build writes to `dist-demo` and leaves the full `dist` build alone. The title index, branch counts and downloadable pack all come from [the same filter](scripts/reference-pack.ts). The Pages job in its clean GitHub Actions checkout uses the workflow's `dist` upload path and verifies the filtered file before caching it. On a push to `main`, the Pages workflow first runs the CI checks (`npm run check:release`) on the same commit and publishes only if they pass. Pull requests run those checks without publishing. Use `npm run test:demo` to check just the served demo, warning, mobile layout and offline import.

Both editions start with an empty workspace and a short introduction, which can be dismissed. Browse by branch or press `/` to search the preview. Choosing **Load & open** imports the whole bundled collection and opens that node. Once you have records, use **Back up / import → Preview knowledge pack** to review a merge. In the demo, **Back up / import** and **New node** sit in the **Workspace** menu. Browser data does not travel with a Git checkout.

**Copy link** copies the address of the open record. An ordinary link such as `#/node/PB000002` follows the latest version and any move to a new ID. **Revision history → Copy version link** always includes the version on screen, such as `#/node/PB000002/v1`. Back, Forward and reload follow the selected version. A link to an archived version keeps its old ID.

Opening a shared link can offer **Load & open** for a record in the bundled collection. A missing version shows a warning and leaves the reader closed until you choose another version. A link shares an address only. For local edits, give the reader the matching backup or publication package separately. Compare the revision identifier from **Copy citation** when independent workspaces may have assigned the same ID and version to different records.

The knowledge base (`data/human-vault-knowledge-base.json`) and the two schemas (`schema/`) are committed once. The build serves them at `data/knowledge-base.json` and `schema/…`; the demo build serves the filtered pack instead. Regenerate the knowledge base with `npm run generate:kb`, which refuses to write release data that breaks the AI provenance rules. `npm run check:sources` compares every DOI and ISBN with Crossref and Open Library and rewrites [`docs/SOURCE_CHECK.md`](docs/SOURCE_CHECK.md); it needs network access to those registries.

## Author and explore a record

1. Open **Sources → Add source**. Record the authors or institution, title, precise locator, URL, access date, reuse rights and notes. Fill in **Checked by** and **Checked on** only after you have opened the work and confirmed the citation. The original record stays unchanged after saving.
2. Open **Glossary → Propose term** for materials, tools, processes, or concepts. Definitions and substitutions carry claim provenance. Add aliases and regional variants when documented. Accepting or rejecting a term locally requires a named human maintainer. Revising a term starts a new proposal; previous versions remain in **Immutable history**.
3. Choose **New node**. Select a branch and sub-block for the automatically allocated identifier; supply a title and author, then document the scope and revision note. Each claim can contain sourced text or **Not yet known** with a reason. Its **Provenance** section records supporting sources, contributor, origin, and confidence. Save incomplete work as a draft instead of inventing missing information.
4. Add documented inputs, outputs, tools, claims, cues, failure descriptions/causes/resolutions, safety considerations, output specifications, and success criteria as appropriate to the human-authored record. Quantities and units are text fields; state unknown or not applicable explicitly and explain the limitation in the resource specification. This guide supplies no physical procedures.
5. Add dependencies deliberately in the editor. **Prerequisite** links must be acyclic; **Improves** links may form feedback loops. Choose an exact version where a reproducible reference matters. **Follow latest revision** is a moving reference.
6. Click **Save draft** or **Save new revision** and wait for the save result. Unsaved form text is not autosaved or included in a backup. The header distinguishes unsaved work and a save in progress; an error message takes precedence over any general saved-status label.
7. In **Explore**, combine search terms across the title, identifier, tags, branch, epoch and summary. Press **Escape** to clear the search. Switch between **List** and **Graph**.

### Navigate the graph

**Jump to node** centers a card and moves keyboard focus to it. Use the arrow keys to move between cards, **Home** or **End** to reach the first or last visible card, and **Enter** to open the reader. **Fit graph** shows all visible cards. If a filter hides the open record, **Show selected node** clears the filters and includes archived records when needed.

**Focus connections** temporarily groups the selected card with its immediate neighbors. The **Prereqs** and **Improves** controls affect both the diagram and the list under **Direct connections**. Cards show the latest versions. Follow a pinned link in the list to read the specified revision. An incoming link opens the referencing record at its latest revision.

**Show full graph** returns to the saved positions. In this view, drag a card or use **Alt + arrow** to move it. Hold **Shift** too for a larger step. Changes to the layout leave knowledge revisions intact. **Reset layout** clears saved positions and restores the automatic layout.

### Work through the review dashboard

Open **Evidence** to see outstanding decisions and source coverage. **All tasks** counts pending AI claims, proposed terms and taxonomy proposals. One row can represent several claims on a single record. **Source checks**, **Duplicates** and **Workspace audit** have separate counts. A citation attached to a claim can still be awaiting confirmation.

Choose a queue, search by ID or title, then sort or page through the results. A source ID in **Node AI** or **Glossary AI** finds claims citing it. **Priority first** brings edited claims that need renewed acceptance to the top. In **Source checks** it puts discrepancies first. Select an item to inspect it, then choose **Return to curation queue** to keep your search, sort order and page.

### Check an existing citation

Open **Sources** or choose **View in Sources** under a record’s **Cited sources**. Filter by **To check** and optionally **DOI or ISBN**. Search by title, author, URL or locator. **Used in** lists the latest node and glossary records that cite the source, with a count of linked claims.

In the local edition, choose **Record source check**. Open the original work, compare the citation with it, and record your name, date, result and a short note including the edition or page you examined. **Check history** keeps each saved entry. A match confirms the citation only. Claim acceptance and evidence tiers remain separate.

**Needs attention** shows every citation with a reported discrepancy, even after a later match. Add a corrected source and revise the affected claim links. Full backups contain check names and notes in plain text. Publication packages exclude these local histories, including when source notes are enabled. A disputed source also loses its original confirmation in the exported copy. The public demo supports browsing and filtering with source checks disabled.

## Revisions, archive, and evidence

A logical node ID remains stable. Every edit creates a new `revisionId` and increments that node's `version`. **Revision history → Read revision** opens an earlier record and summarizes the changes since its predecessor. **Edit latest revision** always starts from the latest version, even while you are reading an older one.

Open **Compare revisions** near the reader title. Choose an earlier and a later version. The reader and its URL stay on the original version until you choose **Read v…** or follow a record link. Press **Escape** to close the dialog.

- **Changes** shows added, edited and removed fields. Search the old and new values or choose a section. Word highlights mark edits in context. Very long edits may highlight a whole passage. Reordering a procedure preserves the identities of steps and failure modes.
- **Dependency impact** shows how the selected versions link to other records. A pin opens the specified version. An unpinned link resolves against the current workspace, including when viewed from a historical version. The downstream list shows active records following the latest version directly or through a chain of prerequisites. Direct pins and improvement links appear separately. A record with several paths may appear in more than one group.
- **Review history** shows each version's note, new and retained claim acceptances, outstanding reviews and local attestations. Each attestation stays with its exact revision. A reviewer name carried forward with an edited claim cannot establish renewed acceptance.

With one version saved, choose **Revision details** to inspect links and reviews. These views use local records and work offline.

### Preview an edit before saving

Choose **Edit latest revision → Preview changes**. The editor compares the unsaved draft with the latest saved version, including when you started from a historical record or restored a private draft. The preview shows pending AI claims, earlier acceptances that would carry forward and claims that need renewed review. A change to a quantity, unit or failure severity can require a new decision even when the claim text stays the same.

Expand **See affected records** to check which active records follow the latest version through prerequisites and which links remain pinned. Choose **Back to editing** or press **Escape** to keep editing. **Save new revision** remains in the editor and runs the usual checks. New nodes gain a comparison baseline after their first save.

**Archive node** appends an archived revision; it does not erase earlier records or citations. If another active node follows that node's latest version, revise the dependent record first, either removing the relationship when justified or pinning an available earlier version. Check **Archived** in Explore to include archived nodes; **Restore node** appends another version. Active glossary references likewise prevent archiving or rejecting the term until their uses are revised. There is no destructive history-delete or workspace rollback button.

| Evidence tier | What it means here |
|---|---|
| Draft | Structural or content/provenance requirements remain unresolved. Drafts with warnings can still be saved. |
| Internally consistent | Automated structure and provenance-completeness checks pass. Explicit unknowns can satisfy the documented-field rule. This is not factual verification or proof of usability. |
| Expert reviewed | The exact stored revision has a complete, independent local expert approval, and no qualifying negative record blocks promotion. |
| Physically replicated | The same revision also has a complete, independent successful replication record, with conditions, measurements, deviations, and an evidence URL, after a qualifying expert approval. |

Use **Evidence → Record attestation**, choose **Exact node revision**, and record actual findings and limitations. Names, qualifications, and independence declarations are self-reported. A complete changes-requested expert review or unsuccessful replication prevents higher tiers for that revision; a later positive record does not erase it. Corrections need a new content revision and its own evidence. Incomplete or non-independent records remain visible but do not count toward the tier calculation. The app requires a prior qualifying expert approval even to save an unsuccessful replication report; preserve an earlier observation as a source/field report until the proper review workflow is possible.

### Accept AI-drafted claims

AI-drafted claims stay pending until a named person accepts them. Open the record and scroll to **Human review**. Save a reviewer profile with your name and optional ORCID iD. Open **Review claims one at a time**, follow the source links to check the claim, then tick it and write what you checked (at least 10 characters). **Record acceptance** saves a new revision with your name, any ORCID iD and the notes. The glossary uses one reviewer profile across all terms. Finish or cancel a profile edit before accepting a claim. The app warns before discarding unfinished reviews. Notes are saved only when you record acceptance. Editing an accepted claim clears its acceptance. The public demo keeps the review panel read-only.

When an older backup carries a reviewer’s name onto changed text or changed context, the claim stays pending through unrelated edits. A new acceptance applies only to the claims the reviewer selected. Older records without a distinct decision may need a fresh review from the same person.

Full backups include acceptance notes. In **FAIR Publication Export**, selecting **Redact personal names & ORCID iDs** also excludes source notes and revision change notes, and replaces the qualifications, notes, conditions and deviations in review records, because any of these can identify a reviewer. Measurements and uncertainty stay. Inspect the remaining text and links for identifying details before sharing.

Badges do not authenticate researchers, verify the linked evidence, certify safety, or establish general validity. New content revisions do not inherit approvals. AI-derived claims retain their origin and model provenance after human acceptance; there is no AI generation service in the application. Genesis requires actual human authorship; setting an origin field is not proof that this requirement was met.

## Complete backup and import workflow

### Download and keep a backup

1. Save pending forms and resolve errors. If a stale-tab banner is present, preserve unsaved text separately and load the latest workspace first.
2. Choose **Back up / import → Download JSON** or **Download multipart archive**. The app reads the prepared JSON back and compares it with the saved workspace. Confirm the file arrived in Downloads. For multipart archives, check that you received the manifest and every part.
3. Keep dated copies outside browser storage, for example in a chosen backup directory and a second storage location. The normal filename is `human-vault-YYYY-MM-DD-rN.json`.
4. Choose **Copy checksum** and keep the SHA-256 value separately with the file name and date. Test the saved copy after moving it to its backup location.

The version-2 JSON envelope includes all node and glossary revisions (including archived and rejected records), sources, source checks, reviews, graph positions, workspace metadata, and newly computed structural diagnostics. It excludes unsaved forms, external videos/documents/evidence files, browser caches, and temporary UI preferences. Linked resources remain links; preserve permitted external evidence separately. The JSON is plain text, not an encrypted backup or a public/redacted publication export.

Browser records live in IndexedDB, **not in the project folder**. Synchronizing the project folder (for example with a cloud-sync service) does not synchronize or back up its browser workspace. Storage belongs to the browser profile and origin (scheme, hostname, and port). Another browser, private window, `localhost`, or different port can therefore show an empty workspace. Clearing site data, deleting the profile, or storage eviction can remove it. After the first save in each visit, the local app asks the browser to protect its storage from eviction. The browser can refuse, so keep downloading backups.

### Test a restore

1. Open **Back up / import → Test a restore**. Select the saved JSON file or select a manifest and all its parts together. Files can be in any order. The assembled limit is 128 MiB. **Test current backup** checks the prepared JSON in memory before download.
2. In the same dialog the last download's checksum is filled in automatically. For an older backup, replace it with the value saved for that file. The checksum covers the original JSON bytes, including whitespace and export time. For multipart archives it covers the assembled JSON. Without a saved value you can still test recovery and multipart consistency.
3. Check the restored counts, search **Inspect restored nodes** for a familiar record and read the validation notes. The test imports into an empty temporary workspace, saves and reopens it, then checks every revision, source, review, source check, alias and graph position. A successful result can include content warnings. The test makes no decision about scientific accuracy or authorship.
4. If a checksum differs, check the file and date against your saved value. Retrieve another copy if the discrepancy is unexplained. For a missing part, select the full set from the same export. **Back to backups** closes the test and keeps any pending import choices.

All testing runs on the device and works offline after the app has cached its files. The test leaves the live workspace and previous snapshot alone. Use the [fresh-profile drill](#restore-drill-in-a-fresh-workspace) to check persistent storage on a particular device. Use import preview to check conflicts with existing records.

### Preview, merge, and verify

1. Back up the destination workspace first. Save or separately preserve pending form text.
2. Choose **Back up / import → Choose a JSON archive**. The standard single-file limit is 20 MiB (`20,971,520` UTF-8 bytes). Supported inputs are version-2 backups, raw schema-2 workspaces, and supported legacy exports with top-level `nodes` and `glossary` arrays. Archives above 20 MiB are routed to the **Bounded Large-Archive / Multipart Recovery** path (up to 128 MiB with verified SHA-256 digests per part).
3. Read **Import preview**, additions, migration notice if present, and validation notes. Errors prevent import; warnings expose unknowns and missing evidence. Selecting a file does not write records.
4. Click **Import these records**, wait for the success message, close the dialog, and inspect representative records and histories. Reload and verify they persist; download a fresh backup.

Import preserves the destination workspace identity, local positions and immutable history. Exact duplicates add nothing. For a conflicting revision, compare both versions and choose whether to keep the local one or append the incoming revision. If a corrected source is imported as a copy, its incoming citations and links from international standards follow that copy. The destination save counter advances only when the import changes something.

For conflicts, keep both originals, reconcile the record in its source workspace, and export again, or inspect the archive in a fresh browser profile. Do not change historical identifiers or evidence to force a merge. Independent empty workspaces can allocate the same node IDs, so exchanging JSON is not collaborative synchronization.

Legacy migration remaps identifiers and references together, separates recognized tools, and records missing fields explicitly. Former `Complete` flags never confer evidence. Keep the original legacy file. The full backup also retains the alias ledger for migrated IDs. After the first migration, download and use the version-2 backup: migrating the original again creates new revision identities and can conflict.

### Restore drill in a fresh workspace

Use a separate ordinary browser profile with persistent storage and open the same preview URL. Leave your working profile intact. The new profile should start empty. Import the backup, inspect old and latest revisions, archived entries, glossary proposal history, sources, dependencies, reviews, and graph positions, then reload and export again. Compare retained record identities and content; workspace identity, save counter, timestamps of export, and recomputed diagnostics need not match byte for byte. Record the drill date and any discrepancy outside the app. Do not treat private browsing as durable restored storage.

## Stale tabs and failed saves

A save in another tab may show **Another tab saved a newer version**. The repository also checks the saved workspace revision inside its transaction, so stale writes fail even if the notification was missed.

1. Copy every unsaved field you need to a separate document. A JSON backup contains saved records, not the pending editor form.
2. Click **Load latest workspace** and accept discarding the form only after preserving it. If a conflict error appears without a banner, preserve the text and reload the page.
3. Reopen the current record, create a new revision, reapply the intended changes, and save. Preview an import again against the refreshed destination before committing it.

A validation failure or aborted storage transaction leaves the prior committed workspace intact. Read the specific error, correct invalid fields or enable browser storage, and retry. Do not clear site data to troubleshoot a save failure before securing a backup. There is no silent in-memory persistence fallback.

## Recovery when the workspace will not open

Choose **Test a restore** on the startup error screen. You can test an external file even if browser storage is unavailable. When a previous snapshot is readable, **Test previous snapshot** checks the same copy offered for download. Replace its checksum if you switch to an external backup.

On the startup error screen, **Download recovery snapshot** attempts to export the previous committed workspace as `human-vault-recovery.json`. This is one prior snapshot, overwritten by later successful saves, including layout saves. It contains no pending form edits and is not a rotating backup archive. On the first successful save there may be no previous snapshot.

**Download raw data** appears when the latest workspace is still in the browser but fails validation. It saves that workspace as `human-vault-raw-workspace.json`, exactly as stored and without any checks. Download it before trying anything else. The app refuses to import the file until the values named in the error are corrected. Keep the original, correct a copy, check it with **Test a restore**, then import it into a fresh browser profile.

If recovery downloads successfully, keep that file outside the browser and restore it into a fresh ordinary browser profile using the drill above. Import cannot merge into a corrupt workspace that fails to load, and importing an older snapshot into a healthy workspace will not undo newer history. Once the new profile is verified, use it as the recovered workspace; preserve the old profile until needed records have been accounted for. **Try again** retries opening storage without deliberately replacing its records.

If recovery is absent or itself invalid, use a previously downloaded valid backup or a corrected raw data file in the fresh profile. Close other Human Vault tabs if storage is blocked, and verify that browser storage is enabled. If all browser data was removed and there is no external backup, the app has no server copy to recover.

## Offline use and application updates

Offline use requires a production build loaded successfully at least once in the same browser profile and origin. The service worker caches the application shell; IndexedDB holds your records separately.

1. Build and start preview as above. Load the app, allow service-worker installation to finish, then reload once. Save a draft and download a backup while the workspace is available.
2. To verify offline readiness in Chrome/Edge, inspect **Developer Tools → Application → Service Workers** for an active worker, use the browser's offline simulation, reload, and confirm that saved content opens and a new local revision survives another reload. Restore the network setting afterward.
3. Continue local reading, editing, and JSON backup/import offline once that test succeeds. There is no later cloud upload or synchronization step.

YouTube, remote video URLs, Internet Archive/partner pages, searches, and external evidence still require their network resources. Players load only when selected; use **Open source** or the displayed search reference when online. Neither the app shell cache nor JSON backup downloads these resources. A cache that was never installed, was evicted, or was cleared cannot provide an offline first load.

After updating the code, save work, back up, rebuild and serve the new build. Open it online and choose **Activate update & reload** when prompted. You can also close all tabs for that origin and reopen the app. Recheck offline behavior. If an old application shell persists, unregister its service worker and clear only its application caches using browser developer tools. **Clear site data** also removes IndexedDB.

## Library illustration

The [watermill illustration](src/assets/watermill.webp) was generated with the built-in OpenAI image tool and encoded as WebP (1000 × 500 px, about 79 kB) for the offline app. It is decorative. The [README screenshot](docs/demo.webp) comes from the Pages browser test.

<details>
<summary>Image generation prompt</summary>

Wide 2:1 editorial woodcut for a practical knowledge archive. An old timber watermill with a prominent spoked waterwheel in a pine mountain valley, river ripples and rocks, warm golden sun behind distant ridges. Delicate engraved hatching in ivory, sage and ochre on deep evergreen paper. Keep the mill and wheel fully visible in the right half, landscape fading to solid dark evergreen at the left edge. Vintage field guide, crisp, quiet and luminous. No text, border, people or watermark.

</details>
