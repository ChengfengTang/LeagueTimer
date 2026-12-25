import { useEffect, useRef, useState } from 'react';

export interface Option {
  id: string;
  name: string;
  icon: string;
}

interface Props {
  title: string;
  options: Option[];
  selected: string | null;
  searchable?: boolean;
  onPick: (id: string) => void;
  onClose: () => void;
}

// Lets "kaisa" find "Kai'Sa" and "drmundo" find "Dr. Mundo".
const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, '');

export function filterOptions(options: Option[], query: string): Option[] {
  const q = normalize(query);
  if (!q) return options;
  const matches = options.filter((o) => normalize(o.name).includes(q));
  return matches.sort(
    (a, b) => Number(normalize(b.name).startsWith(q)) - Number(normalize(a.name).startsWith(q)),
  );
}

export function Picker({ title, options, selected, searchable, onPick, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const shown = filterOptions(options, query);

  useEffect(() => {
    const el = dialog.current;
    if (el && !el.open) el.showModal();
    // showModal focuses the first control, which is Close.
    search.current?.focus();
  }, []);

  return (
    <dialog
      ref={dialog}
      className={searchable ? 'picker' : 'picker picker-small'}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && dialog.current.close()}
    >
      <form
        className="picker-body"
        onSubmit={(e) => {
          e.preventDefault();
          if (query && shown[0]) onPick(shown[0].id);
        }}
      >
        <div className="picker-head">
          <h2>{title}</h2>
          <button type="button" className="quiet" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </div>
        {searchable && (
          <input
            ref={search}
            type="search"
            placeholder="Type a name, then Enter"
            aria-label="Search champions"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
        {shown.length === 0 ? (
          <p className="picker-empty">No champion matches “{query}”.</p>
        ) : (
          <ul className="picker-grid">
            {shown.map((o, i) => (
              <li key={o.id}>
                <button
                  type="button"
                  aria-pressed={o.id === selected}
                  data-first={Boolean(query) && i === 0}
                  onClick={() => onPick(o.id)}
                >
                  <img src={o.icon} alt="" width={52} height={52} loading="lazy" />
                  <span>{o.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </form>
    </dialog>
  );
}
