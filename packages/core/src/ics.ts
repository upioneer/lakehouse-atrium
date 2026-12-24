import type { CalendarEvent } from './schemas.js';

export interface ParseIcsOptions {
  calendarName: string;
  nowMs?: number;
  lookaheadDays?: number;
}

function unescapeIcsText(raw: string): string {
  return raw
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

function unfoldIcsLines(icsText: string): string[] {
  const normalized = icsText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');
  const lines: string[] = [];

  for (const line of rawLines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && lines.length > 0) {
      lines[lines.length - 1] += line.slice(1);
    } else if (line.length > 0) {
      lines.push(line);
    }
  }
  return lines;
}

function parseIcsDate(
  value: string,
  params: string
): { ms: number; allDay: boolean } | null {
  const trimmed = value.trim();
  const isDateOnly =
    /VALUE=DATE(?:\b|;)/i.test(params) || /^\d{8}$/.test(trimmed);

  if (isDateOnly) {
    const m = /^(\d{4})(\d{2})(\d{2})$/.exec(trimmed);
    if (!m) return null;
    const year = Number(m[1]);
    const month = Number(m[2]) - 1;
    const day = Number(m[3]);
    return { ms: Date.UTC(year, month, day, 12, 0, 0), allDay: true };
  }

  const dtMatch = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/.exec(
    trimmed
  );
  if (!dtMatch) return null;
  const year = Number(dtMatch[1]);
  const month = Number(dtMatch[2]) - 1;
  const day = Number(dtMatch[3]);
  const hour = Number(dtMatch[4]);
  const minute = Number(dtMatch[5]);
  const second = Number(dtMatch[6]);
  const isUtc = dtMatch[7] === 'Z';

  if (isUtc) {
    return {
      ms: Date.UTC(year, month, day, hour, minute, second),
      allDay: false
    };
  }

  // Interpret floating or TZID-qualified timestamps using local clock best-effort
  const localMs = new Date(year, month, day, hour, minute, second).getTime();
  return Number.isNaN(localMs) ? null : { ms: localMs, allDay: false };
}

function parseRruleFreq(rrule: string): {
  freq: 'DAILY' | 'WEEKLY' | null;
  interval: number;
  untilMs: number | null;
  count: number | null;
} {
  let freq: 'DAILY' | 'WEEKLY' | null = null;
  let interval = 1;
  let untilMs: number | null = null;
  let count: number | null = null;

  for (const part of rrule.split(';')) {
    const [k, v] = part.split('=');
    const key = (k ?? '').toUpperCase();
    const val = (v ?? '').trim();
    if (key === 'FREQ' && (val === 'DAILY' || val === 'WEEKLY')) {
      freq = val;
    } else if (key === 'INTERVAL') {
      const parsed = Number.parseInt(val, 10);
      if (parsed >= 1) interval = parsed;
    } else if (key === 'UNTIL') {
      const dt = parseIcsDate(val, '');
      if (dt) untilMs = dt.ms;
    } else if (key === 'COUNT') {
      const parsed = Number.parseInt(val, 10);
      if (parsed >= 1) count = parsed;
    }
  }

  return { freq, interval, untilMs, count };
}

/**
 * Pure RFC 5545 ICS parser handling line unfolding, VEVENT blocks, all-day
 * dates, escaping, CANCELLED filtering, and basic DAILY/WEEKLY RRULE expansion.
 */
export function parseIcsEvents(
  icsText: string,
  options: ParseIcsOptions
): CalendarEvent[] {
  const nowMs = options.nowMs ?? Date.now();
  const lookaheadDays = options.lookaheadDays ?? 14;
  const windowEndMs = nowMs + lookaheadDays * 86_400_000;
  const lines = unfoldIcsLines(icsText);

  const events: CalendarEvent[] = [];
  let inEvent = false;
  let uid = '';
  let summary = '';
  let location = '';
  let description = '';
  let status = '';
  let dtStart: { ms: number; allDay: boolean } | null = null;
  let dtEnd: { ms: number; allDay: boolean } | null = null;
  let rrule = '';

  const flushEvent = () => {
    if (!inEvent || !dtStart || !summary) return;
    if (status.toUpperCase() === 'CANCELLED') return;

    const baseDurationMs =
      dtEnd && dtEnd.ms > dtStart.ms
        ? dtEnd.ms - dtStart.ms
        : dtStart.allDay
          ? 86_400_000
          : 3_600_000;

    const pushOccurrence = (startMs: number, suffix: string) => {
      const endMs = startMs + baseDurationMs;
      if (endMs < nowMs - 60_000 || startMs > windowEndMs) return;
      events.push({
        id: `${uid || summary}-${suffix}`,
        title: summary,
        startIso: new Date(startMs).toISOString(),
        endIso: new Date(endMs).toISOString(),
        allDay: dtStart!.allDay,
        location,
        description,
        calendarName: options.calendarName
      });
    };

    if (!rrule) {
      pushOccurrence(dtStart.ms, String(dtStart.ms));
      return;
    }

    const parsedRule = parseRruleFreq(rrule);
    if (!parsedRule.freq) {
      pushOccurrence(dtStart.ms, String(dtStart.ms));
      return;
    }

    const stepMs =
      (parsedRule.freq === 'WEEKLY' ? 7 : 1) * parsedRule.interval * 86_400_000;
    const hardLimit = parsedRule.untilMs
      ? Math.min(windowEndMs, parsedRule.untilMs)
      : windowEndMs;
    const maxOccurrences = Math.min(parsedRule.count ?? 64, 64);

    let occMs = dtStart.ms;
    let produced = 0;
    let iterations = 0;
    while (occMs <= hardLimit && produced < maxOccurrences && iterations < 500) {
      iterations += 1;
      produced += 1;
      if (occMs + baseDurationMs >= nowMs - 60_000) {
        pushOccurrence(occMs, String(occMs));
      }
      occMs += stepMs;
    }
  };

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      uid = '';
      summary = '';
      location = '';
      description = '';
      status = '';
      dtStart = null;
      dtEnd = null;
      rrule = '';
      continue;
    }
    if (line === 'END:VEVENT') {
      flushEvent();
      inEvent = false;
      continue;
    }
    if (!inEvent) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx);
    const valPart = line.slice(colonIdx + 1);
    const semiIdx = keyPart.indexOf(';');
    const propName = (semiIdx >= 0 ? keyPart.slice(0, semiIdx) : keyPart).toUpperCase();
    const params = semiIdx >= 0 ? keyPart.slice(semiIdx + 1) : '';

    switch (propName) {
      case 'UID':
        uid = valPart.trim();
        break;
      case 'SUMMARY':
        summary = unescapeIcsText(valPart);
        break;
      case 'LOCATION':
        location = unescapeIcsText(valPart);
        break;
      case 'DESCRIPTION':
        description = unescapeIcsText(valPart).slice(0, 220);
        break;
      case 'STATUS':
        status = valPart.trim();
        break;
      case 'DTSTART':
        dtStart = parseIcsDate(valPart, params);
        break;
      case 'DTEND':
        dtEnd = parseIcsDate(valPart, params);
        break;
      case 'RRULE':
        rrule = valPart.trim();
        break;
      default:
        break;
    }
  }

  events.sort((a, b) => Date.parse(a.startIso) - Date.parse(b.startIso));
  return events;
}
