import { useMemo, type ReactNode } from 'react';
import { AlertTriangle } from 'lucide-react';
import type { ConflictResolutionMap, ImportConflict, ImportConflictError } from '../../transfer';
import ConflictCard from './ConflictCard';
import type { BackupDialogProps, PausedImportState } from './types';

interface Props extends Pick<BackupDialogProps, 'onInspectTarget'> {
  pending: PausedImportState;
  activeConflicts: ImportConflict[];
  activeConflictError: ImportConflictError;
  setResolutions: (choices: ConflictResolutionMap) => void;
  children: ReactNode;
}

export default function ConflictResolver({
  pending, activeConflicts, activeConflictError, onInspectTarget, setResolutions, children,
}: Props) {
  const { resolutions } = pending;
  function applyBulkAction(mode: 'keep' | 'accept') {
    const next: ConflictResolutionMap = { ...resolutions };
    for (const conflict of activeConflicts) {
      if (mode === 'keep') {
        if (conflict.allowedResolutions.includes('keep-existing')) next[conflict.key] = 'keep-existing';
        else if (conflict.allowedResolutions.includes('skip-record')) next[conflict.key] = 'skip-record';
      } else if (conflict.recommendedResolution && conflict.allowedResolutions.includes(conflict.recommendedResolution)) {
        next[conflict.key] = conflict.recommendedResolution;
      } else if (conflict.allowedResolutions.includes('accept-as-new-version')) {
        next[conflict.key] = 'accept-as-new-version';
      } else if (conflict.allowedResolutions.includes('import-as-copy')) {
        next[conflict.key] = 'import-as-copy';
      } else if (conflict.allowedResolutions.includes('rebind-to-existing')) {
        next[conflict.key] = 'rebind-to-existing';
      } else if (conflict.allowedResolutions.includes('accept-incoming')) {
        next[conflict.key] = 'accept-incoming';
      } else {
        next[conflict.key] = conflict.allowedResolutions[0];
      }
    }
    setResolutions(next);
  }

  const bulkSummaryNote = useMemo(() => {
    const recommendedKeep = activeConflicts.filter(c => c.recommendedResolution === 'keep-existing').length;
    const generic = activeConflicts.filter(c => !c.recommendedResolution);
    const adoptCount = generic.filter(c => c.allowedResolutions.includes('accept-as-new-version')).length;
    const copyCount = generic.filter(c => !c.allowedResolutions.includes('accept-as-new-version') && c.allowedResolutions.includes('import-as-copy')).length;
    const keepOnlyCount = generic.filter(c => c.allowedResolutions.length === 1 && c.allowedResolutions[0] === 'keep-existing').length;
    const parts: string[] = [];
    if (adoptCount) parts.push(`${adoptCount} new version`);
    if (copyCount) parts.push(`${copyCount} copy`);
    if (recommendedKeep) parts.push(`${recommendedKeep} unchanged source${recommendedKeep === 1 ? '' : 's'} kept`);
    if (keepOnlyCount) parts.push(`${keepOnlyCount} kept existing only`);
    return parts.length ? parts.join(' · ') : '';
  }, [activeConflicts]);

  return (
    <section className="card stack" aria-label="Import conflict resolver">
      <div className="row between">
        <div className="row">
          <AlertTriangle size={20} />
          <strong>{activeConflicts.length} import conflict{activeConflicts.length === 1 ? '' : 's'} detected — no records changed yet</strong>
        </div>
        <span className="badge draft">{Object.keys(resolutions).filter(k => activeConflicts.some(c => c.key === k)).length} / {activeConflicts.length} chosen</span>
      </div>
      {activeConflictError.knownPackDivergence && (
        <div className="notice">
          <span><strong>{activeConflictError.knownPackDivergence.title}:</strong> {activeConflictError.knownPackDivergence.description}</span>
        </div>
      )}
      <p className="muted">Compare the current and incoming records. Open a record to inspect it, then return here to resolve the conflict.</p>

      {activeConflicts.length > 1 && (
        <div className="row between">
          <div className="row">
            <button type="button" className="button secondary compact" onClick={() => applyBulkAction('keep')}>Keep all existing</button>
            <button type="button" className="button secondary compact" onClick={() => applyBulkAction('accept')}>Accept all proposed as new versions</button>
          </div>
          {bulkSummaryNote && <small className="muted">Bulk accept: {bulkSummaryNote}</small>}
        </div>
      )}

      <div className="stack">
        {activeConflicts.map(conflict => (
          <ConflictCard
            key={conflict.key}
            conflict={conflict}
            expanded={activeConflicts.length <= 3}
            chosen={resolutions[conflict.key]}
            onChoose={action => setResolutions({ ...resolutions, [conflict.key]: action })}
            onInspect={onInspectTarget ? () => onInspectTarget(conflict, pending) : undefined}
          />
        ))}
      </div>
      {children}
    </section>
  );
}
