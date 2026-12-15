import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import type { MediaRef } from '../model';
import { safeHttpUrl } from './workbenchUrls';

function youtubeId(ref: string): string | null {
  if (/^[A-Za-z0-9_-]{11}$/.test(ref)) return ref;
  const href = safeHttpUrl(ref);
  if (!href) return null;
  const url = new URL(href);
  let id = '';
  if (url.hostname === 'youtu.be' || url.hostname === 'www.youtu.be') id = url.pathname.split('/')[1] ?? '';
  else if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'].includes(url.hostname)) {
    id = url.pathname === '/watch' ? url.searchParams.get('v') ?? '' : /^\/(embed|shorts)\//.test(url.pathname) ? url.pathname.split('/')[2] ?? '' : '';
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

export function MediaEditor({ media, onChange }: { media: MediaRef[]; onChange: (items: MediaRef[]) => void }) {
  const update = (index: number, patch: Partial<MediaRef>) => onChange(media.map((item, position) => position === index ? { ...item, ...patch } : item));
  return (
    <div className="stack">
      {media.map((item, index) => (
        <fieldset className="card stack" key={index}>
          <legend>Media {index + 1}</legend>
          <div className="field-grid">
            <label className="field">
              Media type
              <select value={item.type} onChange={event => update(index, { type: event.target.value as MediaRef['type'] })}>
                <option value="youtube">YouTube</option>
                <option value="self-hosted">Video URL</option>
                <option value="archive-org">Internet Archive</option>
                <option value="partner">Partner page</option>
                <option value="search-query">Search query</option>
              </select>
            </label>
            <label className="field">
              Start time (seconds)
              <input
                type="number"
                min="0"
                step="1"
                value={item.timestampSeconds}
                onChange={event => update(index, { timestampSeconds: Number(event.target.value) })}
              />
            </label>
          </div>
          <label className="field">
            {item.type === 'search-query' ? 'Search terms' : item.type === 'youtube' ? 'YouTube URL or video ID' : 'Source URL'}
            <input value={item.ref} onChange={event => update(index, { ref: event.target.value })} />
          </label>
          <button className="button secondary" type="button" onClick={() => onChange(media.filter((_, position) => position !== index))}>
            Remove media {index + 1}
          </button>
        </fieldset>
      ))}
      <button className="button secondary" type="button" onClick={() => onChange([...media, { type: 'youtube', ref: '', timestampSeconds: 0 }])}>
        Add media reference
      </button>
    </div>
  );
}

export function MediaView({ media, label }: { media: MediaRef[]; label: string }) {
  const [loaded, setLoaded] = useState<string | null>(null);
  const [offline, setOffline] = useState(() => !navigator.onLine);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  if (!media.length) return null;
  return (
    <section className="stack">
      <h4>{label}</h4>
      <p className="muted">External media needs an internet connection. Players load only when you choose to open one.</p>
      {media.map((item, index) => {
        const id = item.type === 'youtube' ? youtubeId(item.ref) : null;
        const start = Number.isFinite(item.timestampSeconds) && item.timestampSeconds >= 0 ? Math.floor(item.timestampSeconds) : 0;
        const href = item.type === 'search-query'
          ? `https://www.google.com/search?q=${encodeURIComponent(item.ref)}`
          : id
            ? `https://www.youtube.com/watch?v=${id}&t=${start}s`
            : safeHttpUrl(item.ref);
        const mediaKey = `${index}:${item.type}:${item.ref}:${start}`;
        const isOpen = loaded === mediaKey;

        return (
          <div className="card stack" key={mediaKey}>
            <div className="row">
              <span className="badge">{item.type}</span>
              <span>Start: {start}s</span>
              {href ? (
                <a href={href} target="_blank" rel="noopener noreferrer">
                  {item.type === 'search-query' ? `Search: ${item.ref}` : 'Open source'}
                </a>
              ) : (
                <span className="notice">Invalid or unsupported source URL</span>
              )}
            </div>
            {(id || (item.type === 'self-hosted' && href)) && (
              <button
                type="button"
                className="button secondary"
                onClick={() => setLoaded(isOpen ? null : mediaKey)}
              >
                {isOpen ? 'Close player' : `Load media ${index + 1} at ${start}s`}
              </button>
            )}
            {isOpen && offline && (
              <div className="notice warning" role="status">
                <WifiOff size={16} />
                <span>
                  External media cannot stream while offline. Reconnect to load the player, or keep reference{' '}
                  <code>{item.ref}</code> at {start}s.
                </span>
              </div>
            )}
            {isOpen && !offline && id && (
              <iframe
                key={mediaKey}
                className="media-player"
                title={`${label}, source ${index + 1}`}
                src={`https://www.youtube-nocookie.com/embed/${id}?start=${start}`}
                allow="encrypted-media; picture-in-picture"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            )}
            {isOpen && !offline && item.type === 'self-hosted' && href && (
              <video
                className="media-player"
                key={mediaKey}
                controls
                preload="metadata"
                src={href}
                onLoadedMetadata={event => { event.currentTarget.currentTime = start; }}
              >
                <track kind="captions" />
                <a href={href}>Open video source</a>
              </video>
            )}
          </div>
        );
      })}
    </section>
  );
}
