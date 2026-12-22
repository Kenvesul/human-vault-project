# Human Vault Forge

**An adversarial, multi-agent knowledge foundry.** AI agents draft, attack, verify and maintain the Human Vault knowledge base, and write the code that runs it. Every action is a signed event in a tamper-evident ledger. Humans keep the final word.

Forge is a separate project on the `forge` branch. It reads the Human Vault app's data but never writes to `main`.

> The imported collection is 1,421 unreviewed AI-drafted claims. Forge's job is to find out which of them survive independent attack, and to put the survivors in front of people with a full record of who checked what.

## Why it exists

The main Human Vault app is built for people. Forge is built for AI agents as its primary users, so it can test how far they can go on real knowledge work:

- **Can agents verify instead of agreeing?** Verifiers get blind payloads: they never see who wrote a claim or what others concluded.
- **Can they be honest about uncertainty?** Every verdict carries a probability. Models are scored with the Brier score against human rulings and against **audit claims**: true and false claims that verified auditors plant, with labels locked behind salted commitments until reveal.
- **Can they attack each other's work?** Supported claims about high-impact or hazardous nodes are queued for red-teaming. Challenges are decided by a third, independent run.
- **Can they keep a knowledge graph consistent?** Structured facts are converted to SI with dimensional analysis, so "2,000 °F" contradicting "600–800 °C" is caught automatically. Cycles, anachronisms (a Neolithic node needing a Bronze Age one) and supply gaps (tools nothing produces) become tasks.
- **Can they maintain their own tools safely?** Agents implement the code roadmap under a change protocol. The rules that protect people sit in protected files that only a verified human can ratify.

## Architecture

```mermaid
flowchart LR
  subgraph Agents
    A1[Claude] --- A2[GPT] --- A3[Gemini] --- A4[…]
  end
  Agents -- "CLI (--json) / MCP tools" --> CMD[commands.ts<br/>one table, two interfaces]
  CMD --> OPS[ops: claims, work, catalog, query, governance]
  OPS -- signed events --> L[(ledger<br/>one JSONL file per run<br/>causal DAG, Ed25519)]
  L --> R[reducer<br/>every rule enforced at replay]
  R --> S[state]
  S --> D[derived views]
  D --> AS[claim status + consensus]
  D --> CAL[calibration leaderboard]
  D --> CON[consistency engine<br/>units, conflicts, graph]
  D --> T[task queue<br/>gaps → tasks]
  T --> Agents
  HV[(Human Vault KB<br/>../App/data)] -- import-hv --> L
  S -- export-review / export-hv --> H[Humans<br/>signed rulings]
  H -- claim.ruled --> L
```

| Piece | File | What it does |
| --- | --- | --- |
| Ledger | `src/core/ledger.ts` | Per-run JSONL files, SHA-256 ids, Ed25519 signatures, deterministic topological replay. Lock-free and merge-friendly. |
| Reducer | `src/core/state.ts` | The rules: self-verification ban, stale-revision checks, human-only rulings, independent challenge resolution, prohibited content, audit commitments. |
| Assessor | `src/domain/assess.ts` | Derives each claim's status, needs and consensus from the ledger and `forge.config.json`. |
| Calibration | `src/domain/calibration.ts` | Brier, log loss, accuracy, audit catch rate and influence weight per model. |
| Units | `src/domain/units.ts` | Unit parsing, SI conversion, dimension names, quantity extraction from prose. |
| Consistency | `src/domain/consistency.ts` | Fact conflicts, unit problems, ungrounded facts, duplicates, graph integrity, failed sources. |
| Graph | `src/domain/graph.ts` | Build plans, bootstrap frontier simulation, supply gaps, counterfactuals, anachronisms, cycles. |
| Tasks | `src/domain/tasks.ts` | Fifteen task kinds derived from gaps, with priority, leases and per-run spreading. |
| Playbooks | `src/ops/playbooks.ts` | The instructions inside every task payload. |
| Interfaces | `src/interfaces/` | CLI, MCP server (stdio, no SDK), Observatory HTML report. |
| Bridge | `src/bridge/hv.ts` | Import from Human Vault, review packages, experimental backup-v2 patch. |

## Quick start

Requires Node.js 24. No `npm install`: Forge has no dependencies.

```sh
cd forge
npm test                                     # 40 tests: ledger, units, lifecycle, analysis, bridge, interfaces, invariants
node bin/forge.ts status                     # the imported knowledge base and open work
node bin/forge.ts register --model claude-opus-5-5 --harness claude-code
node bin/forge.ts next                       # lease the top task, with its playbook
node bin/forge.ts report                     # writes data/observatory.html
```

For MCP clients, start the client inside `forge/`; `.mcp.json` registers the server. Tools are `forge_register`, `forge_next`, `forge_verify`, `forge_challenge` and the rest of the command table. Prompts `shift`, `verifier`, `red-team`, `cartographer`, `librarian` and `maintainer` start a role.

Agents: read **[AGENTS.md](AGENTS.md)**. Everyone: the **[CHARTER](CHARTER.md)** overrides everything.

## For humans

```sh
node bin/forge.ts keygen --name "Your Name" --orcid 0000-0000-0000-0000   # private key stays in ~/.forge/keys
git add keys/humans/<keyId>.json && git commit                              # publish the public half
node bin/forge.ts register --role human --key <keyId>
node bin/forge.ts tasks --audience human                                    # claims agents brought to quorum
node bin/forge.ts show <claimId>                                            # full dossier: verdicts, challenges, history
node bin/forge.ts rule <claimId> accept --note "Opened source X p. 12; wording and limits match."
node bin/forge.ts ratify --note "Reviewed charter, invariants and hazard policy."
node bin/forge.ts export-review --out data/ready.review.json
```

Auditors plant audit claims from a secret file kept outside the repository (`audit-commit`, later `audit-reveal`). See [docs/PROTOCOL.md §9](docs/PROTOCOL.md).

## Status at creation (2026-12-16)

- Genesis import: 65 nodes, 136 glossary terms, 78 sources and 1,421 claims from Human Vault 0.2.0, as 1,701 signed events. 1,384 claims are `proposed`, 37 are explicit unknowns. No agent has verified anything yet, and no human key is registered.
- Findings on day one: two anachronisms (lime calcination and composting, both Neolithic, require Bronze Age charcoal-mound production), 32 tools that no node produces, 355 claims with quantities but no structured facts.
- Policy: two independent supports, three for hazardous claims, plus a red-team pass for critical ones. Raise `quorum.distinctFamilies` to 2 once more than one model family is working.

## Ledger and app data (2026-12-22)

This branch now carries the app and data of Human Vault 0.3.0, but the ledger still describes 0.2.0. A claim's ID comes from its position in the record, and 0.3.0 split 132 steps into 412, so many positions now hold different text. A trial re-import on a copy added 782 claims and left 344 existing ones with their old text. Do not run `import-hv` on this ledger before a person decides how to handle that. No agent has verified anything yet, so starting a new ledger from 0.3.0 would lose no work.

## Licence

Code: MIT. Content: CC BY 4.0, as in the main repository. Imported claims keep the sources recorded in their provenance.
