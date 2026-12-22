# Human Vault

Human Vault maps how people make things, from cordage and ceramics to modern engineering. Each entry links tools, materials and techniques to their prerequisites, sources and review history.

**[Open the public demo](https://kenvesul.github.io/human-vault-project/)** · [Run locally](#quick-start) · [Cite](#citation) · [Contribute](CONTRIBUTING.md)

> The bundled collection consists of unreviewed drafts, all but one written by AI. Explore the data and its sources. Do not follow the procedures.

[![Human Vault demo: a short introduction with three records to start from, above the collection's front page](App/docs/demo.webp)](https://kenvesul.github.io/human-vault-project/)

## Status

Version 0.3.0, a single-user app that keeps its records in your browser.

| Edition | Nodes | Glossary terms | Sources |
| --- | ---: | ---: | ---: |
| [Public demo](https://kenvesul.github.io/human-vault-project/) | 20 | 52 | 78 |
| Local app | 66 | 158 | 135 |

- 65 nodes are AI drafts; one (PE000001, identifying bast fibres) was written by a person. **No claim has been accepted by a named human reviewer yet.** Acceptance is one claim at a time, with a note on what the reviewer checked.
- **One of the 135 sources has been checked by a person.** The 24 DOIs and ISBNs match their registries ([source check report](App/docs/SOURCE_CHECK.md)), but that only shows the reference exists, not that it supports the claim. The other 111 sources have no DOI or ISBN to compare.
- The demo leaves out [46 nodes](App/demo/excluded-nodes.json): 45 higher-risk drafts chosen with a written checklist, and one held back by its author. Its review panel is read-only.

The next step is a reviewed ten-topic pilot. See the [roadmap](ROADMAP.md).

## Quick start

You need Node.js 24.

```sh
cd App
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Open [the local app](http://127.0.0.1:4173/). A new workspace starts empty: write a record with **New node**, or load the reference collection. The [user guide](App/README.md) covers backups, review and tests.

## Documents

- [FOUNDATION.md](FOUNDATION.md): principles, decisions and open questions
- [ROADMAP.md](ROADMAP.md): where the project stands and what comes next
- [CONTRIBUTING.md](CONTRIBUTING.md): how to help, rules for content and code, and how the maintainer accepts changes
- [App/README.md](App/README.md): user guide, setup, backup and tests
- [App/docs/ARCHITECTURE.md](App/docs/ARCHITECTURE.md): data model and behaviour
- [App/docs/CONTENT_PILOT.md](App/docs/CONTENT_PILOT.md): the ten-topic reviewed pilot

## Citation

Maintainer: **Ali Murat Ergan** · [ORCID](https://orcid.org/0009-0004-8619-6020)

To cite the software, use [CITATION.cff](CITATION.cff) or [BibTeX](App/docs/human-vault.bib). When using the sample collection, credit Human Vault contributors and cite the original sources behind the claims you use.

## Licence

- **Content** (knowledge-base data, glossary, node text and project documents): [CC BY 4.0](LICENSE-CONTENT).
- **Code** (the app, scripts, tests and schemas): [MIT](LICENSE).
- **Third-party material** keeps its own licence, recorded with its source. Sources marked "Reference only" were read for facts and are not reproduced.

There is no contributor licence agreement; contributors sign off their commits instead (see [CONTRIBUTING.md](CONTRIBUTING.md)). Attribution: "Human Vault contributors", with a link to this repository.
