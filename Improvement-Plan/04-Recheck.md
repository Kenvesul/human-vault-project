# Implementation handoff and independent recheck

[Baseline](README.md) · [Improvement path](01-Improvement-Path.md) · [Test method](02-Test-Method.md) · [48 proposed cases](03-Regression-Cases.md)

**Current status — awaiting implementation.** No candidate has been reviewed. The 60 Node and 14 Chrome passes in the baseline describe the original code. Leave the dated baseline intact. For a later review, copy this form into this folder under a new filename that includes the candidate revision or date.

## Handoff from the implementation agent

Supply the smallest reproducible change set for the completed items. For example, the first handoff can cover HV-01 alone. Include the following in the handoff or the change description.

| Field | Implementation agent's entry |
|---|---|
| Candidate commit, branch or exact uncommitted changes | Pending |
| Starting point and any other intervening work | Pending |
| HV items and acceptance cases addressed | Pending |
| Changed files, rationale and intentionally deferred scope | Pending |
| New or modified tests and how to select them | Pending |
| Baseline failure and candidate assertion for each fix | Pending |
| Environment, commands, exit codes, counts, skipped checks and retries | Pending |
| Schema, migration, data or cache changes and recovery steps | Pending |
| Synthetic fixtures, sanitized evidence and unresolved risks | Pending |

Do not include personal exports, private evidence or credentials. Keep generated application output out of the change set unless it is an intentional release artifact.

## Reviewer procedure

1. **Establish the diff.** From the project root compare the candidate with the reviewed commit. If the changes are on another branch, identify its actual merge base as well. Examine new files separately because Git's ordinary diff excludes untracked files.

   ```powershell
   git status --short --branch --untracked-files=all
   git rev-parse HEAD
   git diff --stat 4e0b7f59d9ad04bbaa474606764c6ca3e876d665 -- App
   git diff --name-status 4e0b7f59d9ad04bbaa474606764c6ca3e876d665
   git diff --check 4e0b7f59d9ad04bbaa474606764c6ca3e876d665
   ```

2. **Read the code and tests.** Follow the affected path from user action to stored state and back into a reloaded view. Look for deleted assertions, new skips, silent fallback behavior, broad equality exceptions, unapproved format changes or edits to previously released records. Check that fixtures are independent of the implementation under test.
3. **Reproduce independently.** Run the assigned failing example on the old revision when practical and the same test on the candidate. Include one variation the implementer did not use, such as reversing dependency order, keeping a different conflict, changing only a nested source or interrupting the save.
4. **Run the shared checks.** Use the [test method](02-Test-Method.md) on the actual candidate. Record counts and exit codes separately for lint, unit tests, type checks, production build, browser tests, schemas and release data. Explain any reduction in coverage. Include at least one fresh-profile restore for persistence or transfer work.
5. **Check adjoining workflows.** For navigation changes exercise stale tabs. For reference changes inspect citations, tiers and exported history. For data upgrades run both historical pack cases. For offline or asset changes run the two-build drill. For performance changes verify equivalent results before comparing timings.
6. **Report findings first.** Give severity, file and line, minimal reproduction, expected result, observed result and user impact. Separate newly introduced regressions from unresolved baseline defects. If a test cannot be run, record the specific blocker and affected scope.

## Coverage record

Use **Pass**, **Fail**, **Blocked**, **Not run** or **Out of scope**. Link each result to the actual evidence and identify individual exceptions by case ID. Mark a row Pass only after every applicable case has passed.

| Item | Case IDs | Required observation | Recheck result and evidence |
|---|---|---|---|
| HV-01 | [01A–01D](03-Regression-Cases.md#hv-01) | Unsaved text, confirmation and status after failure | Not run |
| HV-02 | [02A–02C](03-Regression-Cases.md#hv-02) | Selected, cited and reviewed revision IDs agree | Not run |
| HV-03 | [03A–03D](03-Regression-Cases.md#hv-03) | Full restore comparison and both snapshots after failure | Not run |
| HV-04 | [04A–04C](03-Regression-Cases.md#hv-04) | No false conflict or snapshot rotation on duplicate | Not run |
| HV-05 | [05A–05F](03-Regression-Cases.md#hv-05) | Saved mapping for each pin, source, review and alias | Not run |
| HV-06 | [06A–06D](03-Regression-Cases.md#hv-06) | Full differences, skipped evidence and exact preview result | Not run |
| HV-07 | [07A–07D](03-Regression-Cases.md#hv-07) | Changed claim pending and prior decisions preserved | Not run |
| HV-08 | [08A–08D](03-Regression-Cases.md#hv-08) | Published payload, manifest, privacy choices and filters agree | Not run |
| HV-09 | [09A–09D](03-Regression-Cases.md#hv-09) | Both upgrades, schema results, asset comparison and CI | Not run |
| HV-10 | [10A–10C](03-Regression-Cases.md#hv-10) | Stable depth and distinct per-revision usage | Not run |
| HV-11 | [11A–11D](03-Regression-Cases.md#hv-11) | Reachable tasks, cache behavior and comparable timings | Not run |
| HV-12 | [12A–12E](03-Regression-Cases.md#hv-12) | Named controls, keyboard results, update survival and devices | Not run |

## Decision for the reviewed scope

- **Request changes** if work can disappear, a pin or attestation points to the wrong content, historical records change, an advertised restore fails, excluded data escapes a filter or a core regression is reproducible.
- **Hold the affected workflow** if critical evidence is missing. Name the untested environment or dependency. Unrelated future work can remain out of scope for a focused fix.
- **Accept the specified items** when the relevant tests and shared checks pass and the independent reviewer can reproduce the result. Keep pilot, distribution and platform decisions separate.

| Final report | Reviewer entry |
|---|---|
| Reviewer, date, candidate revision and environment | Pending |
| Verdict and exact accepted scope | Pending |
| Findings in severity order with file and line references | Pending |
| Commands, results and independent reproduction evidence | Pending |
| Remaining risks, blockers, skipped coverage and next item | Pending |
