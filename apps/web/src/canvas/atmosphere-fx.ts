import type { SceneryMode, WeatherCondition } from '@lakehouse/core';
import { clamp01, rgbStr } from './geometry';

interface BoltSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
}

interface RainDrop {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
  depth: number; // 0 = distant mist, 1 = close foreground
}

interface SnowFlake {
  x: number;
  y: number;
  r: number;
  speed: number;
  driftOffset: number;
  alpha: number;
  depth: number;
}

interface GodRay {
  angleOffset: number;
  widthRad: number;
  lengthMul: number;
  phase: number;
  speed: number;
}

function generateBoltSegments(
  startX: number,
  startY: number,
  endY: number
): BoltSegment[] {
  const segments: BoltSegment[] = [];
  const steps = 11;
  const dy = (endY - startY) / steps;
  let cx = startX;
  let cy = startY;

  for (let i = 0; i < steps; i += 1) {
    const nx = cx + (Math.random() - 0.5) * 68;
    const ny = cy + dy * (0.82 + Math.random() * 0.36);
    segments.push({
      x1: cx,
      y1: cy,
      x2: nx,
      y2: Math.min(endY, ny),
      width: 2.8 - (i / steps) * 1.4
    });

    // 2 to 4 crisp secondary branching forks
    if (i >= 2 && i <= 8 && Math.random() < 0.45) {
      let fx = nx;
      let fy = ny;
      const forkDir = Math.random() < 0.5 ? -1 : 1;
      const forkSteps = 2 + Math.floor(Math.random() * 3);
      for (let f = 0; f < forkSteps; f += 1) {
        const fnx = fx + forkDir * (18 + Math.random() * 34);
        const fny = fy + dy * (0.55 + Math.random() * 0.35);
        segments.push({
          x1: fx,
          y1: fy,
          x2: fnx,
          y2: Math.min(endY, fny),
          width: Math.max(0.8, 1.5 - f * 0.35)
        });
        fx = fnx;
        fy = fny;
      }
    }

    cx = nx;
    cy = ny;
    if (cy >= endY) break;
  }

  return segments;
}

export class AtmosphereFx {
  private readonly rays: GodRay[];
  private readonly rain: RainDrop[];
  private readonly snow: SnowFlake[];

  private lightningFlash = 0;
  private nextLightningMs = 0;
  private activeBolt: BoltSegment[] = [];
  private boltOriginX = 0;
  private boltOriginY = 0;
  private boltLife = 0;

  constructor() {
    this.rays = Array.from({ length: 6 }, (_, i) => ({
      angleOffset: -0.62 + i * 0.25,
      widthRad: 0.045 + (i % 3) * 0.022,
      lengthMul: 0.72 + (i % 2) * 0.26,
      phase: i * 1.37,
      speed: 0.22 + (i % 3) * 0.08
    }));

    this.rain = Array.from({ length: 240 }, (_, i) => {
      const depth = i % 3 === 0 ? 0.42 : i % 3 === 1 ? 0.72 : 1.0;
      return {
        x: ((i * 71.1) % 1000) / 1000,
        y: ((i * 149.3) % 1000) / 1000,
        len: (12 + (i % 5) * 4) * depth,
        speed: (410 + (i % 6) * 75) * (0.68 + depth * 0.48),
        alpha: (0.14 + (i % 4) * 0.07) * depth,
        depth
      };
    });

    this.snow = Array.from({ length: 165 }, (_, i) => {
      const depth = 0.42 + (i % 4) * 0.2;
      return {
        x: ((i * 93.7) % 1000) / 1000,
        y: ((i * 167.9) % 1000) / 1000,
        r: (1.1 + (i % 4) * 0.55) * depth,
        speed: (22 + (i % 5) * 9) * (0.65 + depth * 0.5),
        driftOffset: i * 0.9,
        alpha: (0.28 + (i % 4) * 0.14) * depth,
        depth
      };
    });

    this.nextLightningMs = performance.now() + 4500;
  }

  getLightningFlash(): number {
    return this.lightningFlash;
  }

