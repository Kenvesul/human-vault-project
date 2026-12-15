# Test method

[Baseline](README.md) · [Improvement path](01-Improvement-Path.md) · [Regression cases](03-Regression-Cases.md) · [Review form](04-Recheck.md)

Use this protocol for the coding agent's changes and for the independent rerun. The current suite provides a starting point of **60 Node tests and 14 Chrome workflows**. The [numbered scenarios](03-Regression-Cases.md) are additional specifications. Several deliberately fail on the reviewed revision.

## 1. Establish what is being tested

1. Record the baseline commit, candidate commit or working-tree diff, changed files and intended HV items. Include untracked new tests. For uncommitted work, retain the exact diff and file hashes in the review evidence.
2. Use a disposable copy of the **candidate**, including its uncommitted changes if applicable. Work with synthetic data and fresh Playwright contexts. Do not reset, clear or migrate a person's real browser profile. Preserve an untouched copy of each input used in a restore test.
3. Record Node, npm, browser, OS, origin, application and schema versions. Note whether dependencies came from the lockfile or were already installed. Use the candidate's own production build.
4. Before implementing the fix, run the new example against the baseline. Record the observed failure or the existing behavior that must remain. Repeat against the candidate with the same fixture. Keep tests failing for the intended assertion, independent of test order.
5. Use the [domain tests](../App/tests/domain.test.mjs) for pure rules, [transfer tests](../App/tests/transfer.test.mjs) for file and merge semantics, [repository tests](../App/tests/repository.test.mjs) for transactional guarantees and [Playwright](../App/tests/browser/workspace.spec.ts) for user-visible behavior. A pure function passing cannot establish that the UI saved its result.

## 2. Run the existing checks

From the candidate project root in a fresh PowerShell terminal, inspect the checkout and enter `App`.

```powershell
git rev-parse HEAD
git status --short --branch
Set-Location -LiteralPath ./App
node --version
npm.cmd --version
```

Use Node 24. In a fresh disposable checkout, install the locked dependencies before running the checks. `npm.cmd ci` replaces the installed dependency directory. Record a blocked install separately from a test failure.

```powershell
npm.cmd ci
npm.cmd run check
```

Check the exit status of each command before proceeding. `check` runs ESLint, Node tests, TypeScript, Vite and offline-shell generation. It does not run Playwright or regenerate the reference pack. For quick iterations use the smallest relevant subset.

```powershell
node --test tests/domain.test.mjs
node --test tests/repository.test.mjs
node --test tests/transfer.test.mjs
```

After a successful production build, ensure port 4173 is free. In a dedicated test terminal use the configured Chrome channel and prevent reuse of a stale preview.

```powershell
$env:CI = '1'
$env:PLAYWRIGHT_CHANNEL = 'chrome'
npm.cmd run test:e2e -- --workers=2
```

For a focused browser run after building, use the current test names or the new case ID in the title.

```powershell
npm.cmd run test:e2e -- --workers=1 --grep "import|backup|offline|second tab"
```

**If teardown stalls on Windows**, distinguish completed scenarios from a clean process exit. Verify which server belongs to the disposable run. Close only that preview. Retain the runner result. As a fallback, in a fresh terminal in `App` start `npm.cmd run preview -- --host 127.0.0.1 --port 4173 --strictPort`. In a second terminal with `CI` unset, run `npm.cmd run test:e2e -- --workers=2` against that known build. Stop the preview you started when finished. [Playwright configuration](../App/playwright.config.ts) enables local server reuse outside CI. The current fresh-profile restore test also hardcodes this origin.

Check the runner summary, exit code, failure screenshots and traces. On an intermittent failure, rerun just that case with one worker and tracing, then repeat with two workers. Report the initial failure and its cause even if the rerun passes. Avoid arbitrary sleep timers. Wait for the visible saved state, changed revision, completed download or worker state.

## 3. Prepare the test data

Use UTC timestamps with a fixed order. Give all saved records distinct revision IDs except in deliberate collision tests. Keep expected IDs outside the candidate's own output. Use placeholder names and reserved example URLs. Never add fabricated human evidence to the bundled data.

