import type { HorizonConfig, RGB, SceneryMode, WeatherCondition } from '@lakehouse/core';
import {
  LAKEHOUSE_WINDOW_ANCHORS,
  clamp01,
  mix2,
  mulberry32,
  rgbStr,
  scaleRgb,
  svgToScreen
} from './geometry';

interface RainRipple {
  x: number; // normalized [0, 1]
  y: number; // normalized [0, 1] in water height
  age: number;
  life: number;
  maxRx: number;
}

interface SwayPine {
  svgX: number;
  heightSvg: number;
  widthSvg: number;
  phase: number;
  side: 'left' | 'right';
}

interface GlitterBar {
  yFrac: number; // [0.02, 0.92]
  offsetSeed: number;
  baseWidth: number;
  speed: number;
}

function buildRidgePoints(seed: number, segments: number, baseY: number, amp: number): number[] {
  const rng = mulberry32(seed);
  const pts: number[] = [];
  let h = baseY;
  for (let i = 0; i <= segments; i += 1) {
    const t = i / segments;
    const macro =
      Math.sin(t * Math.PI * 2.1 + seed) * amp * 0.55 +
      Math.sin(t * Math.PI * 5.2 + seed * 0.7) * amp * 0.25;
    h = baseY - Math.max(0, macro + (rng() - 0.5) * amp * 0.35);
    pts.push(h);
  }
  return pts;
}

export class LakeRenderer {
  private readonly ridgeFar = buildRidgePoints(411, 28, 0, 1.0);
  private readonly ridgeMid = buildRidgePoints(827, 32, 0, 1.0);
  private readonly ridgeNear = buildRidgePoints(1291, 36, 0, 1.0);

  private readonly pines: SwayPine[] = [
    { svgX: 112, heightSvg: 68, widthSvg: 28, phase: 0.4, side: 'left' },
    { svgX: 152, heightSvg: 86, widthSvg: 34, phase: 1.1, side: 'left' },
    { svgX: 186, heightSvg: 58, widthSvg: 24, phase: 2.3, side: 'left' },
    { svgX: 304, heightSvg: 72, widthSvg: 30, phase: 0.8, side: 'left' },
    { svgX: 392, heightSvg: 64, widthSvg: 26, phase: 1.9, side: 'left' },
    { svgX: 432, heightSvg: 50, widthSvg: 22, phase: 2.7, side: 'left' },
    { svgX: 1478, heightSvg: 54, widthSvg: 22, phase: 0.5, side: 'right' },
    { svgX: 1510, heightSvg: 74, widthSvg: 29, phase: 1.6, side: 'right' },
    { svgX: 1656, heightSvg: 70, widthSvg: 28, phase: 2.4, side: 'right' },
    { svgX: 1692, heightSvg: 88, widthSvg: 34, phase: 0.2, side: 'right' },
    { svgX: 1732, heightSvg: 62, widthSvg: 25, phase: 1.4, side: 'right' }
  ];

  private readonly glitterBars: GlitterBar[] = Array.from({ length: 44 }, (_, i) => ({
    yFrac: 0.03 + Math.pow(i / 43, 1.25) * 0.86,
    offsetSeed: i * 1.93,
    baseWidth: 16 + (i / 43) * 96 + (i % 4) * 14,
    speed: 0.6 + (i % 5) * 0.28
  }));

  private readonly ripples: RainRipple[] = Array.from({ length: 26 }, (_, i) => ({
    x: (i * 0.37) % 1,
    y: 0.08 + ((i * 0.29) % 0.82),
    age: (i * 0.17) % 1.4,
    life: 1.1 + (i % 4) * 0.28,
    maxRx: 14 + (i % 5) * 8
  }));

