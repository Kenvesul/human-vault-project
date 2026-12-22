import type { Connection } from './layout';

interface Props {
  links: Connection[];
  expanded: boolean;
  selectedId: string;
  onSelect: (id: string, version?: number | null) => void;
}

export default function GraphConnections({ links, expanded, selectedId, onSelect }: Props) {
  return (
    <details className="graph-connections" open={expanded}>
      <summary>Direct connections · {links.length}</summary>
      {!links.length && <p className="muted">No direct links match the current filters.</p>}
      {links.map((link, index) => (
        <button key={index} type="button" onClick={() => onSelect(link.id, link.version)}>
          <span className="muted">{link.relation}{link.pin !== null && ` · pinned to ${link.side === 'left' ? link.id : selectedId} v${link.pin}`}</span>
          <span>{link.id} · {link.title}</span>
        </button>
      ))}
    </details>
  );
}