| Fixture | Construction | Purpose |
|---|---|---|
| Empty | `makeInitialVault()` in [seed.ts](../App/src/seed.ts). Through the UI, let initialization save the empty workspace. | First run, initialization race, zero-state UI. Raw seed revision is 0. First repository commit is 1. |
| History | A = `PA000001` v1 “Alpha” and v2 “Beta”, with distinct revision IDs. B = `PA000002` v1 pins A v1. C = `PA000003` follows latest A. | Differentiate latest, exact pins, archive, citation and review selection. |
| Complete | Use the neutral `completeFixture` and `review` patterns at the top of [domain.test.mjs](../App/tests/domain.test.mjs). Include one accepted term, a complete source and one fully sourced node. | Start at Internally consistent. Add exact-revision evidence in stages. |
| Collision | Destination contains only A v1 “LOCAL”. The incoming file has its own A v1 “INCOMING” plus B v1 pinned to incoming A v1. Use distinct revision IDs, then repeat with the same ID but different content. | Validate meaning of a merge beyond successful schema validation. |
| Full restore | Extend History with a node archived after removing or pinning active dependents, an accepted and a proposed term, a rejected unused term, tool, claim sources, step, cue, failure, media, review, proposal history, alias and two non-default positions. | Compare all immutable collections, nested fields, layout and derived views. |
| Legacy | Use the unchanged [legacy demo](../App/tests/fixtures/legacy-demo.json). Keep both the raw input and the first migrated v2 backup. | Repeated migration, collision decisions and alias history. |
| Reference | Use the [committed pack](../App/data/human-vault-knowledge-base.json) and its [served copy](../App/public/data/knowledge-base.json). Retrieve the same tracked path from commits `5763d5a` and `baa9ab4` for historical inputs. | Real data sizes, review queue, compatibility and frozen identities. |
| Boundary | Construct valid v2 files by adjusting one synthetic text field or trailing JSON whitespace to reach the exact UTF-8 sizes in 03B. Include multibyte characters. | Byte limits, recovery, failed reads and resource usage. |

For historical packs, extract the exact Git blobs before generating new files. In a full Git checkout these commands, run from its root, put the two old packs into separate ZIP files under the disposable copy's ignored artifacts folder. Extract them into separate new directories before importing the JSON. If history is shallow, obtain the same frozen fixtures from the full checkout and record the source commit.

```powershell
New-Item -ItemType Directory -Path ./App/artifacts/compatibility -Force
git archive --format=zip --output=App/artifacts/compatibility/pack-20.zip 5763d5a App/data/human-vault-knowledge-base.json
git archive --format=zip --output=App/artifacts/compatibility/pack-65.zip baa9ab4 App/data/human-vault-knowledge-base.json
```

## 4. Compare actual persistence and restoration

Use the same comparison in unit tests and a fresh browser context. The important question is whether another reader can reopen the same content and evidence.

1. Capture the destination's current and previous snapshots, expected collection keys and the original backup. For tests that include a failed commit, seed two distinct successful saves first so both snapshots are meaningful.
2. Preview the file. Confirm that preview, inspection, cancellation and a failed resolution leave both snapshots unchanged. For an expected no-op, also require no workspace revision increment.
3. Apply a valid import once. Reload the destination and download a second backup. In a second empty browser context import this backup, reload, reopen a historical node and download a third backup.
4. Index the following collections by identity before comparing them. Compare key sets **and** every value under each key. Sort JSON object properties for comparison. Keep nested array order, exact text, null values, timestamps and numerical values. Test intentional ordering separately if a collection has presentation order. A matching count alone is insufficient.

| Collection | Compare by | Additional assertions |
|---|---|---|
| Nodes and glossary | `revisionId` and the pair of logical ID plus version | Every version present exactly once, archived and rejected history retained, all claim fields, nested IDs and citations identical. |
| Taxonomy proposals | `revisionId` and logical ID plus version | State, reviewer, note and branch semantics preserved. Distinguish absent optional fields from real changes. |
| Sources and reviews | Record `id` within its collection | Preserve locators, rights flags, outcomes, review target revision, evidence fields and negative reports. |
| Legacy aliases | Kind, legacy ID and canonical ID | Target exists in the right collection. Migration time retained. Ambiguity is surfaced. |
| Positions | Logical node ID | Compare exact coordinates on fresh restore. Local coordinates win on overlap in a populated destination. |
| Derived results | Expected target revision IDs | Compare active/archived lists, each review tier, selected citations, queue membership, pin targets, chain membership and material uses. Recompute diagnostics. |

For a **fresh restore**, the destination keeps its own `workspaceId`, save counter and update time. The envelope export time can change. Compare diagnostics by severity, entity and field after allowing for collection ordering. Do not ignore record creation times or revision IDs. For a **merge with decisions**, record the expected mapping independently first. Only the declared additions, copies and remapped records may differ. Every old destination record stays equal.

