import { useEffect, useEffectEvent, useRef } from 'react';
import { REFERENCE_ALIASES, REFERENCE_RECORDS } from './demo';
import { isHomeRoute, nodeRoute, parseNodeRoute, resolveNodeLink } from './routes';
import type { Destination, NodeRoute } from './routes';
import type { Vault } from './model';

function address(hash: string) {
  return hash || window.location.pathname + window.location.search;
}

/** Keep browser navigation and the reader in step, including while a pack is awaiting consent. */
export function useNodeRouting(
  vault: Vault | null,
  visible: NodeRoute | null,
  navigate: (destination: Destination, movedFrom?: string) => boolean,
) {
  const ready = vault !== null;
  const target = visible ? nodeRoute(visible.id, visible.version) : '';
  const handled = useRef<string | null>(null);

  const follow = useEffectEvent(() => {
    const hash = window.location.hash;
    // Back and Forward can fire both popstate and hashchange for a single transition.
    if (!vault || hash === handled.current) return;
    handled.current = hash;
    const link = parseNodeRoute(hash);
    if (!link && !isHomeRoute(hash) && !hash.startsWith('#/node/')) return;
    const next: Destination = link
      ? resolveNodeLink(link, vault, REFERENCE_RECORDS, REFERENCE_ALIASES)
      : isHomeRoute(hash) ? { kind: 'home' } : { kind: 'invalid' };
    const route = 'route' in next ? next.route : null;
    const movedFrom = link && route && link.id !== route.id ? link.id : undefined;
    if (!navigate(next, movedFrom)) {
      // A cancelled Back should leave the previous entry available for a second attempt.
      handled.current = target;
      history.pushState(null, '', address(target));
      return;
    }
    const canonical = route ? nodeRoute(route.id, route.version) : '';
    if (canonical !== hash) {
      handled.current = canonical;
      history.replaceState(null, '', address(canonical));
    }
  });

  // Read the initial URL before writing anything. Internal selections get a history entry,
  // whereas an incoming link already has one. Leave ordinary anchors such as #main-content alone.
  useEffect(() => {
    if (!ready || handled.current === null || target === window.location.hash) return;
    if (!target && !parseNodeRoute(window.location.hash)) return;
    handled.current = target;
    history.pushState(null, '', address(target));
  }, [ready, target]);

  useEffect(() => {
    if (!ready) return;
    follow();
    const handle = () => follow();
    window.addEventListener('hashchange', handle);
    window.addEventListener('popstate', handle);
    return () => {
      window.removeEventListener('hashchange', handle);
      window.removeEventListener('popstate', handle);
    };
  }, [ready]);
}
