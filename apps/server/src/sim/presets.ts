import type {
  AircraftEvent,
  DailyRainForecast,
  SecurityEvent,
  SimulatePresetName,
  ThemeId,
  WeatherCondition
} from '@lakehouse/core';

export function buildMockDailyForecast(
  mode: 'rain' | 'dry',
  baseDate = new Date()
): DailyRainForecast[] {
  const probs =
    mode === 'rain' ? [10, 65, 15, 45, 10, 80, 20] : [5, 10, 0, 15, 5, 10, 0];
  return probs.map((precipProbPct, idx) => {
    const d = new Date(baseDate.getTime() + (idx + 1) * 86_400_000);
    const dayLabel = d.toLocaleDateString('en-US', { weekday: 'short' });
    return {
      dateIso: d.toISOString().slice(0, 10),
      dayLabel,
      precipProbPct
    };
  });
}

export interface SimulationPreset {
  name: SimulatePresetName;
  label: string;
  theme: ThemeId;
  solarElevationDeg: number;
  solarAzimuthDeg: number;
  rainForecastMode: 'rain' | 'dry';
  weather: {
    condition: WeatherCondition;
    tempF: number;
    feelsLikeF: number;
    humidityPct: number;
    windSpeedMph: number;
    windDirectionDeg: number;
    cloudCoverPct: number;
    precipIntensity: number;
    lightningActive: boolean;
    pressureInHg: number;
  };
}

export const SIMULATION_PRESETS: Record<SimulatePresetName, SimulationPreset> = {
  'art-deco-golden-hour': {
    name: 'art-deco-golden-hour',
    label: 'Art Deco Golden Hour',
    theme: 'art-deco',
    solarElevationDeg: 7.5,
    solarAzimuthDeg: 254,
    rainForecastMode: 'rain',
    weather: {
      condition: 'partly-cloudy',
      tempF: 74,
      feelsLikeF: 76,
      humidityPct: 62,
      windSpeedMph: 8,
      windDirectionDeg: 118,
      cloudCoverPct: 38,
      precipIntensity: 0,
      lightningActive: false,
      pressureInHg: 30.08
    }
  },
  'midcentury-daylight': {
    name: 'midcentury-daylight',
    label: 'Midcentury Daylight',
    theme: 'midcentury',
    solarElevationDeg: 42,
    solarAzimuthDeg: 196,
    rainForecastMode: 'dry',
    weather: {
      condition: 'clear',
      tempF: 81,
      feelsLikeF: 82,
      humidityPct: 48,
      windSpeedMph: 11,
      windDirectionDeg: 95,
      cloudCoverPct: 16,
      precipIntensity: 0,
      lightningActive: false,
      pressureInHg: 30.14
    }
  },
  'obsidian-night-storm': {
    name: 'obsidian-night-storm',
    label: 'Obsidian Night Storm',
    theme: 'obsidian-slate',
    solarElevationDeg: -12,
    solarAzimuthDeg: 332,
    rainForecastMode: 'rain',
    weather: {
      condition: 'storm',
      tempF: 68,
      feelsLikeF: 66,
      humidityPct: 89,
      windSpeedMph: 24,
      windDirectionDeg: 215,
      cloudCoverPct: 94,
      precipIntensity: 0.85,
      lightningActive: true,
      pressureInHg: 29.74
    }
  },
  'alpine-dusk-snow': {
    name: 'alpine-dusk-snow',
    label: 'Alpine Dusk Snow',
    theme: 'art-deco',
    solarElevationDeg: -3.5,
    solarAzimuthDeg: 268,
    rainForecastMode: 'rain',
    weather: {
      condition: 'snow',
      tempF: 29,
      feelsLikeF: 23,
      humidityPct: 76,
      windSpeedMph: 9,
      windDirectionDeg: 310,
      cloudCoverPct: 82,
      precipIntensity: 0.65,
      lightningActive: false,
      pressureInHg: 29.96
    }
  }
};

export const SAMPLE_AIRCRAFT_LIST: AircraftEvent[] = [
  {
    icao24: 'a4f1b2',
    callsign: 'DAL418',
    aircraftType: 'A321',
    registration: 'N321DN',
    origin: 'MSP',
    destination: 'MIA',
    altitudeFt: 8450,
    groundSpeedKt: 268,
    headingDeg: 148,
    distanceNm: 6.4,
    progress: 0.42,
    verticalRateFpm: -1150
  },
  {
    icao24: 'a519ce',
    callsign: 'N428LH',
    aircraftType: 'PC12',
    registration: 'N428LH',
    origin: 'FXE',
    destination: 'APF',
    altitudeFt: 4200,
    groundSpeedKt: 194,
    headingDeg: 282,
    distanceNm: 4.1,
    progress: 0.56,
    verticalRateFpm: -450
  },
  {
    icao24: 'a904f7',
    callsign: 'UAL1904',
    aircraftType: 'B39M',
    registration: 'N37542',
    origin: 'ORD',
    destination: 'FLL',
    altitudeFt: 11200,
    groundSpeedKt: 312,
    headingDeg: 162,
    distanceNm: 8.9,
    progress: 0.28,
    verticalRateFpm: -1450
  }
];

export const SAMPLE_CAMERAS: Omit<SecurityEvent, 'triggeredAt' | 'remainingSeconds'>[] = [
  {
    cameraId: 'cam-01',
    cameraName: 'DOCK APPROACH',
    streamType: 'mock-canvas',
    detectedLabel: 'MOTION DETECTED',
    ttlSeconds: 30
  },
  {
    cameraId: 'cam-02',
    cameraName: 'NORTH DRIVE',
    streamType: 'mock-canvas',
    detectedLabel: 'VEHICLE ARRIVAL',
    ttlSeconds: 30
  }
];
