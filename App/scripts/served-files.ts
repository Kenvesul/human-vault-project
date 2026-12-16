import { readFileSync } from 'node:fs';

// The app serves these files at these paths. Each has one committed source, so the
// downloadable copy can never drift from the one the tests and the generator use.
export const servedFiles: Record<string, URL> = {
  'data/knowledge-base.json': new URL('../data/human-vault-knowledge-base.json', import.meta.url),
  'schema/human-vault-v2.schema.json': new URL('../schema/human-vault-v2.schema.json', import.meta.url),
  'schema/human-vault-publication-v2.schema.json': new URL('../schema/human-vault-publication-v2.schema.json', import.meta.url),
};

export const readServedFile = (path: string) => readFileSync(servedFiles[path], 'utf8');
