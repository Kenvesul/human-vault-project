import { useLayoutEffect, useRef, useState } from 'react';
import type { Points } from './layout';

function center(frame: HTMLDivElement, x: number, y: number, zoom: number) {
  frame.scrollTo({
    left: Math.max(0, (x + 111) * zoom - frame.clientWidth / 2),
    top: Math.max(0, (y + 50) * zoom - frame.clientHeight / 2),
  });
}

export function useGraphViewport(points: Points, selectedId: string | null, firstId: string) {
  const frame = useRef<HTMLDivElement>(null);
  const cards = useRef(new Map<string, HTMLButtonElement>());
  const requested = useRef<string | null>(null);
  const [scale, setScale] = useState<number | 'fit'>(1);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const width = Math.max(1, ...Object.values(points).map(point => point.x + 250));
  const height = Math.max(1, ...Object.values(points).map(point => point.y + 131));
  const zoom = scale === 'fit' ? Math.min(1, size.width / width, size.height / height) || 1 : scale;
  const anchorId = selectedId && points[selectedId] ? selectedId : firstId;
  const anchor = points[anchorId];

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setSize({ width: element.clientWidth, height: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useLayoutEffect(() => {
    const element = frame.current;
    if (!element) return;
    const jump = requested.current && points[requested.current];
    requested.current = null;
    if (scale === 'fit') element.scrollTo(0, 0);
    else if (jump || anchor) {
      const focused = [...cards.current].find(([, card]) => card === document.activeElement);
      const point = jump || (focused && points[focused[0]]) || anchor;
      center(element, point.x, point.y, zoom);
    }
  }, [anchor, anchorId, points, scale, size, zoom]);

  function jumpTo(id: string) {
    const element = frame.current;
    const point = points[id];
    if (!element || !point) return;
    if (scale !== 1) {
      requested.current = id;
      setScale(1);
    } else center(element, point.x, point.y, 1);
    cards.current.get(id)?.focus({ preventScroll: true });
    element.scrollIntoView({ block: 'nearest' });
  }

  function fitGraph() {
    setScale('fit');
    frame.current?.scrollIntoView({ block: 'nearest' });
  }

  return { frame, cards, zoom, setScale, width, height, fitGraph, jumpTo };
}
