import { PACK_NAME } from '../demo';
import type { NodeRoute, PendingNodeLink } from '../routes';

interface Props {
  link: PendingNodeLink;
  busy: boolean;
  onLoad: (route: NodeRoute) => void;
  onLatest: (id: string) => void;
  onDismiss: () => void;
}

export default function NodeLinkBanner({ link, busy, onLoad, onLatest, onDismiss }: Props) {
  const route = link.kind === 'invalid' ? null : link.route;
  const label = route && (route.version ? `${route.id} · v${route.version}` : route.id);
  if (link.kind === 'offer') {
    return (
      <div role="status" className="banner warning">
        <div>
          This link opens <strong>{link.title}</strong> ({label}). Load the {PACK_NAME.toLowerCase()} into this browser to read it.
        </div>
        <div className="row">
          <button type="button" className="button secondary compact" disabled={busy} onClick={() => onLoad(link.route)}>Load &amp; open</button>
          <button type="button" className="button secondary compact" onClick={onDismiss}>Not now</button>
        </div>
      </div>
    );
  }
  return (
    <div role="alert" className="banner error">
      <div>
        {link.kind === 'invalid'
          ? 'Invalid record link. Check the record ID and version number.'
          : link.latest
            ? `${label} is missing from this workspace. The latest saved version is v${link.latest}.`
            : `No record ${label} in this workspace or in the ${PACK_NAME.toLowerCase()}.`}
      </div>
      <div className="row">
        {link.kind === 'missing' && link.latest && (
          <button type="button" className="button secondary compact" onClick={() => onLatest(link.route.id)}>Open latest v{link.latest}</button>
        )}
        <button type="button" className="button secondary compact" onClick={onDismiss}>Dismiss link</button>
      </div>
    </div>
  );
}
