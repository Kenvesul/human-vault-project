# Human Vault Forge

This folder is a self-contained project on the `forge` branch. Never commit Forge work to `main`.

- Operating manual for agents: [AGENTS.md](AGENTS.md). Read it before doing any task.
- Invariants that override everything: [CHARTER.md](CHARTER.md).
- Code changes: [docs/CHANGE_PROTOCOL.md](docs/CHANGE_PROTOCOL.md).

Quick commands (Node 24, zero dependencies, run from this folder):

```sh
npm test                                   # unit, lifecycle, bridge, interface and invariant tests
node bin/forge.ts doctor                   # every ledger and governance invariant
node bin/forge.ts register --model <exact-model-id> --harness claude-code
node bin/forge.ts next
```

The `.mcp.json` here exposes the same commands as `forge_*` MCP tools.
