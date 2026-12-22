# Historical reference packs

Earlier releases of the bundled knowledge base, gzipped, used by the upgrade tests in
`regression-hv.test.mjs` and `provenance.test.mjs`. They are copied from Git once so the tests
do not depend on repository history (shallow clones, release archives and Zenodo deposits have none).

| File | Commit | Date | Contents |
| --- | --- | --- | --- |
| `pack-0b5b0f2-20-nodes.json.gz` | 0b5b0f2 | 2026-11-28 | First 20-node pack |
| `pack-c44c06c-65-nodes.json.gz` | c44c06c | 2026-11-28 | First 65-node pack |
| `pack-4965f3a-65-nodes.json.gz` | 4965f3a | 2026-12-15 | Pack served by the public demo before the December 2026 provenance and source corrections |
| `pack-9b9054b-65-nodes.json.gz` | 9b9054b | 2026-12-19 | Pack before the author label and the sources of seven records and nine terms were corrected |
| `pack-46d097b-65-nodes.json.gz` | 46d097b | 2026-12-19 | Pack before ten more records, fifteen terms and the OpenStax licences were corrected and PE000001 was added |
| `pack-6280722-66-nodes.json.gz` | 6280722 | 2026-12-20 | Pack before steps were split into single actions, outputs got their own terms and source links were repaired |

Do not edit them: they stand for data already in people's browsers and backups.
