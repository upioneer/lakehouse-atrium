import { useEffect, useState } from 'react';
import { formatCountdownHms, type SevereWeatherAlert } from '@lakehouse/core';

interface SevereWeatherBannerProps {
  alerts: SevereWeatherAlert[];
  rotateIntervalMs?: number;
}

function formatExpiryTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  const rawHour = d.getHours();
  const suffix = rawHour >= 12 ? 'pm' : 'am';
  const hour12 = rawHour % 12 || 12;
  const mins = String(d.getMinutes()).padStart(2, '0');
  return `${hour12}:${mins}${suffix}`;
}

export function SevereWeatherBanner({
  alerts,
  rotateIntervalMs = 10_000
}: SevereWeatherBannerProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [activeIdx, setActiveIdx] = useState(0);

  useEffect(() => {
    const handle = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(handle);
  }, []);

  const activeAlerts = alerts.filter((a) => Date.parse(a.expiresAtIso) > nowMs);
  const activeCount = activeAlerts.length;

  useEffect(() => {
    if (activeCount <= 1) {
      setActiveIdx(0);
      return;
    }
    const handle = window.setInterval(() => {
      setActiveIdx((prev) => prev + 1);
    }, rotateIntervalMs);
    return () => window.clearInterval(handle);
  }, [activeCount, rotateIntervalMs]);

  if (activeCount === 0) return null;

  const displayIdx = activeIdx % activeCount;
  const current = activeAlerts[displayIdx]!;
  const isWarning =
    current.severity === 'warning' || current.severity === 'emergency';
  const expiresMs = Date.parse(current.expiresAtIso);
  const countdown = formatCountdownHms(expiresMs, nowMs);

  return (
    <div
      role="alert"
      aria-live="assertive"
      className={`atrium-severe-banner ${
        isWarning ? 'atrium-severe-banner--warning' : 'atrium-severe-banner--watch'
      }`}
    >
      <div
        key={current.id}
        className="atrium-ticker-swap flex w-full items-center justify-between gap-6 px-12 py-3.5"
      >
        <div className="flex min-w-0 items-center gap-4">
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="atrium-severe-beacon shrink-0"
          >
            <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
            <line x1="12" y1="9" x2="12" y2="13" />
            <line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>

          <div className="flex min-w-0 flex-wrap items-baseline gap-x-3.5 gap-y-0.5">
            <span className="atrium-mono shrink-0 text-base font-semibold tracking-[0.16em]">
              {current.event.toUpperCase()}
            </span>
            <span className="atrium-mono shrink-0 rounded-sm bg-black/25 px-2 py-0.5 text-xs tracking-[0.18em]">
              {current.locationName.toUpperCase()}
            </span>
            <span className="truncate text-sm font-normal text-white/95 md:text-base">
              {current.headline}
            </span>
            {activeCount > 1 && (
              <span className="atrium-mono shrink-0 rounded-sm bg-white/20 px-2 py-0.5 text-xs tracking-[0.16em]">
                {displayIdx + 1} / {activeCount}
              </span>
            )}
          </div>
        </div>

        <div className="atrium-mono flex shrink-0 items-center gap-3 text-sm tracking-[0.12em]">
          <span className="text-white/80">
            EXPIRES {formatExpiryTime(current.expiresAtIso)}
          </span>
          <span className="opacity-45" aria-hidden="true">
            |
          </span>
          <span className="font-semibold text-white">{countdown}</span>
        </div>
      </div>
    </div>
  );
}
