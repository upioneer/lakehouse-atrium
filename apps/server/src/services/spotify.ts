import {
  DEFAULT_SPOTIFY_PLAYLIST_URL,
  parseSpotifyResource,
  type SpotifyMetadata
} from '@lakehouse/core';

interface CacheEntry {
  expiresAt: number;
  data: SpotifyMetadata;
}

const CACHE_TTL_MS = 5 * 60_000;
const cache = new Map<string, CacheEntry>();

function buildFallbackMetadata(rawUrl: string): SpotifyMetadata {
  const parsed =
    parseSpotifyResource(rawUrl) ??
    parseSpotifyResource(DEFAULT_SPOTIFY_PLAYLIST_URL)!;
  const isDefault = parsed.id === '3jiPmIT4RugR8TPhli5Obk';
  return {
    title: isDefault ? 'OpenPrevue Soundscape' : `Spotify ${parsed.type}`,
    authorName: isDefault ? 'upioneer' : null,
    thumbnailUrl: null,
    embedUrl: parsed.embedUrl,
    sourceUrl: parsed.canonicalUrl,
    resourceType: parsed.type,
    provider: 'Spotify'
  };
}

/**
 * Resolves live playlist/album/track title, author, and cover art via the
 * official Spotify oEmbed endpoint (no API key required), with caching and a
 * graceful offline fallback matching upioneer/OpenPrevue's pattern.
 */
export async function resolveSpotifyMetadata(
  rawUrl?: string | null
): Promise<SpotifyMetadata> {
  const target = rawUrl?.trim() ? rawUrl.trim() : DEFAULT_SPOTIFY_PLAYLIST_URL;
  const parsed =
    parseSpotifyResource(target) ??
    parseSpotifyResource(DEFAULT_SPOTIFY_PLAYLIST_URL)!;

  const cacheKey = parsed.canonicalUrl;
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const oembedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(
      parsed.canonicalUrl
    )}`;
    const res = await fetch(oembedUrl, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });

    if (res.ok) {
      const json = (await res.json()) as {
        title?: unknown;
        author_name?: unknown;
        thumbnail_url?: unknown;
      };
      const isDefault = parsed.id === '3jiPmIT4RugR8TPhli5Obk';
      const title =
        typeof json.title === 'string' && json.title.trim()
          ? json.title.trim()
          : isDefault
            ? 'OpenPrevue Soundscape'
            : `Spotify ${parsed.type}`;
      const authorName =
        typeof json.author_name === 'string' && json.author_name.trim()
          ? json.author_name.trim()
          : isDefault
            ? 'upioneer'
            : null;
      const thumbnailUrl =
        typeof json.thumbnail_url === 'string' && /^https?:\/\//i.test(json.thumbnail_url)
          ? json.thumbnail_url
          : null;

      const data: SpotifyMetadata = {
        title,
        authorName,
        thumbnailUrl,
        embedUrl: parsed.embedUrl,
        sourceUrl: parsed.canonicalUrl,
        resourceType: parsed.type,
        provider: 'Spotify'
      };
      cache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data });
      return data;
    }
  } catch {
    // Graceful offline fallback below
  } finally {
    clearTimeout(timeout);
  }

  const fallback = buildFallbackMetadata(parsed.canonicalUrl);
  cache.set(cacheKey, { expiresAt: Date.now() + 60_000, data: fallback });
  return fallback;
}
