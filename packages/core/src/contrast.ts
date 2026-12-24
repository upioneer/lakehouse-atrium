import type { RgbTuple, ThemeId, WeatherCondition } from './schemas.js';
import { computeSolarWeights } from './solar.js';

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface ThemeSkyPalette {
  topNight: RGB;
  midNight: RGB;
  lowNight: RGB;
  topTwil: RGB;
  midTwil: RGB;
  lowTwil: RGB;
  topDay: RGB;
  midDay: RGB;
  lowDay: RGB;
  accent: RGB;
  nominal: RGB;
  warn: RGB;
  alert: RGB;
  horizonNight: RGB;
}

export const THEME_SKY_PALETTES: Record<ThemeId, ThemeSkyPalette> = {
  'art-deco': {
    topNight: { r: 10, g: 24, b: 38 },
    midNight: { r: 14, g: 40, b: 56 },
    lowNight: { r: 22, g: 52, b: 64 },
    topTwil: { r: 23, g: 42, b: 66 },
    midTwil: { r: 112, g: 82, b: 66 },
    lowTwil: { r: 196, g: 138, b: 88 },
    topDay: { r: 162, g: 191, b: 204 },
    midDay: { r: 214, g: 215, b: 206 },
    lowDay: { r: 236, g: 228, b: 210 },
    accent: { r: 212, g: 175, b: 55 },
    nominal: { r: 104, g: 176, b: 154 },
    warn: { r: 217, g: 143, b: 78 },
    alert: { r: 201, g: 106, b: 82 },
    horizonNight: { r: 12, g: 24, b: 34 }
  },
  midcentury: {
    topNight: { r: 22, g: 22, b: 20 },
    midNight: { r: 34, g: 37, b: 30 },
    lowNight: { r: 44, g: 46, b: 36 },
    topTwil: { r: 46, g: 42, b: 36 },
    midTwil: { r: 128, g: 84, b: 54 },
    lowTwil: { r: 202, g: 146, b: 96 },
    topDay: { r: 174, g: 194, b: 178 },
    midDay: { r: 218, g: 214, b: 198 },
    lowDay: { r: 234, g: 225, b: 206 },
    accent: { r: 200, g: 90, b: 50 },
    nominal: { r: 122, g: 154, b: 126 },
    warn: { r: 212, g: 148, b: 58 },
    alert: { r: 184, g: 71, b: 55 },
    horizonNight: { r: 20, g: 18, b: 15 }
  },
  'obsidian-slate': {
    topNight: { r: 15, g: 18, b: 23 },
    midNight: { r: 23, g: 28, b: 35 },
    lowNight: { r: 30, g: 36, b: 44 },
    topTwil: { r: 28, g: 34, b: 44 },
    midTwil: { r: 58, g: 64, b: 74 },
    lowTwil: { r: 108, g: 96, b: 84 },
    topDay: { r: 168, g: 176, b: 186 },
    midDay: { r: 205, g: 209, b: 214 },
    lowDay: { r: 224, g: 226, b: 228 },
    accent: { r: 76, g: 168, b: 130 },
    nominal: { r: 76, g: 168, b: 130 },
    warn: { r: 217, g: 155, b: 67 },
    alert: { r: 206, g: 100, b: 87 },
    horizonNight: { r: 14, g: 17, b: 21 }
  }
};

function mix3(a: RGB, b: RGB, c: RGB, wa: number, wb: number, wc: number): RGB {
  return {
    r: Math.round(a.r * wa + b.r * wb + c.r * wc),
    g: Math.round(a.g * wa + b.g * wb + c.g * wc),
    b: Math.round(a.b * wa + b.b * wb + c.b * wc)
  };
}

function mix2(a: RGB, b: RGB, t: number): RGB {
  const k = Math.max(0, Math.min(1, t));
  return {
    r: Math.round(a.r + (b.r - a.r) * k),
    g: Math.round(a.g + (b.g - a.g) * k),
    b: Math.round(a.b + (b.b - a.b) * k)
  };
}

function darken(c: RGB, factor: number): RGB {
  return {
    r: Math.round(c.r * factor),
    g: Math.round(c.g * factor),
    b: Math.round(c.b * factor)
  };
}

export function rgbToCss(c: RGB): string {
  return `rgb(${c.r}, ${c.g}, ${c.b})`;
}

export interface AtmosphereSample {
  skyTop: RGB;
  skyMid: RGB;
  skyLow: RGB;
  horizonBg: RGB;
}

export function sampleAtmosphereColors(
  theme: ThemeId,
  elevationDeg: number,
  weatherCondition: WeatherCondition
): AtmosphereSample {
  const pal = THEME_SKY_PALETTES[theme];
  const weights = computeSolarWeights(elevationDeg);
  const stormDarken =
    weatherCondition === 'storm' ? 0.65 : weatherCondition === 'rain' ? 0.82 : 1;

  const skyTop = darken(
    mix3(
      pal.topNight,
      pal.topTwil,
      pal.topDay,
      weights.nightWeight,
      weights.twilightWeight,
      weights.dayWeight
    ),
    stormDarken
  );
  const skyMid = darken(
    mix3(
      pal.midNight,
      pal.midTwil,
      pal.midDay,
      weights.nightWeight,
      weights.twilightWeight,
      weights.dayWeight
    ),
    stormDarken
  );
  const skyLow = darken(
    mix3(
      pal.lowNight,
      pal.lowTwil,
      pal.lowDay,
      weights.nightWeight,
      weights.twilightWeight,
      weights.dayWeight
    ),
    stormDarken
  );

  // Bottom bar sits over the dark architectural shoreline apron
  const horizonBg = mix2(
    pal.horizonNight,
    darken(skyTop, 0.48),
    Math.min(0.45, weights.dayWeight * 0.45)
  );

  return { skyTop, skyMid, skyLow, horizonBg };
}

