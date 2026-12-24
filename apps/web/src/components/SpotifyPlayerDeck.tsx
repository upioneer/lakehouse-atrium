import { useEffect, useState } from 'react';
import {
  DEFAULT_SPOTIFY_PLAYLIST_URL,
  parseSpotifyResource,
  type SpotifyMetadata
} from '@lakehouse/core';

interface SpotifyPlayerDeckProps {
  enabled: boolean;
  playlistUrl: string;
  embedCompact: boolean;
  suppressed?: boolean;
}

/**
 * Luxury persistent Spotify deck inspired by upioneer/OpenPrevue.
 * Keeps the official Spotify embed iframe mounted in the DOM when minimized
 * so playback continues seamlessly while viewing the ambient Atrium display.
 */
export function SpotifyPlayerDeck({
  enabled,
  playlistUrl,
  embedCompact,
  suppressed = false
}: SpotifyPlayerDeckProps) {
  const [expanded, setExpanded] = useState(false);
  const [meta, setMeta] = useState<SpotifyMetadata | null>(null);

  const effectiveUrl = playlistUrl.trim() || DEFAULT_SPOTIFY_PLAYLIST_URL;
  const parsed =
    parseSpotifyResource(effectiveUrl) ??
    parseSpotifyResource(DEFAULT_SPOTIFY_PLAYLIST_URL)!;
  const iframeHeight = embedCompact ? 152 : 352;

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const load = async () => {
      try {
        const res = await fetch(
          `/api/spotify/metadata?url=${encodeURIComponent(effectiveUrl)}`
        );
        if (!res.ok || !active) return;
        const json = (await res.json()) as { metadata?: SpotifyMetadata };
        if (active && json.metadata) {
          setMeta(json.metadata);
        }
      } catch {
        // Keep local parsed fallback embedUrl
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [enabled, effectiveUrl]);

  if (!enabled) return null;

  const title = meta?.title ?? 'Spotify Soundscape';
  const author = meta?.authorName ?? null;
  const embedSrc = meta?.embedUrl ?? parsed.embedUrl;

  return (
    <>
      {/* Persistent Modal Overlay: hidden visually when minimized so iframe audio continues */}
      <div
        aria-hidden={!expanded || suppressed}
        className={`fixed inset-0 z-[72] flex items-center justify-center p-6 transition-opacity duration-300 ${
          expanded && !suppressed
            ? 'pointer-events-auto opacity-100 visible'
            : 'pointer-events-none opacity-0 invisible'
        }`}
        style={{ backgroundColor: 'rgba(10, 14, 20, 0.72)' }}
        onClick={(e) => {
          if (e.target === e.currentTarget) setExpanded(false);
        }}
      >
        <div
          className="flex w-full max-w-xl flex-col gap-5 p-6 shadow-2xl"
          style={{
            backgroundColor: 'rgba(12, 16, 22, 0.94)',
            backdropFilter: 'blur(18px)',
            border: '1px solid color-mix(in oklch, var(--accent) 38%, transparent)',
            borderRadius: '2px'
          }}
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-white/12 pb-4">
            <div className="flex min-w-0 items-center gap-3.5">
              {meta?.thumbnailUrl ? (
                <img
                  src={meta.thumbnailUrl}
                  alt={title}
                  loading="lazy"
                  className="h-12 w-12 shrink-0 object-cover"
                  style={{ borderRadius: '2px' }}
                />
              ) : (
                <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-white/15 bg-white/[0.04]">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <line x1="6" y1="18" x2="6" y2="10" />
                    <line x1="12" y1="18" x2="12" y2="6" />
                    <line x1="18" y1="18" x2="18" y2="12" />
                  </svg>
                </div>
              )}
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="atrium-mono text-[10px] tracking-[0.22em] text-white/55">
                  SPOTIFY SOUNDSCAPE
                </span>
                <span className="truncate text-lg font-light text-white">
                  {title}
                </span>
                {author && (
                  <span className="atrium-mono truncate text-[11px] tracking-[0.14em] text-white/50">
                    {author.toUpperCase()}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setExpanded(false)}
              aria-label="Minimize Spotify player"
              className="inline-flex h-[48px] w-[48px] shrink-0 cursor-pointer items-center justify-center border border-white/20 text-white/80 transition hover:border-white/55 hover:text-white"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <line x1="6" y1="6" x2="18" y2="18" />
                <line x1="18" y1="6" x2="6" y2="18" />
              </svg>
            </button>
          </div>

          {/* Official Spotify Embed Iframe (always mounted while enabled) */}
          <div className="overflow-hidden border border-white/12 bg-[#12161c]">
            <iframe
              title={`Spotify player: ${title}`}
              src={embedSrc}
              width="100%"
              height={iframeHeight}
              style={{ border: 0, display: 'block' }}
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
              loading="lazy"
            />
          </div>

          {/* Footer Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-xs text-white/45">
              Start playback above, then minimize to keep music playing on the Atrium.
            </span>
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="atrium-mono min-h-[48px] cursor-pointer border px-5 text-xs tracking-[0.18em] transition"
              style={{
                borderColor: 'color-mix(in oklch, var(--accent) 55%, transparent)',
                color: 'var(--accent)',
                backgroundColor: 'rgba(212, 175, 55, 0.08)'
              }}
            >
              MINIMIZE &amp; KEEP PLAYING
            </button>
          </div>
        </div>
      </div>

      {/* Subtle Minimized Ambient Dock Pill (above bottom-right footer) */}
      {!expanded && !suppressed && (
        <button
          type="button"
          onClick={() => setExpanded(true)}
          aria-label="Open Spotify soundscape player"
          className="fixed bottom-16 right-12 z-40 flex min-h-[48px] max-w-xs cursor-pointer items-center gap-3 border px-4 text-left transition hover:border-white/45"
          style={{
            backgroundColor: 'rgba(12, 16, 22, 0.72)',
            backdropFilter: 'blur(12px)',
            borderColor: 'rgba(255, 255, 255, 0.16)',
            borderRadius: '2px'
          }}
        >
          <span
            className="flex h-3.5 items-end gap-0.5 shrink-0"
            style={{ color: 'var(--accent)' }}
            aria-hidden="true"
          >
            <span className="h-2 w-0.5 bg-current atrium-pulse" />
            <span className="h-3.5 w-0.5 bg-current" />
            <span className="h-1.5 w-0.5 bg-current atrium-pulse" />
          </span>
          <span className="atrium-mono truncate text-[11px] tracking-[0.16em] text-white/88">
            {title.toUpperCase()}
          </span>
          <span
            className="atrium-mono shrink-0 text-[10px] tracking-[0.18em]"
            style={{ color: 'var(--accent)' }}
          >
            OPEN
          </span>
        </button>
      )}
    </>
  );
}