For a **rejected or aborted commit**, compare both snapshots exactly, including workspace metadata. In [repository.test.mjs](../App/tests/repository.test.mjs#L138), the existing fault injection fails the current write after queuing recovery. Extend that pattern to imports and restore patched test behavior in cleanup. Run the shared contract against `MemoryRepository` and `IndexedDBRepository` with `fake-indexeddb`. Repeat critical paths in actual browser storage.

## 5. Verify release artifacts

In the disposable checkout, first build and test the committed inputs. Then, from `App`, record hashes and run the generator. It writes **both** tracked data files.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath data/human-vault-knowledge-base.json,public/data/knowledge-base.json
Get-FileHash -Algorithm SHA256 -LiteralPath schema/human-vault-v2.schema.json,public/schema/human-vault-v2.schema.json
npm.cmd run generate:kb
git diff --stat -- data public/data
```

- Both committed data files at the reviewed commit had SHA-256 `FDE6135C7B68E508F04162757ADAFF04E61738D68BDC46584CE73506B439994C`. Both schema files had `7AC9B2B1332AFC223D0A1D0C05B0B9824FDEDBE1F0DCD1D1F3113E3119E32B6D`. These are baseline hashes for this Windows checkout. Record possible checkout line-ending differences separately.
- Compare generated peers byte for byte. Compare freshly parsed output to the frozen input after excluding only top-level `exportedAt`. Keep nested timestamps, array order, warnings and revision IDs. On an intentional release change, review an explicit difference list instead of silently accepting a new snapshot.
- Check the schema itself and validate raw workspaces and envelopes with a Draft 2020-12 implementation. This review used Python `jsonschema` 4.26.0 independently. The project should pin an equivalent validator in its own test toolchain. Pass the same fixtures to `validateVault` or `prepareImport` and document intentional differences. Do not feed the publication format to the workspace schema as a positive case.
- Rebuild before browser-testing a generated candidate. Check the data and schema in the production build and again offline. Never fix a failed artifact comparison by overwriting the frozen fixture.

## Performance measurement

I measured pure Node functions on this Windows machine with Node 24.15.0. These are **directional baselines**. Use identical hardware and data for candidate comparisons.

| Active nodes | Serialized backup bytes | Validation median | Evidence calculations median | Two reader calculations median |
|---:|---:|---:|---:|---:|
| 65 | 1,758,408 | 3.2 ms | 31.7 ms | 6.3 ms |
| 260 | 6,270,128 | 10.2 ms | 208.8 ms | 22.0 ms |
| 520 | 12,287,069 | 25.1 ms | 798.0 ms | 51.1 ms |

**Recreate the sample.** Clone the current 65-node pack in one, four and eight batches. Share the source, glossary, proposal and review collections. Clear positions. Allocate consecutive `PA` IDs starting at `PA000001` across batches, append a hyphen and zero-based batch number to each original node revision ID, and remap each dependency within its batch. Keep names, summaries and claims unchanged. Validate every sample first. This deliberately produces repeat content. At the existing duplicate threshold, candidate counts were 0, 390 and 1,820.

**Repeat the measurements.** Exclude fixture creation. Use two warmups followed by 11 timed iterations per group, recording the median and range. Measure `validateVault` alone. For Evidence, run `getAuditSummary`, `getPendingReviewItems` and `detectNearDuplicates` together. For the reader, run `validateNode` and `getTier` on the first node. Recompute uncached results and compare output with the baseline. Measure cache hits separately.

**Measure user experience independently.** In a production browser record cold open, first Evidence visit, typing, search, graph selection, drag-save, import preview and reload. For repeated interactions use 30 samples after warmup, report median and p95, and capture a performance trace for slow paths. Compare each operation with the same candidate fixture and browser. Include a 65-node history-heavy case separately from the active-node benchmark.

**Suggested acceptance targets.** At 520 active nodes, unchanged content should cause zero duplicate rescans while typing. Aim for p95 input-to-next-paint under 100 ms on the same desktop and no more than a 20% median regression in unaffected paths across repeated runs. These are proposed engineering targets, not measured browser results. Investigate variation before imposing a CI timing threshold. Exact result parity and preservation of edits are mandatory at every size.

## 6. Record the result

Use the [recheck form](04-Recheck.md). For each assigned case save the fixture identity, command or click sequence, first failure if any, candidate result and an observable artifact. Suitable evidence includes a small synthetic JSON comparison, assertion output, sanitized trace, accessibility snapshot or before/after timing table. Do not include personal backups or private evidence. Keep ordinary test outputs in the disposable run's ignored directories. Keep handoff notes together in this folder.
