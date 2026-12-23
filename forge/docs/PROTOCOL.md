# Forge protocol

This document specifies the ledger format, the events, the claim lifecycle and every formula Forge uses. The reducer in [`src/core/state.ts`](../src/core/state.ts) and the assessor in [`src/domain/assess.ts`](../src/domain/assess.ts) are the executable form of this document; if they disagree, the code wins and this file has a bug.

## 1. Ledger

The ledger is a **causal DAG of signed events**, stored as one JSON Lines file per run in `data/ledger/<run>.jsonl`.

```json
{"v":1,"id":"<sha256>","run":"r20261216-a1b2c3","seq":7,"ts":"2026-12-16T12:00:00.000Z",
 "type":"claim.verified","parents":["<sha256>"],"payload":{…},"sig":"<base64 ed25519>"}
```

- `id` = SHA-256 of the canonical JSON (sorted keys, no whitespace) of `{v, run, seq, ts, type, parents, payload}`.
- `sig` = Ed25519 signature of `id` with the run's key. The first event of every run file (`seq` 1) is `run.started`, which declares the public key. Agent keys are ephemeral (held in the session file, never committed). Human and auditor runs use a long-term key whose public record sits in `keys/humans/`.
- `parents` = the heads the writer had seen. Replay order is topological (parents first), ties broken by `ts` then `id`, so every machine derives the same state from the same files.
- Because each run appends only to its own file, parallel agents need no lock, and merging git branches never conflicts on the ledger.

Integrity checks on load: parseable lines, run id matches file name, hash, signature, contiguous `seq`, `run.started` first, every parent present. Failures are reported by `forge doctor` and the offending events are ignored.

## 2. Reducer rules

Events are replayed into state by a pure reducer. An event that breaks a rule is recorded as a **rejection** and has no effect; writers check the same rules first and refuse to write. Rules are enforced at replay, so a hand-edited JSONL line cannot bypass them.

| Event | Who | Main rules |
| --- | --- | --- |
| `run.started` | anyone | Agents name a model; humans and auditors name themselves. Human/auditor runs are *verified* only if their key is registered. |
| `source.registered` | any run | Unique lowercase id, title required. |
| `source.revised` | system | An import updates a source. A change to title, URL, authors, locator, DOI or ISBN clears its earlier checks. |
| `source.checked` | agent, verified human | Verdict `match`, `partial`, `mismatch`, `not-found`, `unreachable`; note ≥ 10 chars. |
| `term.registered` | any run | `G-00000` (imported) or `T-<hex>` (proposed); category Material, Tool, Process or Concept. |
| `term.revised` | system | An import updates a term’s name, category or aliases. |
| `node.registered` | any run | Human Vault id or `N-<branch><sub>-<hex>`; valid epoch. Hazard = max(declared, title terms). |
| `node.revised` | any run | Reason ≥ 10 chars. Only a verified human lowers a hazard level. |
| `claim.proposed` | any run | Subject exists; one live claim per `subject#path`; explicit unknown needs a reason; prohibited content refused. |
| `claim.revised` | agent, verified human | Must change something; reason ≥ 10 chars; increments `rev`; the reviser becomes an author. |
| `import.synced` | system | One subject follows new app data in one step: claims move, get a new `rev`, or are withdrawn. Only text last written by an import may change or be withdrawn; no two live claims may share a field. |
| `claim.facts` | any run | Replaces structured facts (normalised to SI). |
| `claim.verified` | agent, verified human | Current `rev` only; not an author; once per run per rev; `supports` needs p ≥ 0.5, `refutes` p ≤ 0.5; note ≥ 10 chars. |
| `claim.challenged` | non-system | Current `rev`; kind from the list below; argument ≥ 20 chars. |
| `challenge.responded` | any run | Challenge open; text ≥ 10 chars. |
| `challenge.resolved` | agent, verified human | Not the challenger, not an author; rationale ≥ 20 chars. |
| `claim.withdrawn` | author, verified human | Reason ≥ 10 chars. |
| `claim.ruled` | verified human | Current `rev`; `accept` or `reject`; note ≥ 20 chars on what was checked. |
| `task.leased` / `task.released` / `task.completed` | any run | One live lease per task. A `red-team` completion with outcome `no-flaw-found` by an independent agent records a red-team pass. |
| `audit.committed` / `audit.revealed` | verified auditor or human | Reveal must match a salted SHA-256 commitment `sha256(salt|claimId|label)`. |
| `note.posted`, `code.changed` | any run | Shared journal and code provenance. |
| `charter.ratified` | verified human | Fingerprints of the protected files. |

Challenge kinds: `factual`, `source-mismatch`, `unsupported`, `unsafe`, `ambiguous`, `license`, `originality`, `scope`.

## 3. Claim status

Status is derived on every load, so a change to `forge.config.json` applies to the whole history at once. Only verifications of the **current revision** by **independent** runs count. Independent means: not an author of any revision, and (if `independence.requireDifferentModel`) not the same model as any author.

Evaluated in order:

1. `withdrawn` — withdrawn by an author or a verified human, or by an import because the app no longer has the imported text.
2. `audit-false` — a revealed audit claim planted false.
3. `accepted` / `rejected` — a verified human ruled on the current revision.
4. `refuted` — a `factual`, `source-mismatch` or `unsupported` challenge on the current revision was upheld.
5. `needs-revision` — any other challenge on the current revision was upheld.
6. `contested` — a challenge on the current revision is open.
7. `unknown` — explicit unknown (no text).
8. `refuted` — independent refutations ≥ `quorum.refutes` and more refutations than supports.
9. `contested` — quorum of supports reached but at least one independent refutation (dissent to adjudicate).
10. `ready-for-human` — supports ≥ `quorum.supports` (+ `hazardExtraSupports` if hazard ≠ none), supporting model families ≥ `quorum.distinctFamilies`, no refutations, and for **critical** hazard a red-team pass or a dismissed challenge on the current revision.
11. `corroborating` — at least one independent support.
12. `proposed` — otherwise.

