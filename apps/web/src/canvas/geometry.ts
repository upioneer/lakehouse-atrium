import type { HorizonConfig, RGB } from '@lakehouse/core';

export const LAKEHOUSE_VIEW_W = 1920;
export const LAKEHOUSE_VIEW_H = 400;
export const LAKEHOUSE_SHORELINE_SVG_Y = 222;
export const LAKEHOUSE_CHIMNEY_SVG = { x: 838, y: 82 };

export interface WindowLightAnchor {
  svgX: number;
  svgW: number;
  warmth: 'gold' | 'accent';
  weight: number;
}

export const LAKEHOUSE_WINDOW_ANCHORS: WindowLightAnchor[] = [
  { svgX: 692, svgW: 46, warmth: 'gold', weight: 0.55 },
  { svgX: 790, svgW: 64, warmth: 'accent', weight: 0.72 },
  { svgX: 868, svgW: 110, warmth: 'gold', weight: 0.92 },
  { svgX: 992, svgW: 84, warmth: 'gold', weight: 0.78 },
  { svgX: 1088, svgW: 36, warmth: 'accent', weight: 0.6 }
];

export interface ViewportTransform {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/**
 * Exact coordinate transform matching HorizonSilhouette's
 * `<svg viewBox="0 0 1920 400" preserveAspectRatio="xMidYMax slice">` inside `h-[38vh]`.
 */
export function getLakehouseTransform(
  width: number,
  height: number
): ViewportTransform {
  const containerH = height * 0.38;
  const scale = Math.max(width / LAKEHOUSE_VIEW_W, containerH / LAKEHOUSE_VIEW_H);
  const offsetX = (width - LAKEHOUSE_VIEW_W * scale) / 2;
  const offsetY = height - LAKEHOUSE_VIEW_H * scale;
  return { scale, offsetX, offsetY };
}

export function svgToScreen(
  svgX: number,
  svgY: number,
  width: number,
  height: number
): { x: number; y: number; scale: number } {
  const t = getLakehouseTransform(width, height);
  return {
    x: t.offsetX + svgX * t.scale,
    y: t.offsetY + svgY * t.scale,
    scale: t.scale
  };
}

export function computeWaterHorizonY(
  width: number,
  height: number,
  horizonMode: HorizonConfig['mode'],
  showHorizon: boolean
): number {
  if (showHorizon && horizonMode === 'generic-lakehouse') {
    return svgToScreen(0, LAKEHOUSE_SHORELINE_SVG_Y, width, height).y;
  }
  return height * 0.76;
}

export function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function mix2(a: RGB, b: RGB, t: number): RGB {
  const k = clamp01(t);
  return {
    r: Math.round(a.r + (b.r - a.r) * k),
    g: Math.round(a.g + (b.g - a.g) * k),
    b: Math.round(a.b + (b.b - a.b) * k)
  };
}

export function mix3(
  a: RGB,
  b: RGB,
  c: RGB,
  wa: number,
  wb: number,
  wc: number
): RGB {
  return {
    r: Math.round(a.r * wa + b.r * wb + c.r * wc),
    g: Math.round(a.g * wa + b.g * wb + c.g * wc),
    b: Math.round(a.b * wa + b.b * wb + c.b * wc)
  };
}

export function scaleRgb(c: RGB, factor: number): RGB {
  return {
    r: Math.max(0, Math.min(255, Math.round(c.r * factor))),
    g: Math.max(0, Math.min(255, Math.round(c.g * factor))),
    b: Math.max(0, Math.min(255, Math.round(c.b * factor)))
  };
}

export function rgbStr(c: RGB, alpha = 1): string {
  return alpha >= 1
    ? `rgb(${c.r}, ${c.g}, ${c.b})`
    : `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha.toFixed(3)})`;
}

/** Deterministic PRNG in [0, 1) for reproducible cloud sculpture and foliage. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
