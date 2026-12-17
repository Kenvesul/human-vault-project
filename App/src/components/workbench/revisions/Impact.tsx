import { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import type { Dependency, Vault, VaultNode } from '../../../model';
import { indexNodes } from '../../../domain/revisions';
import { dependencyChanges, getRevisionImpact } from '../../../domain/revisionImpact';

interface Props {
  vault: Vault;
  earlier: VaultNode | null;
  later: VaultNode;
  onRead: (node: VaultNode) => void;
}

function Target({ node, caption, onRead }: Pick<Props, 'onRead'> & { node?: VaultNode; caption: string }) {
  if (!node) return <span className="muted">{caption}</span>;
  return (
    <button className="revision-target" type="button" onClick={() => onRead(node)}>
      <span>
        <span className="record-id">{node.id} · v{node.version}</span>
        <strong>{node.title || 'Untitled draft'}</strong>
        <span className="muted">{caption}</span>
      </span>
      <ArrowRight size={15} aria-hidden="true" />
    </button>
  );
}

export default function Impact({ vault, earlier, later, onRead }: Props) {
  const { following, pinned, improvements, latest } = useMemo(() => getRevisionImpact(vault, later.id), [vault, later.id]);
  const links = dependencyChanges(earlier, later);
  const { resolve } = useMemo(() => indexNodes(vault), [vault]);

  function showLink(node: VaultNode, dep?: Dependency) {
    if (!dep) return <span className="muted revision-absent">v{node.version} · No link</span>;
    const target = resolve(dep.nodeId, dep.version);
    const mode = dep.version === null ? 'Follows latest' : 'Pinned to v' + dep.version;
    return <Target node={target} caption={`From v${node.version} · ${mode}${target ? '' : ' · Target missing'}`} onRead={onRead} />;
  }

  return (
    <div className="revision-impact">
      <section>
        <h3>{earlier ? 'Changed links' : `Links from ${later.id}`} <span className="count">{links.length}</span></h3>
        {earlier && !links.length && <p className="muted">The prerequisite and improvement links match.</p>}
        {!earlier && !links.length && <p className="muted">This revision has no outgoing links.</p>}
        {links.map(link => (
          <div key={link.type + link.id} className="revision-link">
            <h4>{link.type === 'prerequisite' ? 'Prerequisite' : 'Improves'} · {link.id}</h4>
            <div className={earlier ? 'revision-values' : ''}>
              {earlier && showLink(earlier, link.before)}
              {showLink(later, link.after)}
            </div>
          </div>
        ))}
      </section>
      <section>
        <h3>Current downstream impact</h3>
        <p className="muted">
          This list uses current links between active records. Unpinned references to {later.id} use v{latest?.version}, including when you view earlier versions.
        </p>
        <div className="revision-totals">
          <div><strong>{following.length}</strong>Follow latest</div>
          <div><strong>{pinned.length}</strong>Direct pins</div>
          <div><strong>{improvements.length}</strong>Improve this</div>
        </div>
        {following.length > 0 && (
          <div className="revision-list">
            <h4>Follow latest through prerequisites</h4>
            {following.map(({ node, depth, via }) => (
              <Target key={node.id} node={node} onRead={onRead}
                caption={via ? `${depth} links away · via ${via.id} v${via.version}` : 'Direct prerequisite'} />
            ))}
          </div>
        )}
        {pinned.length > 0 && (
          <div className="revision-list">
            <h4>Pinned prerequisites</h4>
            <p className="muted">These links stay on their saved version when a new revision appears.</p>
            {pinned.map(({ node, pinnedVersion }) => (
              <Target key={node.id} node={node} onRead={onRead} caption={`Pinned to ${later.id} v${pinnedVersion}`} />
            ))}
          </div>
        )}
        {improvements.length > 0 && (
          <div className="revision-list">
            <h4>Direct improvement links</h4>
            <p className="muted">Improvement links are separate from the prerequisite chain.</p>
            {improvements.map(({ node, pinnedVersion }) => (
              <Target key={node.id} node={node} onRead={onRead}
                caption={pinnedVersion === null ? 'Follows latest' : `Pinned to ${later.id} v${pinnedVersion}`} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