  updateLightning(
    now: number,
    dt: number,
    active: boolean,
    width: number,
    horizonY: number,
    sceneryMode: SceneryMode
  ): void {
    if (!active) {
      this.lightningFlash = 0;
      this.boltLife = 0;
      this.activeBolt = [];
      return;
    }

    if (now >= this.nextLightningMs) {
      this.lightningFlash = sceneryMode === 'skibide' ? 0.72 : 0.48;
      this.boltLife = 0.34;
      this.boltOriginX = width * (0.18 + Math.random() * 0.64);
      this.boltOriginY = horizonY * (0.18 + Math.random() * 0.14);
      this.activeBolt = generateBoltSegments(
        this.boltOriginX,
        this.boltOriginY,
        horizonY * (0.94 + Math.random() * 0.06)
      );
      const minGap = sceneryMode === 'skibide' ? 2800 : 4800;
      const spread = sceneryMode === 'skibide' ? 4200 : 6800;
      this.nextLightningMs = now + minGap + Math.random() * spread;
    }

    if (this.lightningFlash > 0.005) {
      this.lightningFlash *= Math.pow(0.06, dt);
    } else {
      this.lightningFlash = 0;
    }

    if (this.boltLife > 0) {
      this.boltLife = Math.max(0, this.boltLife - dt);
    }
  }

