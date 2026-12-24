import type { AircraftEvent, ThemeId } from '@lakehouse/core';

interface AircraftOverlayProps {
  aircraft: AircraftEvent;
  theme: ThemeId;
}

export function AircraftOverlay({ aircraft, theme }: AircraftOverlayProps) {
  const t = Math.max(0.05, Math.min(0.95, aircraft.progress));
  const p0 = { x: 40, y: 120 };
  const p1 = { x: 360, y: 12 };
  const p2 = { x: 680, y: 120 };
  const markerX = (1 - t) * (1 - t) * p0.x + 2 * (1 - t) * t * p1.x + t * t * p2.x;
  const markerY = (1 - t) * (1 - t) * p0.y + 2 * (1 - t) * t * p1.y + t * t * p2.y;

  const isClimbing = aircraft.verticalRateFpm > 100;
  const isDescending = aircraft.verticalRateFpm < -100;
  const vrLabel = isClimbing
    ? `CLB +${aircraft.verticalRateFpm}`
    : isDescending
      ? `DES ${aircraft.verticalRateFpm}`
      : 'LVL 0';

  return (
    <section
      aria-label="Overhead aircraft telemetry"
      className="atrium-enter pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col items-center justify-end px-10 pb-[12vh] pt-28"
      style={{
        background:
          'linear-gradient(180deg, transparent 0%, color-mix(in oklch, var(--horizon-night) 52%, transparent) 38%, color-mix(in oklch, var(--horizon-night) 84%, transparent) 100%)'
      }}
    >
      <div className="flex w-full max-w-5xl flex-col items-center gap-5">
        <div
          className="atrium-mono atrium-accent-mid-contrast flex items-center gap-3.5 tracking-[0.24em]"
          style={{ fontSize: 'clamp(0.95rem, 1.15vw, 1.25rem)' }}
        >
          <span
            className="h-2 w-2 rounded-full atrium-pulse"
            style={{ backgroundColor: 'var(--accent-mid-adaptive)' }}
          />
          <span style={{ color: 'var(--accent-mid-adaptive)' }}>
            AIRSPACE PROXIMITY
          </span>
          <span style={{ color: 'var(--ink-horizon)' }}>
            {aircraft.distanceNm.toFixed(1)} NM
          </span>
        </div>

        {/* Live vector glide path arc */}
        <svg viewBox="0 0 720 148" className="w-full max-w-4xl overflow-visible">
          {theme === 'art-deco' && (
            <g stroke="var(--accent)" strokeWidth="0.8" opacity="0.28">
              <path
                d="M 360 120 m -170 0 a 170 170 0 0 1 340 0"
                fill="none"
                strokeDasharray="3 8"
              />
              <line x1="360" y1="10" x2="360" y2="30" />
              <line x1="250" y1="42" x2="262" y2="56" />
              <line x1="470" y1="42" x2="458" y2="56" />
            </g>
          )}

          {/* Baseline horizon rule */}
          <line
            x1="40"
            y1="120"
            x2="680"
            y2="120"
            stroke="var(--hairline-horizon)"
            strokeWidth="1"
          />

          {/* Full planned arc */}
          <path
            d="M 40 120 Q 360 12 680 120"
            fill="none"
            stroke="color-mix(in oklch, var(--ink-night) 36%, transparent)"
            strokeWidth="1.25"
            strokeDasharray="4 7"
          />

          {/* Active marker */}
          <circle
            cx={markerX}
            cy={markerY}
            r="14"
            fill="color-mix(in oklch, var(--accent) 24%, transparent)"
          />
          <circle cx={markerX} cy={markerY} r="5" fill="var(--accent)" />

          {/* Origin and destination labels */}
          <text
            x="40"
            y="144"
            fill="var(--ink-horizon-muted)"
            fontSize="16"
            fontFamily="var(--font-mono)"
            letterSpacing="2.6"
          >
            {aircraft.origin}
          </text>
          <text
            x="680"
            y="144"
            textAnchor="end"
            fill="var(--ink-horizon-muted)"
            fontSize="16"
            fontFamily="var(--font-mono)"
            letterSpacing="2.6"
          >
            {aircraft.destination}
          </text>
        </svg>

        {/* Borderless numeric strip separated strictly by negative space & hairlines */}
        <div
          className="flex w-full max-w-4xl flex-wrap items-baseline justify-between gap-8 border-t pt-6"
          style={{ borderColor: 'var(--hairline-horizon)' }}
        >
          <div className="flex flex-col gap-1.5">
            <span
              className="atrium-mono tracking-[0.22em]"
              style={{
                fontSize: 'clamp(0.8rem, 0.95vw, 1.05rem)',
                color: 'var(--ink-horizon-muted)'
              }}
            >
              CALLSIGN
            </span>
            <span
              className="atrium-mono font-light tracking-wider leading-none"
              style={{
                fontSize: 'clamp(3rem, 4.2vw, 4.4rem)',
                color: 'var(--ink-horizon)'
              }}
            >
              {aircraft.callsign}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <span
              className="atrium-mono tracking-[0.22em]"
              style={{
                fontSize: 'clamp(0.8rem, 0.95vw, 1.05rem)',
                color: 'var(--ink-horizon-muted)'
              }}
            >
              AIRCRAFT
            </span>
            <span
              className="atrium-mono font-light leading-tight"
              style={{
                fontSize: 'clamp(1.75rem, 2.3vw, 2.45rem)',
                color: 'var(--ink-horizon)'
              }}
            >
              {aircraft.aircraftType}
            </span>
            <span
              className="atrium-mono tracking-[0.16em]"
              style={{
                fontSize: 'clamp(0.88rem, 1.05vw, 1.12rem)',
                color: 'var(--ink-horizon-muted)'
              }}
            >
              {aircraft.registration}
            </span>
          </div>

          <div className="flex flex-col gap-1.5">
            <span
              className="atrium-mono tracking-[0.22em]"
              style={{
                fontSize: 'clamp(0.8rem, 0.95vw, 1.05rem)',
                color: 'var(--ink-horizon-muted)'
              }}
            >
              ALTITUDE
            </span>
            <span
              className="atrium-mono font-light leading-tight"
              style={{
                fontSize: 'clamp(1.75rem, 2.3vw, 2.45rem)',
                color: 'var(--ink-horizon)'
              }}
            >
              {aircraft.altitudeFt.toLocaleString('en-US')} FT
            </span>
            <span
              className="atrium-mono tracking-[0.14em]"
              style={{
                fontSize: 'clamp(0.88rem, 1.05vw, 1.12rem)',
                color: 'var(--ink-horizon-muted)'
              }}
            >
              {vrLabel} FPM
            </span>
          </div>

          <div className="flex flex-col items-end gap-1.5">
            <span
              className="atrium-mono tracking-[0.22em]"
              style={{
                fontSize: 'clamp(0.8rem, 0.95vw, 1.05rem)',
                color: 'var(--ink-horizon-muted)'
              }}
            >
              SPEED / HDG
            </span>
            <span
              className="atrium-mono font-light leading-tight"
              style={{
                fontSize: 'clamp(1.75rem, 2.3vw, 2.45rem)',
                color: 'var(--ink-horizon)'
              }}
            >
              {aircraft.groundSpeedKt} KT
            </span>
            <span
              className="atrium-mono tracking-[0.14em]"
              style={{
                fontSize: 'clamp(0.88rem, 1.05vw, 1.12rem)',
                color: 'var(--ink-horizon-muted)'
              }}
            >
              HDG {String(Math.round(aircraft.headingDeg)).padStart(3, '0')} DEG
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
