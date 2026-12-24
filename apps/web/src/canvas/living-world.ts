import type { HorizonConfig, IssState, SceneryMode, WeatherCondition } from '@lakehouse/core';
import { LAKEHOUSE_CHIMNEY_SVG, clamp01, rgbStr, svgToScreen } from './geometry';

interface BirdMember {
  ox: number;
  oy: number;
  scale: number;
  flapPhase: number;
  flapSpeed: number;
}

interface BirdFlock {
  x: number;
  y: number;
  speed: number;
  dir: 1 | -1;
  bobPhase: number;
  members: BirdMember[];
}

interface Firefly {
  baseX: number; // normalized [0, 1]
  baseYOffset: number; // px relative to shoreline
  radius: number;
  pulsePhase: number;
  pulseSpeed: number;
  driftPhase: number;
  driftAmpX: number;
  driftAmpY: number;
}

interface ShootingStar {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  life: number;
  tailLen: number;
}

interface SmokePuff {
  x: number; // offset from chimney px
  y: number; // offset above chimney px
  r: number;
  age: number;
  life: number;
  driftSeed: number;
}

function createFlock(idx: number, memberCount: number): BirdFlock {
  const dir: 1 | -1 = idx % 2 === 0 ? 1 : -1;
  const members: BirdMember[] = [];
  for (let m = 0; m < memberCount; m += 1) {
    // Soft V / echelon formation with natural spacing jitter
    const side = m === 0 ? 0 : m % 2 === 1 ? -1 : 1;
    const rank = Math.ceil(m / 2);
    members.push({
      ox: -dir * rank * (13 + (m % 3) * 3),
      oy: side * rank * (6.5 + (m % 2) * 2.5),
      scale: 0.78 + ((idx + m) % 3) * 0.16,
      flapPhase: m * 0.85 + idx * 1.4,
      flapSpeed: 4.8 + (m % 4) * 0.55
    });
  }
  return {
    x: idx * 0.34 - 0.12,
    y: 0.24 + (idx % 3) * 0.11,
    speed: 0.014 + (idx % 3) * 0.0045,
    dir,
    bobPhase: idx * 1.9,
    members
  };
}

export class LivingWorld {
  private readonly flocks: BirdFlock[];
  private readonly fireflies: Firefly[];
  private readonly smoke: SmokePuff[];
  private shootingStar: ShootingStar = {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    age: 0,
    life: 0.9,
    tailLen: 95
  };
  private nextStarMs = performance.now() + 9000;

  constructor() {
    this.flocks = [
      createFlock(0, 7),
      createFlock(1, 6),
      createFlock(2, 9),
      createFlock(3, 11)
    ];

    this.fireflies = Array.from({ length: 48 }, (_, i) => ({
      baseX: 0.04 + ((i * 0.193) % 0.92),
      baseYOffset: -84 + (i % 9) * 14,
      radius: 1.4 + (i % 3) * 0.65,
      pulsePhase: i * 1.17,
      pulseSpeed: 1.15 + (i % 5) * 0.32,
      driftPhase: i * 0.73,
      driftAmpX: 14 + (i % 4) * 9,
      driftAmpY: 6 + (i % 3) * 5
    }));

    this.smoke = Array.from({ length: 24 }, (_, i) => ({
      x: 0,
      y: 0,
      r: 5,
      age: (i / 24) * 6.5,
      life: 6.5,
      driftSeed: i * 1.31
    }));
  }

