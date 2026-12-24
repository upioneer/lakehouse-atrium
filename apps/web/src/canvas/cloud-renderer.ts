import type { RGB, SceneryMode, ThemeId, WeatherCondition } from '@lakehouse/core';
import { clamp01, mix2, mulberry32, rgbStr, scaleRgb } from './geometry';

interface CloudBank {
  x: number;
  y: number;
  width: number;
  height: number;
  speedMul: number;
  opacity: number;
  depth: number; // 0 = distant, 1 = foreground
  spriteIndex: number;
}

interface CirrusWisp {
  x: number;
  y: number;
  len: number;
  thickness: number;
  speedMul: number;
  alpha: number;
  tilt: number;
  curve: number;
}

interface MistRibbon {
  x: number;
  yOffset: number; // fraction of sky height above shoreline
  width: number;
  height: number;
  speedMul: number;
  alpha: number;
}

interface CloudSprite {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

interface PuffSeed {
  ox: number; // normalized [-0.5, 0.5]
  oy: number; // normalized [-0.5, 0.5]
  r: number; // fraction of sprite height
  layer: 'under' | 'mid' | 'crown';
}

function buildPuffLayout(seed: number, puffCount: number): PuffSeed[] {
  const rng = mulberry32(seed);
  const puffs: PuffSeed[] = [];

  // Broad flat base underbelly so cumulus clouds sit naturally on a condensation level
  const baseCount = Math.max(5, Math.floor(puffCount * 0.4));
  for (let i = 0; i < baseCount; i += 1) {
    const t = baseCount === 1 ? 0 : i / (baseCount - 1) - 0.5;
    puffs.push({
      ox: t * 0.72 + (rng() - 0.5) * 0.08,
      oy: 0.16 + rng() * 0.1,
      r: 0.24 + rng() * 0.1,
      layer: 'under'
    });
  }

  // Volumetric mid-body lobes
  const midCount = Math.max(6, Math.floor(puffCount * 0.36));
  for (let i = 0; i < midCount; i += 1) {
    const t = (rng() - 0.5) * 0.74;
    const arch = 1 - Math.abs(t) * 1.45;
    puffs.push({
      ox: t,
      oy: 0.03 - arch * 0.16 + (rng() - 0.5) * 0.08,
      r: 0.22 + Math.max(0, arch) * 0.13 + rng() * 0.06,
      layer: 'mid'
    });
  }

  // Sculpted sunlit upper crowns concentrated near the center
  const crownCount = Math.max(4, puffCount - baseCount - midCount);
  for (let i = 0; i < crownCount; i += 1) {
    const t = (rng() - 0.5) * 0.52;
    const arch = 1 - Math.abs(t) * 1.9;
    puffs.push({
      ox: t,
      oy: -0.14 - Math.max(0, arch) * 0.18 + (rng() - 0.5) * 0.06,
      r: 0.16 + Math.max(0, arch) * 0.14 + rng() * 0.05,
      layer: 'crown'
    });
  }

  return puffs;
}

function paintCloudSprite(
  puffs: PuffSeed[],
  shadowColor: RGB,
  midColor: RGB,
  rimColor: RGB,
  sunDirX: number,
  sunDirY: number,
  spriteW: number,
  spriteH: number
): CloudSprite {
  const canvas = document.createElement('canvas');
  canvas.width = spriteW;
  canvas.height = spriteH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return { canvas, w: spriteW, h: spriteH };

  const cx = spriteW * 0.5;
  const cy = spriteH * 0.54;
  const innerW = spriteW * 0.56;
  const innerH = spriteH * 0.44;

  // Pass 1: Deep shaded underbelly away from the sun
  for (const p of puffs) {
    if (p.layer !== 'under') continue;
    const x = cx + p.ox * innerW - sunDirX * 6;
    const y = cy + p.oy * innerH + 6;
    const r = p.r * innerH;
    const g = ctx.createRadialGradient(x, y - r * 0.15, r * 0.1, x, y, r * 1.32);
    g.addColorStop(0, rgbStr(shadowColor, 0.72));
    g.addColorStop(0.55, rgbStr(shadowColor, 0.34));
    g.addColorStop(1, rgbStr(shadowColor, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.32, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pass 2: Volumetric mid clusters
  for (const p of puffs) {
    if (p.layer !== 'mid') continue;
    const x = cx + p.ox * innerW;
    const y = cy + p.oy * innerH;
    const r = p.r * innerH;
    const hx = x + sunDirX * r * 0.35;
    const hy = y + sunDirY * r * 0.32;
    const g = ctx.createRadialGradient(hx, hy, r * 0.08, x, y, r * 1.24);
    g.addColorStop(0, rgbStr(mix2(midColor, rimColor, 0.32), 0.76));
    g.addColorStop(0.52, rgbStr(midColor, 0.44));
    g.addColorStop(0.84, rgbStr(shadowColor, 0.16));
    g.addColorStop(1, rgbStr(shadowColor, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Pass 3: Sun-lit upper towers and warm silver-lining rims
  for (const p of puffs) {
    if (p.layer !== 'crown') continue;
    const x = cx + p.ox * innerW;
    const y = cy + p.oy * innerH;
    const r = p.r * innerH;
    const hx = x + sunDirX * r * 0.48;
    const hy = y + sunDirY * r * 0.45;
    const g = ctx.createRadialGradient(hx, hy, r * 0.05, x, y, r * 1.18);
    g.addColorStop(0, rgbStr(rimColor, 0.92));
    g.addColorStop(0.42, rgbStr(mix2(rimColor, midColor, 0.48), 0.6));
    g.addColorStop(0.8, rgbStr(midColor, 0.18));
    g.addColorStop(1, rgbStr(midColor, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.18, 0, Math.PI * 2);
    ctx.fill();
  }

  // Guarantee zero hard rectangular canvas edges via soft elliptical feather mask
  ctx.save();
  ctx.globalCompositeOperation = 'destination-in';
  ctx.translate(spriteW * 0.5, spriteH * 0.5);
  ctx.scale(1, spriteH / spriteW);
  const maskR = spriteW * 0.48;
  const mask = ctx.createRadialGradient(0, 0, maskR * 0.76, 0, 0, maskR);
  mask.addColorStop(0, 'rgba(255, 255, 255, 1)');
  mask.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = mask;
  ctx.beginPath();
  ctx.arc(0, 0, maskR, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  return { canvas, w: spriteW, h: spriteH };
}

export interface CloudRenderParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  horizonY: number;
  dt: number;
  windPxSec: number;
  windSign: number;
  theme: ThemeId;
  condition: WeatherCondition;
  cloudCoverPct: number;
  elevationDeg: number;
  dayWeight: number;
  twilightWeight: number;
  nightWeight: number;
  sunX: number;
  sunY: number;
  sceneryMode: SceneryMode;
  lightningFlash: number;
}

export class CloudRenderer {
  private readonly banks: CloudBank[];
  private readonly cirrus: CirrusWisp[];
  private readonly mist: MistRibbon[];
  private readonly puffLayouts: PuffSeed[][];
  private sprites: CloudSprite[] = [];
  private cacheKey = '';

  constructor() {
    this.puffLayouts = [
      buildPuffLayout(1013, 18),
      buildPuffLayout(2087, 22),
      buildPuffLayout(3511, 20),
      buildPuffLayout(4909, 25),
      buildPuffLayout(6197, 17),
      buildPuffLayout(7823, 24)
    ];

    const rng = mulberry32(9917);
    this.banks = Array.from({ length: 10 }, (_, i) => {
      const depth = i < 4 ? 0.35 + rng() * 0.25 : 0.65 + rng() * 0.35;
      return {
        x: ((i * 0.145) % 1.36) - 0.18,
        // Keep mid/lower sky rich while protecting top HUD typography from dense occlusion
        y: 0.26 + (i % 4) * 0.088 + (rng() - 0.5) * 0.03,
        width: (280 + rng() * 220) * (0.78 + depth * 0.36),
        height: (92 + rng() * 58) * (0.75 + depth * 0.38),
        speedMul: 0.36 + depth * 0.58,
        opacity: 0.34 + depth * 0.28,
        depth,
        spriteIndex: i % this.puffLayouts.length
      };
    });

    this.cirrus = Array.from({ length: 7 }, (_, i) => ({
      x: ((i * 0.19) % 1.4) - 0.2,
      y: 0.09 + (i % 3) * 0.065 + (rng() - 0.5) * 0.025,
      len: 210 + rng() * 240,
      thickness: 14 + rng() * 14,
      speedMul: 0.18 + rng() * 0.14,
      alpha: 0.12 + rng() * 0.1,
      tilt: (rng() - 0.5) * 0.11,
      curve: (rng() - 0.5) * 26
    }));

    this.mist = Array.from({ length: 5 }, (_, i) => ({
      x: ((i * 0.24) % 1.4) - 0.2,
      yOffset: 0.04 + (i % 3) * 0.055,
      width: 380 + rng() * 260,
      height: 44 + rng() * 34,
      speedMul: 0.22 + rng() * 0.2,
      alpha: 0.11 + rng() * 0.09
    }));
  }

  private getCloudPalette(params: CloudRenderParams): {
    shadow: RGB;
    mid: RGB;
    rim: RGB;
  } {
    const { dayWeight, twilightWeight, nightWeight, condition } = params;
    const isStorm = condition === 'storm';
    const isRain = condition === 'rain';
    const isOvercast = condition === 'overcast';

    let shadow: RGB = {
      r: Math.round(28 * nightWeight + 104 * twilightWeight + 148 * dayWeight),
      g: Math.round(36 * nightWeight + 86 * twilightWeight + 162 * dayWeight),
      b: Math.round(54 * nightWeight + 108 * twilightWeight + 186 * dayWeight)
    };
    let mid: RGB = {
      r: Math.round(58 * nightWeight + 188 * twilightWeight + 224 * dayWeight),
      g: Math.round(70 * nightWeight + 144 * twilightWeight + 226 * dayWeight),
      b: Math.round(92 * nightWeight + 142 * twilightWeight + 230 * dayWeight)
    };
    let rim: RGB = {
      r: Math.round(118 * nightWeight + 252 * twilightWeight + 252 * dayWeight),
      g: Math.round(136 * nightWeight + 204 * twilightWeight + 249 * dayWeight),
      b: Math.round(166 * nightWeight + 148 * twilightWeight + 240 * dayWeight)
    };

    if (isStorm) {
      shadow = scaleRgb(mix2(shadow, { r: 24, g: 30, b: 42 }, 0.68), 0.72);
      mid = scaleRgb(mix2(mid, { r: 58, g: 68, b: 84 }, 0.66), 0.78);
      rim = mix2(rim, { r: 146, g: 162, b: 184 }, 0.6);
    } else if (isRain || isOvercast) {
      shadow = mix2(shadow, { r: 62, g: 72, b: 86 }, 0.45);
      mid = mix2(mid, { r: 132, g: 140, b: 152 }, 0.42);
      rim = mix2(rim, { r: 204, g: 208, b: 214 }, 0.35);
    }

    return { shadow, mid, rim };
  }

  private ensureSprites(params: CloudRenderParams): void {
    const elevBucket = Math.round(params.elevationDeg / 2);
    const sunSideBucket = params.sunX >= params.width * 0.5 ? 1 : -1;
    const key = `${params.theme}|${params.condition}|${elevBucket}|${sunSideBucket}`;
    if (key === this.cacheKey && this.sprites.length === this.puffLayouts.length) {
      return;
    }

    this.cacheKey = key;
    const { shadow, mid, rim } = this.getCloudPalette(params);
    const sunDirX = sunSideBucket * 0.55;
    const sunDirY = -0.68;

    this.sprites = this.puffLayouts.map((layout, idx) =>
      paintCloudSprite(
        layout,
        shadow,
        mid,
        rim,
        sunDirX,
        sunDirY,
        540 + (idx % 2) * 90,
        340 + (idx % 3) * 32
      )
    );
  }

  drawHighCirrus(params: CloudRenderParams): void {
    if (params.sceneryMode === 'minimal') return;
    if (params.condition === 'overcast' || params.condition === 'storm') return;

    const { ctx, width, height, dt, windPxSec, windSign, dayWeight, twilightWeight, nightWeight } = params;
    const wispColor: RGB = {
      r: Math.round(138 * nightWeight + 248 * twilightWeight + 246 * dayWeight),
      g: Math.round(156 * nightWeight + 204 * twilightWeight + 245 * dayWeight),
      b: Math.round(182 * nightWeight + 168 * twilightWeight + 242 * dayWeight)
    };
    const count = params.sceneryMode === 'skibide' ? this.cirrus.length : 4;
    const modeBoost = params.sceneryMode === 'skibide' ? 1.35 : 0.9;

    ctx.save();
    for (let i = 0; i < count; i += 1) {
      const wisp = this.cirrus[i]!;
      wisp.x += (windPxSec * wisp.speedMul * dt) / Math.max(width, 1);
      if (wisp.x > 1.35) wisp.x = -0.35;
      if (wisp.x < -0.38) wisp.x = 1.32;

      const x = wisp.x * width;
      const y = wisp.y * height;
      const len = wisp.len * (width / 1920 + 0.35) * 0.8;
      const alpha = wisp.alpha * modeBoost * (0.4 + 0.6 * clamp01(1 - params.cloudCoverPct / 120));

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(wisp.tilt * windSign);

      // Soft staggered gossamer feather puffs for organic high-altitude cirrus
      const featherCount = 5;
      for (let f = 0; f < featherCount; f += 1) {
        const t = f / (featherCount - 1) - 0.5;
        const fx = t * len * 0.72 + Math.sin(f * 2.1 + i) * 14;
        const fy = Math.sin(t * Math.PI) * wisp.curve * 0.5 + (f % 2 === 0 ? -4 : 4);
        const rx = len * (0.28 + (f % 3) * 0.08);
        const puffAlpha = alpha * (0.45 + (1 - Math.abs(t)) * 0.45) * 0.52;

        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate((f - 2) * 0.025 * windSign);
        ctx.scale(1, 0.12 + (f % 2) * 0.03);
        const g = ctx.createRadialGradient(0, 0, rx * 0.06, 0, 0, rx);
        g.addColorStop(0, rgbStr(wispColor, puffAlpha));
        g.addColorStop(0.45, rgbStr(wispColor, puffAlpha * 0.42));
        g.addColorStop(1, rgbStr(wispColor, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  drawCumulusBanks(params: CloudRenderParams): void {
    const {
      ctx,
      width,
      height,
      dt,
      windPxSec,
      cloudCoverPct,
      condition,
      sceneryMode,
      lightningFlash
    } = params;

    this.ensureSprites(params);

    const cloudFactor = Math.max(0.22, cloudCoverPct / 100);
    const maxBanks =
      sceneryMode === 'minimal' ? 5 : sceneryMode === 'skibide' ? this.banks.length : 7;
    const modeOpacity =
      sceneryMode === 'minimal' ? 0.55 : sceneryMode === 'skibide' ? 1.14 : 0.9;
    const stormDensity = condition === 'storm' ? 1.28 : condition === 'overcast' ? 1.18 : 1;

    for (let i = 0; i < maxBanks; i += 1) {
      const bank = this.banks[i]!;
      bank.x += (windPxSec * bank.speedMul * dt) / Math.max(width, 1);
      if (bank.x > 1.32) bank.x = -0.34;
      if (bank.x < -0.36) bank.x = 1.3;

      const sprite = this.sprites[bank.spriteIndex];
      if (!sprite) continue;

      const drawW = bank.width * (width / 1440) * 1.38;
      const drawH = bank.height * (height / 820) * 1.56;
      const cx = bank.x * width;
      const cy = bank.y * height;

      const alpha = Math.min(
        0.92,
        bank.opacity * cloudFactor * modeOpacity * stormDensity
      );

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite.canvas, cx - drawW * 0.5, cy - drawH * 0.54, drawW, drawH);

      // Subtle cloud-underside illumination during lightning discharges
      if (lightningFlash > 0.08 && i % 2 === 0) {
        const lg = ctx.createRadialGradient(
          cx,
          cy + drawH * 0.14,
          4,
          cx,
          cy + drawH * 0.14,
          drawW * 0.42
        );
        lg.addColorStop(0, `rgba(218, 234, 255, ${(lightningFlash * 0.36).toFixed(3)})`);
        lg.addColorStop(1, 'rgba(218, 234, 255, 0)');
        ctx.globalAlpha = 1;
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(cx, cy + drawH * 0.14, drawW * 0.42, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawValleyMist(params: CloudRenderParams): void {
    const {
      ctx,
      width,
      horizonY,
      dt,
      windPxSec,
      condition,
      sceneryMode,
      dayWeight,
      twilightWeight,
      nightWeight
    } = params;

    if (sceneryMode === 'minimal' && condition !== 'fog') return;

    const fogBoost =
      condition === 'fog' ? 2.4 : condition === 'rain' || condition === 'storm' ? 1.35 : 1;
    const modeBoost = sceneryMode === 'skibide' ? 1.35 : 0.85;
    const mistColor: RGB = {
      r: Math.round(112 * nightWeight + 234 * twilightWeight + 232 * dayWeight),
      g: Math.round(128 * nightWeight + 196 * twilightWeight + 236 * dayWeight),
      b: Math.round(152 * nightWeight + 178 * twilightWeight + 240 * dayWeight)
    };

    if (condition === 'fog') {
      const fogGrad = ctx.createLinearGradient(0, horizonY - 170, 0, horizonY + 40);
      fogGrad.addColorStop(0, rgbStr(mistColor, 0));
      fogGrad.addColorStop(0.58, rgbStr(mistColor, 0.34));
      fogGrad.addColorStop(1, rgbStr(mistColor, 0.12));
      ctx.fillStyle = fogGrad;
      ctx.fillRect(0, horizonY - 170, width, 210);
    }

    for (const m of this.mist) {
      m.x += (windPxSec * m.speedMul * dt) / Math.max(width, 1);
      if (m.x > 1.36) m.x = -0.36;
      if (m.x < -0.38) m.x = 1.34;

      const cx = m.x * width;
      const cy = horizonY - m.yOffset * horizonY;
      const rx = (m.width * width) / 1600;
      const ry = m.height;
      const alpha = Math.min(0.42, m.alpha * fogBoost * modeBoost);

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / Math.max(rx, 1));
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rx);
      g.addColorStop(0, rgbStr(mistColor, alpha));
      g.addColorStop(0.52, rgbStr(mistColor, alpha * 0.42));
      g.addColorStop(1, rgbStr(mistColor, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
}
