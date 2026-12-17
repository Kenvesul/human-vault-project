import { useRef, useState } from 'react';
import { createNode } from '../../domain';
import { EPOCHS, MAJORS, TAGS } from '../../model';
import type { Diagnostic, VaultNode } from '../../model';
import ClaimEditor from '../ClaimEditor';
import { MediaEditor } from '../WorkbenchMedia';
import CriteriaFields from './CriteriaFields';
import DependencyFields from './DependencyFields';
import ProcedureFields from './ProcedureFields';
import ResourceFields from './ResourceFields';
import type { DraftFields, NodeWorkbenchProps } from './types';

interface Props extends Omit<DraftFields, 'update'>, Pick<NodeWorkbenchProps, 'creating' | 'onParkDraft'> {
  diagnostics: Diagnostic[];
  setDraft: (draft: VaultNode) => void;
  setMessage: (message: string) => void;
  save: (node: VaultNode) => Promise<boolean>;
  onCancel: () => void;
}

export default function NodeEditor({
  vault, draft, baselineNode, disabled, creating, onParkDraft, diagnostics, setDraft, setMessage, save, onCancel,
}: Props) {
  const [findingsFilter, setFindingsFilter] = useState<'all' | 'errors' | 'warnings'>('all');
  const [showAllFindings, setShowAllFindings] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const errors = diagnostics.filter(item => item.severity === 'error');
  const warnings = diagnostics.filter(item => item.severity === 'warning');
  const filteredFindings = findingsFilter === 'errors' ? errors : findingsFilter === 'warnings' ? warnings : diagnostics;
  const visibleFindings = showAllFindings ? filteredFindings : filteredFindings.slice(0, 40);
  const update = (patch: Partial<VaultNode>) => setDraft({ ...draft, ...patch });
  const fields = { vault, draft, baselineNode, disabled, update };

  function changePrefix(prefix: string) {
    if (!creating) return;
    try {
      const identity = createNode(vault, prefix);
      setDraft({ ...draft, id: identity.id, revisionId: identity.revisionId, version: identity.version, createdAt: identity.createdAt });
      setMessage('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not allocate an identifier for this branch.');
    }
  }

  function jumpToField(path: string) {
    const root = formRef.current;
    if (!root) return;
    let selector = '';
    if (path === 'title') selector = 'input[name="node-title"]';
    else if (path === 'author') selector = 'input[name="node-author"]';
    else if (path.startsWith('steps')) selector = '[data-section="procedure"]';
    else if (path.startsWith('inputs') || path.startsWith('outputs') || path.startsWith('tools')) selector = '[data-section="resources"]';
    else if (path.startsWith('dependencies')) selector = '[data-section="dependencies"]';
    else if (path.startsWith('safety') || path.startsWith('successCriteria')) selector = '[data-section="criteria"]';
    const target = (selector ? root.querySelector(selector) : null) as HTMLElement | null;
    if (target) {
      const enclosingDetails = target.closest('details');
      if (enclosingDetails) enclosingDetails.open = true;
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const focusable = target.matches('input, select, textarea, button') ? target : target.querySelector('input, select, textarea, button');
      if (focusable instanceof HTMLElement) focusable.focus();
    }
  }

  return (
    <form
      ref={formRef}
      className="stack"
      onSubmit={event => {
        event.preventDefault();
        if (!errors.length) void save(draft);
        else setMessage('Resolve the validation errors before saving this revision.');
      }}
    >
      {onParkDraft && (
        <div className="card row between" style={{ padding: '12px 14px' }}>
          <span className="muted">Need a new citation or material while drafting? Park this draft without losing edits.</span>
          <div className="row">
            <button type="button" className="button secondary compact" disabled={disabled} onClick={() => onParkDraft(draft, 'sources')}>
              Park draft &amp; add source
            </button>
            <button type="button" className="button secondary compact" disabled={disabled} onClick={() => onParkDraft(draft, 'glossary')}>
              Park draft &amp; propose term
            </button>
          </div>
        </div>
      )}

      <fieldset className="stack" disabled={disabled}>
        <legend>Identity and context</legend>
        {creating && (
          <div className="field-grid">
            <label className="field">
              Knowledge branch
              <select value={draft.id[0]} onChange={event => changePrefix(`${event.target.value}${draft.id[1]}`)}>
                {Object.entries(MAJORS).map(([letter, label]) => <option key={letter} value={letter}>{letter} · {label}</option>)}
              </select>
            </label>
            <label className="field">
              Sub-block
              <select value={draft.id[1]} onChange={event => changePrefix(`${draft.id[0]}${event.target.value}`)}>
                {Array.from({ length: 26 }, (_, index) => String.fromCharCode(65 + index)).map(letter => <option key={letter} value={letter}>{letter}</option>)}
              </select>
            </label>
          </div>
        )}
        <label className="field">
          Node identifier
          <input readOnly value={draft.id} aria-describedby="identifier-help" />
        </label>
        <p id="identifier-help" className="muted">{creating ? 'Allocated automatically within this branch and sub-block.' : 'This identifier remains stable across revisions.'}</p>
        <label className="field">
          Title
          <input name="node-title" required value={draft.title} onChange={event => update({ title: event.target.value })} />
        </label>
        <div className="field-grid">
          <label className="field">
            Author
            <input name="node-author" required value={draft.author} onChange={event => update({ author: event.target.value })} placeholder="Named human contributor" />
          </label>
          <label className="field">
            Epoch
            <select value={draft.epoch} onChange={event => update({ epoch: event.target.value as VaultNode['epoch'] })}>
              {EPOCHS.map(epoch => <option key={epoch}>{epoch}</option>)}
            </select>
          </label>
        </div>
        <fieldset>
          <legend>Tags</legend>
          <div className="row">
            {TAGS.map(tag => (
              <label className="chip" key={tag}>
                <input
                  type="checkbox"
                  checked={draft.tags.includes(tag)}
                  onChange={event => update({ tags: event.target.checked ? [...draft.tags, tag] : draft.tags.filter(item => item !== tag) })}
                /> {tag}
              </label>
            ))}
          </div>
        </fieldset>
        <ClaimEditor
          label="Summary"
          claim={draft.summary}
          baselineClaim={baselineNode.summary}
          onChange={summary => update({ summary })}
          sources={vault.sources}
        />
        <label className="field">
          Revision note
          <input value={draft.changeNote} onChange={event => update({ changeNote: event.target.value })} placeholder={creating ? 'Describe the scope of this first draft' : 'Describe what changed and why'} />
        </label>
      </fieldset>
      <ResourceFields {...fields} />
      <ProcedureFields {...fields} />
      <CriteriaFields {...fields} />
      <DependencyFields {...fields} />
      <details>
        <summary>Node media · {draft.media.length}</summary>
        <fieldset disabled={disabled}>
          <legend>Media</legend>
          <MediaEditor media={draft.media} onChange={media => update({ media })} />
        </fieldset>
      </details>
      {!!diagnostics.length && (
        <details className="diagnostics" open={errors.length > 0}>
          <summary>{errors.length} validation error{errors.length === 1 ? '' : 's'} · {warnings.length} warning{warnings.length === 1 ? '' : 's'}</summary>
          <div className="stack">
            <div className="row">
              <button type="button" className="button secondary compact" onClick={() => setFindingsFilter('all')}>All ({diagnostics.length})</button>
              <button type="button" className="button secondary compact" onClick={() => setFindingsFilter('errors')}>Errors ({errors.length})</button>
              <button type="button" className="button secondary compact" onClick={() => setFindingsFilter('warnings')}>Warnings ({warnings.length})</button>
            </div>
            <ul>
              {visibleFindings.map((item, index) => (
                <li key={index} className={item.severity}>
                  <strong>{item.severity}</strong> · {item.path}: {item.message}{' '}
                  <button type="button" className="link-btn" onClick={() => jumpToField(item.path)}>Jump to field</button>
                </li>
              ))}
            </ul>
            {filteredFindings.length > 40 && !showAllFindings && (
              <button type="button" className="button secondary compact" onClick={() => setShowAllFindings(true)}>
                Show all {filteredFindings.length} findings
              </button>
            )}
          </div>
        </details>
      )}
      <p className="muted">Saving creates an immutable local revision. Unknowns and unsupported claims remain visible; saving does not grant expert review.</p>
      <div className="row">
        <button className="button primary" type="submit" disabled={disabled}>{disabled ? 'Saving…' : creating ? 'Save draft' : 'Save new revision'}</button>
        <button type="button" className="button secondary" disabled={disabled} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  );
}
