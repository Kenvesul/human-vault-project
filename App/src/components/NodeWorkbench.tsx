import { useState } from 'react';
import { acceptAiClaimsInNode, createNode, emptyClaim, formatCitation, getChainBillOfMaterials, getDependents, getPrerequisiteChain, getRevisionDiff, getTier, latestGlossary, latestNodes, nextNodeId, reviseNode, validateNode } from '../domain';
import { EPOCHS, MAJORS, SENSES, TAGS } from '../model';
import type { Claim, Dependency, EvidenceTier, ProcedureStep, ResourceAmount, Vault, VaultNode } from '../model';
import ClaimEditor, { ClaimView } from './ClaimEditor';
import { safeHttpUrl } from './workbenchUrls';
import { MediaEditor, MediaView } from './WorkbenchMedia';
import { useUnsavedChanges } from './useUnsavedChanges';

interface NodeWorkbenchProps {
  vault: Vault;
  node: VaultNode | null;
  creating: boolean;
  initialVersion?: number | null;
  onSave: (node: VaultNode) => Promise<void>;
  onSelect: (id: string, version?: number | null) => void;
  onClose: () => void;
  busy: boolean;
  onDirtyChange?: (dirty: boolean) => void;
}

function tierBadgeClass(tier: EvidenceTier): string {
  if (tier === 'Physically replicated') return 'replicated';
  if (tier === 'Expert reviewed') return 'reviewed';
  if (tier === 'Internally consistent') return 'consistent';
  return 'draft';
}

