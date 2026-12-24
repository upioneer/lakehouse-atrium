export interface MotionGateOptions {
  delayMs: number;
  minStepPx?: number;
  pauseResetMs?: number;
  minTravelPx?: number;
  hideAfterMs?: number;
}

/**
 * Pure anti-vibration motion gate for revealing kiosk controls only after
 * deliberate sustained mouse movement (ignoring micro-jitter and single bumps).
 */
export class SustainedMotionGate {
  private readonly delayMs: number;
  private readonly minStepPx: number;
  private readonly pauseResetMs: number;
  private readonly minTravelPx: number;
  private readonly hideAfterMs: number;

  private lastX: number | null = null;
  private lastY: number | null = null;
  private lastMoveMs: number | null = null;
  private streakStartMs: number | null = null;
  private accumulatedTravelPx = 0;
  private revealed = false;

  constructor(options: MotionGateOptions) {
    this.delayMs = Math.max(0, options.delayMs);
    this.minStepPx = options.minStepPx ?? 4;
    this.pauseResetMs = options.pauseResetMs ?? 450;
    this.minTravelPx = options.minTravelPx ?? (this.delayMs === 0 ? 10 : 40);
    this.hideAfterMs = options.hideAfterMs ?? 4000;
  }

  recordMove(x: number, y: number, nowMs: number): boolean {
    if (this.lastX === null || this.lastY === null || this.lastMoveMs === null) {
      this.lastX = x;
      this.lastY = y;
      this.lastMoveMs = nowMs;
      this.streakStartMs = nowMs;
      this.accumulatedTravelPx = 0;
      return this.revealed;
    }

    const dx = x - this.lastX;
    const dy = y - this.lastY;
    const dist = Math.hypot(dx, dy);

    // Ignore micro-vibration / sensor jitter on poor mouse surfaces.
    if (dist < this.minStepPx) {
      if (nowMs - this.lastMoveMs > this.pauseResetMs) {
        this.streakStartMs = nowMs;
        this.accumulatedTravelPx = 0;
      }
      return this.isVisible(nowMs);
    }

    const gap = nowMs - this.lastMoveMs;
    this.lastX = x;
    this.lastY = y;
    this.lastMoveMs = nowMs;

    if (this.revealed) {
      return true;
    }

    if (gap > this.pauseResetMs || this.streakStartMs === null) {
      this.streakStartMs = nowMs;
      this.accumulatedTravelPx = dist;
    } else {
      this.accumulatedTravelPx += dist;
    }

    const elapsed = nowMs - this.streakStartMs;
    if (elapsed >= this.delayMs && this.accumulatedTravelPx >= this.minTravelPx) {
      this.revealed = true;
    }

    return this.revealed;
  }

  isVisible(nowMs: number, isHovered = false): boolean {
    if (!this.revealed) return false;
    if (isHovered) {
      this.lastMoveMs = nowMs;
      return true;
    }
    if (this.lastMoveMs === null || nowMs - this.lastMoveMs > this.hideAfterMs) {
      this.revealed = false;
      this.streakStartMs = null;
      this.accumulatedTravelPx = 0;
      return false;
    }
    return true;
  }

  reset(): void {
    this.lastX = null;
    this.lastY = null;
    this.lastMoveMs = null;
    this.streakStartMs = null;
    this.accumulatedTravelPx = 0;
    this.revealed = false;
  }
}
