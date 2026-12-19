# Human Vault

Human Vault maps how people make things, from cordage and ceramics to modern engineering. Each entry links tools, materials and techniques to their prerequisites, sources and review history.

**[Open the public demo](https://kenvesul.github.io/human-vault-project/)** · [Run locally](#quick-start) · [Cite Human Vault](#citation) · [Contribute](CONTRIBUTING.md)

> The bundled collection consists of unreviewed drafts, all but one written by AI. Explore the data and its sources. Do not follow the procedures.

[![Human Vault demo: a short introduction with three records to start from, above the collection's front page](App/docs/demo.webp)](https://kenvesul.github.io/human-vault-project/)

## Public demo

Browse a branch or press `/` to search titles, tags and identifiers before importing anything. **Load & open** adds the full demo collection to your browser and opens the selected node. Each record has its own link, such as [`#/node/PB000002`](https://kenvesul.github.io/human-vault-project/#/node/PB000002), and **Copy link** in the reader copies it. For a citation, **Revision history → Copy version link** pins the displayed version, even when it is the latest. The **Workspace** menu holds **Back up / import** and **New node**.

To trace a dependency, open a record and choose **Graph → Focus connections**. **Direct connections** opens the exact revision when a link is pinned. **Evidence** groups pending claims by record and lets you search by source ID. The public demo keeps claim acceptance and citation checks read-only.

Choose **Revision details** in the reader to see which records depend on this one and inspect its review history. After you save a second version, **Compare revisions** lets you choose any two versions, search their differences and follow changed links. While editing an existing node, **Preview changes** shows how the draft affects claim reviews and dependent records before you save. Both comparisons work offline.

| Edition | Bundled nodes | Glossary terms | Cited sources | Related standards | Total sources |
| --- | ---: | ---: | ---: | ---: | ---: |
| [GitHub Pages demo](https://kenvesul.github.io/human-vault-project/) | 26 | 51 | 65 | 17 | 82 |
| Local app | 66 | 136 | 106 | 23 | 129 |

The demo omits [40 nodes](App/demo/excluded-nodes.json): 39 safety-critical ones, chosen with the written checklist in that file, and one held back at its author's choice. It includes the terms and sources used by the remaining nodes, plus their related international standards. The [Pages workflow](.github/workflows/pages.yml) runs [CI](.github/workflows/ci.yml) and verifies the filtered data before deploying each push to `main`. CI checks both editions in Chromium.

Both editions are single-user apps. Records stay in IndexedDB in the current browser profile. The demo and the PC app have separate workspaces. Use a JSON backup to transfer records between them.

Choose **Back up / import → Test a restore** to [check a saved backup](App/README.md#test-a-restore) offline. The simulator restores the file into an empty workspace in memory and checks the records it reads back. Keep the SHA-256 checksum from the download separately to detect later changes to the file.

## Status

Version 0.2.0 uses workspace schema 2. The full collection holds 1,425 AI-drafted claims marked `ai-inferred`: 1,372 at `low` confidence and 53 explicit unknowns. Their records name the author as "AI draft, sources not checked". One record, PE000001 on identifying bast fibres, was written by a person and is marked `human`; it is still a draft. **No claim has been accepted by a named human reviewer yet.** Acceptance is one claim at a time, with a note on what the reviewer checked.

All 18 DOIs and five ISBNs lead to the cited work in Crossref and Open Library. Two records still differ in a detail: one ISBN's year, and one journal name missing from its citation. On 19 December, 53 better-matched sources replaced citations that did not fit their topic in 17 records; an AI assistant read them, so they still need a person. **Only one of the 129 sources, the paper behind PE000001, has been checked by a person.** International standards (ISO, IEC, EN) are listed first, beside the US sources they parallel; no claim cites them until a reviewer has read them. The app marks each one "Citation not yet checked by a person" until someone records that check. See the [source check report](App/docs/SOURCE_CHECK.md), the [review policy](FOUNDATION.md) and the [ten-topic pilot](App/docs/CONTENT_PILOT.md).

From **Cited sources**, choose **View in Sources** to inspect a citation and the records that use it. The local app lets you [record a source check](App/README.md#check-an-existing-citation) or flag a discrepancy without changing the original citation. Local check histories stay in the workspace and its backups. Accepting a claim requires a separate review.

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

- [Maintainer quickstart](MAINTAINER.md): what to do next and how to accept a change.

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
