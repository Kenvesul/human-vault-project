# Human Vault

Human Vault maps how people make things, from cordage and ceramics to modern engineering. Each entry links tools, materials and techniques to their prerequisites, sources and review history.

**[Open the public demo](https://kenvesul.github.io/human-vault-project/)** · [Run locally](#quick-start) · [Cite Human Vault](#citation) · [Contribute](CONTRIBUTING.md)

> The bundled collection consists of unreviewed AI drafts. Explore the data and its sources. Do not follow the procedures.

[![Human Vault demo showing the searchable collection and its seven branches](App/docs/demo.webp)](https://kenvesul.github.io/human-vault-project/)

## Public demo

Browse a branch or press `/` to search titles, tags and identifiers before importing anything. **Load & open** adds the full demo collection to your browser and opens the selected node. Use **Graph** to follow dependencies. **Back up / import** lets you save a copy of your work.

| Edition | Bundled nodes | Glossary terms | Sources |
| --- | ---: | ---: | ---: |
| [GitHub Pages demo](https://kenvesul.github.io/human-vault-project/) | 36 | 70 | 37 |
| Local app | 65 | 136 | 55 |

The demo omits [29 safety-critical nodes](App/demo/excluded-nodes.json) and includes only the terms and sources used by the remaining nodes. The [Pages workflow](.github/workflows/pages.yml) verifies the filtered data before deploying each push to `main`. [CI](.github/workflows/ci.yml) checks both editions in Chromium.

Both editions are single-user apps. Records stay in IndexedDB in the current browser profile. The demo and the PC app have separate workspaces. Use a JSON backup to transfer records between them.

## Status

Version 0.2.0 uses workspace schema 2. Of the 1,422 claims in the full collection, 1,385 are marked `ai-inferred`. **No claim has been accepted by a named human reviewer yet.** See the [review policy](FOUNDATION.md) and the [ten-topic pilot](App/docs/CONTENT_PILOT.md).

## Quick start

You need Node.js 24.

```sh
cd App
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

Open [the local app](http://127.0.0.1:4173/). A new workspace starts empty. Use **New node** to write your own record or choose the reference collection. See [setup, backup and testing](App/README.md) for details.

## Documents

- [FOUNDATION.md](FOUNDATION.md): vision, principles, decisions and open questions
- [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md): what the software does today
- [App/docs/ARCHITECTURE.md](App/docs/ARCHITECTURE.md): data model and behaviour
- [App/docs/CONTENT_PILOT.md](App/docs/CONTENT_PILOT.md): the ten-node reviewed pilot
- [COMPLETION_PLAN.md](COMPLETION_PLAN.md): staged plan

## Citation

Project maintainer · **Ali Murat Ergan** · [ORCID profile](https://orcid.org/0009-0004-8619-6020)

To cite the software, use [CITATION.cff](CITATION.cff) or [BibTeX](App/docs/human-vault.bib). When using the sample collection, credit Human Vault contributors and cite the original sources behind the claims you use.

## Contributing

Contributions of reviews, replications, sources and code are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first: every commit needs a short sign-off confirming you have the right to contribute it under the licences below.

## Licence

- **Content** (knowledge-base data, glossary, node text and project documents): [Creative Commons Attribution 4.0 International](LICENSE-CONTENT) (CC BY 4.0).
- **Code** (the app, scripts, tests and schemas): [MIT](LICENSE).
- **Third-party material** keeps its own licence, recorded with its source. Sources marked "Reference Only" were read for facts and are not reproduced.

Attribution: "Human Vault contributors", with a link to this repository. The provenance records in the data name the sources behind each claim.
