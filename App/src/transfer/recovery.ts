import type { Diagnostic, Vault } from '../model.ts';
import { latestGlossary, latestNodes, validateVault } from '../domain.ts';
import { MemoryRepository, sameRecord, VaultValidationError } from '../repository.ts';
import { makeInitialVault } from '../seed.ts';
import { createImportSession } from './backup.ts';
import { createLargeArchiveSession, previewImportSession } from './imports/preview.ts';
import type { AdditionCounts } from './imports/types.ts';
import { assembleMultipartBackup, type MultipartBackupBundle } from './multipart.ts';

export interface RecoveryReport {
  sha256: string;
  byteLength: number;
  parts: number;
  migrated: boolean;
  revision: number;
  counts: AdditionCounts;
  nodes: { id: string; title: string; version: number; archived: boolean }[];
  terms: number;
  diagnostics: Diagnostic[];
}

// Import groups histories by ID. Compare each immutable revision independently of
// that grouping, keeping the order of fields such as procedure steps significant.
function sameHistory<T extends { revisionId: string }>(before: T[], after: T[]) {
  if (before.length !== after.length) return false;
  const byRevision = new Map(after.map(record => [record.revisionId, record]));
  return before.every(record => sameRecord(record, byRevision.get(record.revisionId)));
}

function assertContents(before: Vault, after: Vault) {
  const changed = [
    !sameHistory(before.nodes, after.nodes) && 'node revisions',
    !sameHistory(before.glossary, after.glossary) && 'glossary revisions',
    !sameHistory(before.taxonomyProposals ?? [], after.taxonomyProposals ?? []) && 'taxonomy proposals',
    !sameRecord(before.sources, after.sources) && 'sources',
    !sameRecord(before.sourceChecks ?? [], after.sourceChecks ?? []) && 'source checks',
    !sameRecord(before.reviews, after.reviews) && 'reviews',
    !sameRecord(before.legacyAliases ?? [], after.legacyAliases ?? []) && 'legacy aliases',
    !sameRecord(before.positions, after.positions) && 'graph positions',
  ].filter(Boolean);
  if (changed.length) throw new Error(`The following records did not survive unchanged: ${changed.join(', ')}.`);
}

/** Read back the exact output before offering it for download. Large workspaces
 * can still be exported even if they exceed this browser's recovery ceiling. */
export function verifyBackupExport(vault: Vault, output: string | MultipartBackupBundle) {
  const json = typeof output === 'string' ? output : assembleMultipartBackup(
    [output.manifestJson, ...output.parts.map(part => part.json)],
    { maxArchiveBytes: output.manifest.totalPayloadBytes },
  );
  const { incoming, sha256, byteLength, migrated } = createImportSession(json, { maxBytes: Number.MAX_SAFE_INTEGER });
  if (migrated || vault.workspaceId !== incoming.workspaceId || vault.revision !== incoming.revision ||
      vault.updatedAt !== incoming.updatedAt) throw new Error('The exported workspace identity or revision changed.');
  assertContents(vault, incoming);
  return { sha256, byteLength };
}

/** Exercise the real merge and save path without accepting any live repository or workspace. */
export async function simulateRecovery(input: string | string[]): Promise<RecoveryReport> {
  const session = createLargeArchiveSession(input);
  const scratch = new MemoryRepository();
  try {
    const empty = await scratch.save(makeInitialVault(), null);
    const preview = previewImportSession(session, empty);
    if (!preview.noChanges) await scratch.save(preview.vault, empty.revision);
    const restored = await scratch.load();
    if (!restored) throw new Error('The temporary workspace could not be read back.');
    const diagnostics = validateVault(restored);
    if (diagnostics.some(item => item.severity === 'error')) {
      throw new VaultValidationError(diagnostics, 'read back the test restore');
    }
    assertContents(session.incoming, restored);
    return {
      sha256: session.sha256,
      byteLength: session.byteLength,
      parts: Array.isArray(input) ? input.length - 1 : 0,
      migrated: session.migrated,
      revision: session.incoming.revision,
      counts: {
        nodes: restored.nodes.length,
        glossary: restored.glossary.length,
        sources: restored.sources.length,
        sourceChecks: restored.sourceChecks?.length ?? 0,
        reviews: restored.reviews.length,
        taxonomyProposals: restored.taxonomyProposals?.length ?? 0,
        legacyAliases: restored.legacyAliases?.length ?? 0,
        positions: Object.keys(restored.positions).length,
      },
      nodes: latestNodes(restored, true).map(({ id, title, version, archived }) => ({ id, title, version, archived })),
      terms: latestGlossary(restored, true).length,
      diagnostics,
    };
  } finally {
    scratch.close();
  }
}
