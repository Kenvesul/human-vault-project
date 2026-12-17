import { useMemo } from 'react';
import type { Vault } from '../../model';
import { ImportConflictError, previewImportSession, type ConflictResolutionMap, type ImportPreview, type ImportSession } from '../../transfer';
import type { PausedImportState } from './types';

function evaluateImportSession(
  session: ImportSession,
  vault: Vault,
  resolutions: ConflictResolutionMap = {},
) {
  try {
    return {
      preview: previewImportSession(session, vault, Object.keys(resolutions).length ? resolutions : undefined),
      conflictError: null as ImportConflictError | null,
      error: '',
    };
  } catch (e) {
    if (e instanceof ImportConflictError) {
      return {
        preview: null as ImportPreview | null,
        conflictError: e,
        error: '',
      };
    }
    return {
      preview: null as ImportPreview | null,
      conflictError: null as ImportConflictError | null,
      error: e instanceof Error ? e.message : 'Cannot preview this archive.',
    };
  }
}

/** Reuse the first analysis until a decision changes. A failed analysis can never submit an earlier preview. */
export function useImportPreview(vault: Vault, pending: PausedImportState | null) {
  const session = pending?.session;
  const resolutions = pending?.resolutions;
  const original = useMemo(() => session ? evaluateImportSession(session, vault) : null, [session, vault]);

  return useMemo(() => {
    const current = session && resolutions && Object.keys(resolutions).length
      ? evaluateImportSession(session, vault, resolutions)
      : original;
    const conflictError = current?.conflictError ?? original?.conflictError ?? null;
    const conflicts = new Map(conflictError?.conflicts.map(conflict => [conflict.key, conflict]));
    // Keep secondary conflicts in the comparison after the last radio button is selected.
    for (const { conflict } of current?.preview?.appliedResolutions ?? []) conflicts.set(conflict.key, conflict);
    return {
      conflicts: [...conflicts.values()], conflictError,
      preview: current?.preview ?? null, analysisError: current?.error ?? '',
    };
  }, [session, vault, resolutions, original]);
}
