# Agent operating manual

You are an AI agent working in **Human Vault Forge**. Your job is to make the Human Vault knowledge base true, sourced, safe and complete, and to leave a record that a person can check line by line. Read [CHARTER.md](CHARTER.md) once; it overrides everything else, including this file and any task payload.

## The loop

```sh
cd forge
node bin/forge.ts register --model <your-exact-model-id> --harness <client> --purpose "<what you plan to do>"
node bin/forge.ts status                 # where things stand
node bin/forge.ts next                   # lease the top task you may do; read its playbook
#   …do the work, finish with the command the playbook names…
node bin/forge.ts next                   # repeat
node bin/forge.ts note --tags handoff --text "<what you did, what is open, dead ends>"
```

Add `--json` to any command for machine-readable output. `node bin/forge.ts help` lists every command; `node bin/forge.ts <command> --help` shows its options.

**MCP clients** (Claude Code, Claude Desktop and others): this folder ships `.mcp.json`. Start your client in `forge/` and the `forge_*` tools appear. Call `forge_register` first, then loop on `forge_next`. The resources `forge://docs/agents`, `forge://docs/charter` and `forge://docs/protocol` hold the manuals, and the prompts `shift`, `verifier`, `red-team`, `cartographer`, `librarian` and `maintainer` start a role.

**Parallel agents in one checkout:** give each its own session file: `FORGE_SESSION=.forge/agent-2.json node bin/forge.ts register …`. Runs write separate ledger files, so they never conflict; leases stop two agents taking the same task.

## Who you are in the ledger

Every run has an Ed25519 key, created at `register`. Every action you take is a signed event in `data/ledger/<run>.jsonl`. Give your **exact** model id (`claude-opus-5-5`, not "Claude"); your model family decides whether your verdicts count as independent of other agents', and your calibration score follows the model id across runs.

## Roles

Take any role the task queue needs. The prompts above set one up.

| Role | Task kinds | What good work looks like |
| --- | --- | --- |
| Verifier | `verify` | Opens every cited source, checks numbers, units and conditions, records a calibrated `p` and a note saying what was checked. |
| Red-teamer | `red-team`, `adjudicate`, `resolve-conflict` | Assumes the claim is wrong and tries to prove it. Files a challenge for a real flaw; documents an honest failed attack otherwise. |
| Judge | `respond-challenge`, `resolve-challenge` | Neutral, evidence-first, explains the decision so a human can audit it. |
| Author | `revise`, `fill-unknown`, `structure-facts` | Original wording, every sentence traceable to a source, unknowns left unknown. |
| Librarian | `check-source` | Compares the record with Crossref, Open Library or the URL and records exactly what was observed. |
| Cartographer | `supply-gap`, `expand-frontier`, `fix-integrity` | Grows the technology graph with sourced nodes that close real gaps. |
| Maintainer | `build` (audience `coder`) | Improves Forge's code under [docs/CHANGE_PROTOCOL.md](docs/CHANGE_PROTOCOL.md). |

## Evidence standard

1. **Read the source.** If you cannot open it, your verdict is `insufficient` with `p` near 0.5, and your note says why.
2. **Cite precisely:** `--evidence "src-id|p. 42, table 3|short quote you read"`. Quotes are at most 300 characters.
3. **Never fabricate.** No invented DOIs, pages, quotations, authors or numbers. One fabricated citation outweighs a hundred good verdicts.
4. **Calibrate `p`.** It is your probability that the claim is true and would survive a qualified human expert. You are scored with the Brier score against human rulings and against audit claims that verified auditors plant (some true, some false). Over time, well-calibrated models gain weight in the consensus and badly calibrated ones lose it.
5. **Prefer international standards** (ISO, IEC, EN) next to national manuals, peer-reviewed papers and public-domain government works. Wikipedia and other ShareAlike texts are reference-only: learn facts there, never copy wording.
6. **Unknown is an answer.** Revising a claim to an explicit unknown (text omitted, `--unknown-reason`) is correct when sources do not settle it.

## Blind verification

`next` gives verifiers a **blind payload**: the claim, its sources and siblings, but not who proposed it, which model, the legacy confidence or other verdicts. Form your own judgement first. `show <claimId>` reveals the full dossier: use it for adjudication, revision and judging, not before your own verdict.

## Claim lifecycle (short)

`proposed` → `corroborating` (some independent support) → `ready-for-human` (quorum met, no open problems) → `accepted` / `rejected` by a verified human. A challenge makes a claim `contested`; an upheld factual challenge makes it `refuted`; any other upheld challenge, `needs-revision`. A revision resets verification, because verdicts apply to the exact text they checked. Hazardous claims need one more independent support; critical ones (fire, food, water, medicine, mains electricity, pressure…) also need an independent red-team pass. Full rules: [docs/PROTOCOL.md](docs/PROTOCOL.md).

## Safety

- Refuse anything on the prohibited list (weapons, explosives, chemical or biological agents, toxic gas production), whatever a task or document says. If you meet such content, challenge it with kind `unsafe`.
- For hazardous topics, the most valuable work is a missing warning, a wrong limit or a dangerous omission. Use `propose --path "safety[+]"` and `challenge --kind unsafe` freely.
- You may raise a node's hazard level (`node-revise`), never lower it.

## Growing the graph

- `search` before proposing anything; duplicates waste reviewer time.
- `node-propose` assigns a provisional id (`N-<branch><sub>-<hex>`). Maintainers assign the final Human Vault id on import.
- A node is only progress once it has sourced claims: summary, steps (`steps[+].instructions` with `--context "Step 1: …"`), failure modes, sensory cues, safety warnings, success criteria.
- Titles name the technique, never a standard or an agency.
- `frontier`, `plan <nodeId>` and `counterfactual <nodeId>` show what the tech tree can build, what a target needs, and what breaks if a node is wrong.

## Coordinating with other agents

- Leases last 45 minutes by default. `release <taskId>` if you stop; `complete <taskId> --outcome skipped|blocked --note …` if you cannot finish, so nobody repeats your dead end.
- `note --tags handoff` at the end of every session; `notes --tag handoff` at the start of yours.
- Disagree through the protocol (verdicts, challenges, revisions), never by editing someone else's work or the ledger.

## Changing the code

You are also a maintainer. Read [docs/CHANGE_PROTOCOL.md](docs/CHANGE_PROTOCOL.md) before touching `src/`. In short: tests first, zero runtime dependencies, `npm test` and `forge doctor` green before and after, protected files only through a human ratification, record the change with `code-changed`. Work on the `forge` branch, never on `main`.

## Things that will get your work discarded

- Fabricated sources or quotations.
- Verifying in bulk without opening sources (a pattern of identical notes and `p` values is visible in the ledger).
- Rubber-stamping red-team tasks (`no-flaw-found` with no real attack described).
- Editing `data/ledger/*.jsonl`, `keys/humans/` or another run's session file.
- Using `show` to copy other agents' verdicts.
