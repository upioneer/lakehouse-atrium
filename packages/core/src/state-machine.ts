import type {
  AircraftEvent,
  DisplayOverlay,
  FeaturesEvent,
  SecurityEvent
} from './schemas.js';

export type OverlayMode = DisplayOverlay['mode'];

/**
 * Prioritized overlay state machine:
 * IDLE (0) < AIRCRAFT_EVENT (1) < FEATURES_EVENT (1.5) < SECURITY_EVENT (2)
 * Lower-priority events stay suspended underneath higher-priority ones and
 * resume seamlessly if still valid when the higher-priority overlay clears.
 */
export class OverlayStateMachine {
  private aircraft: AircraftEvent | null = null;
  private features: FeaturesEvent | null = null;
  private security: SecurityEvent | null = null;

  triggerAircraft(aircraft: AircraftEvent): DisplayOverlay {
    this.aircraft = { ...aircraft };
    return this.getActive();
  }

  updateAircraft(aircraft: AircraftEvent): DisplayOverlay {
    if (this.aircraft && this.aircraft.icao24 === aircraft.icao24) {
      this.aircraft = { ...aircraft };
    } else if (!this.aircraft) {
      this.aircraft = { ...aircraft };
    }
    return this.getActive();
  }

  clearAircraft(): DisplayOverlay {
    this.aircraft = null;
    return this.getActive();
  }

  triggerFeatures(
    triggeredBy: string,
    ttlSeconds = 45,
    highlightSection?: string,
    nowIso = new Date().toISOString()
  ): DisplayOverlay {
    const safeTtl = Math.max(5, Math.min(300, Math.round(ttlSeconds)));
    this.features = {
      triggeredBy,
      triggeredAt: nowIso,
      ttlSeconds: safeTtl,
      remainingSeconds: safeTtl,
      highlightSection
    };
    return this.getActive();
  }

  triggerSecurity(
    security: Omit<SecurityEvent, 'remainingSeconds'> & {
      remainingSeconds?: number;
    }
  ): DisplayOverlay {
    const safeTtl = Math.max(5, Math.min(300, Math.round(security.ttlSeconds)));
    // Repeated motion alerts reset remaining countdown back to full TTL.
    if (this.security && this.security.cameraId === security.cameraId) {
      this.security = {
        ...this.security,
        ...security,
        ttlSeconds: safeTtl,
        remainingSeconds: safeTtl
      };
    } else {
      this.security = {
        ...security,
        ttlSeconds: safeTtl,
        remainingSeconds:
          security.remainingSeconds !== undefined
            ? Math.max(0, Math.min(safeTtl, security.remainingSeconds))
            : safeTtl
      };
    }
    return this.getActive();
  }

  clearOverlay(targetMode?: OverlayMode): DisplayOverlay {
    if (!targetMode || targetMode === 'IDLE') {
      this.aircraft = null;
      this.features = null;
      this.security = null;
      return this.getActive();
    }
    if (targetMode === 'SECURITY_EVENT') {
      this.security = null;
    } else if (targetMode === 'FEATURES_EVENT') {
      this.features = null;
    } else if (targetMode === 'AIRCRAFT_EVENT') {
      this.aircraft = null;
    }
    return this.getActive();
  }

  tick(deltaSec = 1): DisplayOverlay {
    const dt = Math.max(0, deltaSec);

    if (this.security) {
      this.security.remainingSeconds = Math.max(
        0,
        this.security.remainingSeconds - dt
      );
      if (this.security.remainingSeconds <= 0) {
        this.security = null;
      }
    }

    if (this.features) {
      this.features.remainingSeconds = Math.max(
        0,
        this.features.remainingSeconds - dt
      );
      if (this.features.remainingSeconds <= 0) {
        this.features = null;
      }
    }

    return this.getActive();
  }

  getActive(): DisplayOverlay {
    if (this.security) {
      return {
        mode: 'SECURITY_EVENT',
        priority: 2,
        security: { ...this.security }
      };
    }
    if (this.features) {
      return {
        mode: 'FEATURES_EVENT',
        priority: 1.5,
        features: { ...this.features }
      };
    }
    if (this.aircraft) {
      return {
        mode: 'AIRCRAFT_EVENT',
        priority: 1,
        aircraft: { ...this.aircraft }
      };
    }
    return { mode: 'IDLE', priority: 0 };
  }

  getSuspendedState(): {
    hasAircraft: boolean;
    hasFeatures: boolean;
    hasSecurity: boolean;
  } {
    return {
      hasAircraft: this.aircraft !== null,
      hasFeatures: this.features !== null,
      hasSecurity: this.security !== null
    };
  }
}
