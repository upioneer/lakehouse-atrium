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

const US_STATE_ABBR: Record<string, string> = {
  al: 'alabama',
  ak: 'alaska',
  az: 'arizona',
  ar: 'arkansas',
  ca: 'california',
  co: 'colorado',
  ct: 'connecticut',
  de: 'delaware',
  fl: 'florida',
  ga: 'georgia',
  hi: 'hawaii',
  id: 'idaho',
  il: 'illinois',
  in: 'indiana',
  ia: 'iowa',
  ks: 'kansas',
  ky: 'kentucky',
  la: 'louisiana',
  me: 'maine',
  md: 'maryland',
  ma: 'massachusetts',
  mi: 'michigan',
  mn: 'minnesota',
  ms: 'mississippi',
  mo: 'missouri',
  mt: 'montana',
  ne: 'nebraska',
  nv: 'nevada',
  nh: 'new hampshire',
  nj: 'new jersey',
  nm: 'new mexico',
  ny: 'new york',
  nc: 'north carolina',
  nd: 'north dakota',
  oh: 'ohio',
  ok: 'oklahoma',
  or: 'oregon',
  pa: 'pennsylvania',
  ri: 'rhode island',
  sc: 'south carolina',
  sd: 'south dakota',
  tn: 'tennessee',
  tx: 'texas',
  ut: 'utah',
  vt: 'vermont',
  va: 'virginia',
  wa: 'washington',
  wv: 'west virginia',
  wi: 'wisconsin',
  wy: 'wyoming',
  dc: 'district of columbia'
};

const FALLBACK_CITIES: GeocodeResult[] = [
  { id: 'fb-miami', name: 'Miami', admin1: 'Florida', country: 'United States', countryCode: 'US', displayLabel: 'Miami, Florida, US', lat: 25.7617, lon: -80.1918, timezone: 'America/New_York' },
  { id: 'fb-fort-lauderdale', name: 'Fort Lauderdale', admin1: 'Florida', country: 'United States', countryCode: 'US', displayLabel: 'Fort Lauderdale, Florida, US', lat: 26.1224, lon: -80.1373, timezone: 'America/New_York' },
  { id: 'fb-tampa', name: 'Tampa', admin1: 'Florida', country: 'United States', countryCode: 'US', displayLabel: 'Tampa, Florida, US', lat: 27.9506, lon: -82.4572, timezone: 'America/New_York' },
  { id: 'fb-orlando', name: 'Orlando', admin1: 'Florida', country: 'United States', countryCode: 'US', displayLabel: 'Orlando, Florida, US', lat: 28.5383, lon: -81.3792, timezone: 'America/New_York' },
  { id: 'fb-minneapolis', name: 'Minneapolis', admin1: 'Minnesota', country: 'United States', countryCode: 'US', displayLabel: 'Minneapolis, Minnesota, US', lat: 44.9778, lon: -93.265, timezone: 'America/Chicago' },
  { id: 'fb-duluth', name: 'Duluth', admin1: 'Minnesota', country: 'United States', countryCode: 'US', displayLabel: 'Duluth, Minnesota, US', lat: 46.7867, lon: -92.1005, timezone: 'America/Chicago' },
  { id: 'fb-chicago', name: 'Chicago', admin1: 'Illinois', country: 'United States', countryCode: 'US', displayLabel: 'Chicago, Illinois, US', lat: 41.8781, lon: -87.6298, timezone: 'America/Chicago' },
  { id: 'fb-austin', name: 'Austin', admin1: 'Texas', country: 'United States', countryCode: 'US', displayLabel: 'Austin, Texas, US', lat: 30.2672, lon: -97.7431, timezone: 'America/Chicago' },
  { id: 'fb-dallas', name: 'Dallas', admin1: 'Texas', country: 'United States', countryCode: 'US', displayLabel: 'Dallas, Texas, US', lat: 32.7767, lon: -96.797, timezone: 'America/Chicago' },
  { id: 'fb-houston', name: 'Houston', admin1: 'Texas', country: 'United States', countryCode: 'US', displayLabel: 'Houston, Texas, US', lat: 29.7604, lon: -95.3698, timezone: 'America/Chicago' },
  { id: 'fb-denver', name: 'Denver', admin1: 'Colorado', country: 'United States', countryCode: 'US', displayLabel: 'Denver, Colorado, US', lat: 39.7392, lon: -104.9903, timezone: 'America/Denver' },
  { id: 'fb-aspen', name: 'Aspen', admin1: 'Colorado', country: 'United States', countryCode: 'US', displayLabel: 'Aspen, Colorado, US', lat: 39.1911, lon: -106.8175, timezone: 'America/Denver' },
  { id: 'fb-phoenix', name: 'Phoenix', admin1: 'Arizona', country: 'United States', countryCode: 'US', displayLabel: 'Phoenix, Arizona, US', lat: 33.4484, lon: -112.074, timezone: 'America/Phoenix' },
  { id: 'fb-seattle', name: 'Seattle', admin1: 'Washington', country: 'United States', countryCode: 'US', displayLabel: 'Seattle, Washington, US', lat: 47.6062, lon: -122.3321, timezone: 'America/Los_Angeles' },
  { id: 'fb-portland', name: 'Portland', admin1: 'Oregon', country: 'United States', countryCode: 'US', displayLabel: 'Portland, Oregon, US', lat: 45.5152, lon: -122.6784, timezone: 'America/Los_Angeles' },
  { id: 'fb-san-francisco', name: 'San Francisco', admin1: 'California', country: 'United States', countryCode: 'US', displayLabel: 'San Francisco, California, US', lat: 37.7749, lon: -122.4194, timezone: 'America/Los_Angeles' },
  { id: 'fb-los-angeles', name: 'Los Angeles', admin1: 'California', country: 'United States', countryCode: 'US', displayLabel: 'Los Angeles, California, US', lat: 34.0522, lon: -118.2437, timezone: 'America/Los_Angeles' },
  { id: 'fb-new-york', name: 'New York', admin1: 'New York', country: 'United States', countryCode: 'US', displayLabel: 'New York, New York, US', lat: 40.7128, lon: -74.006, timezone: 'America/New_York' },
  { id: 'fb-boston', name: 'Boston', admin1: 'Massachusetts', country: 'United States', countryCode: 'US', displayLabel: 'Boston, Massachusetts, US', lat: 42.3601, lon: -71.0589, timezone: 'America/New_York' },
  { id: 'fb-atlanta', name: 'Atlanta', admin1: 'Georgia', country: 'United States', countryCode: 'US', displayLabel: 'Atlanta, Georgia, US', lat: 33.749, lon: -84.388, timezone: 'America/New_York' },
  { id: 'fb-nashville', name: 'Nashville', admin1: 'Tennessee', country: 'United States', countryCode: 'US', displayLabel: 'Nashville, Tennessee, US', lat: 36.1627, lon: -86.7816, timezone: 'America/Chicago' },
  { id: 'fb-toronto', name: 'Toronto', admin1: 'Ontario', country: 'Canada', countryCode: 'CA', displayLabel: 'Toronto, Ontario, CA', lat: 43.6532, lon: -79.3832, timezone: 'America/Toronto' },
  { id: 'fb-london', name: 'London', admin1: 'England', country: 'United Kingdom', countryCode: 'GB', displayLabel: 'London, England, GB', lat: 51.5072, lon: -0.1276, timezone: 'Europe/London' },
  { id: 'fb-tokyo', name: 'Tokyo', admin1: 'Tokyo', country: 'Japan', countryCode: 'JP', displayLabel: 'Tokyo, Tokyo, JP', lat: 35.6762, lon: 139.6503, timezone: 'Asia/Tokyo' }
];

