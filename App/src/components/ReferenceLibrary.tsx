import { useRef, useState } from 'react';
import {
  ArrowLeft, ArrowRight, BookOpen, CircuitBoard, Cog, Cpu, Flame, FlaskConical,
  LibraryBig, LoaderCircle, Mountain, Wheat,
} from 'lucide-react';
import { IS_DEMO, PACK_NAME, REFERENCE_INDEX } from '../demo';
import { MAJORS } from '../model';
import { indexNodes, searchNodes } from '../nodeSearch';
import NodeSearch from './NodeSearch';
import watermill from '../assets/watermill.webp';

const icons = { P: Mountain, A: Wheat, F: Flame, M: Cog, C: FlaskConical, E: CircuitBoard, S: Cpu };
const index = indexNodes(REFERENCE_INDEX);
const branches = (Object.keys(MAJORS) as (keyof typeof MAJORS)[]).map(key => ({
  key, label: MAJORS[key], Icon: icons[key],
  count: REFERENCE_INDEX.filter(node => node.id.startsWith(key)).length,
})).filter(branch => branch.count > 0);

interface Props {
  busy: boolean;
  loading: boolean;
  onLoad: (nodeId?: string) => void;
  onGuide: () => void;
}

export default function ReferenceLibrary({ busy, loading, onLoad, onGuide }: Props) {
  const [query, setQuery] = useState('');
  const [branch, setBranch] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const browsing = branch !== null || Boolean(query.trim());
  const matches = searchNodes(index, query).filter(node => !branch || node.id.startsWith(branch));
  const title = branches.find(item => item.key === branch)?.label ?? (query.trim() ? 'Search results' : 'All nodes');

  function browse(key: string | null) {
    setBranch(key);
    setQuery('');
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'nearest' });
  }

  return (
    <div className="library">
      <header className="library-cover">
        <img src={watermill} alt="" width={1000} height={500} fetchPriority="high" decoding="async" />
        <div className="cover-copy">
          <span className="eyebrow">{PACK_NAME}</span>
          <h1>Build on what we know.</h1>
          <p>Trace the connections between tools, materials and techniques across {index.length} draft nodes and {branches.length} branches.</p>
          <div className="cover-actions">
            <button type="button" className="button" disabled={busy || loading} onClick={() => onLoad()}>
              {loading ? <><LoaderCircle size={17} className="spin" /> Loading collection…</> : <>
                {IS_DEMO ? 'Load the demo knowledge base' : 'Load reference knowledge database'} <ArrowRight size={17} />
              </>}
            </button>
            <button type="button" onClick={onGuide}><BookOpen size={17} /> Read field guide</button>
          </div>
        </div>
      </header>
      <section className="branch-browser" aria-labelledby="branch-heading">
        <div className="branch-heading">
          <h2 id="branch-heading" ref={heading} tabIndex={-1}>{browsing ? title : 'Browse by branch'}</h2>
          <NodeSearch value={query} onChange={setQuery} placeholder="Search titles, IDs or tags…" />
        </div>
        {!browsing ? (
          <div className="branch-grid">
            {[...branches, { key: '', label: 'All nodes', Icon: LibraryBig, count: index.length }].map(({ key, label, Icon, count }) => (
              <button type="button" key={key} data-branch={key} onClick={() => browse(key)}>
                <span className="branch-icon"><Icon size={23} strokeWidth={1.7} aria-hidden="true" /></span>
                <span><strong>{label}</strong><small>{count} {count === 1 ? 'node' : 'nodes'}</small></span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            ))}
          </div>
        ) : (
          <div className="branch-results">
            <div className="row between">
              <button type="button" className="back-link" onClick={() => browse(null)}><ArrowLeft size={15} /> All branches</button>
              <span role="status">{matches.length} {matches.length === 1 ? 'result' : 'results'}</span>
            </div>
            <p className="muted">Preview only. “Load &amp; open” adds all {index.length} drafts to this browser and opens your selection.</p>
            {matches.length === 0 && <p>No matching nodes. Try another title or branch.</p>}
            {matches.map(node => (
              <button key={node.id} className="preview-row" type="button" disabled={busy || loading} onClick={() => onLoad(node.id)}>
                <span className="record-id">{node.id}</span>
                <span><strong>{node.title}</strong><small>{[node.epoch, ...node.tags].join(' · ')}</small></span>
                <span>Load &amp; open <ArrowRight size={15} /></span>
              </button>
            ))}
          </div>
        )}
        {!IS_DEMO && <p className="reference-warning">These AI drafts await expert review. Use them to explore the archive. Do not follow them as instructions.</p>}
      </section>
    </div>
  );
}
