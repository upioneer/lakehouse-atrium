import { useEffect, useRef, useState } from 'react';
import type { SecurityEvent } from '@lakehouse/core';

interface SecurityOverlayProps {
  security: SecurityEvent;
}

/**
 * Priority 2 SECURITY_EVENT overlay.
 * Overrides IDLE, AIRCRAFT_EVENT, and FEATURES_EVENT with an 85% framed
 * low-latency stream (or realistic Canvas 2D mock feed in simulation mode)
 * and a 30s countdown ring that resets on continued motion.
 */
export function SecurityOverlay({ security }: SecurityOverlayProps) {
  const mockCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [snapTick, setSnapTick] = useState(0);

  const rawUrl = security.streamUrl?.trim() ?? '';
  const isMock = security.streamType === 'mock-canvas' || rawUrl === '';
  const isRtsp =
    security.streamType === 'rtsp' || /^rtsps?:\/\//i.test(rawUrl);
  const isEmbed =
    !isMock &&
    !isRtsp &&
    (security.streamType === 'webrtc' || /\.html(\?|$)|\/stream\.html|\/embed/i.test(rawUrl));
  const isSnapshot = !isMock && !isRtsp && security.streamType === 'snapshot';
  const isMjpeg = !isMock && !isRtsp && security.streamType === 'mjpeg';

  useEffect(() => {
    if (!isSnapshot) return;
    const handle = window.setInterval(() => setSnapTick((t) => t + 1), 2000);
    return () => window.clearInterval(handle);
  }, [isSnapshot]);

  useEffect(() => {
    if (!isMock) return;
    const canvas = mockCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const render = (now: number) => {
      const w = canvas.width;
      const h = canvas.height;
      const t = now / 1000;

      // Nocturnal monochrome camera feed aesthetic
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#12181f');
      bg.addColorStop(0.55, '#19222a');
      bg.addColorStop(1, '#0d1217');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle architectural dock perspective lines, planks, and pilings
      ctx.strokeStyle = 'rgba(180, 200, 214, 0.16)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, h * 0.56);
      ctx.lineTo(w, h * 0.56);
      ctx.moveTo(w * 0.18, h);
      ctx.lineTo(w * 0.44, h * 0.56);
      ctx.moveTo(w * 0.82, h);
      ctx.lineTo(w * 0.58, h * 0.56);
      // Perspective dock planks
      for (let i = 1; i <= 7; i += 1) {
        const frac = i / 8;
        const py = h * 0.56 + frac * frac * h * 0.44;
        const leftX = w * 0.44 - frac * frac * w * 0.26;
        const rightX = w * 0.58 + frac * frac * w * 0.24;
        ctx.moveTo(leftX, py);
        ctx.lineTo(rightX, py);
      }
      ctx.stroke();

      // Dock pilings
      ctx.fillStyle = 'rgba(16, 22, 28, 0.9)';
      ctx.fillRect(w * 0.425, h * 0.48, 12, h * 0.1);
      ctx.fillRect(w * 0.585, h * 0.48, 12, h * 0.1);
      ctx.fillRect(w * 0.31, h * 0.62, 16, h * 0.14);
      ctx.fillRect(w * 0.69, h * 0.62, 16, h * 0.14);

      // Subtle motion reticle brackets (clean corner ticks)
      const rx = w * (0.49 + Math.sin(t * 0.55) * 0.06);
      const ry = h * 0.62;
      const bw = 46;
      const bh = 62;
      const arm = 16;
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.82)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx - bw, ry - bh + arm);
      ctx.lineTo(rx - bw, ry - bh);
      ctx.lineTo(rx - bw + arm, ry - bh);
      ctx.moveTo(rx + bw - arm, ry - bh);
      ctx.lineTo(rx + bw, ry - bh);
      ctx.lineTo(rx + bw, ry - bh + arm);
      ctx.moveTo(rx - bw, ry + bh - arm);
      ctx.lineTo(rx - bw, ry + bh);
      ctx.lineTo(rx - bw + arm, ry + bh);
      ctx.moveTo(rx + bw - arm, ry + bh);
      ctx.lineTo(rx + bw, ry + bh);
      ctx.lineTo(rx + bw, ry + bh - arm);
      ctx.stroke();

      // Subtle scanlines
      ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
      for (let y = 0; y < h; y += 6) {
        ctx.fillRect(0, y, w, 1);
      }

      // Camera OSD timestamp
      ctx.fillStyle = 'rgba(232, 238, 244, 0.82)';
      ctx.font = '24px "JetBrains Mono", monospace';
      const stamp = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
      ctx.fillText(`${security.cameraId.toUpperCase()}  //  ${stamp}`, 28, h - 28);

      ctx.fillStyle = 'rgba(212, 175, 55, 0.88)';
      ctx.fillText('SIMULATED LOW-LATENCY STREAM', w - 450, h - 28);

      rafId = requestAnimationFrame(render);
    };
    rafId = requestAnimationFrame(render);

    return () => cancelAnimationFrame(rafId);
  }, [security.cameraId, isMock]);

  const pct = Math.max(0, Math.min(1, security.remainingSeconds / security.ttlSeconds));
  const ringR = 20;
  const ringC = 2 * Math.PI * ringR;
  const dashOffset = ringC * (1 - pct);

  return (
    <section
      aria-label="Security camera motion override"
      className="atrium-enter pointer-events-none fixed inset-0 z-50 flex items-center justify-center"
      style={{ backgroundColor: 'rgba(10, 14, 18, 0.76)' }}
    >
      <div
        className="relative h-[85vh] w-[85vw] overflow-hidden rounded-sm shadow-2xl"
        style={{
          border: '1px solid color-mix(in oklch, var(--accent) 36%, transparent)',
          backgroundColor: '#10151b'
        }}
      >
        {isRtsp ? (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-10 text-center">
            <span className="atrium-mono text-sm tracking-[0.22em] text-white/85">
              RTSP STREAM REQUIRES BROWSER RELAY
            </span>
            <span className="max-w-xl text-sm text-white/55">
              Browsers cannot play raw RTSP directly. Configure this camera through go2rtc or Frigate and paste its WebRTC, HLS, or MJPEG stream URL in /settings.
            </span>
            <span className="atrium-mono mt-1 text-xs text-white/40">
              {rawUrl}
            </span>
          </div>
        ) : isSnapshot ? (
          <img
            src={
              rawUrl.includes('?')
                ? `${rawUrl}&_t=${snapTick}`
                : `${rawUrl}?_t=${snapTick}`
            }
            alt={security.cameraName}
            className="h-full w-full object-cover"
          />
        ) : isMjpeg ? (
          <img
            src={rawUrl}
            alt={security.cameraName}
            className="h-full w-full object-cover"
          />
        ) : isEmbed ? (
          <iframe
            src={rawUrl}
            title={security.cameraName}
            allow="autoplay; fullscreen"
            className="h-full w-full border-0"
          />
        ) : !isMock ? (
          <video
            src={rawUrl}
            autoPlay
            muted
            playsInline
            className="h-full w-full object-cover"
          />
        ) : (
          <canvas
            ref={mockCanvasRef}
            width={1280}
            height={720}
            className="block h-full w-full object-cover"
          />
        )}

        {/* Top-Left Minimal Camera Pill */}
        <div
          className="atrium-mono absolute left-6 top-6 flex items-center gap-3.5 rounded-full px-5 py-2.5 text-base tracking-[0.18em]"
          style={{
            backgroundColor: 'rgba(12, 16, 20, 0.8)',
            color: 'rgba(242, 240, 234, 0.96)',
            border: '1px solid rgba(255, 255, 255, 0.16)'
          }}
        >
          <span
            className="h-2.5 w-2.5 rounded-full atrium-pulse"
            style={{ backgroundColor: 'var(--accent-alert)' }}
          />
          <span>{security.cameraName}</span>
          <span style={{ color: 'rgba(242, 240, 234, 0.56)' }}>//</span>
          <span style={{ color: 'var(--accent)' }}>{security.detectedLabel}</span>
        </div>

        {/* Top-Right Countdown Ring */}
        <div
          className="absolute right-6 top-6 flex items-center gap-3.5 rounded-full py-2 pl-5 pr-2.5"
          style={{
            backgroundColor: 'rgba(12, 16, 20, 0.8)',
            border: '1px solid rgba(255, 255, 255, 0.16)'
          }}
        >
          <span className="atrium-mono text-xl tracking-wider text-white/95">
            {Math.ceil(security.remainingSeconds)}s
          </span>
          <svg width="48" height="48" viewBox="0 0 48 48" className="-rotate-90">
            <circle
              cx="24"
              cy="24"
              r={ringR}
              fill="none"
              stroke="rgba(255,255,255,0.18)"
              strokeWidth="2.5"
            />
            <circle
              cx="24"
              cy="24"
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
    </section>
  );
}
