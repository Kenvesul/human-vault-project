import type { Vault, VaultNode } from '../../model';

export interface NodeWorkbenchProps {
  vault: Vault;
  node: VaultNode | null;
  creating: boolean;
  version: number | null;
  onVersionChange: (version: number | null) => void;
  initialDraft?: VaultNode | null;
  onDraftChange?: (draft: VaultNode | null) => void;
  onParkDraft?: (draft: VaultNode, destination: 'sources' | 'glossary') => void;
  onOpenSource: (sourceId: string) => void;
  onRecordEvidence?: () => void;
  onSave: (node: VaultNode) => Promise<void>;
  onSelect: (id: string, version?: number | null) => void;
  onClose: () => void;
  busy: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}

export interface DraftFields {
  vault: Vault;
  draft: VaultNode;
  baselineNode: VaultNode;
  disabled: boolean;
  update: (patch: Partial<VaultNode>) => void;
}

export interface RecordProps {
  vault: Vault;
  shown: VaultNode;
}
