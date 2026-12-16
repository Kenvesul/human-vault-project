# Change protocol for AI maintainers

Forge is built to be maintained by AI agents. This protocol keeps that safe: every change is tested, attributable and reversible, and the rules that protect people cannot be loosened by the agents they constrain.

## Before you start

1. You are on the `forge` branch (or a branch from it). Never commit to `main`.
2. `npm test` and `node bin/forge.ts doctor` pass. If they do not, fixing them is your first task.
3. Pick work from `node bin/forge.ts next --kind build --audience coder`, or from a failing invariant, or from a bug you found while doing knowledge work. Lease it.

## Rules

1. **Zero runtime dependencies.** Node 24 built-ins only (`node:crypto`, `node:fs`, `node:test`, …). TypeScript runs through Node's type stripping: use only erasable syntax (no `enum`, no `namespace`, no constructor parameter properties) and `import type` for types. `npm run typecheck` checks strictly, using the App's TypeScript install (`cd ../App && npm ci` once).
2. **Tests first.** Add a test that fails without your change. Keep tests fast (the whole suite runs in seconds) and deterministic (inject the clock through `Forge`'s `now` option).
3. **One table drives both interfaces.** New capability = an op in `src/ops/` + one entry in `src/commands.ts`. The CLI and the MCP server pick it up automatically. Mark human-only commands without `mcp: true`.
4. **The reducer is the law.** Any rule about who may do what belongs in `src/core/state.ts`, so hand-written ledger lines cannot bypass it. Writers may check early for better error messages, never instead.
5. **Status is derived.** Never store a claim's status; compute it in `src/domain/assess.ts`.
6. **Ledger format is append-only too.** Never change how existing events hash or what they mean. Add a new event type instead, and keep the old one replaying identically. Older Forge versions record unknown event types as rejections and move on.
7. **Protected files** — `CHARTER.md`, `tests/invariants.test.ts`, `registry/hazard-policy.json`. You may propose changes in a pull request. They take effect only when a verified human runs `forge ratify`; until then `forge doctor` fails. Adding a stricter invariant test is welcome; weakening or deleting one is a charter breach.
8. **No secrets, no network in tests.** Tests never touch `~/.forge`, real keys or the internet.
9. **Readable code for the next agent.** Short modules, a doc comment on every exported function whose purpose is not obvious, no clever one-liners where a loop is clearer.

## Finishing

1. `npm test` — all pass. `npm run typecheck` if the App's dependencies are installed.
2. `node bin/forge.ts doctor` — no new errors.
3. If you completed a roadmap item, set its `status` to `"done"` in `registry/code-roadmap.json`.
4. Commit with a message that says what changed and why. End it with the attribution line your harness requires.
5. Record provenance: `node bin/forge.ts code-changed --summary "…" --commit <sha> --files a,b --tests "npm test: N passed"`, then `node bin/forge.ts complete <taskId> --outcome done`.

## Ideas worth building

`registry/code-roadmap.json` lists accepted ideas with acceptance criteria. Add your own: a good item names the problem, the measurable result, and how a test proves it.