export default function NodeWorkbench({ vault, node, creating, initialVersion, onSave, onSelect, onClose, busy, onDirtyChange }: NodeWorkbenchProps) {
  const [editing, setEditing] = useState(creating);
  const [draft, setDraft] = useState(node);
  const [baseline, setBaseline] = useState(() => JSON.stringify(node));
  const [viewRevision, setViewRevision] = useState(() => {
    if (!node) return '';
    if (initialVersion != null) {
      const pinned = vault.nodes.find(item => item.id === node.id && item.version === initialVersion);
      if (pinned) return pinned.revisionId;
    }
    return node.revisionId;
  });
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [reviewerName, setReviewerName] = useState('');
  const [copiedCitation, setCopiedCitation] = useState(false);
  const dirty = !!draft && editing && (creating || JSON.stringify(draft) !== baseline);
  useUnsavedChanges(dirty, onDirtyChange);
  if (!node || !draft) return <section className="panel empty-state"><h2>Read or contribute knowledge</h2><p>Select a node to inspect its procedure, evidence, and revision history, or create a human-authored draft.</p></section>;
  const history = vault.nodes.filter(item => item.id === node.id).sort((a, b) => b.version - a.version);
  const shown = history.find(item => item.revisionId === viewRevision) ?? node;
  const previous = history.find(item => item.version === shown.version - 1);
  const diffs = previous ? getRevisionDiff(previous, shown) : [];
  const proposedVault = { ...vault, nodes: [...vault.nodes.filter(item => item.revisionId !== draft.revisionId), draft] };
  const diagnostics = editing ? validateNode(draft, proposedVault) : validateNode(shown, vault);
  const errors = diagnostics.filter(item => item.severity === 'error');
  const glossary = latestGlossary(vault);
  const otherNodes = latestNodes(vault).filter(item => item.id !== node.id);
  const update = (patch: Partial<VaultNode>) => setDraft({ ...draft, ...patch });
  const updateStep = (index: number, patch: Partial<ProcedureStep>) => update({ steps: draft.steps.map((step, position) => position === index ? { ...step, ...patch } : step) });
  const disabled = busy || saving;

  async function save(next: VaultNode) {
    setSaving(true); setMessage('');
    onDirtyChange?.(false);
    try { await onSave(next); setEditing(false); setViewRevision(next.revisionId); }
    catch (error) { onDirtyChange?.(dirty); setMessage(error instanceof Error ? error.message : 'The revision could not be saved.'); }
    finally { setSaving(false); }
  }

  function startEditing() {
    const next = reviseNode(node!, '');
    setDraft(next); setBaseline(JSON.stringify(next)); setEditing(true); setMessage('');
  }

  function changePrefix(prefix: string) {
    if (!creating || !draft) return;
    try {
      const identity = createNode(vault, prefix);
      setDraft({ ...draft, id: nextNodeId(vault.nodes, prefix), revisionId: identity.revisionId, version: identity.version, createdAt: identity.createdAt });
      setMessage('');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Could not allocate an identifier for this branch.'); }
  }

  function resourcesEditor(kind: 'inputs' | 'outputs') {
    const resources = draft![kind];
    const patchResource = (index: number, patch: Partial<ResourceAmount>) => update({ [kind]: resources.map((resource, position) => position === index ? { ...resource, ...patch } : resource) });
    return <div className="stack">{resources.map((resource, index) => <fieldset className="card stack" key={index}>
      <legend>{kind === 'inputs' ? 'Input' : 'Output'} {index + 1}</legend>
      <label className="field">Glossary item<select value={resource.glossaryId} onChange={event => patchResource(index, { glossaryId: event.target.value })}>
        <option value="">Choose a glossary item</option>{glossary.map(entry => <option key={entry.id} value={entry.id}>{entry.name} · {entry.category}{entry.state === 'proposed' ? ' (proposed)' : ''}</option>)}
      </select></label>
      <div className="field-grid"><label className="field">Quantity<input value={resource.quantity} onChange={event => patchResource(index, { quantity: event.target.value })} placeholder="Amount, range, or unknown" /></label><label className="field">Unit<input value={resource.unit} onChange={event => patchResource(index, { unit: event.target.value })} placeholder="Unit or unknown" /></label></div>
      <ClaimEditor label="Resource specification" claim={resource.specification} onChange={claim => patchResource(index, { specification: claim })} sources={vault.sources} />
      <button className="button secondary" type="button" onClick={() => update({ [kind]: resources.filter((_, position) => position !== index) })}>Remove {kind === 'inputs' ? 'input' : 'output'} {index + 1}</button>
    </fieldset>)}<button className="button secondary" type="button" disabled={!glossary.length} onClick={() => update({ [kind]: [...resources, { glossaryId: '', quantity: 'unknown', unit: 'unknown', specification: emptyClaim() }] })}>Add {kind === 'inputs' ? 'input' : 'output'}</button>{!glossary.length && <p className="muted">Create glossary entries before adding resources.</p>}</div>;
  }

  function claimListEditor(kind: 'safety' | 'successCriteria', label: string) {
    const claims = draft![kind];
    return <div className="stack">{claims.map((claim, index) => <div className="card stack" key={index}>
      <ClaimEditor label={`${label} ${index + 1}`} claim={claim} onChange={value => update({ [kind]: claims.map((item, position) => position === index ? value : item) })} sources={vault.sources} />
      <button type="button" className="button secondary" onClick={() => update({ [kind]: claims.filter((_, position) => position !== index) })}>Remove {label.toLowerCase()} {index + 1}</button>
    </div>)}<button type="button" className="button secondary" onClick={() => update({ [kind]: [...claims, emptyClaim()] })}>Add {label.toLowerCase()}</button></div>;
  }

  function resourceView(resources: ResourceAmount[], label: string) {
    return <section className="stack"><h3>{label}</h3>{!resources.length && <p className="muted">No {label.toLowerCase()} recorded.</p>}{resources.map((resource, index) => <div className="card" key={index}>
      <h4>{glossary.find(entry => entry.id === resource.glossaryId)?.name ?? resource.glossaryId}</h4><p>{resource.quantity} {resource.unit}</p><ClaimView label="Specification" claim={resource.specification} sources={vault.sources} />
    </div>)}</section>;
  }

  const claimsForSources: Claim[] = [shown.summary, shown.outputSpecification, ...shown.safety, ...shown.successCriteria, ...shown.inputs.map(item => item.specification), ...shown.outputs.map(item => item.specification), ...shown.steps.flatMap(step => [step.instructions, ...Object.values(step.cues), ...step.failures.flatMap(failure => [failure.description, failure.cause, failure.resolution])])];
  const citedSources = vault.sources.filter(source => claimsForSources.some(claim => claim.sourceIds.includes(source.id)));
  const reviews = vault.reviews.filter(review => review.revisionId === shown.revisionId);
  const pendingAiCount = shown.revisionId === node.revisionId ? claimsForSources.filter(c => c.origin === 'ai-inferred' && c.text?.trim() && !c.acceptedBy.trim()).length : 0;
  const prerequisiteChain = getPrerequisiteChain(shown, vault);
  const dependents = getDependents(shown.id, vault);
  const bom = getChainBillOfMaterials(shown, vault);
  const shownTier = getTier(shown, vault);

  async function acceptAllAi() {
    try {
      const next = acceptAiClaimsInNode(node!, reviewerName);
      await save(next);
      setReviewerName('');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not record human acceptance.');
    }
  }

  function copyCitation() {
    const text = formatCitation(shown);
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedCitation(true);
      setTimeout(() => setCopiedCitation(false), 2000);
    }, () => {
      setMessage(`Citation: ${text}`);
    });
  }

  return <section className="panel workbench" aria-label={editing ? 'Node editor' : 'Node reader'}>
    <header className="panel-header"><div><p className="eyebrow">{creating ? 'NEW HUMAN-AUTHORED DRAFT' : editing ? 'NEW REVISION' : 'KNOWLEDGE RECORD'}</p><h2>{editing ? draft.title || 'Untitled draft' : shown.title}</h2><p className="muted">{editing ? draft.id : node.id} · v{editing ? draft.version : shown.version}{shown.archived && !editing ? ' · Archived' : ''}</p></div><div className="row">{!editing && <button className="button secondary compact" type="button" onClick={copyCitation}>{copiedCitation ? 'Citation copied' : 'Copy citation'}</button>}<button className="button secondary" type="button" onClick={onClose} disabled={disabled} aria-label="Close node workbench">Close</button></div></header>
    {message && <p className="notice" role="alert">{message}</p>}
    {editing ? <form className="stack" onSubmit={event => { event.preventDefault(); if (!errors.length) void save(draft); else setMessage('Resolve the validation errors before saving this revision.'); }}>
      <fieldset className="stack" disabled={disabled}>
        <legend>Identity and context</legend>
        {creating && <div className="field-grid"><label className="field">Knowledge branch<select value={draft.id[0]} onChange={event => changePrefix(`${event.target.value}${draft.id[1]}`)}>{Object.entries(MAJORS).map(([letter, label]) => <option key={letter} value={letter}>{letter} · {label}</option>)}</select></label><label className="field">Sub-block<select value={draft.id[1]} onChange={event => changePrefix(`${draft.id[0]}${event.target.value}`)}>{Array.from({ length: 26 }, (_, index) => String.fromCharCode(65 + index)).map(letter => <option key={letter} value={letter}>{letter}</option>)}</select></label></div>}
        <label className="field">Node identifier<input readOnly value={draft.id} aria-describedby="identifier-help" /></label><p id="identifier-help" className="muted">{creating ? 'Allocated automatically within this branch and sub-block.' : 'This identifier remains stable across revisions.'}</p>
        <label className="field">Title<input required value={draft.title} onChange={event => update({ title: event.target.value })} /></label>
        <div className="field-grid"><label className="field">Author<input required value={draft.author} onChange={event => update({ author: event.target.value })} placeholder="Named human contributor" /></label><label className="field">Epoch<select value={draft.epoch} onChange={event => update({ epoch: event.target.value as VaultNode['epoch'] })}>{EPOCHS.map(epoch => <option key={epoch}>{epoch}</option>)}</select></label></div>
        <fieldset><legend>Tags</legend><div className="row">{TAGS.map(tag => <label className="chip" key={tag}><input type="checkbox" checked={draft.tags.includes(tag)} onChange={event => update({ tags: event.target.checked ? [...draft.tags, tag] : draft.tags.filter(item => item !== tag) })} /> {tag}</label>)}</div></fieldset>
        <ClaimEditor label="Summary" claim={draft.summary} onChange={summary => update({ summary })} sources={vault.sources} />
        <label className="field">Revision note<input value={draft.changeNote} onChange={event => update({ changeNote: event.target.value })} placeholder={creating ? 'Describe the scope of this first draft' : 'Describe what changed and why'} /></label>
      </fieldset>
      <details><summary>Inputs, outputs, and tools</summary><fieldset className="stack" disabled={disabled}><legend>Resources</legend><h3>Inputs</h3>{resourcesEditor('inputs')}<h3>Outputs</h3>{resourcesEditor('outputs')}<label className="field">Tools (Ctrl or Command selects multiple)<select multiple size={4} value={draft.tools} onChange={event => update({ tools: Array.from(event.target.selectedOptions, option => option.value) })}>{glossary.filter(entry => entry.category === 'Tool').map(entry => <option key={entry.id} value={entry.id}>{entry.name}{entry.state === 'proposed' ? ' (proposed)' : ''}</option>)}</select></label><ClaimEditor label="Output specification" claim={draft.outputSpecification} onChange={outputSpecification => update({ outputSpecification })} sources={vault.sources} /></fieldset></details>
      <details open><summary>Procedure · {draft.steps.length} step{draft.steps.length === 1 ? '' : 's'}</summary><fieldset className="stack" disabled={disabled}><legend>Procedure</legend>
        {draft.steps.map((step, index) => <details className="card" key={step.id} open><summary>{index + 1}. {step.title || 'Untitled step'}</summary><div className="stack">
          <label className="field">Step {index + 1} title<input value={step.title} onChange={event => updateStep(index, { title: event.target.value })} /></label>
          <ClaimEditor label="Instructions" claim={step.instructions} onChange={instructions => updateStep(index, { instructions })} sources={vault.sources} />
          <details><summary>Sensory cues</summary><div className="stack">{SENSES.map(sense => <div className="stack" key={sense}><label className="row"><input type="checkbox" checked={!!step.cues[sense]} onChange={event => { const cues = { ...step.cues }; if (event.target.checked) cues[sense] = emptyClaim(); else delete cues[sense]; updateStep(index, { cues }); }} /> Record {sense} cue</label>{step.cues[sense] && <ClaimEditor label={`${sense[0].toUpperCase()}${sense.slice(1)} cue`} claim={step.cues[sense]} onChange={claim => updateStep(index, { cues: { ...step.cues, [sense]: claim } })} sources={vault.sources} />}</div>)}</div></details>
          <details><summary>Failure modes · {step.failures.length}</summary><div className="stack">{step.failures.map((failure, failureIndex) => {
            const patchFailure = (patch: Partial<typeof failure>) => updateStep(index, { failures: step.failures.map((item, position) => position === failureIndex ? { ...item, ...patch } : item) });
            return <fieldset className="card stack" key={failure.id}><legend>Failure {failureIndex + 1}</legend><label className="field">Severity<select value={failure.severity} onChange={event => patchFailure({ severity: event.target.value as typeof failure.severity })}><option>Low</option><option>Medium</option><option>High</option></select></label><ClaimEditor label="Failure description" claim={failure.description} onChange={description => patchFailure({ description })} sources={vault.sources} /><ClaimEditor label="Cause" claim={failure.cause} onChange={cause => patchFailure({ cause })} sources={vault.sources} /><ClaimEditor label="Resolution" claim={failure.resolution} onChange={resolution => patchFailure({ resolution })} sources={vault.sources} /><button className="button secondary" type="button" onClick={() => updateStep(index, { failures: step.failures.filter((_, position) => position !== failureIndex) })}>Remove failure {failureIndex + 1}</button></fieldset>;
          })}<button type="button" className="button secondary" onClick={() => updateStep(index, { failures: [...step.failures, { id: `failure-${crypto.randomUUID()}`, severity: 'Medium', description: emptyClaim(), cause: emptyClaim(), resolution: emptyClaim() }] })}>Add failure mode</button></div></details>
          <details><summary>Step media · {step.media.length}</summary><MediaEditor media={step.media} onChange={media => updateStep(index, { media })} /></details>
          <div className="row"><button type="button" className="button secondary" disabled={index === 0} onClick={() => { const steps = [...draft.steps]; [steps[index - 1], steps[index]] = [steps[index], steps[index - 1]]; update({ steps }); }}>Move step {index + 1} up</button><button type="button" className="button secondary" disabled={index === draft.steps.length - 1} onClick={() => { const steps = [...draft.steps]; [steps[index + 1], steps[index]] = [steps[index], steps[index + 1]]; update({ steps }); }}>Move step {index + 1} down</button><button type="button" className="button secondary" onClick={() => update({ steps: draft.steps.filter((_, position) => position !== index) })}>Remove step {index + 1}</button></div>
        </div></details>)}
        <button className="button secondary" type="button" onClick={() => update({ steps: [...draft.steps, { id: `step-${crypto.randomUUID()}`, title: '', instructions: emptyClaim(), cues: {}, failures: [], media: [] }] })}>Add procedure step</button>
      </fieldset></details>
      <details><summary>Safety and success criteria</summary><fieldset className="stack" disabled={disabled}><legend>Criteria</legend><h3>Safety</h3>{claimListEditor('safety', 'Safety statement')}<h3>Success criteria</h3>{claimListEditor('successCriteria', 'Success criterion')}</fieldset></details>
      <details><summary>Dependencies · {draft.dependencies.length}</summary><fieldset className="stack" disabled={disabled}><legend>Dependencies</legend><p className="muted">Prerequisites must form an acyclic chain. “Improves” links may form feedback loops. Pin a revision when the procedure depends on that exact version.</p>{draft.dependencies.map((dependency, index) => {
        const patchDependency = (patch: Partial<Dependency>) => update({ dependencies: draft.dependencies.map((item, position) => position === index ? { ...item, ...patch } : item) });
        const versions = vault.nodes.filter(item => item.id === dependency.nodeId).sort((a, b) => b.version - a.version);
        return <fieldset className="card stack" key={index}><legend>Dependency {index + 1}</legend><label className="field">Target node<select value={dependency.nodeId} onChange={event => patchDependency({ nodeId: event.target.value, version: null })}><option value="">Choose a node</option>{otherNodes.map(item => <option key={item.id} value={item.id}>{item.title} · {item.id}</option>)}</select></label><div className="field-grid"><label className="field">Relationship<select value={dependency.type} onChange={event => patchDependency({ type: event.target.value as Dependency['type'] })}><option value="prerequisite">Prerequisite</option><option value="improves">Improves</option></select></label><label className="field">Revision<select value={dependency.version ?? ''} onChange={event => patchDependency({ version: event.target.value ? Number(event.target.value) : null })}><option value="">Follow latest revision</option>{versions.map(item => <option key={item.revisionId} value={item.version}>Version {item.version}{item.archived ? ' (archived)' : ''}</option>)}</select></label></div><button className="button secondary" type="button" onClick={() => update({ dependencies: draft.dependencies.filter((_, position) => position !== index) })}>Remove dependency {index + 1}</button></fieldset>;
      })}<button className="button secondary" type="button" disabled={!otherNodes.length} onClick={() => update({ dependencies: [...draft.dependencies, { nodeId: '', type: 'prerequisite', version: null }] })}>Add dependency</button></fieldset></details>
      <details><summary>Node media · {draft.media.length}</summary><fieldset disabled={disabled}><legend>Media</legend><MediaEditor media={draft.media} onChange={media => update({ media })} /></fieldset></details>
      {!!diagnostics.length && <details className="diagnostics" open={errors.length > 0}><summary>{errors.length} validation error{errors.length === 1 ? '' : 's'} · {diagnostics.length - errors.length} warning{diagnostics.length - errors.length === 1 ? '' : 's'}</summary><ul>{diagnostics.map((item, index) => <li key={index}><strong>{item.severity}</strong> · {item.path}: {item.message}</li>)}</ul></details>}
      <p className="muted">Saving creates an immutable local revision. Unknowns and unsupported claims remain visible; saving does not grant expert review.</p>
      <div className="row"><button className="button primary" type="submit" disabled={disabled}>{disabled ? 'Saving…' : creating ? 'Save draft' : 'Save new revision'}</button><button type="button" className="button secondary" disabled={disabled} onClick={() => { onDirtyChange?.(false); if (creating) onClose(); else { setEditing(false); setDraft(node); setMessage(''); } }}>Cancel</button></div>
    </form> : <div className="stack">
      <div className="row"><span className={`badge ${tierBadgeClass(shownTier)}`}>{shownTier}</span><span className="badge">LOCAL</span><span className="muted">{shown.epoch} · By {shown.author || 'Unknown author'}</span></div>
      <p className="notice">Review and replication records are local, unauthenticated attestations. They do not certify safety or universal validity.</p>
      {pendingAiCount > 0 && <div className="card stack">
        <div className="row"><span className="badge ai-pending">{pendingAiCount} AI-inferred claim{pendingAiCount === 1 ? '' : 's'} awaiting human review</span></div>
        <p className="muted">Inspect the cited sources below before recording human acceptance. Acceptance creates a new immutable revision while retaining AI origin and model provenance.</p>
        <div className="row"><input aria-label="Human reviewer name for AI acceptance" value={reviewerName} onChange={e => setReviewerName(e.target.value)} placeholder="Your name as human reviewer" className="inline-input" /><button type="button" className="button primary compact" disabled={disabled || !reviewerName.trim()} onClick={() => void acceptAllAi()}>Accept AI claims as reviewed</button></div>
      </div>}
      <div className="row">{shown.tags.map(tag => <span className="chip" key={tag}>{tag}</span>)}</div>
      <ClaimView label="Summary" claim={shown.summary} sources={vault.sources} />
      <div className="row"><button className="button primary" type="button" disabled={disabled} onClick={startEditing}>Edit latest revision</button><button className="button secondary" type="button" disabled={disabled} onClick={() => { const next = reviseNode(node, node.archived ? 'Restored archived node' : 'Archived node'); void save({ ...next, archived: !node.archived }); }}>{node.archived ? 'Restore node' : 'Archive node'}</button></div>
      <details open><summary>Revision history · {history.length}</summary><div className="stack"><label className="field">Read revision<select value={shown.revisionId} onChange={event => setViewRevision(event.target.value)}>{history.map(item => <option key={item.revisionId} value={item.revisionId}>Version {item.version} · {item.createdAt.slice(0, 10)}{item.archived ? ' · Archived' : ''}</option>)}</select></label><p className="muted">{shown.createdAt} · {shown.changeNote || 'No revision note recorded.'}</p><p className="muted">Revision identifier: {shown.revisionId}</p>{previous && <div className="card stack"><h4>Changes since version {previous.version}</h4>{diffs.length ? <ul className="source-links">{diffs.map((diff, i) => <li key={i}><strong>{diff.section}:</strong> {diff.summary}</li>)}</ul> : <p className="muted">Content is unchanged.</p>}{previous.title !== shown.title && <p>Title: <del>{previous.title}</del> → {shown.title}</p>}{previous.summary.text !== shown.summary.text && <><p><strong>Previous summary:</strong> {previous.summary.text ?? `Unknown — ${previous.summary.unknownReason}`}</p><p><strong>This summary:</strong> {shown.summary.text ?? `Unknown — ${shown.summary.unknownReason}`}</p></>}<button className="button secondary" type="button" onClick={() => setViewRevision(previous.revisionId)}>Read version {previous.version}</button></div>}{shown.revisionId !== node.revisionId && <p className="notice">You are reading an earlier immutable revision. Editing starts from the latest version.</p>}</div></details>
      <details><summary>Resources and output specification</summary><div className="stack">{resourceView(shown.inputs, 'Inputs')}{resourceView(shown.outputs, 'Outputs')}<section><h3>Tools</h3>{shown.tools.length ? <ul>{shown.tools.map(id => <li key={id}>{glossary.find(entry => entry.id === id)?.name ?? id}</li>)}</ul> : <p className="muted">No tools recorded.</p>}</section><ClaimView label="Output specification" claim={shown.outputSpecification} sources={vault.sources} /></div></details>
      {(prerequisiteChain.length > 0 || bom.length > 0 || dependents.length > 0) && <details><summary>Build sequence, dependents & full bill of materials ({prerequisiteChain.length} prereqs · {bom.length} items)</summary><div className="stack">
        {prerequisiteChain.length > 0 && <section className="stack"><h4>Ordered prerequisite build chain</h4><ol className="chain-list">{prerequisiteChain.map((item, idx) => <li key={item.node.revisionId} className="row"><span className="record-id">{idx + 1}. {item.node.id}</span><button type="button" className="button secondary compact" onClick={() => onSelect(item.node.id, item.pinnedVersion)}>{item.node.title}</button><span className="muted">v{item.node.version} · depth {item.depth}</span></li>)}</ol></section>}
        {dependents.length > 0 && <section className="stack"><h4>Unlocks / referenced by ({dependents.length})</h4><div className="stack">{dependents.map((rel, idx) => <div key={idx} className="row"><span className="badge">{rel.type}</span><button type="button" className="button secondary compact" onClick={() => onSelect(rel.node.id)}>{rel.node.title} ({rel.node.id})</button></div>)}</div></section>}
        {bom.length > 0 && <section className="stack"><h4>Full-chain bill of materials & tools</h4><table className="bom-table"><thead><tr><th>Item</th><th>Role</th><th>Used in</th></tr></thead><tbody>{bom.map(item => <tr key={`${item.role}:${item.glossaryId}`}><td><strong>{item.name}</strong> <span className="record-id">{item.glossaryId}</span></td><td><span className="badge">{item.role}</span></td><td>{item.usages.map(u => `${u.nodeId}: ${u.quantity} ${u.unit}`).join('; ')}</td></tr>)}</tbody></table></section>}
      </div></details>}
      <section className="stack"><h3>Procedure</h3>{!shown.steps.length && <p className="muted">No procedure steps recorded.</p>}{shown.steps.map((step, index) => <details className="card" key={step.id} open><summary>{index + 1}. {step.title}</summary><div className="stack"><ClaimView label="Instructions" claim={step.instructions} sources={vault.sources} />{SENSES.map(sense => step.cues[sense] && <ClaimView key={sense} label={`${sense[0].toUpperCase()}${sense.slice(1)} cue`} claim={step.cues[sense]} sources={vault.sources} />)}{step.failures.map((failure, failureIndex) => <details key={failure.id}><summary>Failure {failureIndex + 1} · {failure.severity} severity</summary><ClaimView label="Description" claim={failure.description} sources={vault.sources} /><ClaimView label="Cause" claim={failure.cause} sources={vault.sources} /><ClaimView label="Resolution" claim={failure.resolution} sources={vault.sources} /></details>)}<MediaView media={step.media} label={`Step ${index + 1} media`} /></div></details>)}</section>
      <details open><summary>Safety and success criteria</summary><div className="stack">{!shown.safety.length && <p className="notice">Safety has not been documented.</p>}{shown.safety.map((claim, index) => <ClaimView key={index} label={`Safety ${index + 1}`} claim={claim} sources={vault.sources} />)}{!shown.successCriteria.length && <p className="muted">Success criteria have not been documented.</p>}{shown.successCriteria.map((claim, index) => <ClaimView key={index} label={`Success criterion ${index + 1}`} claim={claim} sources={vault.sources} />)}</div></details>
      <section className="stack"><h3>Dependencies</h3>{!shown.dependencies.length && <p className="muted">No dependencies recorded.</p>}{shown.dependencies.map((dependency, index) => { const target = latestNodes(vault, true).find(item => item.id === dependency.nodeId); return <div className="row" key={index}><span className="badge">{dependency.type}</span><button className="button secondary" type="button" onClick={() => onSelect(dependency.nodeId, dependency.version)}>{target?.title ?? dependency.nodeId}</button><span className="muted">{dependency.version === null ? 'Latest revision' : `Pinned to version ${dependency.version}`}{target?.archived ? ' · Archived target' : ''}</span></div>; })}</section>
      <MediaView media={shown.media} label="Node media" />
      <details><summary>Cited sources · {citedSources.length}</summary><div className="stack">{citedSources.map(source => { const href = safeHttpUrl(source.url); return <article className="card" key={source.id}><h4>{href ? <a href={href} target="_blank" rel="noopener noreferrer">{source.title}</a> : source.title}</h4><p>{source.authors} · {source.kind}</p><p className="muted">{source.locator} · Accessed {source.accessedAt.slice(0, 10)}</p><p className="muted">Rights: {source.rights} · {source.license || 'License not recorded'}</p><p className="preserve-lines">{source.notes}</p></article>; })}{!citedSources.length && <p className="muted">No claim-level sources attached.</p>}</div></details>
      <details><summary>Local evidence · {reviews.length} attestation{reviews.length === 1 ? '' : 's'}</summary><div className="stack">{reviews.map(review => { const href = safeHttpUrl(review.evidenceUrl); return <article className="card stack" key={review.id}><h4>{review.kind === 'expert' ? 'Expert review' : 'Replication'} · {review.outcome}</h4><p>{review.reviewer} · Recorded {review.createdAt.slice(0, 10)}{review.observedAt ? ` · Observed ${review.observedAt.slice(0, 10)}` : ''}</p><p className="muted">Qualifications: {review.qualification}{review.orcid ? ` · ORCID (unverified link): ${review.orcid}` : ''}</p><p className="preserve-lines">{review.notes}</p><p>Independent: {review.independent ? 'Declared yes' : 'No'}</p>{review.kind === 'replication' && <><p><strong>Conditions:</strong> {review.conditions}</p><p><strong>Measurements:</strong> {review.measurements}</p>{review.uncertainty && <p><strong>Uncertainty:</strong> {review.uncertainty}</p>}<p><strong>Deviations:</strong> {review.deviations}</p></>}{href && <a href={href} target="_blank" rel="noopener noreferrer">Open evidence</a>}</article>; })}{!reviews.length && <p className="muted">No review or replication evidence recorded for this exact revision. Add an attestation from the Evidence tab.</p>}</div></details>
      {!!diagnostics.length && <details className="diagnostics"><summary>Validation findings · {diagnostics.length}</summary><ul>{diagnostics.map((item, index) => <li key={index}>{item.severity} · {item.path}: {item.message}</li>)}</ul></details>}
    </div>}
  </section>;
}
