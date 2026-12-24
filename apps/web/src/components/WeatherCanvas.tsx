import { useEffect, useRef } from 'react';
import {
  THEME_SKY_PALETTES,
  computeSolarWeights,
  type HorizonConfig,
  type IssState,
  type SceneryMode,
  type SolarState,
  type ThemeId,
  type WeatherState
} from '@lakehouse/core';
import { AtmosphereFx } from '../canvas/atmosphere-fx';
import { CloudRenderer } from '../canvas/cloud-renderer';
import {
  computeWaterHorizonY,
  mix3,
  rgbStr,
  scaleRgb
} from '../canvas/geometry';
import { LakeRenderer } from '../canvas/lake-renderer';
import { LivingWorld } from '../canvas/living-world';

interface WeatherCanvasProps {
  theme: ThemeId;
  solar: SolarState;
  weather: WeatherState;
  sceneryMode?: SceneryMode;
  horizonMode?: HorizonConfig['mode'];
  showHorizon?: boolean;
  iss?: IssState;
  showIssArc?: boolean;
  issShowTelemetryDetails?: boolean;
  onFpsSample?: (fps: number) => void;
}

interface Star {
  x: number;
  y: number;
  r: number;
  twinkleOffset: number;
  twinkleSpeed: number;
}

/**
 * Modular HTML5 Canvas 2D Living Scenery renderer engineered for smooth 60fps
 * playback on Raspberry Pi Chromium kiosk hardware (no WebGL/GPU overhead).
 */
