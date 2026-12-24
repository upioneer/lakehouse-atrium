import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent
} from 'react';

export interface GeocodeResult {
  id: string;
  name: string;
  admin1: string;
  country: string;
  countryCode: string;
  displayLabel: string;
  lat: number;
  lon: number;
  timezone: string;
}

interface CitySearchComboboxProps {
  label: string;
  ariaLabel: string;
  placeholder?: string;
  onSelect: (result: GeocodeResult) => void;
}

/**
 * Accessible debounced city-name geocoding combobox backed by /api/geocode.
 * Allows searching by city, "City, State", or postal code with zero API keys.
 */
export function CitySearchCombobox({
  label,
  ariaLabel,
  placeholder = 'Type city name (e.g. Austin, TX or Duluth, MN)...',
  onSelect
}: CitySearchComboboxProps) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/geocode?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal }
        );
        if (!res.ok) {
          setResults([]);
          return;
        }
        const data = (await res.json()) as { results?: GeocodeResult[] };
        setResults(Array.isArray(data.results) ? data.results : []);
        setHighlightIdx(0);
        setOpen(true);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setResults([]);
        }
      } finally {
        setLoading(false);
      }
    }, 260);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const commit = (result: GeocodeResult) => {
    onSelect(result);
    setQuery('');
    setResults([]);
    setOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (results.length > 0) {
        setOpen(true);
        setHighlightIdx((prev) => (prev + 1) % results.length);
      }
      return;
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (results.length > 0) {
        setOpen(true);
        setHighlightIdx((prev) => (prev - 1 + results.length) % results.length);
      }
      return;
    }
    if (e.key === 'Enter' && open && results[highlightIdx]) {
      e.preventDefault();
      commit(results[highlightIdx]!);
    }
  };

  const activeDescendantId =
    open && results[highlightIdx]
      ? `${listboxId}-opt-${results[highlightIdx]!.id}`
      : undefined;

  return (
    <div ref={rootRef} className="relative flex flex-col gap-1.5">
      <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
        {label}
      </span>

      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeDescendantId}
          value={query}
          placeholder={placeholder}
          onFocus={() => {
            if (results.length > 0) setOpen(true);
          }}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          className="min-h-[48px] w-full border border-white/20 bg-[#141a22] py-2 pl-4 pr-20 text-sm text-white outline-none transition focus:border-[#d4af37]"
        />
        <span className="atrium-mono pointer-events-none absolute right-3 text-[10px] tracking-[0.16em] text-white/45">
          {loading ? 'SEARCH...' : 'RESOLVE'}
        </span>
      </div>

      {open && query.trim().length >= 2 && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={`${ariaLabel} results`}
          className="absolute left-0 right-0 top-full z-[115] mt-1 max-h-64 overflow-y-auto border border-white/20 bg-[#121820] shadow-2xl"
        >
          {results.length === 0 ? (
            <div className="atrium-mono px-3.5 py-3 text-xs text-white/50">
              {loading ? 'Searching locations...' : 'No matching cities found'}
            </div>
          ) : (
            results.map((item, idx) => {
              const highlighted = idx === highlightIdx;
              return (
                <div
                  key={item.id}
                  id={`${listboxId}-opt-${item.id}`}
                  role="option"
                  aria-selected={highlighted}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commit(item);
                  }}
                  className="flex cursor-pointer flex-col gap-0.5 border-b border-white/[0.06] px-3.5 py-2.5 transition"
                  style={{
                    backgroundColor: highlighted
                      ? 'rgba(212,175,55,0.14)'
                      : 'transparent'
                  }}
                >
                  <span className="text-sm text-white/95">{item.displayLabel}</span>
                  <span className="atrium-mono text-[10px] tracking-[0.12em] text-white/50">
                    {item.lat.toFixed(4)}, {item.lon.toFixed(4)} {' // '} {item.timezone}
                  </span>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
