import type { Vault } from '../../model';
import type { ConflictResolutionMap, ImportConflictEntityType, ImportSession } from '../../transfer';

export interface PausedImportState {
  filename: string;
  session: ImportSession;
  baseRevision: number;
  resolutions: ConflictResolutionMap;
  inspectedLabel?: string;
}

export interface ConflictInspectTarget {
  entityType: ImportConflictEntityType;
  entityId: string;
  targetNodeId?: string;
  version?: number;
  displayName: string;
}

export interface BackupDialogProps {
  vault: Vault;
  onImport: (next: Vault) => Promise<void>;
  onClose: () => void;
  busy: boolean;
  initialImport?: PausedImportState | null;
  onInspectTarget?: (target: ConflictInspectTarget, pausedState: PausedImportState) => boolean;
}

export interface Feedback {
  setError: (message: string) => void;
  setSuccess: (message: string) => void;
}

export type ExportProps = Feedback & Pick<BackupDialogProps, 'vault'>;

export function formatMiB(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB (${bytes.toLocaleString()} bytes)`;
}
