import { useEffect, useState } from 'react';
import {
  calculateSolarPosition,
  calculateSunEvents,
  formatCountdownHms,
  type AtriumSnapshot,
  type DisplayProfile,
  type ProfileFeatures,
  type SolarState,
  type ThemeId,
  type WeatherState
} from '@lakehouse/core';
import { MarketTicker } from './MarketTicker';

interface AmbientHudProps {
  snapshot: AtriumSnapshot;
  profile: DisplayProfile;
  effectiveTheme: ThemeId;
  connected: boolean;
  dimmed: boolean;
  hasSevereBanner?: boolean;
}

function formatClock(date: Date, timeZone?: string): { time: string; dateStr: string } {
  try {
    const time = date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      ...(timeZone ? { timeZone } : {})
    });
    const dateStr = date
      .toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'short',
        day: 'numeric',
        ...(timeZone ? { timeZone } : {})
      })
      .toUpperCase();
    return { time, dateStr };
  } catch {
    return formatClock(date);
  }
}

function formatCompactEventTime(iso: string, timeZone?: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      ...(timeZone ? { timeZone } : {})
    }).formatToParts(d);
    const hour = parts.find((p) => p.type === 'hour')?.value ?? '';
    const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
    const dayPeriod = (parts.find((p) => p.type === 'dayPeriod')?.value ?? '').toLowerCase();
    return `${hour}:${minute}${dayPeriod}`;
  } catch {
    const rawHour = d.getHours();
    const suffix = rawHour >= 12 ? 'pm' : 'am';
    const hour12 = rawHour % 12 || 12;
    const mins = String(d.getMinutes()).padStart(2, '0');
    return `${hour12}:${mins}${suffix}`;
  }
}

function phaseLabel(phase: SolarState['phase']): string {
  switch (phase) {
    case 'night':
      return 'NIGHT';
    case 'twilight':
      return 'CIVIL TWILIGHT';
    case 'golden-hour':
      return 'GOLDEN HOUR';
    case 'daylight':
      return 'DAYLIGHT';
  }
}

function SunHorizonIcon({ type }: { type: 'sunrise' | 'sunset' }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.35"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0 opacity-85"
    >
      <path d="M2 12h12" />
      <path d="M4.5 12a3.5 3.5 0 0 1 7 0" />
      <path d="M8 2.5v2.2" />
      {type === 'sunrise' ? (
        <path d="M6.3 4.2 8 2.5l1.7 1.7" />
      ) : (
        <path d="M6.3 3.2 8 4.9l1.7-1.7" />
      )}
    </svg>
  );
}

function RainDropIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0 opacity-85"
    >
      <path d="M8 2.2C5.9 5.5 4 7.7 4 10a4 4 0 0 0 8 0c0-2.3-1.9-4.5-4-7.8Z" />
    </svg>
  );
}

interface WeatherLocationBlockProps {
  label?: string;
  localTime?: string;
  dateStr?: string;
  solar: SolarState;
  weather: WeatherState;
  features: ProfileFeatures;
  forecastDaysWindow: number;
  rainThresholdPct: number;
  timezone?: string;
  now: Date;
  compact?: boolean;
}

