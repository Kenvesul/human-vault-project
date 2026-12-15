# Human Vault

Human Vault is an open, dependency-mapped knowledge base of how people make things: stone tools, cordage, clay, fire, and on toward modern engineering. Each entry lists its materials, tools, steps, failure modes, sensory cues and sources, and links to the entries you need to master first.

It serves two audiences from the same data: makers, students, educators and NGOs who want working, sourced instructions, and researchers who want structured, provenance-tagged procedural data.

## Status

Honest summary, December 2026:

- **Software:** a local, single-user web app (version 0.2.0, workspace schema 2). It runs in your browser and stores data in IndexedDB on your device. There is no server, account system or public site yet.
- **Content:** a 65-node reference knowledge base is bundled. Its 1,422 claims were drafted with AI assistance from cited public sources; 1,385 are marked `ai-inferred`, and **none has been accepted by a named human reviewer yet**. Treat it as sample data, not as checked instructions.
- **Next:** a reviewed pilot of ten low-hazard topics (stone, plant fibre, clay, fuel and firing), each checked by a named expert. See the [content pilot](App/docs/CONTENT_PILOT.md).

The project's core rule: **AI may draft; a claim counts only once a named human accepts it.** See [FOUNDATION.md](FOUNDATION.md) §3.3 and §4.

> Do not rely on any bundled procedure for safety-critical work (first aid, water treatment, electricity, pressure, toxic or flammable materials, structural loads). None of it has been expert-reviewed.

## Quick start

You need Node.js 24.

```sh
cd App
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Then open http://127.0.0.1:4173/. A new workspace starts empty; the reference knowledge base can be imported from inside the app. Full setup, backup and test instructions are in [App/README.md](App/README.md).

## Public demo

A read-and-try demo runs at https://kenvesul.github.io/human-vault-project/ once GitHub Pages is switched on for this repository. It is rebuilt from `main` on every push by `.github/workflows/pages.yml`.

The demo shows a banner that every claim is an unreviewed AI draft. It leaves out the safety-critical nodes listed in [App/demo/excluded-nodes.json](App/demo/excluded-nodes.json) (first aid, drinking water, food safety, toxic gases, caustics, molten metal, mains electricity) until qualified people review them. To build it locally: `HV_BASE=/human-vault-project/ VITE_HV_DEMO=1 npm run build:demo` in `App`.

## Documents

- [FOUNDATION.md](FOUNDATION.md): vision, principles, decisions and open questions
- [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md): what the software does today
- [App/docs/ARCHITECTURE.md](App/docs/ARCHITECTURE.md): data model and behaviour
- [App/docs/CONTENT_PILOT.md](App/docs/CONTENT_PILOT.md): the ten-node reviewed pilot
- [COMPLETION_PLAN.md](COMPLETION_PLAN.md): staged plan

## Contributing

Contributions of reviews, replications, sources and code are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: every commit needs a short sign-off confirming you have the right to contribute it under the licences below.

## Licence

- **Content** (knowledge-base data, glossary, node text and project documents): [Creative Commons Attribution 4.0 International](LICENSE-CONTENT) (CC BY 4.0).
- **Code** (the app, scripts, tests and schemas): [MIT](LICENSE).
- **Third-party material** keeps its own licence, recorded with its source. Sources marked "Reference Only" were read for facts and are not reproduced.

Attribution: "Human Vault contributors", with a link to this repository. The provenance records in the data name the sources behind each claim.
