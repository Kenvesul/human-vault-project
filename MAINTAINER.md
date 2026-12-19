# Human Vault: maintainer quickstart

**Next milestone:** On Windows, take one human-authored pilot record from a source you inspected through a saved revision, backup, and a successful restore. Fix only what gets in the way of repeating that loop. Keep the ten-record pilot; don't make ten records the price of learning from one.

## What to do before accepting a Codex change

1. **Keep a recovery point.** In the local app, use **Back up / import → Download JSON**, then **Test a restore** with the downloaded file. Keep an earlier verified backup and the same normal browser profile and URL (`http://127.0.0.1:4173/`). A Git commit does not back up browser data. Keep the repository in an ordinary local folder, not one synced by OneDrive or Google Drive, which can damage `.git`. Don't clear site data to test a backup.
2. **Give Codex one outcome.** Name the symptom, one visible pass/fail check, and what must not change. Use a separate branch and synthetic records for tests. Don't bundle a feature, a refactor and a data change in the same review.
3. **Require evidence, not “done.”** From `App`, run `npm.cmd run check:release` on Node 24 with Chrome installed. Read the first failed stage; do not merge because the build alone passed. Ask Codex for the exact command, result, files touched, anything untested and the rollback step. See [setup and tests](App/README.md).
4. **Try one action yourself.** In a disposable browser profile, verify the behavior that changed. For storage work, use a synthetic record with two revisions; confirm both survive the restore. For demo work, confirm the draft notice and read-only review controls. Never use a personal backup as a public test fixture.

## What to prioritize

| Do now | Do after the first record | Defer |
| --- | --- | --- |
| Repeatable release checks and a recoverable local workspace | Fix the friction you actually hit; repeat with a few more records, then finish the ten-record pilot | Accounts, synchronization, a larger draft corpus or a framework rewrite |

[Implementation status](IMPLEMENTATION_STATUS.md) describes the current app. The numbered improvement plan in the local `Improvement-Plan/` folder (kept out of git) and its dated handoff are useful evidence, not a fresh list of broken features. Reproduce an old finding before assigning it again. The [content pilot](App/docs/CONTENT_PILOT.md) defines what qualifies for the human-authored corpus. A green software check is not validation of a technical claim; AI draft material stays separate from Genesis.

## Where to look when something fails

- **Build or lint:** Start with the first file and line in the output, not the last summary.
- **Backup, source or revision behavior:** Ask for one regression test demonstrating the record that should survive or the exact revision that should be opened.
- **Browser check:** Capture the failing test name and screenshot or trace. Do not turn off the check to get a pass.
- **GitHub Pages only:** Check the deploy job and exact commit separately from app CI. Do not assume the local edition and public demo carry the same data.

## Four places to start in the code

- `App/src/components/`: the screens and forms people use.
- `App/src/model.ts` and `App/src/domain/`: what a record means, including revisions, evidence and dependencies.
- `App/src/repository.ts` and `App/src/transfer/`: saving, backups and moving records. Treat these changes as higher risk.
- `App/tests/`: where Codex should prove a change. Look for one test named after the behavior you asked for, not just a higher total count.