export function WeatherCanvas({
  theme,
  solar,
  weather,
  sceneryMode = 'normal',
  horizonMode = 'generic-lakehouse',
  showHorizon = true,
  iss,
  showIssArc = false,
  issShowTelemetryDetails = false,
  onFpsSample
}: WeatherCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    theme,
    solar,
    weather,
    sceneryMode,
    horizonMode,
    showHorizon,
    iss,
    showIssArc,
    issShowTelemetryDetails
  });
  const fpsCallbackRef = useRef(onFpsSample);

  useEffect(() => {
    stateRef.current = {
      theme,
      solar,
      weather,
      sceneryMode,
      horizonMode,
      showHorizon,
      iss,
      showIssArc,
      issShowTelemetryDetails
    };
  }, [
    theme,
    solar,
    weather,
    sceneryMode,
    horizonMode,
    showHorizon,
    iss,
    showIssArc,
    issShowTelemetryDetails
  ]);

  useEffect(() => {
    fpsCallbackRef.current = onFpsSample;
  }, [onFpsSample]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let rafId = 0;
    let lastTime = performance.now();
    let frameCount = 0;
    let fpsWindowStart = lastTime;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Pre-allocated starfield pool & modular scenery renderers (zero per-frame GC).
    const stars: Star[] = Array.from({ length: 112 }, (_, i) => ({
      x: ((i * 197.3) % 1000) / 1000,
      y: ((i * 83.7) % 640) / 1000,
      r: 0.65 + (i % 3) * 0.45,
      twinkleOffset: i * 1.13,
      twinkleSpeed: 0.4 + (i % 5) * 0.18
    }));

    const clouds = new CloudRenderer();
    const fx = new AtmosphereFx();
    const lake = new LakeRenderer();
    const world = new LivingWorld();

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const tSec = now / 1000;

      frameCount += 1;
      if (now - fpsWindowStart >= 1800) {
        const fps = Math.round((frameCount * 1000) / (now - fpsWindowStart));
        fpsCallbackRef.current?.(fps);
        frameCount = 0;
        fpsWindowStart = now;
      }

      const {
        theme: activeTheme,
        solar: s,
        weather: w,
        sceneryMode: mode,
        horizonMode: hMode,
        showHorizon: hasHorizon,
        iss: activeIss,
        showIssArc: activeShowIssArc,
        issShowTelemetryDetails: activeIssDetails
      } = stateRef.current;

      const pal = THEME_SKY_PALETTES[activeTheme];
      const weights = computeSolarWeights(s.elevationDeg);
      const horizonY = computeWaterHorizonY(width, height, hMode, hasHorizon);
      const stormDarken = w.condition === 'storm' ? 0.64 : w.condition === 'rain' ? 0.82 : 1;

      const top = scaleRgb(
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
      const mid = scaleRgb(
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
      const low = scaleRgb(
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

      const windSign = Math.sin((w.windDirectionDeg * Math.PI) / 180) >= 0 ? 1 : -1;
      const windPxSec = (8 + w.windSpeedMph * 2.2) * windSign;

      const azNorm = Math.max(0.18, Math.min(0.84, (s.azimuthDeg - 80) / 210));
      const elevNorm = Math.max(-0.22, Math.min(0.82, (s.elevationDeg + 8) / 72));
      const sunX = width * azNorm;
      const sunY = horizonY - elevNorm * (horizonY * 0.72);
      const moonX = width * 0.74;
      const moonY = height * 0.21;

      // Update storm lightning simulation before painting clouds so cloud undersides glow.
      fx.updateLightning(now, dt, w.lightningActive, width, horizonY, mode);
      const lightningFlash = fx.getLightningFlash();

      // 1. Solar interpolated sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 12);
      skyGrad.addColorStop(0, rgbStr(top));
      skyGrad.addColorStop(0.56, rgbStr(mid));
      skyGrad.addColorStop(1, rgbStr(low));
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, horizonY + 12);

      // 2. Twinkling starfield + occasional shooting star on clear nights
      const starVisibility =
        Math.max(0, Math.min(1, (-s.elevationDeg - 1) / 11)) *
        (1 - (w.cloudCoverPct / 100) * 0.72);
      if (starVisibility > 0.02) {
        for (const st of stars) {
          const twinkle =
            0.55 + 0.45 * Math.sin(tSec * st.twinkleSpeed + st.twinkleOffset);
          ctx.fillStyle = `rgba(244, 240, 228, ${(starVisibility * twinkle * 0.78).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(st.x * width, st.y * height, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      world.drawShootingStar({
        ctx,
        width,
        height,
        now,
        dt,
        elevationDeg: s.elevationDeg,
        cloudCoverPct: w.cloudCoverPct,
        sceneryMode: mode
      });

      // 3. Sun corona / disc / Art Deco compass rays (or lunar glow)
      if (s.elevationDeg > -9) {
        const sunVis =
          Math.max(0, Math.min(1, (s.elevationDeg + 9) / 12)) *
          (w.condition === 'storm' ? 0.25 : 1);
        const coronaR = Math.max(width, height) * 0.3;
        const corona = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, coronaR);
        const warmCore =
          weights.twilightWeight > 0.3
            ? { r: 248, g: 196, b: 122 }
            : { r: 252, g: 244, b: 224 };
        corona.addColorStop(0, rgbStr(warmCore, 0.56 * sunVis));
        corona.addColorStop(0.24, rgbStr(warmCore, 0.19 * sunVis));
        corona.addColorStop(1, rgbStr(warmCore, 0));
        ctx.fillStyle = corona;
        ctx.beginPath();
        ctx.arc(sunX, sunY, coronaR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = rgbStr(warmCore, 0.78 * sunVis);
        ctx.beginPath();
        ctx.arc(sunX, sunY, 22, 0, Math.PI * 2);
        ctx.fill();

        if (activeTheme === 'art-deco' && sunVis > 0.2) {
          ctx.save();
          ctx.translate(sunX, sunY);
          ctx.strokeStyle = rgbStr(pal.accent, 0.085 * sunVis);
          ctx.lineWidth = 1;
          for (let r = 64; r <= 192; r += 64) {
            ctx.beginPath();
            ctx.arc(0, 0, r, 0, Math.PI * 2);
            ctx.stroke();
          }
          for (let k = 0; k < 12; k += 1) {
            const ang = (k / 12) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(Math.cos(ang) * 44, Math.sin(ang) * 44);
            ctx.lineTo(Math.cos(ang) * 230, Math.sin(ang) * 230);
            ctx.stroke();
          }
          ctx.restore();
        }
      } else {
        const moonGlow = ctx.createRadialGradient(moonX, moonY, 6, moonX, moonY, 178);
        moonGlow.addColorStop(0, 'rgba(220, 232, 244, 0.26)');
        moonGlow.addColorStop(0.35, 'rgba(180, 204, 226, 0.09)');
        moonGlow.addColorStop(1, 'rgba(180, 204, 226, 0)');
        ctx.fillStyle = moonGlow;
        ctx.beginPath();
        ctx.arc(moonX, moonY, 178, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = 'rgba(232, 238, 244, 0.82)';
        ctx.beginPath();
        ctx.arc(moonX, moonY, 12, 0, Math.PI * 2);
        ctx.fill();
      }

      const cloudParams = {
        ctx,
        width,
        height,
        horizonY,
        dt,
        windPxSec,
        windSign,
        theme: activeTheme,
        condition: w.condition,
        cloudCoverPct: w.cloudCoverPct,
        elevationDeg: s.elevationDeg,
        dayWeight: weights.dayWeight,
        twilightWeight: weights.twilightWeight,
        nightWeight: weights.nightWeight,
        sunX,
        sunY,
        sceneryMode: mode,
        lightningFlash
      };

      // 4. High wind-sheared cirrus wisps
      clouds.drawHighCirrus(cloudParams);

      // 5. Crepuscular god-rays breaking through the sky
      fx.drawGodRays({
        ctx,
        width,
        height,
        horizonY,
        sunX,
        sunY,
        elevationDeg: s.elevationDeg,
        twilightWeight: weights.twilightWeight,
        condition: w.condition,
        sceneryMode: mode,
        tSec
      });

      // 6. Sculpted offscreen-cached cumulus banks
      clouds.drawCumulusBanks(cloudParams);

      // 7. Three-layer aerial perspective ridges receding behind the shoreline
      lake.drawAerialRidges({
        ctx,
        width,
        horizonY,
        lowSky: low,
        midSky: mid,
        topSky: top,
        dayWeight: weights.dayWeight,
        twilightWeight: weights.twilightWeight,
        nightWeight: weights.nightWeight,
        sceneryMode: mode,
        showHorizon: hasHorizon
      });

      // 8. Soft drifting low valley mist hugging the lake edge
      clouds.drawValleyMist(cloudParams);

      // 9. Wind-bent chimney woodsmoke rising above the lakehouse roof
      world.drawChimneySmoke({
        ctx,
        width,
        height,
        dt,
        tSec,
        tempF: w.tempF,
        condition: w.condition,
        windPxSec,
        dayWeight: weights.dayWeight,
        twilightWeight: weights.twilightWeight,
        nightWeight: weights.nightWeight,
        sceneryMode: mode,
        horizonMode: hMode,
        showHorizon: hasHorizon
      });

      // 10. Soaring daylight/golden-hour bird flocks
      world.drawBirds({
        ctx,
        width,
        height,
        dt,
        tSec,
        elevationDeg: s.elevationDeg,
        condition: w.condition,
        sceneryMode: mode
      });

      // 11. Gently wind-swaying flanking pine silhouettes
      lake.drawSwayingPines({
        ctx,
        width,
        height,
        horizonY,
        topSky: top,
        windSpeedMph: w.windSpeedMph,
        windSign,
        tSec,
        sceneryMode: mode,
        horizonMode: hMode,
        showHorizon: hasHorizon
      });

      // 12. Living reflective lake surface (glitter path, window reflections, rain ripples, bottom scrim)
      lake.drawWaterSurface({
        ctx,
        width,
        height,
        horizonY,
        dt,
        tSec,
        topSky: top,
        midSky: mid,
        lowSky: low,
        accent: pal.accent,
        sunX,
        moonX,
        elevationDeg: s.elevationDeg,
        dayWeight: weights.dayWeight,
        twilightWeight: weights.twilightWeight,
        nightWeight: weights.nightWeight,
        windSpeedMph: w.windSpeedMph,
        condition: w.condition,
        precipIntensity: w.precipIntensity,
        horizonMode: hMode,
        showHorizon: hasHorizon,
        sceneryMode: mode
      });

      // 13. Warm shoreline fireflies during twilight/night
      world.drawFireflies({
        ctx,
        width,
        horizonY,
        tSec,
        elevationDeg: s.elevationDeg,
        condition: w.condition,
        sceneryMode: mode
      });

      // 14. Parallax rain streaks / drifting snow flakes
      fx.drawPrecipitation({
        ctx,
        width,
        height,
        dt,
        now,
        tSec,
        condition: w.condition,
        precipIntensity: w.precipIntensity,
        windSpeedMph: w.windSpeedMph,
        windSign,
        windPxSec,
        sceneryMode: mode
      });

      // 15. Procedural branching storm lightning & brief sky flash
      fx.drawLightning(ctx, width, height, mode);

      // 16. Real-time / simulated ISS overhead sky flyover arc
      if (activeIss) {
        world.drawIssFlyover({
          ctx,
          width,
          height,
          horizonY,
          tSec,
          iss: activeIss,
          showIssArc: activeShowIssArc,
          showTelemetryDetails: activeIssDetails
        });
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="block h-full w-full"
    />
  );
}
