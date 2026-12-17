import type { ConflictResolutionAction, ImportConflict } from '../../transfer';

export function inspectLabel(conflict: ImportConflict): string | null {
  if (conflict.entityType === 'review') {
    return `Open ${conflict.entityId} in Evidence`;
  }
  if (conflict.entityType === 'node') {
    return `Open ${conflict.targetNodeId ?? conflict.entityId} in workspace`;
  }
  if (conflict.entityType === 'glossary' || conflict.entityType === 'taxonomy-proposal') {
    return `Open ${conflict.entityId} in Glossary`;
  }
  if (conflict.entityType === 'source') {
    return `Open ${conflict.entityId} in Sources`;
  }
  return null;
}

export function conflictKindLabel(kind: ImportConflict['kind']): string {
  if (kind.endsWith('-branch')) return 'Version branch conflict';
  if (kind.endsWith('-revision')) return 'Same revision ID, different content';
  if (kind === 'source') return 'Source ID conflict';
  if (kind === 'review') return 'Review ID conflict';
  if (kind === 'dependent-reference') return 'Pinned dependent ambiguity';
  if (kind === 'citation-context') return 'Citation context shift';
  if (kind === 'legacy-alias') return 'Legacy alias conflict';
  return 'Record conflict';
}

export function resolutionCopy(action: ConflictResolutionAction, conflict: ImportConflict): { label: string; hint: string } {
  if (action === 'keep-existing') {
    return {
      label: 'Keep existing',
      hint: 'Preserve your workspace record and skip this incoming revision.',
    };
  }
  if (action === 'accept-as-new-version') {
    const nextVer = conflict.proposedNextVersion ?? (conflict.version ?? 1) + 1;
    return {
      label: `Accept proposed as v${nextVer}`,
      hint: `Keep v${conflict.version ?? 1} in immutable history and append the proposed content as v${nextVer}.`,
    };
  }
  if (action === 'rebind-to-existing') {
    return {
      label: 'Bind to existing local record',
      hint: 'Adopt this incoming record while binding the affected pin or citation to the existing local workspace record.',
    };
  }
  if (action === 'skip-record') {
    return {
      label: 'Skip incoming record',
      hint: 'Omit this dependent/affected incoming revision so no reference silently changes meaning.',
    };
  }
  if (action === 'accept-incoming') {
    return {
      label: 'Accept incoming mapping',
      hint: 'Record this incoming legacy identifier mapping in the workspace ledger.',
    };
  }
  return {
    label: 'Import as separate copy',
    hint: 'Keep your existing record unchanged and import the proposed record under a new ID.',
  };
}
