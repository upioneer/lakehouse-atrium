import { computeSimulatedIssPosition } from '@lakehouse/core';

export interface RawIssTelemetry {
  lat: number;
  lon: number;
  altitudeKm: number;
  velocityKmh: number;
  visibility: 'daylight' | 'eclipsed' | 'twilight';
  source: 'live' | 'simulated';
}

let cachedLive: { fetchedAt: number; data: RawIssTelemetry } | null = null;
const LIVE_CACHE_MS = 15_000;

/**
 * Fetches live ISS coordinates from the keyless WhereTheISS.at API (15s cache,
 * 4s timeout), falling back gracefully to orbital simulation if offline.
 */
export async function fetchLiveIssTelemetry(
  nowMs = Date.now()
): Promise<RawIssTelemetry> {
  if (cachedLive && nowMs - cachedLive.fetchedAt < LIVE_CACHE_MS) {
    return cachedLive.data;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch('https://api.wheretheiss.at/v1/satellites/25544', {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (res.ok) {
      const json = (await res.json()) as {
        latitude?: number;
        longitude?: number;
        altitude?: number;
        velocity?: number;
        visibility?: string;
      };
      if (
        typeof json.latitude === 'number' &&
        typeof json.longitude === 'number'
      ) {
        const data: RawIssTelemetry = {
          lat: Number(json.latitude.toFixed(3)),
          lon: Number(json.longitude.toFixed(3)),
          altitudeKm: Number((json.altitude ?? 419).toFixed(1)),
          velocityKmh: Math.round(json.velocity ?? 27580),
          visibility:
            json.visibility === 'daylight' || json.visibility === 'eclipsed'
              ? json.visibility
              : 'twilight',
          source: 'live'
        };
        cachedLive = { fetchedAt: nowMs, data };
        return data;
      }
    }
  } catch {
    // Graceful fallback to orbital simulator
  } finally {
    clearTimeout(timeout);
  }

  const sim = computeSimulatedIssPosition(nowMs);
  return {
    lat: sim.lat,
    lon: sim.lon,
    altitudeKm: sim.altitudeKm,
    velocityKmh: sim.velocityKmh,
    visibility: sim.visibility,
    source: 'simulated'
  };
}