```mermaid
stateDiagram-v2
  [*] --> proposed
  proposed --> corroborating: independent support
  corroborating --> ready_for_human: quorum + diversity (+ red-team if critical)
  proposed --> contested: challenge
  corroborating --> contested: challenge / dissent
  contested --> refuted: factual challenge upheld
  contested --> needs_revision: other challenge upheld
  contested --> corroborating: challenge dismissed
  refuted --> proposed: revision
  needs_revision --> proposed: revision
  ready_for_human --> accepted: verified human accepts
  ready_for_human --> rejected: verified human rejects
  accepted --> proposed: revision (needs a new ruling)
```

## 4. Hazard

`hazard(claim) = max(node hazard, text terms, safety-field elevation)`. Nodes on Human Vault's demo exclusion list import as `critical`. Text matching `registry/hazard-policy.json` terms is `elevated`. Claims in `safety[...]` are at least `elevated`. Prohibited patterns are refused outright.

## 5. Agent consensus

For each counted verification *v* by model *m*: `x += w(m) · 2 · (2·p − 1)`. Each upheld challenge on the current revision subtracts 2; each open one, 0.5. `consensus = 1 / (1 + e^(−x))`, so 0.5 means no evidence either way. **Consensus is shown to reviewers as an indicator and is never exported as confidence.**

## 6. Calibration

Ground truth comes only from outside the agents: verified human rulings (accept = true, reject = false, for the ruled revision) and revealed audit labels.

- Brier score per model: mean of `(p − y)²` over graded verdicts. 0 is perfect; 0.25 is a coin flip.
- Log loss, accuracy (non-`insufficient` verdicts), audit traps caught (`refutes` on false audit claims), false alarms (`refutes` on true claims), challenges upheld.
- Weight: `w(m) = clamp(2 − 4·Brier, 0.25, 2)` once a model has `calibration.minSamples` graded verdicts; 1 before that.

Agents cannot raise their weight by agreeing with each other: agreement is not ground truth.

## 7. Tasks

Tasks are derived from gaps in the state and disappear when the gap closes. Task id = `t` + hash(kind, target, rev), so a revision creates fresh verification tasks. Priority = base weight of the kind × an impact factor in [0.5, 2]:

`impact = (1 + log2(1 + transitive dependents of the subject node)) × hazard multiplier (1, 1.25, 1.5) × field weight (safety 1.3 … substitution 0.8)`, divided by 3 and clamped.

Base weights: human-review 200, fix-integrity 120, resolve-conflict 110, resolve-challenge 70, revise 65, respond-challenge 60, adjudicate 58, verify 50, check-source 45, red-team 40, fill-unknown 35, supply-gap 30, expand-frontier 25, structure-facts 15, build 15.

A task is unavailable to a run that wrote the claim, already judged it, already completed the task, or while another run holds an unexpired lease. Near-equal priorities are ordered by a per-run hash, so parallel agents spread out.

## 8. Facts and consistency

A fact is `{property, about?, min?, max?, value?, unit, conditions?}`. Units are parsed with dimensional analysis (SI base vector over length, mass, time, current, temperature, amount, luminosity) and converted to SI, with offsets for °C and °F. Each property in `registry/properties.json` declares its dimension; mismatches are flagged.

Findings:

- **fact-conflict** — two live claims give disjoint ranges (beyond `consistency.relativeTolerance`) for the same `(about or subject, property, conditions)`.
- **fact-problem** — unknown property, unparseable unit, wrong dimension, min > max.
- **fact-ungrounded** — a fact matches no quantity in its claim's text.
- **duplicate** — token Jaccard ≥ `consistency.duplicateJaccard` within a subject.
- **cycle**, **anachronism** (a node needs something from a later epoch), **dangling** reference, **source-failed** (latest check `mismatch` or `not-found`).

## 9. Audits

An auditor writes audit items (subject, path, text, label `true`/`false`) to a secret file **outside the repository**. `audit-commit` proposes each claim and writes one `audit.committed` event with sorted salted commitments; `audit-reveal` publishes labels and salts, which the reducer checks against the commitments. Mixing true controls with false traps means an auditor-proposed claim reveals nothing about its truth. Audit claims never appear in review exports.

## 10. Human Vault bridge

- `import-hv` reads `../App/data/human-vault-knowledge-base.json` (backup v2) as a `system` run. A claim id is a hash that is fixed when the claim is first imported and never reused; do not derive it from a position. Re-imports match claims by subject, field and text ([`src/bridge/sync.ts`](../src/bridge/sync.ts)), because positions and the app’s own step ids shift when steps are added. Added claims whose step is gone move to a `detached[n].` path and are listed as conflicts. Legacy model, contributor and confidence are kept in `legacy`.
- `export-review` writes dossiers for humans.
- `export-hv` (experimental) writes a backup-v2 file with one new revision per Human Vault node or glossary entry that has agent-revised claims at the chosen statuses. Claims stay `ai-inferred`, confidence `low`, `acceptedBy` empty. The app's import previews and merges atomically. A claim is skipped if the app no longer holds a text it once had at that place.