interface CacheEntry {
  expiresAt: number;
  results: GeocodeResult[];
}

const CACHE_TTL_MS = 5 * 60_000;
const MAX_CACHE_ENTRIES = 120;
const cache = new Map<string, CacheEntry>();

function round4(n: number): number {
  return Number(n.toFixed(4));
}

function matchesRegion(item: GeocodeResult, regionRaw: string): boolean {
  const token = regionRaw.trim().toLowerCase();
  if (!token) return true;
  const expandedState = US_STATE_ABBR[token];
  const adminLower = item.admin1.toLowerCase();
  const countryLower = item.country.toLowerCase();
  const codeLower = item.countryCode.toLowerCase();

  return (
    (expandedState !== undefined && adminLower === expandedState) ||
    adminLower.includes(token) ||
    countryLower.includes(token) ||
    codeLower === token ||
    (token === 'uk' && codeLower === 'gb') ||
    (token === 'usa' && codeLower === 'us')
  );
}

function searchFallback(cityQuery: string, regionQuery: string): GeocodeResult[] {
  const cityLower = cityQuery.toLowerCase();
  return FALLBACK_CITIES.filter((c) => {
    const cityMatch =
      c.name.toLowerCase().includes(cityLower) ||
      c.displayLabel.toLowerCase().includes(cityLower);
    return cityMatch && matchesRegion(c, regionQuery);
  }).slice(0, 6);
}

interface OpenMeteoGeoRow {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  country?: string;
  country_code?: string;
  admin1?: string;
}

export async function searchLocations(rawQuery: string): Promise<GeocodeResult[]> {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) {
    return [];
  }

  const cacheKey = trimmed.toLowerCase();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.results;
  }

  const parts = trimmed.split(',').map((s) => s.trim()).filter(Boolean);
  const cityQuery = parts[0] ?? trimmed;
  const regionQuery = parts.slice(1).join(' ');

  let results: GeocodeResult[] = [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
    url.searchParams.set('name', cityQuery);
    url.searchParams.set('count', '10');
    url.searchParams.set('language', 'en');
    url.searchParams.set('format', 'json');

    const res = await fetch(url.toString(), { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Open-Meteo HTTP ${res.status}`);
    }
    const data = (await res.json()) as { results?: OpenMeteoGeoRow[] };
    const rows = Array.isArray(data.results) ? data.results : [];

    const mapped: GeocodeResult[] = rows.map((row) => {
      const admin1 = row.admin1 ?? '';
      const country = row.country ?? '';
      const countryCode = row.country_code ?? '';
      const labelParts = [row.name, admin1, countryCode || country].filter(Boolean);
      return {
        id: `om-${row.id}`,
        name: row.name,
        admin1,
        country,
        countryCode,
        displayLabel: labelParts.join(', '),
        lat: round4(row.latitude),
        lon: round4(row.longitude),
        timezone: row.timezone || 'UTC'
      };
    });

    if (regionQuery) {
      const filtered = mapped.filter((item) => matchesRegion(item, regionQuery));
      results = (filtered.length > 0 ? filtered : mapped).slice(0, 6);
    } else {
      results = mapped.slice(0, 6);
    }
  } catch {
    results = searchFallback(cityQuery, regionQuery);
  } finally {
    clearTimeout(timer);
  }

  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(cacheKey, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    results
  });

  return results;
}