  drawGodRays(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    horizonY: number;
    sunX: number;
    sunY: number;
    elevationDeg: number;
    twilightWeight: number;
    condition: WeatherCondition;
    sceneryMode: SceneryMode;
    tSec: number;
  }): void {
    const {
      ctx,
      width,
      height,
      horizonY,
      sunX,
      sunY,
      elevationDeg,
      twilightWeight,
      condition,
      sceneryMode,
      tSec
    } = params;

    if (sceneryMode === 'minimal') return;
    if (elevationDeg <= -2 || condition === 'storm' || condition === 'overcast' || condition === 'fog') {
      return;
    }

    // Peak crepuscular shafts during golden hour & partly cloudy skies
    const goldenBoost = 0.45 + twilightWeight * 0.85;
    const elevFade = clamp01((elevationDeg + 2) / 10);
    const rainDamp = condition === 'rain' ? 0.3 : 1;
    const baseAlpha = sceneryMode === 'skibide' ? 0.135 : 0.068;
    const strength = baseAlpha * goldenBoost * elevFade * rainDamp;
    if (strength < 0.01) return;

    const rayColor =
      twilightWeight > 0.25
        ? { r: 252, g: 204, b: 132 }
        : { r: 250, g: 244, b: 226 };
    const maxLen = Math.hypot(width, height) * 0.78;
    const baseAngle = Math.PI * 0.5 + (width * 0.5 - sunX) / Math.max(width, 1) * 0.42;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, horizonY + 8);
    ctx.clip();
    ctx.globalCompositeOperation = 'screen';

    for (const ray of this.rays) {
      const shimmer = 0.62 + 0.38 * Math.sin(tSec * ray.speed + ray.phase);
      const a = strength * shimmer;
      const angle = baseAngle + ray.angleOffset + Math.sin(tSec * 0.08 + ray.phase) * 0.04;
      const len = maxLen * ray.lengthMul;

      const x1 = sunX + Math.cos(angle - ray.widthRad) * len;
      const y1 = sunY + Math.sin(angle - ray.widthRad) * len;
      const x2 = sunX + Math.cos(angle + ray.widthRad) * len;
      const y2 = sunY + Math.sin(angle + ray.widthRad) * len;

      const g = ctx.createRadialGradient(sunX, sunY, 18, sunX, sunY, len);
      g.addColorStop(0, rgbStr(rayColor, a * 1.15));
      g.addColorStop(0.38, rgbStr(rayColor, a * 0.56));
      g.addColorStop(1, rgbStr(rayColor, 0));

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  drawLightning(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    sceneryMode: SceneryMode
  ): void {
    if (this.lightningFlash > 0.01) {
      ctx.fillStyle = `rgba(214, 228, 252, ${(this.lightningFlash * 0.28).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }

    if (sceneryMode === 'minimal' || this.boltLife <= 0 || this.activeBolt.length === 0) {
      return;
    }

    const alpha = clamp01(this.boltLife / 0.28);

    // Localized radial bloom where the bolt leaves the cloud bank
    ctx.save();
    const glow = ctx.createRadialGradient(
      this.boltOriginX,
      this.boltOriginY,
      4,
      this.boltOriginX,
      this.boltOriginY,
      220
    );
    glow.addColorStop(0, `rgba(232, 242, 255, ${(alpha * 0.55).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(200, 222, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(this.boltOriginX, this.boltOriginY, 220, 0, Math.PI * 2);
    ctx.fill();

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer electric blue-white glow stroke
    ctx.strokeStyle = `rgba(176, 212, 255, ${(alpha * 0.58).toFixed(3)})`;
    for (const seg of this.activeBolt) {
      ctx.lineWidth = seg.width * 3.1;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }

    // Crisp hot core
    ctx.strokeStyle = `rgba(248, 252, 255, ${(alpha * 0.96).toFixed(3)})`;
    for (const seg of this.activeBolt) {
      ctx.lineWidth = seg.width;
      ctx.beginPath();
      ctx.moveTo(seg.x1, seg.y1);
      ctx.lineTo(seg.x2, seg.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawPrecipitation(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    dt: number;
    now: number;
    tSec: number;
    condition: WeatherCondition;
    precipIntensity: number;
    windSpeedMph: number;
    windSign: number;
    windPxSec: number;
    sceneryMode: SceneryMode;
  }): void {
    const {
      ctx,
      width,
      height,
      dt,
      now,
      tSec,
      condition,
      precipIntensity,
      windSpeedMph,
      windSign,
      windPxSec,
      sceneryMode
    } = params;

    if (condition === 'rain' || condition === 'storm') {
      const intensity = Math.max(0.28, precipIntensity);
      const poolMul = sceneryMode === 'minimal' ? 0.65 : sceneryMode === 'skibide' ? 1.0 : 0.85;
      const activeCount = Math.floor(this.rain.length * intensity * poolMul);
      const slant = Math.max(-0.42, Math.min(0.42, windSpeedMph * 0.016 * windSign));

      // Draw back and front depth layers for parallax richness
      for (const layerPass of [0, 1]) {
        const isFront = layerPass === 1;
        ctx.strokeStyle = isFront
          ? 'rgba(218, 232, 246, 0.34)'
          : 'rgba(196, 214, 232, 0.16)';
        ctx.lineWidth = isFront ? 1.25 : 0.85;
        ctx.beginPath();
        for (let i = 0; i < activeCount; i += 1) {
          const drop = this.rain[i]!;
          if ((drop.depth > 0.7) !== isFront) continue;
          drop.y += (drop.speed * dt) / Math.max(height, 1);
          drop.x += (drop.speed * slant * dt) / Math.max(width, 1);
          if (drop.y > 1.04) {
            drop.y = -0.05;
            drop.x = ((i * 71.1 + now * 0.017) % 1000) / 1000;
          }
          if (drop.x > 1.05) drop.x -= 1.1;
          if (drop.x < -0.05) drop.x += 1.1;
          const x1 = drop.x * width;
          const y1 = drop.y * height;
          ctx.moveTo(x1, y1);
          ctx.lineTo(x1 + drop.len * slant, y1 + drop.len);
        }
        ctx.stroke();
      }
      return;
    }

    if (condition === 'snow') {
      const intensity = Math.max(0.28, precipIntensity);
      const poolMul = sceneryMode === 'minimal' ? 0.6 : sceneryMode === 'skibide' ? 1.0 : 0.82;
      const activeCount = Math.floor(this.snow.length * intensity * poolMul);

      for (let i = 0; i < activeCount; i += 1) {
        const flake = this.snow[i]!;
        flake.y += (flake.speed * dt) / Math.max(height, 1);
        flake.x +=
          ((Math.sin(tSec * 0.9 + flake.driftOffset) * 16 + windPxSec * 0.45) * dt) /
          Math.max(width, 1);
        if (flake.y > 1.03) {
          flake.y = -0.03;
          flake.x = ((i * 93.7 + now * 0.011) % 1000) / 1000;
        }
        if (flake.x > 1.04) flake.x -= 1.08;
        if (flake.x < -0.04) flake.x += 1.08;
        ctx.fillStyle = `rgba(242, 246, 250, ${flake.alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(flake.x * width, flake.y * height, flake.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