function WeatherLocationBlock({
  label,
  localTime,
  dateStr,
  solar,
  weather,
  features,
  forecastDaysWindow,
  rainThresholdPct,
  timezone,
  now,
  compact = false
}: WeatherLocationBlockProps) {
  const showHeader = Boolean(label) || (features.showDate && Boolean(dateStr));
  const hasAnyContent =
    showHeader ||
    features.showWeather ||
    features.showSolarPhase ||
    features.showSunEvents ||
    features.showRainForecast;

  if (!hasAnyContent) return null;

  const nextEventLabel =
    solar.nextEventType === 'sunrise' ? 'Next Sunrise' : 'Next Sunset';
  const nextEventTime = formatCompactEventTime(solar.nextEventIso, timezone);
  const nextEventCountdown = formatCountdownHms(
    Date.parse(solar.nextEventIso),
    now.getTime()
  );

  const rainDays = weather.dailyForecast
    .slice(0, forecastDaysWindow)
    .filter((d) => d.precipProbPct >= rainThresholdPct);

  const weatherFont = compact
    ? 'calc(clamp(0.92rem, 1.08vw, 1.18rem) * var(--font-scale, 1))'
    : 'calc(clamp(1.05rem, 1.25vw, 1.38rem) * var(--font-scale, 1))';
  const metaFont = compact
    ? 'calc(clamp(0.8rem, 0.92vw, 1rem) * var(--font-scale, 1))'
    : 'calc(clamp(0.9rem, 1.02vw, 1.14rem) * var(--font-scale, 1))';
  const subFont = compact
    ? 'calc(clamp(0.76rem, 0.88vw, 0.96rem) * var(--font-scale, 1))'
    : 'calc(clamp(0.84rem, 0.96vw, 1.04rem) * var(--font-scale, 1))';

  return (
    <div className="flex flex-col gap-1.5 pt-0.5">
      {label ? (
        <div
          className="atrium-mono atrium-text-contrast flex items-baseline gap-3 tracking-[0.2em]"
          style={{
            fontSize: metaFont,
            color: 'var(--ink-muted-adaptive)'
          }}
        >
          <span>{label.toUpperCase()}</span>
          {localTime && (
            <span style={{ color: 'var(--ink-adaptive)' }}>{localTime}</span>
          )}
        </div>
      ) : (
        features.showDate &&
        dateStr && (
          <span
            className="atrium-mono atrium-text-contrast tracking-[0.2em]"
            style={{
              fontSize: metaFont,
              color: 'var(--ink-muted-adaptive)'
            }}
          >
            {dateStr}
          </span>
        )
      )}

      {features.showWeather && (
        <span
          className="atrium-mono atrium-text-contrast whitespace-nowrap tracking-[0.14em]"
          style={{
            fontSize: weatherFont,
            color: 'var(--ink-adaptive)'
          }}
        >
          {weather.tempF.toFixed(0)}F
          {'  //  '}
          {weather.condition.replace('-', ' ').toUpperCase()}
          {'  //  '}
          {weather.windSpeedMph.toFixed(0)} MPH
        </span>
      )}

      {features.showSolarPhase && (
        <span
          className="atrium-mono atrium-accent-contrast whitespace-nowrap tracking-[0.16em]"
          style={{
            fontSize: metaFont,
            color: 'var(--accent-sky-adaptive)'
          }}
        >
          {solar.elevationDeg >= 0 ? '+' : ''}
          {solar.elevationDeg.toFixed(1)} DEG
          {'  //  '}
          {phaseLabel(solar.phase)}
        </span>
      )}

      {features.showSunEvents && (
        <div
          className="atrium-mono atrium-text-contrast mt-0.5 flex items-center gap-2 whitespace-nowrap tracking-[0.06em]"
          style={{
            fontSize: metaFont,
            color: 'var(--ink-adaptive)'
          }}
        >
          <SunHorizonIcon type={solar.nextEventType} />
          <span>
            {nextEventLabel}: {nextEventTime}
          </span>
          <span className="opacity-45" aria-hidden="true">
            |
          </span>
          <span style={{ color: 'var(--accent-sky-adaptive)' }}>
            {nextEventCountdown}
          </span>
        </div>
      )}

      {features.showRainForecast && (
        <div
          className="atrium-mono atrium-text-contrast flex items-center gap-2 whitespace-nowrap tracking-[0.05em]"
          style={{
            fontSize: subFont,
            color:
              rainDays.length > 0
                ? 'var(--ink-adaptive)'
                : 'var(--ink-muted-adaptive)'
          }}
        >
          {rainDays.length > 0 ? (
            <>
              <span style={{ color: 'var(--accent-sky-adaptive)' }}>
                <RainDropIcon />
              </span>
              <span>
                Rain:{' '}
                {rainDays
                  .map((d) => `${d.dayLabel} ${d.precipProbPct}%`)
                  .join(' \u00B7 ')}
              </span>
            </>
          ) : (
            <span>
              No rain {'\u00B7'} next {forecastDaysWindow}{' '}
              {forecastDaysWindow === 1 ? 'day' : 'days'}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function AmbientHud({
  snapshot,
  profile,
  effectiveTheme,
  connected,
  dimmed,
  hasSevereBanner = false
}: AmbientHudProps) {
  const [now, setNow] = useState(() => new Date());
  const [showSecondaryRotate, setShowSecondaryRotate] = useState(false);
  const [calCycleIdx, setCalCycleIdx] = useState(0);

  useEffect(() => {
    const clockHandle = window.setInterval(() => setNow(new Date()), 1000);
    const rotateHandle = window.setInterval(() => {
      setShowSecondaryRotate((prev) => !prev);
    }, 15_000);
    const calCycleHandle = window.setInterval(() => {
      setCalCycleIdx((prev) => prev + 1);
    }, 12_000);
    return () => {
      window.clearInterval(clockHandle);
      window.clearInterval(rotateHandle);
      window.clearInterval(calCycleHandle);
    };
  }, []);

  const f = profile.features;
  const primaryTz = profile.primaryLocation.timezone;
  const { time, dateStr } = formatClock(now, primaryTz);

  // Per-profile primary sun events computed from profile's primary coordinates
  const primarySunEvents = calculateSunEvents(
    profile.primaryLocation.lat,
    profile.primaryLocation.lon,
    now
  );
  const primarySolar: SolarState = {
    ...snapshot.solar,
    sunriseIso: primarySunEvents.sunriseIso,
    sunsetIso: primarySunEvents.sunsetIso,
    nextEventType: primarySunEvents.nextEventType,
    nextEventIso: primarySunEvents.nextEventIso
  };

  // Per-profile secondary location weather & live astronomical solar state
  const secondaryEnabled = f.showSecondaryLocation;
  const secConfig = profile.secondaryLocation;
  const secClock = secondaryEnabled ? formatClock(now, secConfig.timezone) : null;
  const secSolar: SolarState | null = secondaryEnabled
    ? (() => {
        const pos = calculateSolarPosition(secConfig.lat, secConfig.lon, now);
        const ev = calculateSunEvents(secConfig.lat, secConfig.lon, now);
        return {
          elevationDeg: pos.elevationDeg,
          azimuthDeg: pos.azimuthDeg,
          phase: pos.phase,
          sunriseIso: ev.sunriseIso,
          sunsetIso: ev.sunsetIso,
          nextEventType: ev.nextEventType,
          nextEventIso: ev.nextEventIso,
          simulated: snapshot.simulationMode,
          timelapse: false
        };
      })()
    : null;

  const isSideBySide = secondaryEnabled && secConfig.displayMode === 'side-by-side';
  const showRotatedSecondary =
    secondaryEnabled && secConfig.displayMode === 'rotate' && showSecondaryRotate;

  const displayWordmark = profile.propertyName.replace(/\bLakehouse\b/g, 'LakehoUse');

  // Calendar events filtered to profile window & all-day preference
  const calCutoffMs = now.getTime() + profile.calendarLookaheadDays * 86_400_000;
  const visibleEvents = f.showCalendar
    ? snapshot.calendarEvents
        .filter((ev) => {
          if (!profile.calendarShowAllDay && ev.allDay) return false;
          const startMs = Date.parse(ev.startIso);
          return startMs <= calCutoffMs;
        })
        .slice(0, profile.calendarMaxEvents)
    : [];

  const formatHumanEventTime = (ev: (typeof visibleEvents)[number]): string => {
    const startMs = Date.parse(ev.startIso);
    const endMs = Date.parse(ev.endIso);
    const diffMs = startMs - now.getTime();
    if (ev.allDay) {
      const startDay = new Intl.DateTimeFormat('en-US', {
        timeZone: primaryTz,
        weekday: 'short'
      }).format(new Date(startMs));
      return `${startDay} · All day`;
    }
    if (diffMs <= 0 && endMs > now.getTime()) return 'Now';
    if (diffMs > 0 && diffMs < 60 * 60_000) {
      return `In ${Math.max(1, Math.round(diffMs / 60_000))}m`;
    }
    if (diffMs > 0 && diffMs < 4 * 3_600_000) {
      const hrs = Math.round(diffMs / 3_600_000);
      return hrs <= 1 ? 'In 1h' : `In ${hrs}h`;
    }
    const fmtDayKey = (d: Date) =>
      new Intl.DateTimeFormat('en-US', {
        timeZone: primaryTz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(d);
    const timeLabel = new Intl.DateTimeFormat('en-US', {
      timeZone: primaryTz,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true
    })
      .format(new Date(startMs))
      .replace(/\s+/g, '')
      .toLowerCase();
    const todayKey = fmtDayKey(now);
    const tomorrowKey = fmtDayKey(new Date(now.getTime() + 86_400_000));
    const eventKey = fmtDayKey(new Date(startMs));
    if (eventKey === todayKey) return `Today · ${timeLabel}`;
    if (eventKey === tomorrowKey) return `Tomorrow · ${timeLabel}`;
    const wd = new Intl.DateTimeFormat('en-US', {
      timeZone: primaryTz,
      weekday: 'short'
    }).format(new Date(startMs));
    return `${wd} · ${timeLabel}`;
  };

  // ISS calm plain-language copy (engineering telemetry shown only when opted in)
  const iss = snapshot.iss;
  const issAltMi = Math.round(iss.altitudeKm * 0.621371);
  const issSpeedMph = Math.round(iss.velocityKmh * 0.621371).toLocaleString('en-US');
  const issPassDeltaMs = Date.parse(iss.nextPassIso) - now.getTime();
  const issPassSoon = issPassDeltaMs > 0 && issPassDeltaMs <= 30 * 60_000;
  const issPassTimeStr = (() => {
    try {
      return new Intl.DateTimeFormat('en-US', {
        timeZone: primaryTz,
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      })
        .format(new Date(iss.nextPassIso))
        .replace(/\s+/g, '')
        .toLowerCase();
    } catch {
      return '--:--';
    }
  })();

  const issText = iss.overhead
    ? profile.issShowTelemetryDetails
      ? `ISS overhead · ${issAltMi} mi · EL ${Math.round(iss.elevationDeg)}° · ${issSpeedMph} mph`
      : `ISS overhead · ${issAltMi} mi`
    : issPassSoon
      ? `ISS pass in ${Math.max(1, Math.round(issPassDeltaMs / 60_000))}m · ${issPassTimeStr}`
      : profile.issShowTelemetryDetails
        ? `ISS · ${iss.distanceMi.toLocaleString('en-US')} mi ${iss.compassDir} · pass ${issPassTimeStr} (${iss.nextPassMaxElevDeg}° max)`
        : `ISS pass · ${issPassTimeStr}`;

  const showIssFooterWhisper =
    f.showIss &&
    (profile.issDisplayMode === 'footer-whisper' ||
      (profile.issDisplayMode === 'silent-until-pass' &&
        profile.issPrePassNotice &&
        issPassSoon &&
        !iss.overhead));

  const showIssOrb = f.showIss && profile.issDisplayMode === 'celestial-orb';
  const showFooter =
    f.showMarketTicker || f.showReceiverStatus || showIssFooterWhisper;

  // Apply per-profile Home Assistant & Proxmox display preferences
  const haFilteredVitals = snapshot.haVitals
    .filter((v) =>
      profile.haDisplayMode === 'alerts-only' ? v.status !== 'nominal' : true
    )
    .slice(0, profile.haMaxVitals);

  const pveKeyMap: Record<string, string> = {
    'pve-cpu': 'cpu',
    'pve-ram': 'ram',
    'pve-vms': 'vms',
    'pve-storage': 'storage',
    'pve-uptime': 'uptime'
  };
  const pveFilteredVitals = snapshot.proxmoxVitals
    .filter((v) =>
      profile.proxmoxMetrics.includes(
        pveKeyMap[v.id] as (typeof profile.proxmoxMetrics)[number]
      )
    )
    .map((v) => {
      if (v.unit !== '%') return v;
      const status: 'nominal' | 'warn' | 'alert' =
        v.value >= 95
          ? 'alert'
          : v.value >= profile.proxmoxWarnThresholdPct
            ? 'warn'
            : 'nominal';
      return { ...v, status };
    });

  const pveHasAlert = pveFilteredVitals.some((v) => v.status !== 'nominal');
  const pveMode = profile.proxmoxDisplayMode;
  const pveEnabled = f.showProxmoxVitals && pveMode !== 'hidden';
  const showPveMerged = pveEnabled && pveMode === 'merged-vitals' && pveFilteredVitals.length > 0;
  const showPveAlertOnly = pveEnabled && pveMode === 'alerts-only' && pveHasAlert;
  const showPveRotated =
    pveEnabled &&
    pveMode === 'rotate-with-ha' &&
    pveFilteredVitals.length > 0 &&
    showSecondaryRotate;

  const displayedHaVitals = f.showHaVitals ? haFilteredVitals : [];
  const activeVitalsList = showPveRotated
    ? pveFilteredVitals
    : showPveAlertOnly
      ? [...displayedHaVitals, ...pveFilteredVitals.filter((v) => v.status !== 'nominal')]
      : displayedHaVitals;
  const hasAnyVitals =
    activeVitalsList.length > 0 || (showPveMerged && !showPveRotated);
  const vitalsGapClass =
    activeVitalsList.length + (showPveMerged ? pveFilteredVitals.length : 0) > 6
      ? 'gap-5'
      : 'gap-7';

  const focusEvent =
    visibleEvents.length > 0
      ? visibleEvents[calCycleIdx % visibleEvents.length]
      : null;

  return (
    <div
      className={`atrium-burnin-shift pointer-events-none fixed inset-0 z-20 flex flex-col justify-between px-12 pb-9 transition-all duration-700 ${
        hasSevereBanner ? 'pt-[5.5rem]' : 'pt-9'
      }`}
      style={{ opacity: dimmed ? 0 : 1 }}
    >
      {/* Detached Floating Celestial Orb Badge (optional ISS mode) */}
      {showIssOrb && (
        <div
          aria-label="ISS celestial orb"
          className={`atrium-mono atrium-text-contrast fixed left-1/2 -translate-x-1/2 flex items-center gap-2.5 tracking-[0.14em] transition-all duration-700 ${
            hasSevereBanner ? 'top-20' : 'top-9'
          }`}
          style={{
            fontSize: 'calc(clamp(0.72rem, 0.84vw, 0.92rem) * var(--font-scale, 1))',
            color: iss.overhead ? 'var(--accent-sky-adaptive)' : 'var(--ink-muted-adaptive)'
          }}
        >
          <span
            className={`relative flex h-4 w-4 items-center justify-center rounded-full border ${
              iss.overhead ? 'atrium-pulse' : ''
            }`}
            style={{
              borderColor: iss.overhead
                ? 'var(--accent-sky-adaptive)'
                : 'var(--hairline)'
            }}
            aria-hidden="true"
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{
                backgroundColor: iss.overhead
                  ? 'var(--accent-sky-adaptive)'
                  : 'var(--ink-muted-adaptive)'
              }}
            />
          </span>
          <span>{issText}</span>
        </div>
      )}

      {/* Top row: Wordmark + Clock + Weather stack(s) (left) | Quiet HA vitals (right) */}
      <div className="flex items-start justify-between gap-8">
        <header className="flex flex-col gap-4">
          {f.showWordmark && (
            <h1
              className="atrium-wordmark m-0 select-none"
              style={{
                fontSize: 'calc(clamp(3.1rem, 4.9vw, 5rem) * var(--font-scale, 1))'
              }}
            >
              {displayWordmark}
            </h1>
          )}

          <div className="flex items-start gap-7">
            {f.showClock && (
              <span
                className={
                  effectiveTheme === 'art-deco'
                    ? 'atrium-deco-num atrium-text-contrast leading-none tracking-wider'
                    : 'atrium-mono atrium-text-contrast leading-none tracking-tight'
                }
                style={{
                  fontSize: 'calc(clamp(3.4rem, 5.1vw, 5.1rem) * var(--font-scale, 1))',
                  fontWeight: 300,
                  color: 'var(--ink-adaptive)'
                }}
              >
                {time}
              </span>
            )}

            {isSideBySide && secSolar && secClock ? (
              <div className="flex items-start gap-6">
                <WeatherLocationBlock
                  label={profile.primaryLocation.name}
                  solar={primarySolar}
                  weather={snapshot.weather}
                  features={f}
                  forecastDaysWindow={profile.rainForecastDays}
                  rainThresholdPct={profile.rainThresholdPct}
                  timezone={primaryTz}
                  now={now}
                  compact
                />
                <div
                  className="mt-1 h-28 w-px shrink-0"
                  style={{ backgroundColor: 'var(--hairline)' }}
                  aria-hidden="true"
                />
                <WeatherLocationBlock
                  label={secConfig.name}
                  localTime={secClock.time}
                  solar={secSolar}
                  weather={snapshot.secondaryWeatherBaseline}
                  features={f}
                  forecastDaysWindow={profile.rainForecastDays}
                  rainThresholdPct={profile.rainThresholdPct}
                  timezone={secConfig.timezone}
                  now={now}
                  compact
                />
              </div>
            ) : showRotatedSecondary && secSolar && secClock ? (
              <WeatherLocationBlock
                key="secondary"
                label={secConfig.name}
                localTime={secClock.time}
                solar={secSolar}
                weather={snapshot.secondaryWeatherBaseline}
                features={f}
                forecastDaysWindow={profile.rainForecastDays}
                rainThresholdPct={profile.rainThresholdPct}
                timezone={secConfig.timezone}
                now={now}
              />
            ) : (
              <WeatherLocationBlock
                key="primary"
                label={secondaryEnabled ? profile.primaryLocation.name : undefined}
                dateStr={dateStr}
                solar={primarySolar}
                weather={snapshot.weather}
                features={f}
                forecastDaysWindow={profile.rainForecastDays}
                rainThresholdPct={profile.rainThresholdPct}
                timezone={primaryTz}
                now={now}
              />
            )}
          </div>
        </header>

        {/* Top-Right Quiet Home Assistant / Proxmox Vitals + Luxury Calendar Mode */}
        {(hasAnyVitals ||
          (visibleEvents.length > 0 &&
            profile.calendarDisplayMode !== 'horizon-ribbon')) && (
          <div className="flex shrink-0 flex-col items-end gap-5">
            {hasAnyVitals && (
              <aside
                aria-label="Home Assistant telemetry"
                className="flex shrink-0 flex-col items-end gap-4 pt-2"
              >
                <div
                  key={showPveRotated ? 'pve' : 'ha'}
                  className={`atrium-ticker-swap flex items-center ${vitalsGapClass}`}
                >
                  {activeVitalsList.map((vital) => {
                    const dotColor =
                      vital.status === 'alert'
                        ? 'var(--accent-alert)'
                        : vital.status === 'warn'
                          ? 'var(--accent-warn)'
                          : 'var(--accent-sky-adaptive)';
                    return (
                      <div
                        key={vital.id}
                        className="flex flex-col items-end gap-1.5"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{
                              backgroundColor: dotColor,
                              opacity: vital.status === 'nominal' ? 0.85 : 1
                            }}
                          />
                          <span
                            className="atrium-mono atrium-text-contrast tracking-[0.22em]"
                            style={{
                              fontSize:
                                'calc(clamp(0.76rem, 0.9vw, 0.98rem) * var(--font-scale, 1))',
                              color: 'var(--ink-muted-adaptive)'
                            }}
                          >
                            {vital.label}
                          </span>
                        </div>
                        <span
                          className="atrium-mono atrium-text-contrast font-light tracking-tight"
                          style={{
                            fontSize:
                              'calc(clamp(1.75rem, 2.25vw, 2.5rem) * var(--font-scale, 1))',
                            lineHeight: 1.05,
                            color:
                              vital.status === 'alert'
                                ? 'var(--accent-alert)'
                                : 'var(--ink-adaptive)'
                          }}
                        >
                          {vital.value}
                          <span
                            className="ml-1"
                            style={{
                              fontSize:
                                'calc(clamp(0.9rem, 1.05vw, 1.2rem) * var(--font-scale, 1))',
                              color: 'var(--ink-muted-adaptive)'
                            }}
                          >
                            {vital.unit}
                          </span>
                        </span>
                      </div>
                    );
                  })}

                  {showPveMerged && !showPveRotated && (
                    <>
                      {activeVitalsList.length > 0 && (
                        <span
                          className="h-8 w-px shrink-0"
                          style={{ backgroundColor: 'var(--hairline)' }}
                          aria-hidden="true"
                        />
                      )}
                      {pveFilteredVitals.map((vital) => {
                        const dotColor =
                          vital.status === 'alert'
                            ? 'var(--accent-alert)'
                            : vital.status === 'warn'
                              ? 'var(--accent-warn)'
                              : 'var(--accent-sky-adaptive)';
                        return (
                          <div
                            key={vital.id}
                            className="flex flex-col items-end gap-1.5"
                          >
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2 w-2 rounded-full"
                                style={{
                                  backgroundColor: dotColor,
                                  opacity: vital.status === 'nominal' ? 0.85 : 1
                                }}
                              />
                              <span
                                className="atrium-mono atrium-text-contrast tracking-[0.22em]"
                                style={{
                                  fontSize:
                                    'calc(clamp(0.76rem, 0.9vw, 0.98rem) * var(--font-scale, 1))',
                                  color: 'var(--ink-muted-adaptive)'
                                }}
                              >
                                {vital.label}
                              </span>
                            </div>
                            <span
                              className="atrium-mono atrium-text-contrast font-light tracking-tight"
                              style={{
                                fontSize:
                                  'calc(clamp(1.75rem, 2.25vw, 2.5rem) * var(--font-scale, 1))',
                                lineHeight: 1.05,
                                color:
                                  vital.status === 'alert'
                                    ? 'var(--accent-alert)'
                                    : 'var(--ink-adaptive)'
                              }}
                            >
                              {vital.value}
                              <span
                                className="ml-1"
                                style={{
                                  fontSize:
                                    'calc(clamp(0.9rem, 1.05vw, 1.2rem) * var(--font-scale, 1))',
                                  color: 'var(--ink-muted-adaptive)'
                                }}
                              >
                                {vital.unit}
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
                <div
                  className="h-px w-full"
                  style={{ backgroundColor: 'var(--hairline)' }}
                />
              </aside>
            )}

            {/* Editorial Focus: calm single cycling event */}
            {profile.calendarDisplayMode === 'editorial-focus' && focusEvent && (
              <aside
                aria-label="Upcoming calendar focus"
                className="flex max-w-md flex-col items-end gap-2 pt-1 text-right"
              >
                <div
                  key={focusEvent.id}
                  className="atrium-ticker-swap flex flex-col items-end gap-0.5"
                >
                  <div className="flex items-baseline gap-2.5">
                    {profile.calendarShowTime && (
                      <span
                        className="atrium-mono atrium-accent-contrast shrink-0 tracking-[0.12em]"
                        style={{
                          fontSize:
                            'calc(clamp(0.72rem, 0.84vw, 0.92rem) * var(--font-scale, 1))',
                          color: 'var(--accent-sky-adaptive)'
                        }}
                      >
                        {formatHumanEventTime(focusEvent)}
                      </span>
                    )}
                    <span
                      className="atrium-text-contrast font-normal tracking-wide"
                      style={{
                        fontSize:
                          'calc(clamp(0.92rem, 1.08vw, 1.18rem) * var(--font-scale, 1))',
                        color: 'var(--ink-adaptive)'
                      }}
                    >
                      {focusEvent.title}
                    </span>
                  </div>
                  {(profile.calendarShowLocation && focusEvent.location) ||
                  (profile.calendarShowSource && focusEvent.calendarName) ? (
                    <span
                      className="atrium-mono atrium-text-contrast tracking-[0.1em] opacity-80"
                      style={{
                        fontSize:
                          'calc(clamp(0.64rem, 0.74vw, 0.82rem) * var(--font-scale, 1))',
                        color: 'var(--ink-muted-adaptive)'
                      }}
                    >
                      {[
                        profile.calendarShowLocation && focusEvent.location
                          ? focusEvent.location
                          : null,
                        profile.calendarShowSource && focusEvent.calendarName
                          ? focusEvent.calendarName.toUpperCase()
                          : null
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  ) : null}
                  {profile.calendarShowDescription && focusEvent.description && (
                    <span
                      className="atrium-text-contrast max-w-sm truncate opacity-75"
                      style={{
                        fontSize:
                          'calc(clamp(0.68rem, 0.78vw, 0.86rem) * var(--font-scale, 1))',
                        color: 'var(--ink-muted-adaptive)'
                      }}
                    >
                      {focusEvent.description}
                    </span>
                  )}
                </div>

                {visibleEvents.length > 1 && (
                  <div className="flex items-center gap-1.5" aria-hidden="true">
                    {visibleEvents.map((ev, idx) => {
                      const active = idx === calCycleIdx % visibleEvents.length;
                      return (
                        <span
                          key={ev.id}
                          className="h-1 w-1 rounded-full transition-opacity duration-500"
                          style={{
                            backgroundColor: active
                              ? 'var(--accent-sky-adaptive)'
                              : 'var(--ink-muted-adaptive)',
                            opacity: active ? 0.95 : 0.35
                          }}
                        />
                      );
                    })}
                  </div>
                )}
              </aside>
            )}

            {/* Spacious List: detached multi-event editorial list */}
            {profile.calendarDisplayMode === 'spacious-list' &&
              visibleEvents.length > 0 && (
                <aside
                  aria-label="Upcoming calendar agenda"
                  className="flex max-w-md flex-col items-end gap-3.5 pt-4 text-right"
                >
                  {visibleEvents.map((ev) => (
                    <div key={ev.id} className="flex flex-col items-end gap-0.5">
                      <div className="flex items-baseline gap-2.5">
                        {profile.calendarShowTime && (
                          <span
                            className="atrium-mono atrium-accent-contrast shrink-0 tracking-[0.12em]"
                            style={{
                              fontSize:
                                'calc(clamp(0.68rem, 0.8vw, 0.88rem) * var(--font-scale, 1))',
                              color: 'var(--accent-sky-adaptive)'
                            }}
                          >
                            {formatHumanEventTime(ev)}
                          </span>
                        )}
                        <span
                          className="atrium-text-contrast font-normal tracking-wide"
                          style={{
                            fontSize:
                              'calc(clamp(0.84rem, 0.96vw, 1.06rem) * var(--font-scale, 1))',
                            color: 'var(--ink-adaptive)'
                          }}
                        >
                          {ev.title}
                        </span>
                      </div>
                      {(profile.calendarShowLocation && ev.location) ||
                      (profile.calendarShowSource && ev.calendarName) ? (
                        <span
                          className="atrium-mono atrium-text-contrast tracking-[0.1em] opacity-75"
                          style={{
                            fontSize:
                              'calc(clamp(0.62rem, 0.72vw, 0.8rem) * var(--font-scale, 1))',
                            color: 'var(--ink-muted-adaptive)'
                          }}
                        >
                          {[
                            profile.calendarShowLocation && ev.location ? ev.location : null,
                            profile.calendarShowSource && ev.calendarName
                              ? ev.calendarName.toUpperCase()
                              : null
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      ) : null}
                      {profile.calendarShowDescription && ev.description && (
                        <span
                          className="atrium-text-contrast max-w-sm truncate opacity-75"
                          style={{
                            fontSize:
                              'calc(clamp(0.68rem, 0.78vw, 0.86rem) * var(--font-scale, 1))',
                            color: 'var(--ink-muted-adaptive)'
                          }}
                        >
                          {ev.description}
                        </span>
                      )}
                    </div>
                  ))}
                </aside>
              )}
          </div>
        )}
      </div>

      {/* Bottom 10%: Optional Horizon Ribbon + Quiet lake footer */}
      <div className="flex flex-col gap-3">
        {profile.calendarDisplayMode === 'horizon-ribbon' &&
          visibleEvents.length > 0 && (
            <aside
              aria-label="Calendar horizon timeline"
              className="mx-auto flex w-full max-w-2xl flex-col items-center gap-2 pb-1"
            >
              {focusEvent && (
                <div
                  key={focusEvent.id}
                  className="atrium-ticker-swap flex items-baseline gap-2.5 text-center"
                >
                  {profile.calendarShowTime && (
                    <span
                      className="atrium-mono tracking-[0.14em]"
                      style={{
                        fontSize:
                          'calc(clamp(0.7rem, 0.8vw, 0.88rem) * var(--font-scale, 1))',
                        color: 'var(--accent)'
                      }}
                    >
                      {formatHumanEventTime(focusEvent)}
                    </span>
                  )}
                  <span
                    className="tracking-wide"
                    style={{
                      fontSize:
                        'calc(clamp(0.84rem, 0.96vw, 1.06rem) * var(--font-scale, 1))',
                      color: 'var(--ink-horizon)'
                    }}
                  >
                    {focusEvent.title}
                  </span>
                  {profile.calendarShowLocation && focusEvent.location && (
                    <span
                      className="atrium-mono tracking-[0.1em]"
                      style={{
                        fontSize:
                          'calc(clamp(0.64rem, 0.72vw, 0.8rem) * var(--font-scale, 1))',
                        color: 'var(--ink-horizon-muted)'
                      }}
                    >
                      {focusEvent.location}
                    </span>
                  )}
                </div>
              )}
              <div className="relative h-2 w-full">
                <div
                  className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2"
                  style={{ backgroundColor: 'var(--hairline-horizon)' }}
                />
                {visibleEvents.map((ev, idx) => {
                  const spanMs = Math.max(
                    3_600_000,
                    profile.calendarLookaheadDays * 86_400_000
                  );
                  const posPct = Math.max(
                    4,
                    Math.min(
                      96,
                      ((Date.parse(ev.startIso) - now.getTime()) / spanMs) * 100
                    )
                  );
                  const active = idx === calCycleIdx % visibleEvents.length;
                  return (
                    <span
                      key={ev.id}
                      className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full transition-all duration-500"
                      style={{
                        left: `${posPct.toFixed(1)}%`,
                        width: active ? '8px' : '5px',
                        height: active ? '8px' : '5px',
                        backgroundColor: active
                          ? 'var(--accent)'
                          : 'var(--ink-horizon-muted)',
                        opacity: active ? 1 : 0.65
                      }}
                    />
                  );
                })}
              </div>
            </aside>
          )}

        {showFooter ? (
          <footer className="flex items-end justify-between gap-6 pb-1">
            <div className="flex items-center gap-7">
              {f.showMarketTicker && (() => {
                const bySymbol = new Map(snapshot.markets.map((q) => [q.symbol, q]));
                const profileQuotes = profile.marketSymbols
                  .map((sym) => bySymbol.get(sym))
                  .filter((q): q is NonNullable<typeof q> => Boolean(q));
                const quotesToShow =
                  profileQuotes.length > 0 ? profileQuotes : snapshot.markets;
                return (
                  <MarketTicker
                    quotes={quotesToShow}
                    thresholdPct={profile.marketMoverThresholdPct}
                    showMover={f.showMarketMover}
                  />
                );
              })()}
            </div>

            {showIssFooterWhisper && (
              <div
                aria-label="ISS footer whisper"
                className="atrium-mono tracking-[0.16em]"
                style={{
                  fontSize:
                    'calc(clamp(0.76rem, 0.9vw, 0.96rem) * var(--font-scale, 1))',
                  color: iss.overhead
                    ? 'var(--accent)'
                    : 'var(--ink-horizon-muted)'
                }}
              >
                {issText}
              </div>
            )}

            {f.showReceiverStatus && (
              <div
                className="atrium-mono flex items-center gap-5 tracking-[0.2em]"
                style={{
                  fontSize: 'calc(clamp(0.85rem, 1vw, 1.1rem) * var(--font-scale, 1))'
                }}
              >
                <span style={{ color: 'var(--ink-horizon-muted)' }}>
                  {snapshot.horizon.mode === 'generic-lakehouse'
                    ? 'HORIZON // DEFAULT'
                    : `HORIZON // ${snapshot.horizon.label.toUpperCase()}`}
                </span>
                <span className="flex items-center gap-2.5">
                  <span
                    className="h-2 w-2 rounded-full atrium-pulse"
                    style={{
                      backgroundColor: connected
                        ? snapshot.simulationMode
                          ? 'var(--accent)'
                          : 'var(--accent-nominal)'
                        : 'var(--accent-alert)'
                    }}
                  />
                  <span style={{ color: 'var(--ink-horizon-muted)' }}>
                    {connected
                      ? snapshot.simulationMode
                        ? 'ADS-B // SIM'
                        : 'ADS-B // LIVE'
                      : 'RECONNECTING'}
                  </span>
                </span>
              </div>
            )}
          </footer>
        ) : (
          <div />
        )}
      </div>
    </div>
  );
}
