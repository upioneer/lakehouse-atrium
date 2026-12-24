import type { AtriumSnapshot, FeaturesEvent } from '@lakehouse/core';
import type { BurnInShiftState } from '../hooks/useAtriumSocket';

interface FeaturesOverlayProps {
  features: FeaturesEvent;
  snapshot: AtriumSnapshot;
  burnIn: BurnInShiftState;
  canvasFps: number;
}

/**
 * Secret "Features" Showcase Overlay (Priority 1.5).
 * Triggered ad-hoc via Telegram, MCP, ACP, WLED preset, or Dev Drawer.
 * Renders truthful live runtime telemetry without boxed bento cards.
 */
export function FeaturesOverlay({
  features,
  snapshot,
  burnIn,
  canvasFps
}: FeaturesOverlayProps) {
  const pct = Math.max(0, Math.min(1, features.remainingSeconds / features.ttlSeconds));
  const ringR = 23;
  const ringC = 2 * Math.PI * ringR;
  const dashOffset = ringC * (1 - pct);

  const items = [
    {
      index: '01',
      title: 'BURN-IN PIXEL SHIFT',
      metric: `dX ${burnIn.dx >= 0 ? '+' : ''}${burnIn.dx.toFixed(2)}px  dY ${burnIn.dy >= 0 ? '+' : ''}${burnIn.dy.toFixed(2)}px`,
      detail: `12m orbital drift (${burnIn.cyclePct}% cycle) active on HUD layers`
    },
    {
      index: '02',
      title: 'SOLAR & WEATHER CANVAS',
      metric: `${snapshot.solar.elevationDeg >= 0 ? '+' : ''}${snapshot.solar.elevationDeg.toFixed(1)} DEG  //  ${canvasFps} FPS`,
      detail: `HTML5 Canvas 2D sky with oklch() continuous light interpolation`
    },
    {
      index: '03',
      title: 'ARCHITECTURAL HORIZON',
      metric:
        snapshot.horizon.mode === 'generic-lakehouse'
          ? 'DEFAULT LAKEHOUSE'
          : snapshot.horizon.label.toUpperCase(),
      detail: 'Hot-swappable roofline silhouette via photo or SVG upload'
    },
    {
      index: '04',
      title: 'THEMES & WLED SYNC',
      metric: `${snapshot.theme.toUpperCase()}  //  BRI ${snapshot.dimming}/255`,
      detail: `WLED emulation contract: ${snapshot.surfaces.wled.state.toUpperCase()}`
    },
    {
      index: '05',
      title: 'AGENTWIRE MULTI-SURFACE',
      metric: `MCP ${snapshot.surfaces.mcp.state.toUpperCase()}  //  ACP ${snapshot.surfaces.acp.state.toUpperCase()}`,
      detail: `Telegram ${snapshot.surfaces.telegram.detail.toUpperCase()}`
    },
    {
      index: '06',
      title: 'PRIORITY STATE MACHINE',
      metric: 'IDLE < AIRCRAFT < FEATURES < SECURITY',
      detail: 'Security motion overrides immediately and resets 30s countdown'
    }
  ];

  return (
    <section
      aria-label="Atrium live capabilities showcase"
      className="atrium-enter pointer-events-none fixed inset-0 z-40 flex items-center justify-center px-16 py-14"
      style={{
        background:
          'radial-gradient(ellipse at center, color-mix(in oklch, var(--horizon-night) 78%, transparent) 0%, color-mix(in oklch, var(--horizon-night) 88%, transparent) 100%)'
      }}
    >
      <div className="flex w-full max-w-6xl flex-col gap-11">
        {/* Header row with TTL countdown ring */}
        <div
          className="flex items-end justify-between border-b pb-6"
          style={{ borderColor: 'var(--hairline-accent)' }}
        >
          <div className="flex flex-col gap-2">
            <span
              className="atrium-mono tracking-[0.24em]"
              style={{
                fontSize: 'clamp(0.85rem, 1vw, 1.08rem)',
                color: 'var(--accent)'
              }}
            >
              ATRIUM ARCHITECTURE // TRIGGERED BY {features.triggeredBy.toUpperCase()}
            </span>
            <h2
              className="m-0 font-light tracking-wide"
              style={{
                fontSize: 'clamp(2.6rem, 3.6vw, 3.7rem)',
                color: 'var(--ink)'
              }}
            >
              System Capabilities
            </h2>
          </div>

          <div className="flex items-center gap-5">
            <div className="text-right">
              <div
                className="atrium-mono text-xs tracking-[0.22em]"
                style={{ color: 'var(--ink-muted)' }}
              >
                AUTO RETURN
              </div>
              <div
                className="atrium-mono text-3xl font-light"
                style={{ color: 'var(--ink)' }}
              >
                {Math.ceil(features.remainingSeconds)}s
              </div>
            </div>
            <svg width="60" height="60" viewBox="0 0 60 60" className="-rotate-90">
              <circle
                cx="30"
                cy="30"
                r={ringR}
                fill="none"
                stroke="var(--hairline)"
                strokeWidth="2.5"
              />
              <circle
                cx="30"
                cy="30"
                r={ringR}
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.5"
                strokeDasharray={ringC}
                strokeDashoffset={dashOffset}
                strokeLinecap="round"
                style={{ transition: 'stroke-dashoffset 0.9s linear' }}
              />
            </svg>
          </div>
        </div>

        {/* Borderless hairline matrix (no card containers or bento boxes) */}
        <div className="grid grid-cols-2 gap-x-16 gap-y-9">
          {items.map((item) => {
            const highlighted =
              features.highlightSection &&
              item.title.toLowerCase().includes(features.highlightSection.toLowerCase());
            return (
              <div
                key={item.index}
                className="flex flex-col gap-2.5 border-t pt-5"
                style={{
                  borderColor: highlighted ? 'var(--accent)' : 'var(--hairline)'
                }}
              >
                <div className="flex items-baseline justify-between gap-4">
                  <span
                    className="atrium-mono text-sm tracking-[0.2em]"
                    style={{
                      color: highlighted ? 'var(--accent)' : 'var(--ink-muted)'
                    }}
                  >
                    {item.index} // {item.title}
                  </span>
                </div>
                <div
                  className="atrium-mono whitespace-nowrap font-normal tracking-tight"
                  style={{
                    fontSize: 'clamp(1.1rem, 1.38vw, 1.55rem)',
                    color: 'var(--ink)'
                  }}
                >
                  {item.metric}
                </div>
                <p
                  className="m-0 text-base font-light"
                  style={{ color: 'var(--ink-muted)' }}
                >
                  {item.detail}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
