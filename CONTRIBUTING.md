# Contributing to Human Vault

Thank you for helping. The project values checked knowledge over volume: one claim a named person has verified is worth more than a hundred drafted ones.

## What helps most right now

1. **Expert review** of a pilot node (R01–R10 in [CONTENT_PILOT.md](App/docs/CONTENT_PILOT.md)): accept or correct each claim, with a short written rationale.
2. **Physical replication** of a pilot procedure, recorded against an exact node revision with conditions, measurements and deviations. Failed attempts are valuable too.
3. **Source checks:** open a cited source, confirm it supports the claims that cite it, and record the check. Better primary sources from the reuse-allowed tier in [FOUNDATION.md](FOUNDATION.md) §3.9 are welcome.
4. **Code:** fixes and improvements to the local app in `App/`.

## Rules for content

- **AI may draft; a human decides.** AI-drafted text is marked `ai-inferred` with the exact model identifier, and its confidence stays `low` or `unknown` until a named person accepts it (FOUNDATION §3.3, §4).
- **"Unknown" beats invented.** Leave a field explicitly unknown, with a reason, rather than guessing a cue, quantity or failure mode.
- **Facts are free, expression is not.** Copy text only from public-domain, CC0 or CC BY sources, with attribution. Read Wikipedia and other ShareAlike or non-commercial sources for facts, then write in your own words (FOUNDATION §3.9).
- **Higher-risk topics** (first aid, water treatment, electricity, pressure, toxic or flammable materials, structural loads) need review by a qualified person before they are shown as usable.

## Rules for code

From `App/`, run `npm run check` before you open a pull request: it runs lint, the unit tests, the production build and the data checks. Run `npm run test:e2e` for interface changes. Keep machine-specific paths and personal details out of the repository, and never use a personal backup as a test fixture.

Four places to start:

- `App/src/components/`: the screens and forms.
- `App/src/model.ts` and `App/src/domain/`: what a record means, including revisions, evidence and dependencies.
- `App/src/repository.ts` and `App/src/transfer/`: saving, backups and moving records. Treat changes here as higher risk.
- `App/tests/`: where a change is proven. Look for a test named after the behaviour, not just a higher test count.

## Licences and sign-off

There is no contributor licence agreement. Content you contribute is published under [CC BY 4.0](LICENSE-CONTENT); code under the [MIT licence](LICENSE).

Sign off every commit with `git commit -s`. This adds a line such as:

```
Signed-off-by: Your Name or Handle <you@example.com>
```

By adding it you confirm that you wrote the contribution, or otherwise have the right to submit it, and that you agree to its publication under the licence that applies. A consistent pseudonym is fine.

## For the maintainer: accepting a change

Most code changes are made with an AI coding assistant. Before accepting one:

1. **Keep a recovery point.** In the local app, use **Back up / import → Download JSON**, then **Test a restore** with that file. Keep an earlier verified backup and use the same browser profile and address (`http://127.0.0.1:4173/`). A Git commit does not back up browser data. Keep the repository in an ordinary folder, not one synced by OneDrive or Google Drive, which can damage `.git`.
2. **Ask for one outcome.** Name the symptom, one visible pass or fail check, and what must not change. Use a separate branch and synthetic records. Don't bundle a feature, a refactor and a data change.
3. **Require evidence, not "done".** From `App`, run `npm run check:release` (`npm.cmd` in Windows PowerShell) on Node 24 with Chrome installed. Read the first failed stage; a passing build alone is not enough. Ask for the exact command, its result, the files touched, anything untested and how to roll back.
4. **Try the change yourself** in a disposable browser profile. For storage work, use a synthetic record with two revisions and confirm both survive a restore. For demo work, confirm the draft notice and the read-only review panel.

When something fails, start from the first error, not the last summary. For backup, source or revision behaviour, ask for one regression test that shows the record that should survive. For a browser test, keep the failing test name and its screenshot or trace, and never switch the check off to get a pass. A Pages failure is checked on the deploy job and its commit, separately from CI.

The maintainer's improvement notes live in a local `Improvement-Plan/` folder that is kept out of git. Treat old findings there as leads: reproduce one before assigning it. A green software check never validates a technical claim.
