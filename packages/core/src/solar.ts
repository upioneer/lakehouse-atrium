import type { SolarPhase } from './schemas.js';

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function classifySolarPhase(elevationDeg: number): SolarPhase {
  if (elevationDeg < -6) {
    return 'night';
  }
  if (elevationDeg <= 3) {
    return 'twilight';
  }
  if (elevationDeg <= 15) {
    return 'golden-hour';
  }
  return 'daylight';
}

export interface SolarWeights {
  nightWeight: number;
  twilightWeight: number;
  dayWeight: number;
}

export function computeSolarWeights(elevationDeg: number): SolarWeights {
  const clamped = clamp(elevationDeg, -18, 90);
  const nightRaw = clamp((-2 - clamped) / 14, 0, 1);
  const dayRaw = clamp((clamped - 6) / 18, 0, 1);
  const twilightCenter = 2.5;
  const twilightSpan = 16;
  const twilightRaw = clamp(1 - Math.abs(clamped - twilightCenter) / twilightSpan, 0, 1);

  const sum = nightRaw + twilightRaw + dayRaw;
  if (sum <= 0.0001) {
    return { nightWeight: 0, twilightWeight: 1, dayWeight: 0 };
  }

  return {
    nightWeight: Number((nightRaw / sum).toFixed(4)),
    twilightWeight: Number((twilightRaw / sum).toFixed(4)),
    dayWeight: Number((dayRaw / sum).toFixed(4))
  };
}

export interface SolarPosition {
  elevationDeg: number;
  azimuthDeg: number;
  phase: SolarPhase;
}

/**
 * Pure astronomical solar elevation and azimuth calculation (NOAA-inspired).
 */
export function calculateSolarPosition(
  latitudeDeg: number,
  longitudeDeg: number,
  date: Date
): SolarPosition {
  const startOfYear = Date.UTC(date.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((date.getTime() - startOfYear) / 86_400_000) + 1;
  const utcHours =
    date.getUTCHours() +
    date.getUTCMinutes() / 60 +
    date.getUTCSeconds() / 3600;

  const gamma =
    ((2 * Math.PI) / 365) * (dayOfYear - 1 + (utcHours - 12) / 24);

  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const timeOffset = eqTime + 4 * longitudeDeg;
  const tst = ((utcHours * 60 + timeOffset) % 1440 + 1440) % 1440;
  const hourAngleDeg = tst / 4 < 0 ? tst / 4 + 180 : tst / 4 - 180;

  const latRad = latitudeDeg * DEG_TO_RAD;
  const haRad = hourAngleDeg * DEG_TO_RAD;

  const sinZenith = clamp(
    Math.sin(latRad) * Math.sin(decl) +
      Math.cos(latRad) * Math.cos(decl) * Math.cos(haRad),
    -1,
    1
  );
  const zenithRad = Math.acos(sinZenith);
  const elevationDeg = clamp(90 - zenithRad * RAD_TO_DEG, -90, 90);

  const denom = Math.cos(latRad) * Math.sin(zenithRad);
  let azimuthDeg = 180;
  if (Math.abs(denom) > 1e-6) {
    const cosAz = clamp(
      (Math.sin(latRad) * Math.cos(zenithRad) - Math.sin(decl)) / denom,
      -1,
      1
    );
    const baseAz = Math.acos(cosAz) * RAD_TO_DEG;
    azimuthDeg = hourAngleDeg > 0 ? (baseAz + 180) % 360 : (540 - baseAz) % 360;
  }

  const roundedElev = Number(elevationDeg.toFixed(2));
  return {
    elevationDeg: roundedElev,
    azimuthDeg: Number(azimuthDeg.toFixed(1)),
    phase: classifySolarPhase(roundedElev)
  };
}

export interface SunEventsResult {
  sunriseIso: string;
  sunsetIso: string;
  nextEventType: 'sunrise' | 'sunset';
  nextEventIso: string;
}

function computeSolarEventsForUtcDay(
  latitudeDeg: number,
  longitudeDeg: number,
  utcMidnightMs: number
): { sunriseMs: number; sunsetMs: number } {
  const refDate = new Date(utcMidnightMs + 12 * 3_600_000);
  const startOfYear = Date.UTC(refDate.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((refDate.getTime() - startOfYear) / 86_400_000) + 1;
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);

  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const latRad = latitudeDeg * DEG_TO_RAD;
  const zenithRad = 90.833 * DEG_TO_RAD;
  const cosHa = clamp(
    Math.cos(zenithRad) / (Math.cos(latRad) * Math.cos(decl)) -
      Math.tan(latRad) * Math.tan(decl),
    -1,
    1
  );
  const haDeg = Math.acos(cosHa) * RAD_TO_DEG;

  const sunriseUtcMin = 720 - 4 * (longitudeDeg + haDeg) - eqTime;
  const sunsetUtcMin = 720 - 4 * (longitudeDeg - haDeg) - eqTime;

  return {
    sunriseMs: utcMidnightMs + Math.round(sunriseUtcMin * 60_000),
    sunsetMs: utcMidnightMs + Math.round(sunsetUtcMin * 60_000)
  };
}

/**
 * Pure NOAA-based sunrise/sunset event solver. Checks adjacent UTC days so
 * longitude offsets and UTC midnight rollovers always yield a future next event.
 */
export function calculateSunEvents(
  latitudeDeg: number,
  longitudeDeg: number,
  now: Date
): SunEventsResult {
  const nowMs = now.getTime();
  const baseUtcMidnight = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate()
  );

  const events: { type: 'sunrise' | 'sunset'; ms: number }[] = [];
  let todaySunriseMs = baseUtcMidnight;
  let todaySunsetMs = baseUtcMidnight;

  for (const offset of [-1, 0, 1]) {
    const dayStart = baseUtcMidnight + offset * 86_400_000;
    const { sunriseMs, sunsetMs } = computeSolarEventsForUtcDay(
      latitudeDeg,
      longitudeDeg,
      dayStart
    );
    if (offset === 0) {
      todaySunriseMs = sunriseMs;
      todaySunsetMs = sunsetMs;
    }
    events.push({ type: 'sunrise', ms: sunriseMs });
    events.push({ type: 'sunset', ms: sunsetMs });
  }

  events.sort((a, b) => a.ms - b.ms);
  const next =
    events.find((evt) => evt.ms > nowMs) ?? {
      type: 'sunrise' as const,
      ms: todaySunriseMs + 86_400_000
    };

  return {
    sunriseIso: new Date(todaySunriseMs).toISOString(),
    sunsetIso: new Date(todaySunsetMs).toISOString(),
    nextEventType: next.type,
    nextEventIso: new Date(next.ms).toISOString()
  };
}

/**
 * Formats a countdown difference as zero-padded HH:MM:SS (clamped at 00:00:00).
 */
export function formatCountdownHms(targetMs: number, nowMs: number): string {
  const totalSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}
