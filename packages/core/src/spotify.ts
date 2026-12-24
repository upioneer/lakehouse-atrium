export const DEFAULT_SPOTIFY_PLAYLIST_URL =
  'https://open.spotify.com/playlist/3jiPmIT4RugR8TPhli5Obk';

export type SpotifyResourceType =
  | 'playlist'
  | 'album'
  | 'track'
  | 'artist'
  | 'show'
  | 'episode';

export interface SpotifyResource {
  type: SpotifyResourceType;
  id: string;
  canonicalUrl: string;
  embedUrl: string;
}

const VALID_TYPES = new Set<string>([
  'playlist',
  'album',
  'track',
  'artist',
  'show',
  'episode'
]);

/**
 * Parses either a Spotify web URL (including optional `/intl-xx/` locale prefix
 * and `?si=...` query params) or a `spotify:<type>:<id>` URI into canonical
 * web and dark-themed embed URLs matching OpenPrevue's playback pattern.
 */
export function parseSpotifyResource(input: string): SpotifyResource | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Handle spotify:playlist:ID URI format
  const uriMatch = /^spotify:([a-z]+):([A-Za-z0-9]{10,32})$/i.exec(trimmed);
  if (uriMatch) {
    const type = uriMatch[1]!.toLowerCase();
    const id = uriMatch[2]!;
    if (!VALID_TYPES.has(type)) return null;
    return {
      type: type as SpotifyResourceType,
      id,
      canonicalUrl: `https://open.spotify.com/${type}/${id}`,
      embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`
    };
  }

  // Handle https://open.spotify.com/(intl-xx/)?(embed/)?<type>/<id>
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.hostname.toLowerCase() !== 'open.spotify.com') {
    return null;
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  // Strip optional locale segment like "intl-es" and optional "embed" prefix
  let idx = 0;
  if (segments[idx] && /^intl-[a-z]{2}(-[a-z]{2})?$/i.test(segments[idx]!)) {
    idx += 1;
  }
  if (segments[idx] && segments[idx]!.toLowerCase() === 'embed') {
    idx += 1;
  }

  const type = segments[idx]?.toLowerCase() ?? '';
  const id = segments[idx + 1] ?? '';
  if (!VALID_TYPES.has(type) || !/^[A-Za-z0-9]{10,32}$/.test(id)) {
    return null;
  }

  return {
    type: type as SpotifyResourceType,
    id,
    canonicalUrl: `https://open.spotify.com/${type}/${id}`,
    embedUrl: `https://open.spotify.com/embed/${type}/${id}?utm_source=generator&theme=0`
  };
}
