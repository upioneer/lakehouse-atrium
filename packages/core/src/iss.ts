const EARTH_RADIUS_KM = 6371.0;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const COMPASS_LABELS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export interface IssObserverMetrics {
  distanceKm: number;
  distanceMi: number;
  elevationDeg: number;
  azimuthDeg: number;
  compassDir: string;
  overhead: boolean;
}

/**
 * Computes spherical surface distance, bearing, and topocentric look-angle
 * elevation from an observer to the International Space Station.
 */
export function computeIssObserverMetrics(
  observerLatDeg: number,
  observerLonDeg: number,
  issLatDeg: number,
  issLonDeg: number,
  altitudeKm = 420
): IssObserverMetrics {
  const lat1 = observerLatDeg * DEG_TO_RAD;
  const lon1 = observerLonDeg * DEG_TO_RAD;
  const lat2 = issLatDeg * DEG_TO_RAD;
  const lon2 = issLonDeg * DEG_TO_RAD;
  const dLat = lat2 - lat1;
  const dLon = lon2 - lon1;

  // Great-circle central angle (gamma)
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const a =
    sinDLat * sinDLat +
    Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  const gamma = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));

  const surfaceDistanceKm = EARTH_RADIUS_KM * gamma;

  // Topocentric elevation angle using Earth-centered triangle (Re, Re+h, gamma)
  const rSat = EARTH_RADIUS_KM + Math.max(100, altitudeKm);
  const num = Math.cos(gamma) - EARTH_RADIUS_KM / rSat;
  const den = Math.sin(gamma);
  const elevationDeg =
    gamma < 1e-6 ? 90 : Math.atan2(num, den) * RAD_TO_DEG;

  // Forward azimuth from observer to sub-satellite point
  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);
  const azimuthDeg = (Math.atan2(y, x) * RAD_TO_DEG + 360) % 360;
  const compassIdx = Math.round(azimuthDeg / 45) % 8;

  // Slant range distance in km -> miles
  const slantKm = Math.sqrt(
    EARTH_RADIUS_KM * EARTH_RADIUS_KM +
      rSat * rSat -
      2 * EARTH_RADIUS_KM * rSat * Math.cos(gamma)
  );

  return {
    distanceKm: Math.round(surfaceDistanceKm > 2500 ? surfaceDistanceKm : slantKm),
    distanceMi: Math.round(
      (surfaceDistanceKm > 2500 ? surfaceDistanceKm : slantKm) * 0.621371
    ),
    elevationDeg: Number(elevationDeg.toFixed(1)),
    azimuthDeg: Number(azimuthDeg.toFixed(1)),
    compassDir: COMPASS_LABELS[compassIdx]!,
    overhead: elevationDeg >= 10
  };
}

export interface SimulatedIssPosition {
  lat: number;
  lon: number;
  altitudeKm: number;
  velocityKmh: number;
  visibility: 'daylight' | 'eclipsed' | 'twilight';
  flyoverProgress: number | null;
}

/**
 * Produces smooth 51.6-degree orbital motion (~92.9 min period) or an active
 * overhead flyover arc passing right over the observer when `flyover` is given.
 */
export function computeSimulatedIssPosition(
  nowMs: number,
  flyover?: {
    observerLat: number;
    observerLon: number;
    progress01: number;
  }
): SimulatedIssPosition {
  if (flyover) {
    const p = Math.max(0, Math.min(1, flyover.progress01));
    // Sweep ~22 deg WSW -> ENE over the observer so elevation rises smoothly from ~10° -> ~74° -> ~10°
    const offset = (p - 0.5) * 2; // [-1, 1]
    const lat = Math.max(-51.6, Math.min(51.6, flyover.observerLat + offset * 7.2 + 0.9));
    const lon = ((flyover.observerLon + offset * 12.5 + 540) % 360) - 180;
    return {
      lat: Number(lat.toFixed(3)),
      lon: Number(lon.toFixed(3)),
      altitudeKm: Number((418 + Math.sin(p * Math.PI) * 3.4).toFixed(1)),
      velocityKmh: 27588,
      visibility: 'daylight',
      flyoverProgress: Number(p.toFixed(3))
    };
  }

  const periodMs = 92.9 * 60_000;
  const phase = ((nowMs % periodMs) / periodMs) * Math.PI * 2;
  const lat = Math.sin(phase) * 51.6;
  const lon = (((phase * RAD_TO_DEG * 1.0 - (nowMs / 240_000)) % 360) + 540) % 360 - 180;
  return {
    lat: Number(lat.toFixed(3)),
    lon: Number(lon.toFixed(3)),
    altitudeKm: Number((417.5 + Math.cos(phase * 2) * 3.8).toFixed(1)),
    velocityKmh: Math.round(27560 + Math.sin(phase) * 45),
    visibility: Math.sin(phase) > 0 ? 'daylight' : 'eclipsed',
    flyoverProgress: null
  };
}
