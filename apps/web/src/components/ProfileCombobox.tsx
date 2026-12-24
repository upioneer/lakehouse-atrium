import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent
} from 'react';
import type { DisplayProfile } from '@lakehouse/core';

interface ProfileComboboxProps {
  profiles: DisplayProfile[];
  selectedId: string;
  deviceActiveId: string;
  onSelect: (id: string) => void;
  allowCreate?: boolean;
  onCreate?: (name: string) => void | Promise<void>;
  compact?: boolean;
  placeholder?: string;
  ariaLabel?: string;
}

function slugifyProfileId(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
}

function countEnabledFeatures(profile: DisplayProfile): { on: number; total: number } {
  const vals = Object.values(profile.features);
  return {
    on: vals.filter(Boolean).length,
    total: vals.length
  };
}

/**
 * Scalable WAI-ARIA searchable Combobox for switching, filtering, and
 * optionally creating (cloning) display profiles across 10 to 50+ displays.
 */
export function ProfileCombobox({
  profiles,
  selectedId,
  deviceActiveId,
  onSelect,
  allowCreate = false,
  onCreate,
  compact = false,
  placeholder = 'Search or create profile...',
  ariaLabel = 'Display profile'
}: ProfileComboboxProps) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === selectedId) ?? profiles[0] ?? null,
    [profiles, selectedId]
  );

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);

  const displayLabel = selectedProfile
    ? `${selectedProfile.name} (${selectedProfile.id})`
    : selectedId;

  const trimmedQuery = query.trim();
  const lowerQuery = trimmedQuery.toLowerCase();

  const filtered = useMemo(() => {
    if (!lowerQuery) return profiles;
    return profiles.filter(
      (p) =>
        p.name.toLowerCase().includes(lowerQuery) ||
        p.id.toLowerCase().includes(lowerQuery) ||
        p.description.toLowerCase().includes(lowerQuery)
    );
  }, [profiles, lowerQuery]);

  const candidateSlug = slugifyProfileId(trimmedQuery);
  const hasExactMatch = useMemo(() => {
    if (!trimmedQuery) return true;
    return profiles.some(
      (p) =>
        p.id === candidateSlug ||
        p.name.toLowerCase() === lowerQuery
    );
  }, [profiles, trimmedQuery, candidateSlug, lowerQuery]);

  const showCreateOption = Boolean(
    allowCreate && onCreate && trimmedQuery.length > 0 && candidateSlug.length > 0 && !hasExactMatch
  );

  const totalOptions = filtered.length + (showCreateOption ? 1 : 0);

  useEffect(() => {
    setHighlightIdx(0);
  }, [query, open]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, []);

  const commitSelect = (id: string) => {
    onSelect(id);
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
  };

  const commitCreate = async () => {
    if (!onCreate || !trimmedQuery) return;
    setOpen(false);
    setQuery('');
    inputRef.current?.blur();
    await onCreate(trimmedQuery);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setQuery('');
      inputRef.current?.blur();
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (totalOptions > 0) {
        setHighlightIdx((prev) => (prev + 1) % totalOptions);
      }
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (totalOptions > 0) {
        setHighlightIdx((prev) => (prev - 1 + totalOptions) % totalOptions);
      }
      return;
    }

    if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (highlightIdx < filtered.length) {
        const chosen = filtered[highlightIdx];
        if (chosen) commitSelect(chosen.id);
      } else if (showCreateOption) {
        void commitCreate();
      }
    }
  };

  const activeDescendantId =
    open && totalOptions > 0
      ? highlightIdx < filtered.length
        ? `${listboxId}-opt-${filtered[highlightIdx]?.id ?? highlightIdx}`
        : `${listboxId}-opt-create`
      : undefined;

  return (
    <div ref={rootRef} className={`relative w-full ${compact ? '' : 'max-w-lg'}`}>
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
          placeholder={open ? placeholder : displayLabel}
          value={open ? query : displayLabel}
          onFocus={() => {
            setOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setOpen(true);
            setQuery(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          className={`atrium-mono w-full border border-white/20 bg-[#141a22] text-white outline-none transition focus:border-[#d4af37] ${
            compact
              ? 'min-h-[34px] py-1.5 pl-2.5 pr-14 text-[11px]'
              : 'min-h-[48px] py-2 pl-4 pr-16 text-sm'
          }`}
        />

        <div className="absolute right-2 flex items-center gap-1">
          {open && query.length > 0 && (
            <button
              type="button"
              aria-label="Clear filter"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              className="flex h-7 w-7 cursor-pointer items-center justify-center text-white/55 hover:text-white"
            >
              <svg
                width="12"
                height="12"
                viewBox="0 0 12 12"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <line x1="2" y1="2" x2="10" y2="10" />
                <line x1="10" y1="2" x2="2" y2="10" />
              </svg>
            </button>
          )}
          <button
            type="button"
            aria-label={open ? 'Close profile list' : 'Open profile list'}
            tabIndex={-1}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              if (open) {
                setOpen(false);
                setQuery('');
              } else {
                setOpen(true);
                setQuery('');
                inputRef.current?.focus();
              }
            }}
            className="flex h-7 w-7 cursor-pointer items-center justify-center text-white/60 hover:text-white"
          >
            <svg
              width="12"
              height="12"
              viewBox="0 0 12 12"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
              style={{
                transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 160ms ease'
              }}
            >
              <path d="M2.5 4.5 6 8l3.5-3.5" />
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-[120] mt-1 max-h-72 overflow-y-auto border border-white/20 bg-[#121820] shadow-2xl"
        >
          <div className="atrium-mono border-b border-white/10 px-3 py-1.5 text-[10px] tracking-[0.2em] text-white/45">
            {filtered.length} OF {profiles.length} PROFILES
          </div>

          {filtered.length === 0 && !showCreateOption && (
            <div className="atrium-mono px-3 py-3 text-xs text-white/50">
              No matching profiles
            </div>
          )}

          {filtered.map((profile, idx) => {
            const isHighlighted = idx === highlightIdx;
            const isSelected = profile.id === selectedId;
            const isDeviceActive = profile.id === deviceActiveId;
            const counts = countEnabledFeatures(profile);

            return (
              <div
                key={profile.id}
                id={`${listboxId}-opt-${profile.id}`}
                role="option"
                aria-selected={isSelected}
                onMouseEnter={() => setHighlightIdx(idx)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  commitSelect(profile.id);
                }}
                className="flex cursor-pointer items-center justify-between gap-3 border-b border-white/[0.06] px-3 py-2.5 transition"
                style={{
                  backgroundColor: isHighlighted
                    ? 'rgba(212,175,55,0.14)'
                    : isSelected
                      ? 'rgba(255,255,255,0.04)'
                      : 'transparent'
                }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="truncate text-sm text-white/95">
                      {profile.name}
                    </span>
                    {isDeviceActive && (
                      <span className="atrium-mono inline-flex shrink-0 items-center gap-1 rounded-sm bg-[#4ca882]/20 px-1.5 py-0.5 text-[9px] tracking-[0.16em] text-[#7ed6b2]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#4ca882]" />
                        DEVICE
                      </span>
                    )}
                  </div>
                  <div className="atrium-mono truncate text-[10px] tracking-[0.14em] text-white/45">
                    {profile.id}
                  </div>
                </div>
                <span className="atrium-mono shrink-0 text-[10px] tracking-[0.12em] text-white/50">
                  {counts.on}/{counts.total}
                </span>
              </div>
            );
          })}

          {showCreateOption && (
            <div
              id={`${listboxId}-opt-create`}
              role="option"
              aria-selected={false}
              onMouseEnter={() => setHighlightIdx(filtered.length)}
              onMouseDown={(e) => {
                e.preventDefault();
                void commitCreate();
              }}
              className="atrium-mono cursor-pointer px-3 py-3 text-xs tracking-[0.1em] transition"
              style={{
                backgroundColor:
                  highlightIdx === filtered.length
                    ? 'rgba(76,168,130,0.18)'
                    : 'rgba(76,168,130,0.08)',
                color: '#8ee0be'
              }}
            >
              + Create &quot;{trimmedQuery}&quot; ({candidateSlug}) &mdash; clone current
            </div>
          )}
        </div>
      )}
    </div>
  );
}
