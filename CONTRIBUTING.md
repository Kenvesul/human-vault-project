# Contributing to Human Vault

Thank you for helping. The project values checked knowledge over volume: one claim a named person has verified is worth more than a hundred drafted ones.

## What helps most right now

1. **Expert review** of a pilot node (R01–R10 in [App/docs/CONTENT_PILOT.md](App/docs/CONTENT_PILOT.md)): accept or correct each claim, with a short written rationale.
2. **Physical replication** of a pilot procedure, recorded against an exact node revision with conditions, measurements and deviations. Failed attempts are valuable too.
3. **Sources:** better primary sources for existing claims, from the reuse-OK tier in [FOUNDATION.md](FOUNDATION.md) §3.9.
4. **Code:** fixes and improvements to the local app in `App/`.

## Rules for content

- **AI may draft; a human decides.** AI-drafted text must be marked `ai-inferred` with the exact model identifier, and its confidence stays `low` or `unknown` until a named person accepts it (FOUNDATION §3.3, §4).
- **"Unknown" beats invented.** Leave a field explicitly unknown, with a reason, rather than guessing a cue, quantity or failure mode.
- **Facts are free, expression is not.** Copy text only from public-domain, CC0 or CC BY sources, with attribution. Read Wikipedia and other ShareAlike or non-commercial sources for facts, then write in your own words (FOUNDATION §3.9).
- **Safety-critical topics** (first aid, water treatment, electricity, pressure, toxic or flammable materials, structural loads) need review by a qualified person before they are shown as usable.

## Rules for code

From `App/`, run `npm run check` before you open a pull request; it runs lint, the unit tests and the production build. Run `npm run test:e2e` for changes to the interface. Keep machine-specific paths and personal details out of the repository.

## Licences and sign-off

There is no contributor licence agreement. Instead:

- Content you contribute is published under [CC BY 4.0](LICENSE-CONTENT).
- Code you contribute is published under the [MIT licence](LICENSE).

Sign off every commit with `git commit -s`. This adds a line such as:

```
Signed-off-by: Your Name or Handle <you@example.com>
```

By adding it you confirm that you wrote the contribution, or otherwise have the right to submit it, and that you agree to it being published under the licence above that applies to it. A consistent pseudonym is fine.