  drawAerialRidges(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    horizonY: number;
    lowSky: RGB;
    midSky: RGB;
    topSky: RGB;
    dayWeight: number;
    twilightWeight: number;
    nightWeight: number;
    sceneryMode: SceneryMode;
    showHorizon: boolean;
  }): void {
    const {
      ctx,
      width,
      horizonY,
      lowSky,
      midSky,
      topSky,
      dayWeight,
      twilightWeight,
      nightWeight,
      sceneryMode,
      showHorizon
    } = params;

    if (!showHorizon || sceneryMode === 'minimal') return;

    const ridgeTintBase = mix2(
      topSky,
      { r: 28, g: 38, b: 50 },
      0.55 * dayWeight + 0.38 * twilightWeight + 0.62 * nightWeight
    );
    const layers = [
      { pts: this.ridgeFar, ampPx: 66, baseLift: 58, color: mix2(lowSky, midSky, 0.38), alpha: 0.52 },
      { pts: this.ridgeMid, ampPx: 48, baseLift: 36, color: mix2(lowSky, ridgeTintBase, 0.42), alpha: 0.66 },
      { pts: this.ridgeNear, ampPx: 32, baseLift: 18, color: mix2(midSky, ridgeTintBase, 0.66), alpha: 0.78 }
    ];

    for (const layer of layers) {
      const segs = layer.pts.length - 1;
      ctx.save();
      ctx.fillStyle = rgbStr(layer.color, layer.alpha);
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 4);
      for (let i = 0; i <= segs; i += 1) {
        const x = (i / segs) * width;
        const y = horizonY - layer.baseLift + layer.pts[i]! * layer.ampPx;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(width, horizonY + 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawSwayingPines(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    horizonY: number;
    topSky: RGB;
    windSpeedMph: number;
    windSign: number;
    tSec: number;
    sceneryMode: SceneryMode;
    horizonMode: HorizonConfig['mode'];
    showHorizon: boolean;
  }): void {
    const {
      ctx,
      width,
      height,
      horizonY,
      topSky,
      windSpeedMph,
      windSign,
      tSec,
      sceneryMode,
      horizonMode,
      showHorizon
    } = params;

    if (!showHorizon || horizonMode !== 'generic-lakehouse' || sceneryMode === 'minimal') {
      return;
    }

    const pineColor = scaleRgb(mix2(topSky, { r: 16, g: 22, b: 30 }, 0.78), 0.72);
    const windBend = (0.8 + Math.min(28, windSpeedMph) * 0.28) * windSign;
    const count = sceneryMode === 'skibide' ? this.pines.length : 6;

    ctx.save();
    ctx.fillStyle = rgbStr(pineColor, 0.88);
    for (let i = 0; i < count; i += 1) {
      const p = this.pines[i]!;
      const base = svgToScreen(p.svgX, 218, width, height);
      const h = p.heightSvg * base.scale;
      const w = p.widthSvg * base.scale;
      const sway = Math.sin(tSec * (1.25 + (i % 3) * 0.22) + p.phase) * windBend * 1.4;

      // Two-tier conifer silhouette for softer organic edges
      ctx.beginPath();
      ctx.moveTo(base.x + sway, base.y - h);
      ctx.lineTo(base.x + w * 0.36 + sway * 0.35, base.y - h * 0.42);
      ctx.lineTo(base.x - w * 0.36 + sway * 0.35, base.y - h * 0.42);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(base.x + sway * 0.65, base.y - h * 0.66);
      ctx.lineTo(base.x + w * 0.52, Math.min(horizonY + 2, base.y));
      ctx.lineTo(base.x - w * 0.52, Math.min(horizonY + 2, base.y));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawWaterSurface(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    horizonY: number;
    dt: number;
    tSec: number;
    topSky: RGB;
    midSky: RGB;
    lowSky: RGB;
    accent: RGB;
    sunX: number;
    moonX: number;
    elevationDeg: number;
    dayWeight: number;
    twilightWeight: number;
    nightWeight: number;
    windSpeedMph: number;
    condition: WeatherCondition;
    precipIntensity: number;
    horizonMode: HorizonConfig['mode'];
    showHorizon: boolean;
    sceneryMode: SceneryMode;
  }): void {
    const {
      ctx,
      width,
      height,
      horizonY,
      dt,
      tSec,
      topSky,
      midSky,
      lowSky,
      accent,
      sunX,
      moonX,
      elevationDeg,
      dayWeight,
      twilightWeight,
      nightWeight,
      windSpeedMph,
      condition,
      precipIntensity,
      horizonMode,
      showHorizon,
      sceneryMode
    } = params;

    const waterH = Math.max(1, height - horizonY);
    const stormDark = condition === 'storm' ? 0.62 : condition === 'rain' ? 0.78 : 1;

    // 1. Mirror sky gradient tinted deeper as water recedes toward the viewer
    const waterGrad = ctx.createLinearGradient(0, horizonY, 0, height);
    waterGrad.addColorStop(0, rgbStr(scaleRgb(lowSky, 0.72 * stormDark), 0.96));
    waterGrad.addColorStop(0.28, rgbStr(scaleRgb(mix2(midSky, topSky, 0.45), 0.56 * stormDark), 0.98));
    waterGrad.addColorStop(0.7, rgbStr(scaleRgb(topSky, 0.34 * stormDark), 0.99));
    // Dark foreground anchor keeps bottom MarketTicker and ADS-B readout strongly legible
    waterGrad.addColorStop(1, rgbStr(scaleRgb(topSky, 0.22 * stormDark), 1));
    ctx.fillStyle = waterGrad;
    ctx.fillRect(0, horizonY, width, waterH);

    // Subtle crisp waterline sheen right at the horizon seam
    ctx.fillStyle = rgbStr(mix2(lowSky, { r: 244, g: 236, b: 220 }, 0.35), 0.22 * stormDark);
    ctx.fillRect(0, horizonY, width, 1.5);

    // 2. Gentle horizontal reflected sky ripple bands
    const waveSpeed = 0.7 + windSpeedMph * 0.08;
    const rippleCount = sceneryMode === 'minimal' ? 8 : sceneryMode === 'skibide' ? 24 : 16;
    ctx.save();
    for (let i = 0; i < rippleCount; i += 1) {
      const f = (i + 1) / (rippleCount + 1);
      const y = horizonY + f * f * waterH * 0.88;
      const sway = Math.sin(tSec * waveSpeed + i * 1.35) * (14 + windSpeedMph * 1.2);
      const barW = width * (0.22 + (i % 4) * 0.08);
      const bx = (((i * 0.29) % 1) * width) + sway - barW * 0.5;
      const alpha = (1 - f * 0.65) * 0.095 * stormDark;
      ctx.fillStyle = rgbStr(mix2(lowSky, { r: 240, g: 238, b: 232 }, 0.4), alpha);
      ctx.fillRect(bx, y, barW, 1 + f * 1.4);
    }
    ctx.restore();

    // 3. Sun or Moon specular glitter column across the lake
    const isDaySide = elevationDeg > -6;
    const lightX = isDaySide ? sunX : moonX;
    const glitterVis =
      condition === 'storm' || condition === 'overcast'
        ? 0.14
        : isDaySide
          ? clamp01((elevationDeg + 6) / 14) * 0.9
          : 0.65;
    const glitterColor: RGB = isDaySide
      ? twilightWeight > 0.25
        ? { r: 252, g: 198, b: 122 }
        : { r: 252, g: 244, b: 222 }
      : { r: 214, g: 228, b: 244 };

    const spreadFactor = 1 + Math.min(24, windSpeedMph) * 0.045;
    const glitterCount =
      sceneryMode === 'minimal' ? 14 : sceneryMode === 'skibide' ? this.glitterBars.length : 28;

    ctx.save();
    for (let i = 0; i < glitterCount; i += 1) {
      const bar = this.glitterBars[i]!;
      const y = horizonY + bar.yFrac * waterH;
      const shimmer = 0.45 + 0.55 * Math.sin(tSec * (bar.speed * waveSpeed) + bar.offsetSeed);
      const w = bar.baseWidth * spreadFactor * (0.7 + shimmer * 0.45);
      const dx = Math.sin(tSec * 1.15 + bar.offsetSeed * 1.7) * (8 + bar.yFrac * 24) * spreadFactor * 0.5;
      const alpha = glitterVis * shimmer * (1 - bar.yFrac * 0.62) * (isDaySide ? 0.34 : 0.24);
      const h = 1.2 + bar.yFrac * 2.0;

      const g = ctx.createLinearGradient(lightX + dx - w * 0.5, y, lightX + dx + w * 0.5, y);
      g.addColorStop(0, rgbStr(glitterColor, 0));
      g.addColorStop(0.5, rgbStr(glitterColor, alpha));
      g.addColorStop(1, rgbStr(glitterColor, 0));
      ctx.fillStyle = g;
      ctx.fillRect(lightX + dx - w * 0.5, y, w, h);
    }
    ctx.restore();

    // 4. Swaying warm lakehouse window reflections anchored to SVG glazing coords
    if (showHorizon && horizonMode === 'generic-lakehouse') {
      const glowStrength = clamp01((22 - elevationDeg) / 22);
      const baseRefAlpha =
        glowStrength * (0.28 * dayWeight + 0.52 * twilightWeight + 0.62 * nightWeight);
      if (baseRefAlpha > 0.04) {
        const slices = sceneryMode === 'minimal' ? 5 : sceneryMode === 'skibide' ? 12 : 8;
        ctx.save();
        for (const win of LAKEHOUSE_WINDOW_ANCHORS) {
          const left = svgToScreen(win.svgX, 0, width, height);
          const right = svgToScreen(win.svgX + win.svgW, 0, width, height);
          const center = (left.x + right.x) * 0.5;
          const winW = right.x - left.x;
          const color = win.warmth === 'gold' ? { r: 246, g: 204, b: 132 } : accent;

          for (let s = 0; s < slices; s += 1) {
            const frac = (s + 0.4) / slices;
            const y = horizonY + 5 + frac * Math.min(waterH * 0.68, 128);
            const wobble =
              Math.sin(tSec * (1.8 + windSpeedMph * 0.09) + s * 1.1 + center * 0.02) *
              (2.5 + frac * 10);
            const sliceW = winW * (0.95 - frac * 0.34);
            const alpha =
              baseRefAlpha *
              win.weight *
              (1 - frac * 0.82) *
              (0.75 + 0.25 * Math.sin(tSec * 2.4 + s * 1.7));

            ctx.fillStyle = rgbStr(color, alpha * 0.68);
            ctx.beginPath();
            ctx.roundRect(
              center + wobble - sliceW * 0.5,
              y,
              sliceW,
              1.6 + frac * 1.5,
              2
            );
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }

    // 5. Expanding concentric raindrop ripples across the lake during rain/storm
    if ((condition === 'rain' || condition === 'storm') && sceneryMode !== 'minimal') {
      const intensity = Math.max(0.3, precipIntensity);
      const activeRipples = Math.floor(
        this.ripples.length * intensity * (sceneryMode === 'skibide' ? 1.0 : 0.72)
      );

      ctx.save();
      for (let i = 0; i < activeRipples; i += 1) {
        const rip = this.ripples[i]!;
        rip.age += dt;
        if (rip.age >= rip.life) {
          rip.age = 0;
          rip.x = (rip.x + 0.371 + Math.random() * 0.14) % 1;
          rip.y = 0.06 + Math.random() * 0.78;
        }
        const p = rip.age / rip.life;
        const rx = 2 + p * rip.maxRx * (0.65 + rip.y * 0.75);
        const ry = rx * 0.26;
        const alpha = (1 - p) * 0.32 * (0.6 + rip.y * 0.4);
        ctx.strokeStyle = `rgba(220, 232, 246, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(rip.x * width, horizonY + rip.y * waterH, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6. Calm bottom foreground vignette preserving MarketTicker & ADS-B WCAG contrast
    const vignetteTop = Math.max(horizonY, height - 118);
    const vig = ctx.createLinearGradient(0, vignetteTop, 0, height);
    vig.addColorStop(0, 'rgba(12, 16, 22, 0)');
    vig.addColorStop(0.65, 'rgba(12, 16, 22, 0.32)');
    vig.addColorStop(1, 'rgba(10, 14, 20, 0.56)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, vignetteTop, width, height - vignetteTop);
  }
}
