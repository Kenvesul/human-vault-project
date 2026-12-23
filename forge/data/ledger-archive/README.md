# Archived ledgers

Forge does not load these files. They are kept unchanged, because the charter says nothing in the record is deleted.

| Folder | Content | Period | Why it was archived |
| --- | --- | --- | --- |
| `0.2.0/` | One import run, 1,701 events, 1,421 claims | 2026-12-16 to 2026-12-23 | Human Vault 0.3.0 split 132 steps into 412, so claim IDs, which come from a claim's position, pointed at different text. The ledger held no verdicts, challenges or rulings. The maintainer decided to start a new one. |

SHA-256 of `0.2.0/r20261216-b2baaf.jsonl`: `0345ffd3deb088f2625100b9ec344986aea0059a89d9b6a54aaa776cb46052dc`

To check an archived ledger, point Forge at its folder, from `forge/`:

```sh
FORGE_DATA="$PWD/data/ledger-archive/0.2.0" node bin/forge.ts doctor
```