function srgbChannelToLinear(value: number): number {
  const c = Math.max(0, Math.min(255, value)) / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

/**
 * WCAG 2.1 relative luminance (0 = pure black, 1 = pure white).
 */
export function relativeLuminance(rgb: RGB): number {
  return (
    0.2126 * srgbChannelToLinear(rgb.r) +
    0.7152 * srgbChannelToLinear(rgb.g) +
    0.0722 * srgbChannelToLinear(rgb.b)
  );
}

/**
 * WCAG 2.1 contrast ratio between foreground and background RGB (1 to 21).
 */
export function contrastRatio(fg: RGB, bg: RGB): number {
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

const LIGHT_ANCHOR: RGB = { r: 246, g: 245, b: 240 };
const DARK_ANCHOR: RGB = { r: 16, g: 20, b: 24 };

/**
 * Preserves the foreground hue as closely as possible while blending toward
 * tinted white or tinted obsidian until the minimum WCAG contrast ratio holds.
 */
export function ensureMinContrast(
  fg: RGB,
  bg: RGB,
  minRatio = 5.2
): RGB {
  if (contrastRatio(fg, bg) >= minRatio) {
    return fg;
  }

  const bgLum = relativeLuminance(bg);
  const primaryAnchor = bgLum < 0.36 ? LIGHT_ANCHOR : DARK_ANCHOR;
  const fallbackAnchor = bgLum < 0.36 ? DARK_ANCHOR : LIGHT_ANCHOR;

  const targetAnchor =
    contrastRatio(primaryAnchor, bg) >= contrastRatio(fallbackAnchor, bg)
      ? primaryAnchor
      : fallbackAnchor;

  if (contrastRatio(targetAnchor, bg) < minRatio) {
    return targetAnchor;
  }

  let lo = 0;
  let hi = 1;
  let best = targetAnchor;
  for (let i = 0; i < 14; i += 1) {
    const mid = (lo + hi) / 2;
    const candidate = mix2(fg, targetAnchor, mid);
    if (contrastRatio(candidate, bg) >= minRatio) {
      best = candidate;
      hi = mid;
    } else {
      lo = mid;
    }
  }
  return best;
}

export interface AdaptiveDisplayTokens {
  inkSky: RGB;
  inkMutedSky: RGB;
  accentSky: RGB;
  accentMid: RGB;
  nominalHorizon: RGB;
  skyBgLuminance: number;
  textShadow: string;
  accentTextShadow: string;
  accentMidShadow: string;
}

function buildAdaptiveShadow(fg: RGB, bgLum: number, glowAlpha: number): string {
  if (relativeLuminance(fg) >= 0.35) {
    // Light foreground ink: subtle luminous glow on dark skies, crisp dark grounding on midtones
    if (bgLum < 0.22) {
      return `0 0 18px rgba(${fg.r}, ${fg.g}, ${fg.b}, ${glowAlpha}), 0 1px 6px rgba(8, 12, 16, 0.72)`;
    }
    return '0 2px 12px rgba(10, 14, 18, 0.62), 0 1px 2px rgba(10, 14, 18, 0.78)';
  }
  // Dark foreground ink on bright sky: subtle light separation halo (no muddy dark blur)
  return '0 0 14px rgba(248, 247, 242, 0.58), 0 1px 1px rgba(248, 247, 242, 0.72)';
}

export function computeAdaptiveDisplayTokens(
  theme: ThemeId,
  elevationDeg: number,
  weatherCondition: WeatherCondition,
  accentOverrideRgb?: RgbTuple | null
): AdaptiveDisplayTokens {
  const pal = THEME_SKY_PALETTES[theme];
  const atm = sampleAtmosphereColors(theme, elevationDeg, weatherCondition);
  const bgLum = relativeLuminance(atm.skyTop);
  const midLum = relativeLuminance(atm.skyMid);
  const isDarkSky = bgLum < 0.36;

  const baseAccent: RGB = accentOverrideRgb
    ? { r: accentOverrideRgb[0], g: accentOverrideRgb[1], b: accentOverrideRgb[2] }
    : pal.accent;

  const baseInk = isDarkSky ? { r: 238, g: 238, b: 232 } : { r: 26, g: 31, b: 36 };
  const baseMuted = isDarkSky ? { r: 196, g: 204, b: 210 } : { r: 58, g: 66, b: 74 };

  const inkSky = ensureMinContrast(baseInk, atm.skyTop, 7.0);
  const inkMutedSky = ensureMinContrast(baseMuted, atm.skyTop, 4.8);
  const accentSky = ensureMinContrast(baseAccent, atm.skyTop, 5.4);
  const accentMid = ensureMinContrast(baseAccent, atm.skyMid, 5.4);
  const nominalHorizon = ensureMinContrast(pal.nominal, atm.horizonBg, 5.4);

  const textShadow = buildAdaptiveShadow(inkSky, bgLum, 0.26);
  const accentTextShadow = buildAdaptiveShadow(accentSky, bgLum, 0.34);
  const accentMidShadow = buildAdaptiveShadow(accentMid, midLum, 0.34);

  return {
    inkSky,
    inkMutedSky,
    accentSky,
    accentMid,
    nominalHorizon,
    skyBgLuminance: Number(bgLum.toFixed(4)),
    textShadow,
    accentTextShadow,
    accentMidShadow
  };
}
