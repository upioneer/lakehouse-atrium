import type { HorizonConfig } from '@lakehouse/core';

interface HorizonSilhouetteProps {
  horizon: HorizonConfig;
  solarElevationDeg: number;
}

/**
 * Borderless lower-horizon architectural anchor.
 * The lower water apron (y > 224) is transparent on the default lakehouse SVG
 * so live shimmering Canvas 2D lake water, specular glitter, swaying window
 * reflections, and concentric rain ripples show through cleanly beneath the bank
 * and behind the pier pilings.
 */
export function HorizonSilhouette({
  horizon,
  solarElevationDeg
}: HorizonSilhouetteProps) {
  const windowGlow = Math.max(0.18, Math.min(0.95, (20 - solarElevationDeg) / 20));

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-[38vh] w-full overflow-hidden"
    >
      {horizon.mode === 'custom-silhouette' && horizon.imageDataUrl ? (
        <div className="relative h-full w-full">
          <img
            src={horizon.imageDataUrl}
            alt={horizon.label}
            className="h-[62%] w-full object-contain object-bottom opacity-85"
            style={{
              filter: 'brightness(0.18) contrast(2.2) grayscale(1)'
            }}
          />
          <div
            className="h-[38%] w-full"
            style={{ background: 'var(--horizon-fill)' }}
          />
        </div>
      ) : horizon.mode === 'custom-svg' && horizon.svgPath ? (
        <svg
          viewBox="0 0 1920 380"
          preserveAspectRatio="xMidYMax slice"
          className="h-full w-full"
        >
          <path d={horizon.svgPath} fill="var(--horizon-fill)" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 1920 400"
          preserveAspectRatio="xMidYMax slice"
          className="h-full w-full"
        >
          {/* Distant shoreline tree ridges clipped cleanly at the waterline */}
          <path
            d="M0 198 L160 188 L260 170 L320 182 L410 156 L470 176 L560 172 L690 186 L820 182 L940 190 L1180 188 L1280 176 L1380 164 L1450 178 L1530 152 L1620 178 L1740 170 L1840 186 L1920 190 L1920 222 L0 222 Z"
            fill="var(--horizon-fill)"
            opacity="0.46"
          />

          {/* Thin dark shoreline bank (transparent below y=224 for live Canvas lake water) */}
          <path
            d="M0 218 L480 218 L660 214 L1260 214 L1440 218 L1920 218 L1920 224 L1440 224 L1260 222 L660 222 L480 224 L0 224 Z"
            fill="var(--horizon-fill)"
          />

          {/* Pine silhouettes anchoring left and right banks */}
          <g fill="var(--horizon-fill)">
            <polygon points="210,219 228,150 246,219" />
            <polygon points="236,219 258,128 280,219" />
            <polygon points="268,219 284,162 300,219" />
            <polygon points="338,219 358,140 378,219" />
            <polygon points="1540,219 1560,136 1580,219" />
            <polygon points="1572,219 1598,118 1624,219" />
            <polygon points="1612,219 1630,154 1648,219" />
          </g>

          {/* Generic Modern Lakehouse Silhouette (centered architectural focal anchor) */}
          <g>
            {/* Cantilevered timber deck and shoreline pier pilings extending into live water */}
            <rect x="690" y="206" width="540" height="12" fill="var(--horizon-fill)" />
            <rect x="1190" y="210" width="130" height="6" fill="var(--horizon-fill)" />
            <rect x="1220" y="216" width="5" height="30" fill="var(--horizon-fill)" />
            <rect x="1285" y="216" width="5" height="30" fill="var(--horizon-fill)" />

            {/* Main architectural pavilion */}
            <rect x="760" y="138" width="380" height="72" fill="var(--horizon-fill)" />
            {/* Sloped pitched upper roof wing */}
            <polygon
              points="730,140 970,96 1166,128 1166,142 730,142"
              fill="var(--horizon-fill)"
            />
            {/* Secondary flat cantilevered canopy */}
            <rect x="960" y="124" width="248" height="10" fill="var(--horizon-fill)" />
            {/* Chimney tower */}
            <rect x="824" y="82" width="28" height="58" fill="var(--horizon-fill)" />
            {/* Boathouse wing */}
            <rect x="668" y="172" width="96" height="44" fill="var(--horizon-fill)" />
            <polygon
              points="656,174 716,154 768,174"
              fill="var(--horizon-fill)"
            />

            {/* Soft warm interior glazing glowing gently at twilight/night */}
            <g opacity={windowGlow.toFixed(2)}>
              <rect x="790" y="152" width="64" height="46" fill="var(--accent)" opacity="0.78" />
              <rect x="868" y="152" width="110" height="46" fill="#F6CF8B" opacity="0.88" />
              <rect x="992" y="150" width="84" height="48" fill="#F6CF8B" opacity="0.76" />
              <rect x="1088" y="160" width="36" height="38" fill="var(--accent)" opacity="0.62" />
              <rect x="692" y="184" width="46" height="22" fill="#F6CF8B" opacity="0.58" />
            </g>

            {/* Architectural mullions */}
            <g fill="var(--horizon-fill)">
              <rect x="820" y="152" width="3" height="46" />
              <rect x="904" y="152" width="3" height="46" />
              <rect x="942" y="152" width="3" height="46" />
              <rect x="1032" y="150" width="3" height="48" />
            </g>
          </g>
        </svg>
      )}
    </div>
  );
}
