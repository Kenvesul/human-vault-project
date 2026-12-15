import { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';

interface Props {
  value: string;
  onChange: (query: string) => void;
  placeholder: string;
}

export default function NodeSearch({ value, onChange, placeholder }: Props) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== '/' || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.matches('input, textarea, select') || target?.isContentEditable || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      input.current?.focus();
    }
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);

  return (
    <div className="search-field node-search">
      <Search size={17} aria-hidden="true" />
      <input ref={input} aria-label="Search nodes" value={value} placeholder={placeholder}
        onChange={event => onChange(event.target.value)}
        onKeyDown={event => { if (event.key === 'Escape') onChange(''); }} />
      {value ? (
        <button type="button" aria-label="Clear search" onClick={() => { onChange(''); input.current?.focus(); }}>
          <X size={16} />
        </button>
      ) : <kbd aria-hidden="true">/</kbd>}
    </div>
  );
}