  drawBirds(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    dt: number;
    tSec: number;
    elevationDeg: number;
    condition: WeatherCondition;
    sceneryMode: SceneryMode;
  }): void {
    const { ctx, width, height, dt, tSec, elevationDeg, condition, sceneryMode } = params;
    if (sceneryMode === 'minimal') return;
    if (elevationDeg <= -2 || condition === 'storm') return;

    const fadeIn = clamp01((elevationDeg + 2) / 6);
    const rainDamp = condition === 'rain' ? 0.35 : condition === 'fog' ? 0.45 : 1;
    const flockCount = sceneryMode === 'skibide' ? this.flocks.length : 2;
    const color =
      elevationDeg < 12
        ? { r: 38, g: 32, b: 36 }
        : { r: 34, g: 42, b: 54 };

    ctx.save();
    ctx.strokeStyle = rgbStr(color, 0.76 * fadeIn * rainDamp);
    ctx.lineCap = 'round';

    for (let f = 0; f < flockCount; f += 1) {
      const flock = this.flocks[f]!;
      flock.x += flock.dir * flock.speed * dt;
      if (flock.dir === 1 && flock.x > 1.18) {
        flock.x = -0.18;
        flock.y = 0.22 + ((f * 0.13 + Math.random() * 0.14) % 0.34);
      } else if (flock.dir === -1 && flock.x < -0.18) {
        flock.x = 1.18;
        flock.y = 0.22 + ((f * 0.13 + Math.random() * 0.14) % 0.34);
      }

      const cx = flock.x * width;
      const cy = flock.y * height + Math.sin(tSec * 0.55 + flock.bobPhase) * 10;

      for (const m of flock.members) {
        const bx = cx + m.ox;
        const by = cy + m.oy;
        const flap = Math.sin(tSec * m.flapSpeed + m.flapPhase);
        const span = 6.2 * m.scale;
        const wingY = flap * 4.2 * m.scale;

        ctx.lineWidth = Math.max(1.1, 1.45 * m.scale);
        ctx.beginPath();
        ctx.moveTo(bx - span, by - wingY);
        ctx.quadraticCurveTo(bx - span * 0.35, by - wingY * 0.55 - 1.2, bx, by);
        ctx.quadraticCurveTo(bx + span * 0.35, by - wingY * 0.55 - 1.2, bx + span, by - wingY);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  drawChimneySmoke(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    dt: number;
    tSec: number;
    tempF: number;
    condition: WeatherCondition;
    windPxSec: number;
    dayWeight: number;
    twilightWeight: number;
    nightWeight: number;
    sceneryMode: SceneryMode;
    horizonMode: HorizonConfig['mode'];
    showHorizon: boolean;
  }): void {
    const {
      ctx,
      width,
      height,
      dt,
      tSec,
      tempF,
      condition,
      windPxSec,
      dayWeight,
      twilightWeight,
      nightWeight,
      sceneryMode,
      horizonMode,
      showHorizon
    } = params;

    if (!showHorizon || horizonMode !== 'generic-lakehouse' || sceneryMode === 'minimal') {
      return;
    }

    const shouldSmoke =
      tempF < 58 || condition === 'snow' || sceneryMode === 'skibide';
    if (!shouldSmoke) return;

    const chimney = svgToScreen(
      LAKEHOUSE_CHIMNEY_SVG.x,
      LAKEHOUSE_CHIMNEY_SVG.y,
      width,
      height
    );
    const smokeColor = {
      r: Math.round(142 * nightWeight + 226 * twilightWeight + 236 * dayWeight),
      g: Math.round(152 * nightWeight + 204 * twilightWeight + 238 * dayWeight),
      b: Math.round(168 * nightWeight + 196 * twilightWeight + 240 * dayWeight)
    };
    const puffCap = sceneryMode === 'skibide' ? this.smoke.length : 14;
    const windDrift = windPxSec * 0.52;

    ctx.save();
    for (let i = 0; i < puffCap; i += 1) {
      const p = this.smoke[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        p.age = 0;
        p.x = (Math.random() - 0.5) * 4;
        p.y = 0;
        p.r = 4.5 + Math.random() * 2.5;
        p.life = 5.4 + Math.random() * 2.2;
      }

      const frac = p.age / p.life;
      p.y += (18 + frac * 10) * dt;
      p.x += (windDrift * (0.28 + frac * 0.9) + Math.sin(tSec * 1.4 + p.driftSeed) * 8) * dt;
      const radius = p.r + frac * 22;
      const alpha =
        Math.sin(frac * Math.PI) * (sceneryMode === 'skibide' ? 0.24 : 0.16);

      const px = chimney.x + p.x;
      const py = chimney.y - p.y;
      const g = ctx.createRadialGradient(px, py, 1, px, py, radius);
      g.addColorStop(0, rgbStr(smokeColor, alpha));
      g.addColorStop(1, rgbStr(smokeColor, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawFireflies(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    horizonY: number;
    tSec: number;
    elevationDeg: number;
    condition: WeatherCondition;
    sceneryMode: SceneryMode;
  }): void {
    const { ctx, width, horizonY, tSec, elevationDeg, condition, sceneryMode } = params;
    if (sceneryMode === 'minimal') return;
    if (elevationDeg >= 5 || condition === 'storm' || condition === 'rain') return;

    const duskVis = clamp01((5 - elevationDeg) / 9);
    const count = sceneryMode === 'skibide' ? this.fireflies.length : 18;

    ctx.save();
    for (let i = 0; i < count; i += 1) {
      const f = this.fireflies[i]!;
      const pulse = Math.pow(Math.max(0, Math.sin(tSec * f.pulseSpeed + f.pulsePhase)), 2.4);
      if (pulse < 0.05) continue;

      const x =
        f.baseX * width +
        Math.sin(tSec * 0.42 + f.driftPhase) * f.driftAmpX;
      const y =
        horizonY +
        f.baseYOffset +
        Math.cos(tSec * 0.56 + f.driftPhase * 1.2) * f.driftAmpY;
      const alpha = duskVis * pulse;
      const haloR = f.radius * 5.2;

      const halo = ctx.createRadialGradient(x, y, 0.5, x, y, haloR);
      halo.addColorStop(0, `rgba(248, 224, 134, ${(alpha * 0.92).toFixed(3)})`);
      halo.addColorStop(0.32, `rgba(232, 198, 92, ${(alpha * 0.34).toFixed(3)})`);
      halo.addColorStop(1, 'rgba(232, 198, 92, 0)');

      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, haloR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 246, 198, ${Math.min(1, alpha * 1.05).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, f.radius * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawShootingStar(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    now: number;
    dt: number;
    elevationDeg: number;
    cloudCoverPct: number;
    sceneryMode: SceneryMode;
  }): void {
    const {
      ctx,
      width,
      height,
      now,
      dt,
      elevationDeg,
      cloudCoverPct,
      sceneryMode
    } = params;

    if (sceneryMode === 'minimal' || elevationDeg >= -6 || cloudCoverPct >= 65) {
      this.shootingStar.active = false;
      return;
    }

    if (!this.shootingStar.active && now >= this.nextStarMs) {
      const startX = width * (0.24 + Math.random() * 0.56);
      const startY = height * (0.06 + Math.random() * 0.2);
      const dir = Math.random() < 0.5 ? 1 : -1;
      const speed = 420 + Math.random() * 180;
      const angle = dir === 1 ? 0.42 : Math.PI - 0.42;

      this.shootingStar = {
        active: true,
        x: startX,
        y: startY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        life: 0.72 + Math.random() * 0.35,
        tailLen: 85 + Math.random() * 55
      };

      const avgSec = sceneryMode === 'skibide' ? 7 : 22;
      this.nextStarMs = now + (avgSec * 0.55 + Math.random() * avgSec * 0.9) * 1000;
    }

    if (!this.shootingStar.active) return;

    const s = this.shootingStar;
    s.age += dt;
    if (s.age >= s.life) {
      s.active = false;
      return;
    }

    s.x += s.vx * dt;
    s.y += s.vy * dt;

    const progress = s.age / s.life;
    const alpha = Math.sin(progress * Math.PI) * 0.9;
    const speedMag = Math.hypot(s.vx, s.vy);
    const tailX = s.x - (s.vx / speedMag) * s.tailLen;
    const tailY = s.y - (s.vy / speedMag) * s.tailLen;

    ctx.save();
    const grad = ctx.createLinearGradient(tailX, tailY, s.x, s.y);
    grad.addColorStop(0, 'rgba(220, 236, 255, 0)');
    grad.addColorStop(0.75, `rgba(232, 242, 255, ${(alpha * 0.65).toFixed(3)})`);
    grad.addColorStop(1, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);

    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tailX, tailY);
    ctx.lineTo(s.x, s.y);
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawIssFlyover(params: {
    ctx: CanvasRenderingContext2D;
    width: number;
    height: number;
    horizonY: number;
    tSec: number;
    iss: IssState;
    showIssArc: boolean;
    showTelemetryDetails?: boolean;
  }): void {
    const {
      ctx,
      width,
      height,
      horizonY,
      tSec,
      iss,
      showIssArc,
      showTelemetryDetails = false
    } = params;
    if (!showIssArc || !iss.overhead) return;

    const p0x = width * 0.14;
    const p0y = Math.min(horizonY - 90, height * 0.56);
    const p1x = width * 0.5;
    const p1y = height * 0.17;
    const p2x = width * 0.86;
    const p2y = Math.min(horizonY - 105, height * 0.52);

    const pointAt = (t: number) => {
      const mt = 1 - t;
      return {
        x: mt * mt * p0x + 2 * mt * t * p1x + t * t * p2x,
        y: mt * mt * p0y + 2 * mt * t * p1y + t * t * p2y
      };
    };

    const p =
      iss.flyoverProgress !== null
        ? clamp01(iss.flyoverProgress)
        : clamp01((iss.azimuthDeg - 90) / 180);
    const curr = pointAt(p);
    const altMi = Math.round(iss.altitudeKm * 0.621371);
    const speedMph = Math.round(iss.velocityKmh * 0.621371).toLocaleString('en-US');

    ctx.save();

    // Subtle full predicted sky arc
    ctx.strokeStyle = 'rgba(228, 236, 248, 0.22)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.moveTo(p0x, p0y);
    ctx.quadraticCurveTo(p1x, p1y, p2x, p2y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Glowing traversed trail segment behind the station
    const trailStart = Math.max(0, p - 0.18);
    ctx.strokeStyle = 'rgba(246, 224, 152, 0.62)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const steps = 16;
    for (let i = 0; i <= steps; i += 1) {
      const pt = pointAt(trailStart + (p - trailStart) * (i / steps));
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();

    // Starlight halo pulse
    const pulse = 0.8 + 0.2 * Math.sin(tSec * 4.2);
    const halo = ctx.createRadialGradient(curr.x, curr.y, 1, curr.x, curr.y, 26 * pulse);
    halo.addColorStop(0, 'rgba(255, 250, 232, 0.96)');
    halo.addColorStop(0.28, 'rgba(244, 212, 132, 0.42)');
    halo.addColorStop(1, 'rgba(244, 212, 132, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(curr.x, curr.y, 26 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Crisp micro solar-array crossbar silhouette + bright core
    ctx.strokeStyle = 'rgba(255, 252, 240, 0.92)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(curr.x - 9, curr.y - 2);
    ctx.lineTo(curr.x + 9, curr.y + 2);
    ctx.moveTo(curr.x - 3, curr.y - 4);
    ctx.lineTo(curr.x + 3, curr.y + 4);
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 1)';
    ctx.beginPath();
    ctx.arc(curr.x, curr.y, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Calm minimal label by default; full telemetry only when opted in
    const label = showTelemetryDetails
      ? `ISS · ${altMi} MI · EL ${Math.round(iss.elevationDeg)}° · ${speedMph} MPH`
      : `ISS · ${altMi} mi`;
    ctx.font = '12px "JetBrains Mono", monospace';
    const labelX = Math.min(width - (showTelemetryDetails ? 290 : 140), Math.max(24, curr.x + 16));
    const labelY = Math.max(120, curr.y - 12);
    ctx.fillStyle = 'rgba(12, 16, 22, 0.48)';
    ctx.fillText(label, labelX + 1, labelY + 1);
    ctx.fillStyle = showTelemetryDetails
      ? 'rgba(246, 232, 188, 0.94)'
      : 'rgba(246, 238, 214, 0.8)';
    ctx.fillText(label, labelX, labelY);

    ctx.restore();
  }
}
