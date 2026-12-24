import { parseIcsEvents, type CalendarEvent } from '@lakehouse/core';

export interface StoredCalendarFeed {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
}

interface CacheEntry {
  fetchedAt: number;
  events: CalendarEvent[];
}

const CACHE_TTL_MS = 5 * 60_000;
const feedCache = new Map<string, CacheEntry>();

export function maskFeedUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const normalized = trimmed.replace(/^webcal:\/\//i, 'https://');
    const u = new URL(normalized);
    const parts = u.pathname.split('/').filter(Boolean);
    const tail = parts.length > 0 ? parts[parts.length - 1]! : '';
    const safeTail =
      tail.length > 18 || /[a-z0-9]{12,}/i.test(tail) ? 'feed.ics' : tail;
    return `${u.protocol}//${u.host}/••••${safeTail ? `/${safeTail}` : ''}`;
  } catch {
    return '••••';
  }
}

export function buildMockCalendarEvents(nowMs = Date.now()): CalendarEvent[] {
  const hour = 3_600_000;
  const day = 86_400_000;
  const base = new Date(nowMs);
  base.setMinutes(0, 0, 0);
  const b = base.getTime();

  return [
    {
      id: 'mock-evt-1',
      title: 'Homelab Patch Window',
      startIso: new Date(b + 2 * hour).toISOString(),
      endIso: new Date(b + 3 * hour).toISOString(),
      allDay: false,
      location: 'Rack Closet // PVE-01',
      description: 'Update Proxmox kernel, TrueNAS snapshots, and restart Atrium container.',
      calendarName: 'Homelab'
    },
    {
      id: 'mock-evt-2',
      title: 'Product Architecture Sync',
      startIso: new Date(b + 5 * hour).toISOString(),
      endIso: new Date(b + 6 * hour).toISOString(),
      allDay: false,
      location: 'Lakehouse Studio',
      description: 'Review Q1 ambient display roadmap and WLED automation triggers.',
      calendarName: 'Work'
    },
    {
      id: 'mock-evt-3',
      title: 'Sunset Pontoon Cruise',
      startIso: new Date(b + 22 * hour).toISOString(),
      endIso: new Date(b + 24 * hour).toISOString(),
      allDay: false,
      location: 'South Dock Slip 2',
      description: 'Check wind speed and rain window before departing.',
      calendarName: 'Lakehouse'
    },
    {
      id: 'mock-evt-4',
      title: 'Dock Lift Winter Check',
      startIso: new Date(b + 2 * day).toISOString(),
      endIso: new Date(b + 3 * day).toISOString(),
      allDay: true,
      location: 'Boathouse Pier',
      description: 'Inspect cables, solar battery charger, and dock camera lens.',
      calendarName: 'Maintenance'
    },
    {
      id: 'mock-evt-5',
      title: 'Clear Sky ISS Photography',
      startIso: new Date(b + 3 * day + 2 * hour).toISOString(),
      endIso: new Date(b + 3 * day + 3 * hour).toISOString(),
      allDay: false,
      location: 'Upper Deck',
      description: 'High-elevation evening pass expected across the southern horizon.',
      calendarName: 'Celestial'
    }
  ];
}

export async function fetchCalendarFeeds(
  feeds: StoredCalendarFeed[],
  nowMs = Date.now(),
  forceRefresh = false
): Promise<CalendarEvent[]> {
  const activeFeeds = feeds.filter((f) => f.enabled && f.url.trim() !== '');
  if (activeFeeds.length === 0) {
    return buildMockCalendarEvents(nowMs);
  }

  const merged: CalendarEvent[] = [];

  for (const feed of activeFeeds) {
    const cached = feedCache.get(feed.id);
    if (!forceRefresh && cached && nowMs - cached.fetchedAt < CACHE_TTL_MS) {
      merged.push(...cached.events);
      continue;
    }

    const fetchUrl = feed.url.trim().replace(/^webcal:\/\//i, 'https://');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(fetchUrl, {
        signal: controller.signal,
        headers: { Accept: 'text/calendar, text/plain, */*' }
      });
      if (res.ok) {
        const text = await res.text();
        const parsed = parseIcsEvents(text, {
          calendarName: feed.name,
          nowMs,
          lookaheadDays: 14
        });
        feedCache.set(feed.id, { fetchedAt: nowMs, events: parsed });
        merged.push(...parsed);
        continue;
      }
    } catch {
      // Keep stale cache if available
    } finally {
      clearTimeout(timeout);
    }

    if (cached) {
      merged.push(...cached.events);
    }
  }

  if (merged.length === 0) {
    return buildMockCalendarEvents(nowMs);
  }

  merged.sort((a, b) => Date.parse(a.startIso) - Date.parse(b.startIso));
  return merged;
}
