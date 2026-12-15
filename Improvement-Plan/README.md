# Human Vault improvement plan

**Review date** 14 December 2026 · **Baseline** [local edition 0.2.0](../App/package.json) · **Git** `4e0b7f59d9ad04bbaa474606764c6ca3e876d665` on `main`

**Start with [HV-01](01-Improvement-Path.md#hv-01-protect-unsaved-work).** Opening a conflicting source discarded my unsaved test node without warning. In a separate test, the Evidence form selected v2 while I was reading v1. Fix those two paths first. Both can affect a person's work even when every existing automated test passes.

This folder contains a review and proposed work for the implementation agent. The application, tests, reference data and existing documentation are unchanged. The findings below describe the baseline. The acceptance tests describe the intended behavior after implementation.

## How to use this folder

| Reader | Document | Use |
|---|---|---|
| Implementation agent | [01 · Improvement path](01-Improvement-Path.md) | Follow the ordered changes, evidence, scope limits and exit criteria. |
| Implementation agent and reviewer | [02 · Test method](02-Test-Method.md) | Establish a clean environment, prepare fixtures, compare restores and measure performance. |
| Test author | [03 · Regression cases](03-Regression-Cases.md) | Turn the numbered scenarios into reproducible tests and manual checks. |
| Independent reviewer | [04 · Recheck and handoff](04-Recheck.md) | Compare the changed project with this baseline, record evidence and decide which work passes. |

For a first change, reproduce [01A](03-Regression-Cases.md#hv-01) with a synthetic draft and a conflicting source. Save the failing result, fix all inspection routes, then run **01A–01D** and the existing suites. Hand off the diff and results before combining that change with the import algorithm.

## While using the current build

- **Save forms before inspecting conflicts.** Keep the original files and try a difficult merge in a separate browser profile. I saw a dependent still open the local v1 after the incoming v1 it referenced was adopted as v2. Check the actual content behind each affected pin.
- **Check the exact version in Evidence before submitting.** The form can default to the newest revision. Recheck acceptance after editing an AI claim because the old reviewer's name can remain on changed text.
- **Verify an external backup in a fresh profile.** The app can export more than its 20 MiB import limit. Keep the original profile and earlier working backups intact, especially if the downloaded file exceeds 20,971,520 bytes. Do not clear browser data to test recovery.
- **Inspect the whole publication file before sharing it.** The AI exclusion filter can leave pending glossary content in the export. A manifest can identify a pinned revision absent from the file.

## Recommended order

| Order | Work | Reason to finish this step |
|---|---|---|
| 1 | [HV-01–02](01-Improvement-Path.md#hv-01-protect-unsaved-work) · Draft protection and exact review targets | Authors can inspect conflicts without losing work. Evidence points to the revision the reviewer saw. |
| 2 | [HV-03–06](01-Improvement-Path.md#hv-03-make-every-backup-recoverable) · Restore, duplicate imports, reference mapping and conflict inspection | An archive can be recovered. A merge preserves the meaning of pins and citations, with all omissions visible before saving. |
| 3 | [HV-07–08](01-Improvement-Path.md#hv-07-reassess-edited-ai-claims) · Claim acceptance and publication | Changed claims return to review. Exports respect the chosen filters and explain any missing context. |
| 4 | [HV-09–12](01-Improvement-Path.md#hv-09-add-compatibility-checks-to-the-release-process) · Compatibility, graph accuracy, review speed, accessibility and offline updates | Engineers can reproduce upgrades. Curators can work through the real queue and recover offline. Begin the baseline checks in HV-09 with the first change. |
| 5 | [Human pilot and later releases](01-Improvement-Path.md#human-pilot-and-later-releases) | Test the local workflow on the ten human-authored pilot records before expanding the corpus or starting shared services. |

The order assumes the next release is a dependable **single-user, local-first** application. I based that choice on the [foundation](../FOUNDATION.md) and [pilot rules](../App/docs/CONTENT_PILOT.md). Keep the current React, TypeScript, Vite and IndexedDB design while fixing these issues. A public service would need separate ownership and release decisions.

## What I verified

I read the project plans, local operating guide, architecture and pilot documents, then traced the editor, repository, validators, transfer functions, reference generator, schema, offline shell and tests. I ran checks on an isolated copy of the tracked application with the installed dependencies. I removed that copy after testing. I used disposable browser contexts and synthetic records. No personal browser workspace was opened.

| Check | Observed result |
|---|---|
| Windows environment | Node 24.15.0, npm 11.12.1, TypeScript 6.0.3, Vite 8.3.1, Playwright 1.63.0, installed Chrome 158.0.8127.108 |
| `npm.cmd run check` | Lint passed. All **60** Node tests passed. TypeScript, the production build and generation of the eight-asset offline shell passed. |
| Production browser suite | **14 of 14** passed with two workers. The first run waited for preview shutdown and exited successfully after I stopped that isolated server. A second run using a separately managed local preview passed in 7.1 seconds and exited cleanly. |
| Additional browser checks | Confirmed the draft and revision issues, a false taxonomy conflict, a duplicate save, unnamed navigation controls and narrow-screen overflow. Loaded all 65 reference nodes offline and downloaded a backup after worker installation. |
| Data and schema | Both committed knowledge packs matched byte for byte, as did both schema files. The regenerated pack matched the committed content after excluding only the envelope's `exportedAt`. A Draft 2020-12 validator accepted the schema, raw reference workspace and backup envelope. See HV-09 for divergent cases. |
| Historical imports | Importing the current pack into the 20-node pack from `5763d5a` merged cleanly. Starting with the 65-node pack from `baa9ab4` raised **32 conflicts**. Both are useful upgrade fixtures. |

The existing tests cover many important rules. They exercise atomic IndexedDB saves, stale writes, rollback, immutable history, evidence prerequisites, basic imports, offline reload and a simple adoption. The additional findings came from focused checks outside those suites. The implementation agent still needs to add the proposed regression tests.

## What the bundled pack contains

| Count | Meaning |
|---|---|
| 65 | Active nodes across seven branches. All 65 derive **Draft**. There are zero review records. |
| 136 | Current glossary terms represented by 137 revisions. `G-00028` has two versions. All 136 current terms are proposed. |
| 55 | Source records. The stored rights flags say 26 reuse-permitted and 29 reference-only. |
| 1,384 | Pending AI claims, comprising 1,245 node claims and 139 glossary claims. The node audit also counts 37 explicit unknowns. |
| 1,526 | Sidebar queue total when the 136 proposed terms and six taxonomy proposals are added to pending claims. Several tasks can involve the same term. |
| 1,926 | Validation warnings with zero structural errors. Repeated uses of glossary terms contribute warnings, so this count differs from the number of claims. |

Treat the [reference pack](../App/data/human-vault-knowledge-base.json) as a source of draft examples and compatibility tests. Keep it separate from Genesis. This review did not verify original publications, source permissions, scientific accuracy, authorship, reviewer credentials or physical results.

## Review limits

I used the installed dependencies. A fresh lockfile install, clean CI run, additional browser engines, physical devices, assistive technology and an actual two-build offline upgrade remain to be tested. The scale measurements in [the test method](02-Test-Method.md#performance-measurement) cover selected Node functions. Browser rendering and storage latency need separate measurements. The next review is pending the implementation agent's changes.
