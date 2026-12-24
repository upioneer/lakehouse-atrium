import { useEffect, useRef, useState } from 'react';
import { SustainedMotionGate } from '@lakehouse/core';

interface MotionSettingsTriggerProps {
  delaySec: number;
  suppressed?: boolean;
}

/**
 * Vibration-resistant Settings reveal trigger for zero-chrome kiosk displays.
 * Remains invisible until sustained deliberate cursor movement exceeds delaySec,
 * then gently illuminates and auto-hides after 4 seconds of pointer inactivity.
 */
export function MotionSettingsTrigger({
  delaySec,
  suppressed = false
}: MotionSettingsTriggerProps) {
  const [visible, setVisible] = useState(false);
  const hoveredRef = useRef(false);
  const gateRef = useRef<SustainedMotionGate>(
    new SustainedMotionGate({ delayMs: Math.max(0, delaySec) * 1000 })
  );

  useEffect(() => {
    gateRef.current = new SustainedMotionGate({
      delayMs: Math.max(0, delaySec) * 1000
    });
    setVisible(false);
  }, [delaySec]);

  useEffect(() => {
    if (suppressed) {
      gateRef.current.reset();
      setVisible(false);
      return;
    }

    const onPointerMove = (e: PointerEvent) => {
      const next = gateRef.current.recordMove(e.clientX, e.clientY, Date.now());
      if (next) {
        setVisible(true);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    const idleTimer = window.setInterval(() => {
      if (!gateRef.current.isVisible(Date.now(), hoveredRef.current)) {
        setVisible(false);
      }
    }, 500);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.clearInterval(idleTimer);
    };
  }, [suppressed]);

  if (suppressed) return null;

  return (
    <a
      href="/settings"
      aria-label="Open display settings"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onPointerEnter={() => {
        hoveredRef.current = true;
      }}
      onPointerLeave={() => {
        hoveredRef.current = false;
      }}
      onFocus={() => {
        hoveredRef.current = true;
        setVisible(true);
      }}
      onBlur={() => {
        hoveredRef.current = false;
      }}
      className={`atrium-mono fixed bottom-16 right-12 z-[65] inline-flex min-h-[48px] items-center gap-2.5 rounded-full px-5 text-xs tracking-[0.2em] transition-all duration-500 ${
        visible
          ? 'pointer-events-auto translate-y-0 opacity-100'
          : 'pointer-events-none translate-y-2 opacity-0'
      }`}
      style={{
        backgroundColor: 'rgba(14, 19, 25, 0.84)',
        backdropFilter: 'blur(12px)',
        color: '#f2f0ea',
        border: '1px solid color-mix(in oklch, var(--accent) 55%, rgba(255,255,255,0.22))',
        boxShadow:
          '0 0 24px color-mix(in oklch, var(--accent) 28%, transparent), 0 8px 24px rgba(0, 0, 0, 0.4)'
      }}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        style={{ color: 'var(--accent)' }}
      >
        <line x1="4" y1="7" x2="10" y2="7" />
        <line x1="14" y1="7" x2="20" y2="7" />
        <circle cx="12" cy="7" r="2" />
        <line x1="4" y1="17" x2="14" y2="17" />
        <line x1="18" y1="17" x2="20" y2="17" />
        <circle cx="16" cy="17" r="2" />
      </svg>
      <span>SETTINGS</span>
    </a>
  );
}
