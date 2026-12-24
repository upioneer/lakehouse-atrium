import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import {
  AtriumSettingsSchema,
  CapabilityRegistry,
  CryptoApiProviderSchema,
  DEFAULT_MARKET_SYMBOLS,
  DEFAULT_SPOTIFY_PLAYLIST_URL,
  DeleteProfileInputSchema,
  DisplayProfileSchema,
  FinanceApiProviderSchema,
  GetDisplayStateInputSchema,
  HorizonConfigSchema,
  MarketSymbolSchema,
  OverlayStateMachine,
  ProfileFeaturesSchema,
  ProfileIdSchema,
  SetAccentColorInputSchema,
  SetDimmingInputSchema,
  SetHorizonInputSchema,
  SetScreenPowerInputSchema,
  SetThemeInputSchema,
  ShowFeaturesInputSchema,
  SimulateScenarioInputSchema,
  TriggerIssFlyoverInputSchema,
  TriggerOverlayInputSchema,
  TriggerSevereAlertInputSchema,
  UpdateSettingsInputSchema,
  UpsertProfileInputSchema,
  WeatherApiProviderSchema,
  calculateSolarPosition,
  calculateSunEvents,
  classifySolarPhase,
  computeIssObserverMetrics,
  computeSimulatedIssPosition,
  filterActiveSevereAlerts,
  type ApiIntegrationsStatus,
  type AtriumSettings,
  type AtriumSnapshot,
  type CalendarEvent,
  type CameraProvider,
  type CameraStreamType,
  type CryptoApiProvider,
  type DisplayProfile,
  type FinanceApiProvider,
  type HomeAssistantVital,
  type HorizonConfig,
  type IssState,
  type MarketQuote,
  type RgbTuple,
  type SecondaryLocationWeather,
  type SecurityCamera,
  type SevereWeatherAlert,
  type SimulatePresetName,
  type SurfaceHealth,
  type ThemeId,
  type TriggerSevereAlertInput,
  type UpdateApiIntegrationsInput,
  type UpdateSettingsInput,
  type UpsertProfileInput,
  type UpsertSecurityCameraInput,
  type WeatherApiProvider,
  type WeatherCondition
} from '@lakehouse/core';
import type { AppConfig } from '../config.js';
import {
  SAMPLE_AIRCRAFT_LIST,
  SAMPLE_CAMERAS,
  SIMULATION_PRESETS,
  buildMockDailyForecast
} from '../sim/presets.js';
import {
  buildMockCalendarEvents,
  fetchCalendarFeeds,
  maskFeedUrl,
  type StoredCalendarFeed
} from '../services/calendar.js';
import { fetchLiveIssTelemetry } from '../services/iss.js';

type SnapshotListener = (snapshot: AtriumSnapshot) => void;

const DEFAULT_HORIZON: HorizonConfig = {
  mode: 'generic-lakehouse',
  label: 'Generic Modern Lakehouse',
  updatedAt: new Date().toISOString()
};

interface StoredIntegrations {
  weather: {
    provider: WeatherApiProvider;
    baseUrl: string;
    apiKey: string;
  };
  finance: {
    provider: FinanceApiProvider;
    baseUrl: string;
    apiKey: string;
  };
  crypto: {
    provider: CryptoApiProvider;
    baseUrl: string;
    apiKey: string;
  };
  homeAssistant: {
    enabled: boolean;
    baseUrl: string;
    token: string;
    entities: string;
  };
  proxmox: {
    enabled: boolean;
    baseUrl: string;
    nodeName: string;
    tokenId: string;
    tokenSecret: string;
    allowSelfSignedTls: boolean;
  };
  spotify: {
    enabled: boolean;
    playlistUrl: string;
    embedCompact: boolean;
    clientId: string;
    clientSecret: string;
  };
  calendar: {
    feeds: StoredCalendarFeed[];
  };
  iss: {
    mode: 'mock' | 'live';
    minPassElevDeg: number;
  };
  updatedAt: string;
}

const KNOWN_SEED_QUOTES: Record<
  string,
  { name: string; price: number; changePct24h: number; kind: 'stock' | 'crypto' }
> = {
  SPY: { name: 'S&P 500 ETF', price: 612.48, changePct24h: 0.84, kind: 'stock' },
  QQQ: { name: 'Nasdaq 100 ETF', price: 528.34, changePct24h: 1.42, kind: 'stock' },
  DIA: { name: 'Dow Jones ETF', price: 438.91, changePct24h: 0.41, kind: 'stock' },
  NVDA: { name: 'NVIDIA', price: 148.92, changePct24h: 3.42, kind: 'stock' },
  AAPL: { name: 'Apple', price: 246.15, changePct24h: -0.38, kind: 'stock' },
  MSFT: { name: 'Microsoft', price: 442.8, changePct24h: 0.96, kind: 'stock' },
  TSLA: { name: 'Tesla', price: 418.25, changePct24h: 3.18, kind: 'stock' },
  AMZN: { name: 'Amazon', price: 229.4, changePct24h: 1.15, kind: 'stock' },
  GOOGL: { name: 'Alphabet', price: 196.72, changePct24h: 0.68, kind: 'stock' },
  META: { name: 'Meta Platforms', price: 614.1, changePct24h: 1.74, kind: 'stock' },
  AMD: { name: 'AMD', price: 138.65, changePct24h: -1.12, kind: 'stock' },
  PLTR: { name: 'Palantir', price: 78.42, changePct24h: 4.05, kind: 'stock' },
  GLD: { name: 'SPDR Gold Trust', price: 248.3, changePct24h: 0.52, kind: 'stock' },
  BTC: { name: 'Bitcoin', price: 98420, changePct24h: 4.18, kind: 'crypto' },
  ETH: { name: 'Ethereum', price: 3685, changePct24h: 1.62, kind: 'crypto' },
  SOL: { name: 'Solana', price: 214.8, changePct24h: 3.84, kind: 'crypto' },
  DOGE: { name: 'Dogecoin', price: 0.34, changePct24h: -2.14, kind: 'crypto' },
  XRP: { name: 'XRP', price: 2.42, changePct24h: 2.65, kind: 'crypto' }
};

interface StoredSecurityCamera {
  id: string;
  name: string;
  provider: CameraProvider;
  streamType: CameraStreamType;
  streamUrl: string;
  credentials: string;
  defaultTtlSeconds: number;
  motionTriggerTopic: string;
  enabled: boolean;
  updatedAt: string;
}

function maskApiKey(key: string): string | null {
  const trimmed = key.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 4) return '••••';
  return `••••${trimmed.slice(-4)}`;
}

function scrubCameraUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  return trimmed.replace(/(:\/\/[^:/\s@]+:)([^@\s]+)(@)/i, '$1••••$3');
}

function buildSeedQuote(symbol: string): MarketQuote {
  const known = KNOWN_SEED_QUOTES[symbol];
  if (known) {
    return { symbol, ...known };
  }
  let hash = 0;
  for (let i = 0; i < symbol.length; i += 1) {
    hash = (hash * 31 + symbol.charCodeAt(i)) >>> 0;
  }
  const price = Number((25 + (hash % 420) + ((hash >> 5) % 99) / 100).toFixed(2));
  const changePct24h = Number((((hash % 700) - 300) / 100).toFixed(2));
  return {
    symbol,
    name: symbol,
    price,
    changePct24h,
    kind: 'stock'
  };
}

function defaultPrecipForCondition(condition: WeatherCondition): {
  cloudCoverPct: number;
  precipIntensity: number;
  lightningActive: boolean;
} {
  switch (condition) {
    case 'clear':
      return { cloudCoverPct: 12, precipIntensity: 0, lightningActive: false };
    case 'partly-cloudy':
      return { cloudCoverPct: 40, precipIntensity: 0, lightningActive: false };
    case 'overcast':
      return { cloudCoverPct: 86, precipIntensity: 0, lightningActive: false };
    case 'fog':
      return { cloudCoverPct: 70, precipIntensity: 0, lightningActive: false };
    case 'rain':
      return { cloudCoverPct: 88, precipIntensity: 0.65, lightningActive: false };
    case 'storm':
      return { cloudCoverPct: 96, precipIntensity: 0.9, lightningActive: true };
    case 'snow':
      return { cloudCoverPct: 80, precipIntensity: 0.6, lightningActive: false };
  }
}

export class AtriumStore {
  public readonly registry = new CapabilityRegistry();
  private readonly sm = new OverlayStateMachine();
  private readonly listeners = new Set<SnapshotListener>();
  private readonly horizonFile: string;
  private readonly settingsFile: string;
  private readonly profilesFile: string;
  private readonly integrationsFile: string;
  private readonly camerasFile: string;

  private tickHandle: NodeJS.Timeout | null = null;
  private aircraftIndex = 0;
  private cameraIndex = 0;
  private tickCount = 0;

  private settings: AtriumSettings;
  private integrations: StoredIntegrations;
  private cameras: StoredSecurityCamera[] = [];
  private calendarEvents: CalendarEvent[] = buildMockCalendarEvents();
  private issFlyover: { startedAt: number; durationMs: number } | null = null;
  private issTelemetry: {
    lat: number;
    lon: number;
    altitudeKm: number;
    velocityKmh: number;
    visibility: 'daylight' | 'eclipsed' | 'twilight';
    source: 'live' | 'simulated';
  } = {
    lat: 28.4,
    lon: -86.2,
    altitudeKm: 419.2,
    velocityKmh: 27584,
    visibility: 'daylight',
    source: 'simulated'
  };
  private profiles = new Map<string, DisplayProfile>();
  private rawSevereAlerts: SevereWeatherAlert[] = [];

  private secondaryWeather = {
    condition: 'snow' as WeatherCondition,
    tempF: 31,
    feelsLikeF: 23,
    humidityPct: 74,
    windSpeedMph: 14,
    windDirectionDeg: 315,
    cloudCoverPct: 82,
    precipIntensity: 0.55,
    lightningActive: false,
    pressureInHg: 29.92,
    forecastDaysWindow: 7,
    rainThresholdPct: 25,
    dailyForecast: buildMockDailyForecast('dry'),
    updatedAt: new Date().toISOString()
  };

  private theme: ThemeId = 'art-deco';
  private themeLockUntilIso: string | null = null;
  private accentOverrideRgb: RgbTuple | null = null;
  private dimming = 240;
  private screenOn = true;

  private solarSimulated = true;
  private solarTimelapse = false;
  private solarElevationDeg = 7.5;
  private solarAzimuthDeg = 254;

  private weather = {
    ...SIMULATION_PRESETS['art-deco-golden-hour'].weather,
    forecastDaysWindow: 7,
    rainThresholdPct: 25,
    dailyForecast: buildMockDailyForecast('rain'),
    updatedAt: new Date().toISOString()
  };

  private haVitals: HomeAssistantVital[] = [
    { id: 'rack-temp', label: 'RACK', value: 73.4, unit: 'F', status: 'nominal' },
    { id: 'ups-load', label: 'UPS', value: 38, unit: '%', status: 'nominal' },
    { id: 'dock-kw', label: 'DOCK', value: 1.4, unit: 'kW', status: 'nominal' },
    { id: 'lake-temp', label: 'LAKE', value: 76.2, unit: 'F', status: 'nominal' },
    { id: 'main-temp', label: 'MAIN', value: 71.0, unit: 'F', status: 'nominal' }
  ];

  private proxmoxVitals: HomeAssistantVital[] = [
    { id: 'pve-cpu', label: 'CPU', value: 24, unit: '%', status: 'nominal' },
    { id: 'pve-ram', label: 'RAM', value: 62, unit: '%', status: 'nominal' },
    { id: 'pve-vms', label: 'VMS', value: 14, unit: 'up', status: 'nominal' },
    { id: 'pve-storage', label: 'POOL', value: 48, unit: '%', status: 'nominal' },
    { id: 'pve-uptime', label: 'UP', value: 42, unit: 'd', status: 'nominal' }
  ];

  private markets: MarketQuote[] = [
    { symbol: 'SPY', name: 'S&P 500 ETF', price: 612.48, changePct24h: 0.84, kind: 'stock' },
    { symbol: 'NVDA', name: 'NVIDIA', price: 148.92, changePct24h: 3.42, kind: 'stock' },
    { symbol: 'AAPL', name: 'Apple', price: 246.15, changePct24h: -0.38, kind: 'stock' },
    { symbol: 'BTC', name: 'Bitcoin', price: 98420, changePct24h: 4.18, kind: 'crypto' },
    { symbol: 'ETH', name: 'Ethereum', price: 3685, changePct24h: 1.62, kind: 'crypto' }
  ];

  private horizon: HorizonConfig = { ...DEFAULT_HORIZON };

  constructor(private readonly config: AppConfig) {
    this.horizonFile = path.join(this.config.dataDir, 'horizon.json');
    this.settingsFile = path.join(this.config.dataDir, 'settings.json');
    this.profilesFile = path.join(this.config.dataDir, 'profiles.json');
    this.integrationsFile = path.join(this.config.dataDir, 'integrations.json');
    this.camerasFile = path.join(this.config.dataDir, 'cameras.json');
    this.integrations = {
      weather: {
        provider: this.config.weatherProvider,
        baseUrl: this.config.weatherApiUrl,
        apiKey: ''
      },
      finance: {
        provider: this.config.financeProvider,
        baseUrl: this.config.financeApiUrl,
        apiKey: ''
      },
      crypto: {
        provider: this.config.cryptoProvider,
        baseUrl: this.config.cryptoApiUrl,
        apiKey: ''
      },
      homeAssistant: {
        enabled: Boolean(this.config.haUrl),
        baseUrl: this.config.haUrl,
        token: '',
        entities: this.config.haEntities
      },
      proxmox: {
        enabled: Boolean(this.config.proxmoxUrl),
        baseUrl: this.config.proxmoxUrl,
        nodeName: this.config.proxmoxNode,
        tokenId: this.config.proxmoxTokenId,
        tokenSecret: '',
        allowSelfSignedTls: this.config.proxmoxAllowSelfSigned
      },
      spotify: {
        enabled: false,
        playlistUrl: this.config.spotifyPlaylistUrl || DEFAULT_SPOTIFY_PLAYLIST_URL,
        embedCompact: true,
        clientId: this.config.spotifyClientId,
        clientSecret: ''
      },
      calendar: {
        feeds: []
      },
      iss: {
        mode: this.config.displayMode === 'live' ? 'live' : 'mock',
        minPassElevDeg: 10
      },
      updatedAt: new Date().toISOString()
    };
    this.settings = {
      propertyName: this.config.propertyName,
      primaryLocation: {
        name: 'Miami Lakehouse',
        lat: this.config.propertyLat,
        lon: this.config.propertyLon,
        timezone: this.config.propertyTimezone
      },
      secondaryLocation: {
        name: 'North Cabin',
        lat: 44.9778,
        lon: -93.265,
        timezone: 'America/Chicago',
        enabled: false,
        displayMode: 'side-by-side'
      },
      fontScale: 1.0,
      rainForecastDays: 7,
      rainThresholdPct: 25,
      severeAlertsEnabled: false,
      severeAlertMinSeverity: 'watch'
    };
    this.seedDefaultProfiles();
    this.registerCapabilities();
  }

  private seedDefaultProfiles(): void {
    const nowIso = new Date().toISOString();
    const basePrimary = { ...this.settings.primaryLocation };
    const baseSecondary = { ...this.settings.secondaryLocation };

    const starters: DisplayProfile[] = [
      {
        id: 'default',
        name: 'Rack Display (Full)',
        description: 'Primary Atrium layout following live WLED and global theme pushes.',
        theme: null,
        sceneryMode: 'normal',
        fontScale: 1.0,
        propertyName: this.settings.propertyName,
        primaryLocation: basePrimary,
        secondaryLocation: { ...baseSecondary, enabled: false },
        rainForecastDays: 7,
        rainThresholdPct: 25,
        severeAlertMinSeverity: 'watch',
        settingsRevealDelaySec: 1.0,
        marketSymbols: [...DEFAULT_MARKET_SYMBOLS],
        marketMoverThresholdPct: this.config.marketAlertThresholdPct,
        calendarMaxEvents: 3,
        calendarLookaheadDays: 7,
        calendarDisplayMode: 'editorial-focus',
        calendarShowTime: true,
        calendarShowLocation: true,
        calendarShowDescription: false,
        calendarShowSource: false,
        calendarShowAllDay: true,
        issDisplayMode: 'silent-until-pass',
        issShowSkyArc: true,
        issPrePassNotice: true,
        issShowTelemetryDetails: false,
        issMinPassElevDeg: 10,
        haDisplayMode: 'always',
        haMaxVitals: 5,
        proxmoxDisplayMode: 'alerts-only',
        proxmoxMetrics: ['cpu', 'ram', 'vms', 'storage'],
        proxmoxWarnThresholdPct: 85,
        features: ProfileFeaturesSchema.parse({
          showSecondaryLocation: false,
          enableSevereAlerts: false
        }),
        updatedAt: nowIso
      },
      {
        id: 'dual-ops',
        name: 'Dual Location Ops',
        description: 'Side-by-side dual locations with opt-in severe weather alerts enabled.',
        theme: null,
        sceneryMode: 'normal',
        fontScale: 1.0,
        propertyName: this.settings.propertyName,
        primaryLocation: basePrimary,
        secondaryLocation: { ...baseSecondary, enabled: true, displayMode: 'side-by-side' },
        rainForecastDays: 7,
        rainThresholdPct: 25,
        severeAlertMinSeverity: 'watch',
        settingsRevealDelaySec: 1.0,
        marketSymbols: [...DEFAULT_MARKET_SYMBOLS],
        marketMoverThresholdPct: this.config.marketAlertThresholdPct,
        calendarMaxEvents: 3,
        calendarLookaheadDays: 7,
        calendarDisplayMode: 'editorial-focus',
        calendarShowTime: true,
        calendarShowLocation: true,
        calendarShowDescription: false,
        calendarShowSource: false,
        calendarShowAllDay: true,
        issDisplayMode: 'silent-until-pass',
        issShowSkyArc: true,
        issPrePassNotice: true,
        issShowTelemetryDetails: false,
        issMinPassElevDeg: 10,
        haDisplayMode: 'always',
        haMaxVitals: 5,
        proxmoxDisplayMode: 'alerts-only',
        proxmoxMetrics: ['cpu', 'ram', 'vms', 'storage'],
        proxmoxWarnThresholdPct: 85,
        features: ProfileFeaturesSchema.parse({
          showSecondaryLocation: true,
          enableSevereAlerts: true
        }),
        updatedAt: nowIso
      },
      {
        id: 'quiet-minimal',
        name: 'Quiet Ambient',
        description: 'Calm minimalist canvas showing only wordmark, clock, weather, solar phase, and horizon.',
        theme: null,
        sceneryMode: 'minimal',
        fontScale: 1.05,
        propertyName: this.settings.propertyName,
        primaryLocation: basePrimary,
        secondaryLocation: { ...baseSecondary, enabled: false },
        rainForecastDays: 7,
        rainThresholdPct: 25,
        severeAlertMinSeverity: 'warning',
        settingsRevealDelaySec: 1.0,
        marketSymbols: [...DEFAULT_MARKET_SYMBOLS],
        marketMoverThresholdPct: this.config.marketAlertThresholdPct,
        calendarMaxEvents: 2,
        calendarLookaheadDays: 7,
        calendarDisplayMode: 'editorial-focus',
        calendarShowTime: true,
        calendarShowLocation: false,
        calendarShowDescription: false,
        calendarShowSource: false,
        calendarShowAllDay: false,
        issDisplayMode: 'silent-until-pass',
        issShowSkyArc: false,
        issPrePassNotice: false,
        issShowTelemetryDetails: false,
        issMinPassElevDeg: 10,
        haDisplayMode: 'alerts-only',
        haMaxVitals: 3,
        proxmoxDisplayMode: 'hidden',
        proxmoxMetrics: ['cpu', 'ram', 'vms', 'storage'],
        proxmoxWarnThresholdPct: 85,
        features: ProfileFeaturesSchema.parse({
          showWordmark: true,
          showClock: true,
          showDate: false,
          showWeather: true,
          showSolarPhase: true,
          showSunEvents: false,
          showRainForecast: false,
          showSecondaryLocation: false,
          showHaVitals: false,
          showMarketTicker: false,
          showMarketMover: false,
          showCalendar: false,
          showIss: false,
          showReceiverStatus: false,
          showHorizon: true,
          enableAircraftOverlay: false,
          enableSecurityOverlay: false,
          enableSevereAlerts: false
        }),
        updatedAt: nowIso
      }
    ];

    this.profiles.clear();
    for (const p of starters) {
      this.profiles.set(p.id, p);
    }
  }

  private async persistProfiles(): Promise<void> {
    await fs.mkdir(this.config.dataDir, { recursive: true });
    const list = Array.from(this.profiles.values());
    await fs.writeFile(this.profilesFile, JSON.stringify(list, null, 2), 'utf8');
  }

  async init(): Promise<void> {
    await fs.mkdir(this.config.dataDir, { recursive: true });
    try {
      const raw = await fs.readFile(this.horizonFile, 'utf8');
      const parsed = HorizonConfigSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        this.horizon = parsed.data;
      }
    } catch {
      // No saved custom horizon yet; default lakehouse silhouette stays active.
    }

    try {
      const rawSettings = await fs.readFile(this.settingsFile, 'utf8');
      const parsedSettings = AtriumSettingsSchema.safeParse(JSON.parse(rawSettings));
      if (parsedSettings.success) {
        this.settings = parsedSettings.data;
        this.weather.forecastDaysWindow = this.settings.rainForecastDays;
        this.weather.rainThresholdPct = this.settings.rainThresholdPct;
        this.secondaryWeather.forecastDaysWindow = this.settings.rainForecastDays;
        this.secondaryWeather.rainThresholdPct = this.settings.rainThresholdPct;
      }
    } catch {
      // No persisted settings file yet; defaults remain active.
    }

    try {
      const rawProfiles = await fs.readFile(this.profilesFile, 'utf8');
      const arr = JSON.parse(rawProfiles);
      if (Array.isArray(arr) && arr.length > 0) {
        const loaded = new Map<string, DisplayProfile>();
        for (const item of arr) {
          const parsed = DisplayProfileSchema.safeParse(item);
          if (parsed.success) {
            loaded.set(parsed.data.id, parsed.data);
          }
        }
        if (loaded.size > 0) {
          if (!loaded.has('default')) {
            const def = this.profiles.get('default');
            if (def) loaded.set('default', def);
          }
          this.profiles = loaded;
        }
      }
    } catch {
      // Seeded starter profiles remain active until first profile save.
    }

    try {
      const rawInt = await fs.readFile(this.integrationsFile, 'utf8');
      const data = JSON.parse(rawInt) as Partial<StoredIntegrations>;
      const wProv = WeatherApiProviderSchema.safeParse(data.weather?.provider);
      const fProv = FinanceApiProviderSchema.safeParse(data.finance?.provider);
      const cProv = CryptoApiProviderSchema.safeParse(data.crypto?.provider);
      this.integrations = {
        weather: {
          provider: wProv.success ? wProv.data : this.integrations.weather.provider,
          baseUrl: typeof data.weather?.baseUrl === 'string' ? data.weather.baseUrl : this.integrations.weather.baseUrl,
          apiKey: typeof data.weather?.apiKey === 'string' ? data.weather.apiKey : ''
        },
        finance: {
          provider: fProv.success ? fProv.data : this.integrations.finance.provider,
          baseUrl: typeof data.finance?.baseUrl === 'string' ? data.finance.baseUrl : this.integrations.finance.baseUrl,
          apiKey: typeof data.finance?.apiKey === 'string' ? data.finance.apiKey : ''
        },
        crypto: {
          provider: cProv.success ? cProv.data : this.integrations.crypto.provider,
          baseUrl: typeof data.crypto?.baseUrl === 'string' ? data.crypto.baseUrl : this.integrations.crypto.baseUrl,
          apiKey: typeof data.crypto?.apiKey === 'string' ? data.crypto.apiKey : ''
        },
        homeAssistant: {
          enabled:
            typeof data.homeAssistant?.enabled === 'boolean'
              ? data.homeAssistant.enabled
              : this.integrations.homeAssistant.enabled,
          baseUrl:
            typeof data.homeAssistant?.baseUrl === 'string'
              ? data.homeAssistant.baseUrl
              : this.integrations.homeAssistant.baseUrl,
          token:
            typeof data.homeAssistant?.token === 'string'
              ? data.homeAssistant.token
              : '',
          entities:
            typeof data.homeAssistant?.entities === 'string'
              ? data.homeAssistant.entities
              : this.integrations.homeAssistant.entities
        },
        proxmox: {
          enabled:
            typeof data.proxmox?.enabled === 'boolean'
              ? data.proxmox.enabled
              : this.integrations.proxmox.enabled,
          baseUrl:
            typeof data.proxmox?.baseUrl === 'string'
              ? data.proxmox.baseUrl
              : this.integrations.proxmox.baseUrl,
          nodeName:
            typeof data.proxmox?.nodeName === 'string'
              ? data.proxmox.nodeName
              : this.integrations.proxmox.nodeName,
          tokenId:
            typeof data.proxmox?.tokenId === 'string'
              ? data.proxmox.tokenId
              : this.integrations.proxmox.tokenId,
          tokenSecret:
            typeof data.proxmox?.tokenSecret === 'string'
              ? data.proxmox.tokenSecret
              : '',
          allowSelfSignedTls:
            typeof data.proxmox?.allowSelfSignedTls === 'boolean'
              ? data.proxmox.allowSelfSignedTls
              : this.integrations.proxmox.allowSelfSignedTls
        },
        spotify: {
          enabled:
            typeof data.spotify?.enabled === 'boolean'
              ? data.spotify.enabled
              : this.integrations.spotify.enabled,
          playlistUrl:
            typeof data.spotify?.playlistUrl === 'string' &&
            data.spotify.playlistUrl.trim()
              ? data.spotify.playlistUrl
              : this.integrations.spotify.playlistUrl,
          embedCompact:
            typeof data.spotify?.embedCompact === 'boolean'
              ? data.spotify.embedCompact
              : this.integrations.spotify.embedCompact,
          clientId:
            typeof data.spotify?.clientId === 'string'
              ? data.spotify.clientId
              : this.integrations.spotify.clientId,
          clientSecret:
            typeof data.spotify?.clientSecret === 'string'
              ? data.spotify.clientSecret
              : ''
        },
        calendar: {
          feeds: Array.isArray(data.calendar?.feeds)
            ? data.calendar!.feeds.filter(
                (f): f is StoredCalendarFeed =>
                  Boolean(f && typeof f.id === 'string' && typeof f.name === 'string' && typeof f.url === 'string')
              )
            : []
        },
        iss: {
          mode: data.iss?.mode === 'live' ? 'live' : this.integrations.iss.mode,
          minPassElevDeg:
            typeof data.iss?.minPassElevDeg === 'number'
              ? Math.max(5, Math.min(45, Math.round(data.iss.minPassElevDeg)))
              : this.integrations.iss.minPassElevDeg
        },
        updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : new Date().toISOString()
      };
    } catch {
      // No saved integrations yet; env defaults remain active.
    }

    try {
      const rawCams = await fs.readFile(this.camerasFile, 'utf8');
      const arr = JSON.parse(rawCams);
      if (Array.isArray(arr)) {
        this.cameras = arr
          .filter((c): c is StoredSecurityCamera => Boolean(c && typeof c.id === 'string' && typeof c.name === 'string'))
          .map((c) => ({
            id: c.id,
            name: c.name,
            provider: c.provider ?? 'mock',
            streamType: c.streamType ?? 'mock-canvas',
            streamUrl: typeof c.streamUrl === 'string' ? c.streamUrl : '',
            credentials: typeof c.credentials === 'string' ? c.credentials : '',
            defaultTtlSeconds:
              typeof c.defaultTtlSeconds === 'number'
                ? Math.max(5, Math.min(300, Math.round(c.defaultTtlSeconds)))
                : 30,
            motionTriggerTopic:
              typeof c.motionTriggerTopic === 'string' ? c.motionTriggerTopic : '',
            enabled: c.enabled !== false,
            updatedAt:
              typeof c.updatedAt === 'string' ? c.updatedAt : new Date().toISOString()
          }));
      }
    } catch {
      const nowIso = new Date().toISOString();
      this.cameras = [
        {
          id: 'cam-dock',
          name: 'Dock Approach',
          provider: 'mock',
          streamType: 'mock-canvas',
          streamUrl: '',
          credentials: '',
          defaultTtlSeconds: 30,
          motionTriggerTopic: 'binary_sensor.dock_motion',
          enabled: true,
          updatedAt: nowIso
        },
        {
          id: 'cam-drive',
          name: 'North Drive',
          provider: 'mock',
          streamType: 'mock-canvas',
          streamUrl: '',
          credentials: '',
          defaultTtlSeconds: 30,
          motionTriggerTopic: 'binary_sensor.driveway_motion',
          enabled: true,
          updatedAt: nowIso
        }
      ];
    }

    this.syncTrackedMarketSymbols();
    this.calendarEvents = await fetchCalendarFeeds(this.integrations.calendar.feeds);

    if (this.config.displayMode === 'live') {
      this.solarSimulated = false;
      this.syncRealSolar();
    }

    this.tickHandle = setInterval(() => this.onTick(), 1000);
  }

  stop(): void {
    if (this.tickHandle) {
      clearInterval(this.tickHandle);
      this.tickHandle = null;
    }
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  private syncRealSolar(): void {
    const pos = calculateSolarPosition(
      this.settings.primaryLocation.lat,
      this.settings.primaryLocation.lon,
      new Date()
    );
    this.solarElevationDeg = pos.elevationDeg;
    this.solarAzimuthDeg = pos.azimuthDeg;
  }

  getSettings(): AtriumSettings {
    return {
      ...this.settings,
      primaryLocation: { ...this.settings.primaryLocation },
      secondaryLocation: { ...this.settings.secondaryLocation }
    };
  }

  async updateSettings(input: UpdateSettingsInput): Promise<AtriumSettings> {
    const merged: AtriumSettings = {
      ...this.settings,
      ...(input.propertyName !== undefined ? { propertyName: input.propertyName } : {}),
      ...(input.fontScale !== undefined ? { fontScale: input.fontScale } : {}),
      ...(input.rainForecastDays !== undefined ? { rainForecastDays: input.rainForecastDays } : {}),
      ...(input.rainThresholdPct !== undefined ? { rainThresholdPct: input.rainThresholdPct } : {}),
      ...(input.severeAlertsEnabled !== undefined ? { severeAlertsEnabled: input.severeAlertsEnabled } : {}),
      ...(input.severeAlertMinSeverity !== undefined
        ? { severeAlertMinSeverity: input.severeAlertMinSeverity }
        : {}),
      primaryLocation: {
        ...this.settings.primaryLocation,
        ...(input.primaryLocation ?? {})
      },
      secondaryLocation: {
        ...this.settings.secondaryLocation,
        ...(input.secondaryLocation ?? {})
      }
    };

    const validated = AtriumSettingsSchema.parse(merged);
    this.settings = validated;
    this.weather.forecastDaysWindow = validated.rainForecastDays;
    this.weather.rainThresholdPct = validated.rainThresholdPct;
    this.secondaryWeather.forecastDaysWindow = validated.rainForecastDays;
    this.secondaryWeather.rainThresholdPct = validated.rainThresholdPct;

    if (!this.solarSimulated) {
      this.syncRealSolar();
    }

    await fs.mkdir(this.config.dataDir, { recursive: true });
    await fs.writeFile(this.settingsFile, JSON.stringify(validated, null, 2), 'utf8');

    // Keep the 'default' profile synchronized with legacy updateSettings calls.
    const existingDefault = this.profiles.get('default');
    if (existingDefault) {
      this.profiles.set('default', {
        ...existingDefault,
        propertyName: validated.propertyName,
        fontScale: validated.fontScale,
        primaryLocation: { ...validated.primaryLocation },
        secondaryLocation: { ...validated.secondaryLocation },
        rainForecastDays: validated.rainForecastDays,
        rainThresholdPct: validated.rainThresholdPct,
        severeAlertMinSeverity: validated.severeAlertMinSeverity,
        features: {
          ...existingDefault.features,
          showSecondaryLocation: validated.secondaryLocation.enabled,
          enableSevereAlerts: validated.severeAlertsEnabled
        },
        updatedAt: new Date().toISOString()
      });
      await this.persistProfiles();
    }

    this.emit();
    return this.getSettings();
  }

  private async persistIntegrations(): Promise<void> {
    await fs.mkdir(this.config.dataDir, { recursive: true });
    await fs.writeFile(
      this.integrationsFile,
      JSON.stringify(this.integrations, null, 2),
      'utf8'
    );
  }

  private async persistCameras(): Promise<void> {
    await fs.mkdir(this.config.dataDir, { recursive: true });
    await fs.writeFile(
      this.camerasFile,
      JSON.stringify(this.cameras, null, 2),
      'utf8'
    );
  }

  listCameras(): SecurityCamera[] {
    return this.cameras.map((cam) => ({
      id: cam.id,
      name: cam.name,
      provider: cam.provider,
      streamType: cam.streamType,
      streamUrl: scrubCameraUrl(cam.streamUrl),
      hasCredentials: Boolean(cam.credentials.trim()),
      credentialsMasked: maskApiKey(cam.credentials),
      defaultTtlSeconds: cam.defaultTtlSeconds,
      motionTriggerTopic: cam.motionTriggerTopic,
      enabled: cam.enabled,
      updatedAt: cam.updatedAt
    }));
  }

  async upsertCamera(
    id: string,
    input: UpsertSecurityCameraInput
  ): Promise<SecurityCamera> {
    const validId = ProfileIdSchema.parse(id);
    const existingIdx = this.cameras.findIndex((c) => c.id === validId);
    const existing = existingIdx >= 0 ? this.cameras[existingIdx] : undefined;
    const nowIso = new Date().toISOString();

    const nextCam: StoredSecurityCamera = {
      id: validId,
      name: input.name ?? existing?.name ?? validId,
      provider: input.provider ?? existing?.provider ?? 'go2rtc',
      streamType: input.streamType ?? existing?.streamType ?? 'webrtc',
      streamUrl:
        input.streamUrl !== undefined ? input.streamUrl : (existing?.streamUrl ?? ''),
      credentials: input.clearCredentials
        ? ''
        : input.credentials !== undefined && input.credentials.trim() !== ''
          ? input.credentials.trim()
          : (existing?.credentials ?? ''),
      defaultTtlSeconds:
        input.defaultTtlSeconds ?? existing?.defaultTtlSeconds ?? 30,
      motionTriggerTopic:
        input.motionTriggerTopic !== undefined
          ? input.motionTriggerTopic
          : (existing?.motionTriggerTopic ?? ''),
      enabled: input.enabled ?? existing?.enabled ?? true,
      updatedAt: nowIso
    };

    if (existingIdx >= 0) {
      this.cameras[existingIdx] = nextCam;
    } else {
      this.cameras.push(nextCam);
    }

    await this.persistCameras();
    this.emit();
    return this.listCameras().find((c) => c.id === validId)!;
  }

  async deleteCamera(id: string): Promise<'deleted' | 'missing'> {
    const prevLen = this.cameras.length;
    this.cameras = this.cameras.filter((c) => c.id !== id);
    if (this.cameras.length === prevLen) {
      return 'missing';
    }
    await this.persistCameras();
    this.emit();
    return 'deleted';
  }

  private syncTrackedMarketSymbols(): void {
    const wanted = new Set<string>(DEFAULT_MARKET_SYMBOLS);
    for (const p of this.profiles.values()) {
      for (const sym of p.marketSymbols) {
        wanted.add(sym);
      }
    }
    const existing = new Map(this.markets.map((q) => [q.symbol, q]));
    const next: MarketQuote[] = [];
    for (const sym of wanted) {
      next.push(existing.get(sym) ?? buildSeedQuote(sym));
    }
    this.markets = next;
  }

  getIntegrationsStatus(): ApiIntegrationsStatus {
    const wSaved = this.integrations.weather.apiKey.trim();
    const wEnv = this.config.weatherApiKey.trim();
    const wEffective = wSaved || wEnv;

    const fSaved = this.integrations.finance.apiKey.trim();
    const fEnv = this.config.financeApiKey.trim();
    const fEffective = fSaved || fEnv;

    const cSaved = this.integrations.crypto.apiKey.trim();
    const cEnv = this.config.cryptoApiKey.trim();
    const cEffective = cSaved || cEnv;

    const haSaved = this.integrations.homeAssistant.token.trim();
    const haEnv = this.config.haToken.trim();
    const haEffective = haSaved || haEnv;

    const pveSaved = this.integrations.proxmox.tokenSecret.trim();
    const pveEnv = this.config.proxmoxTokenSecret.trim();
    const pveEffective = pveSaved || pveEnv;

    const spSaved = this.integrations.spotify.clientSecret.trim();
    const spEnv = this.config.spotifyClientSecret.trim();
    const spEffective = spSaved || spEnv;

    return {
      weather: {
        provider: this.integrations.weather.provider,
        baseUrl: this.integrations.weather.baseUrl,
        hasApiKey: Boolean(wEffective),
        apiKeyMasked: maskApiKey(wEffective),
        keySource: wSaved ? 'saved' : wEnv ? 'env' : 'none'
      },
      finance: {
        provider: this.integrations.finance.provider,
        baseUrl: this.integrations.finance.baseUrl,
        hasApiKey: Boolean(fEffective),
        apiKeyMasked: maskApiKey(fEffective),
        keySource: fSaved ? 'saved' : fEnv ? 'env' : 'none'
      },
      crypto: {
        provider: this.integrations.crypto.provider,
        baseUrl: this.integrations.crypto.baseUrl,
        hasApiKey: Boolean(cEffective),
        apiKeyMasked: maskApiKey(cEffective),
        keySource: cSaved ? 'saved' : cEnv ? 'env' : 'none'
      },
      homeAssistant: {
        enabled: this.integrations.homeAssistant.enabled,
        baseUrl: this.integrations.homeAssistant.baseUrl,
        hasToken: Boolean(haEffective),
        tokenMasked: maskApiKey(haEffective),
        tokenSource: haSaved ? 'saved' : haEnv ? 'env' : 'none',
        entities: this.integrations.homeAssistant.entities
      },
      proxmox: {
        enabled: this.integrations.proxmox.enabled,
        baseUrl: this.integrations.proxmox.baseUrl,
        nodeName: this.integrations.proxmox.nodeName,
        tokenId: this.integrations.proxmox.tokenId,
        hasTokenSecret: Boolean(pveEffective),
        tokenSecretMasked: maskApiKey(pveEffective),
        tokenSource: pveSaved ? 'saved' : pveEnv ? 'env' : 'none',
        allowSelfSignedTls: this.integrations.proxmox.allowSelfSignedTls
      },
      spotify: {
        enabled: this.integrations.spotify.enabled,
        playlistUrl: this.integrations.spotify.playlistUrl,
        embedCompact: this.integrations.spotify.embedCompact,
        clientId: this.integrations.spotify.clientId,
        hasClientSecret: Boolean(spEffective),
        clientSecretMasked: maskApiKey(spEffective),
        secretSource: spSaved ? 'saved' : spEnv ? 'env' : 'none'
      },
      calendar: {
        feeds: this.integrations.calendar.feeds.map((f) => ({
          id: f.id,
          name: f.name,
          urlMasked: maskFeedUrl(f.url),
          hasUrl: Boolean(f.url.trim()),
          enabled: f.enabled
        }))
      },
      iss: {
        mode: this.integrations.iss.mode,
        minPassElevDeg: this.integrations.iss.minPassElevDeg
      },
      updatedAt: this.integrations.updatedAt
    };
  }

  async updateIntegrations(
    input: UpdateApiIntegrationsInput
  ): Promise<ApiIntegrationsStatus> {
    const nowIso = new Date().toISOString();

    if (input.weather) {
      this.integrations.weather = {
        provider: input.weather.provider ?? this.integrations.weather.provider,
        baseUrl:
          input.weather.baseUrl !== undefined
            ? input.weather.baseUrl
            : this.integrations.weather.baseUrl,
        apiKey: input.weather.clearApiKey
          ? ''
          : input.weather.apiKey !== undefined && input.weather.apiKey.trim() !== ''
            ? input.weather.apiKey.trim()
            : this.integrations.weather.apiKey
      };
    }

    if (input.finance) {
      this.integrations.finance = {
        provider: input.finance.provider ?? this.integrations.finance.provider,
        baseUrl:
          input.finance.baseUrl !== undefined
            ? input.finance.baseUrl
            : this.integrations.finance.baseUrl,
        apiKey: input.finance.clearApiKey
          ? ''
          : input.finance.apiKey !== undefined && input.finance.apiKey.trim() !== ''
            ? input.finance.apiKey.trim()
            : this.integrations.finance.apiKey
      };
    }

    if (input.crypto) {
      this.integrations.crypto = {
        provider: input.crypto.provider ?? this.integrations.crypto.provider,
        baseUrl:
          input.crypto.baseUrl !== undefined
            ? input.crypto.baseUrl
            : this.integrations.crypto.baseUrl,
        apiKey: input.crypto.clearApiKey
          ? ''
          : input.crypto.apiKey !== undefined && input.crypto.apiKey.trim() !== ''
            ? input.crypto.apiKey.trim()
            : this.integrations.crypto.apiKey
      };
    }

    if (input.homeAssistant) {
      this.integrations.homeAssistant = {
        enabled:
          input.homeAssistant.enabled ?? this.integrations.homeAssistant.enabled,
        baseUrl:
          input.homeAssistant.baseUrl !== undefined
            ? input.homeAssistant.baseUrl
            : this.integrations.homeAssistant.baseUrl,
        token: input.homeAssistant.clearToken
          ? ''
          : input.homeAssistant.token !== undefined &&
              input.homeAssistant.token.trim() !== ''
            ? input.homeAssistant.token.trim()
            : this.integrations.homeAssistant.token,
        entities:
          input.homeAssistant.entities !== undefined
            ? input.homeAssistant.entities
            : this.integrations.homeAssistant.entities
      };
    }

    if (input.proxmox) {
      this.integrations.proxmox = {
        enabled: input.proxmox.enabled ?? this.integrations.proxmox.enabled,
        baseUrl:
          input.proxmox.baseUrl !== undefined
            ? input.proxmox.baseUrl
            : this.integrations.proxmox.baseUrl,
        nodeName:
          input.proxmox.nodeName !== undefined
            ? input.proxmox.nodeName
            : this.integrations.proxmox.nodeName,
        tokenId:
          input.proxmox.tokenId !== undefined
            ? input.proxmox.tokenId
            : this.integrations.proxmox.tokenId,
        tokenSecret: input.proxmox.clearTokenSecret
          ? ''
          : input.proxmox.tokenSecret !== undefined &&
              input.proxmox.tokenSecret.trim() !== ''
            ? input.proxmox.tokenSecret.trim()
            : this.integrations.proxmox.tokenSecret,
        allowSelfSignedTls:
          input.proxmox.allowSelfSignedTls ??
          this.integrations.proxmox.allowSelfSignedTls
      };
    }

    if (input.spotify) {
      this.integrations.spotify = {
        enabled: input.spotify.enabled ?? this.integrations.spotify.enabled,
        playlistUrl:
          input.spotify.playlistUrl !== undefined &&
          input.spotify.playlistUrl.trim() !== ''
            ? input.spotify.playlistUrl.trim()
            : this.integrations.spotify.playlistUrl,
        embedCompact:
          input.spotify.embedCompact ?? this.integrations.spotify.embedCompact,
        clientId:
          input.spotify.clientId !== undefined
            ? input.spotify.clientId
            : this.integrations.spotify.clientId,
        clientSecret: input.spotify.clearClientSecret
          ? ''
          : input.spotify.clientSecret !== undefined &&
              input.spotify.clientSecret.trim() !== ''
            ? input.spotify.clientSecret.trim()
            : this.integrations.spotify.clientSecret
      };
    }

    let refreshCalendar = false;
    if (input.calendar) {
      if (input.calendar.addFeed) {
        const slug = input.calendar.addFeed.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 28) || 'feed';
        const feedId = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
        this.integrations.calendar.feeds.push({
          id: feedId,
          name: input.calendar.addFeed.name,
          url: input.calendar.addFeed.url,
          enabled: true
        });
        refreshCalendar = true;
      }
      if (input.calendar.removeFeedId) {
        this.integrations.calendar.feeds = this.integrations.calendar.feeds.filter(
          (f) => f.id !== input.calendar!.removeFeedId
        );
        refreshCalendar = true;
      }
      if (input.calendar.toggleFeed) {
        const target = this.integrations.calendar.feeds.find(
          (f) => f.id === input.calendar!.toggleFeed!.id
        );
        if (target) {
          target.enabled = input.calendar.toggleFeed.enabled;
          refreshCalendar = true;
        }
      }
    }

    if (input.iss) {
      this.integrations.iss = {
        mode: input.iss.mode ?? this.integrations.iss.mode,
        minPassElevDeg: input.iss.minPassElevDeg ?? this.integrations.iss.minPassElevDeg
      };
    }

    this.integrations.updatedAt = nowIso;
    await this.persistIntegrations();
    if (refreshCalendar) {
      this.calendarEvents = await fetchCalendarFeeds(
        this.integrations.calendar.feeds,
        Date.now(),
        true
      );
    }
    this.emit();
    return this.getIntegrationsStatus();
  }

  listProfiles(): DisplayProfile[] {
    return Array.from(this.profiles.values()).map((p) => ({
      ...p,
      primaryLocation: { ...p.primaryLocation },
      secondaryLocation: { ...p.secondaryLocation },
      marketSymbols: [...p.marketSymbols],
      features: { ...p.features }
    }));
  }

  async upsertProfile(id: string, input: UpsertProfileInput): Promise<DisplayProfile> {
    const validId = ProfileIdSchema.parse(id);
    const existing = this.profiles.get(validId) ?? this.profiles.get('default')!;
    const nowIso = new Date().toISOString();

    const mergedFeatures = ProfileFeaturesSchema.parse({
      ...existing.features,
      ...(input.features ?? {})
    });

    const nextSecondary = {
      ...existing.secondaryLocation,
      ...(input.secondaryLocation ?? {}),
      enabled: mergedFeatures.showSecondaryLocation
    };

    const nextSymbols = input.marketSymbols
      ? Array.from(
          new Set(input.marketSymbols.map((s) => MarketSymbolSchema.parse(s)))
        )
      : [...existing.marketSymbols];

    const nextProfile = DisplayProfileSchema.parse({
      id: validId,
      name: input.name ?? (this.profiles.has(validId) ? existing.name : validId),
      description: input.description ?? (this.profiles.has(validId) ? existing.description : ''),
      theme: input.theme !== undefined ? input.theme : existing.theme,
      sceneryMode: input.sceneryMode ?? existing.sceneryMode,
      fontScale: input.fontScale ?? existing.fontScale,
      propertyName: input.propertyName ?? existing.propertyName,
      primaryLocation: {
        ...existing.primaryLocation,
        ...(input.primaryLocation ?? {})
      },
      secondaryLocation: nextSecondary,
      rainForecastDays: input.rainForecastDays ?? existing.rainForecastDays,
      rainThresholdPct: input.rainThresholdPct ?? existing.rainThresholdPct,
      severeAlertMinSeverity: input.severeAlertMinSeverity ?? existing.severeAlertMinSeverity,
      settingsRevealDelaySec: input.settingsRevealDelaySec ?? existing.settingsRevealDelaySec,
      marketSymbols: nextSymbols.length > 0 ? nextSymbols : [...DEFAULT_MARKET_SYMBOLS],
      marketMoverThresholdPct:
        input.marketMoverThresholdPct ?? existing.marketMoverThresholdPct,
      calendarMaxEvents: input.calendarMaxEvents ?? existing.calendarMaxEvents,
      calendarLookaheadDays:
        input.calendarLookaheadDays ?? existing.calendarLookaheadDays,
      calendarDisplayMode:
        input.calendarDisplayMode ?? existing.calendarDisplayMode,
      calendarShowTime: input.calendarShowTime ?? existing.calendarShowTime,
      calendarShowLocation:
        input.calendarShowLocation ?? existing.calendarShowLocation,
      calendarShowDescription:
        input.calendarShowDescription ?? existing.calendarShowDescription,
      calendarShowSource: input.calendarShowSource ?? existing.calendarShowSource,
      calendarShowAllDay: input.calendarShowAllDay ?? existing.calendarShowAllDay,
      issDisplayMode: input.issDisplayMode ?? existing.issDisplayMode,
      issShowSkyArc: input.issShowSkyArc ?? existing.issShowSkyArc,
      issPrePassNotice: input.issPrePassNotice ?? existing.issPrePassNotice,
      issShowTelemetryDetails:
        input.issShowTelemetryDetails ?? existing.issShowTelemetryDetails,
      issMinPassElevDeg: input.issMinPassElevDeg ?? existing.issMinPassElevDeg,
      haDisplayMode: input.haDisplayMode ?? existing.haDisplayMode,
      haMaxVitals: input.haMaxVitals ?? existing.haMaxVitals,
      proxmoxDisplayMode: input.proxmoxDisplayMode ?? existing.proxmoxDisplayMode,
      proxmoxMetrics:
        input.proxmoxMetrics && input.proxmoxMetrics.length > 0
          ? Array.from(new Set(input.proxmoxMetrics))
          : [...existing.proxmoxMetrics],
      proxmoxWarnThresholdPct:
        input.proxmoxWarnThresholdPct ?? existing.proxmoxWarnThresholdPct,
      features: mergedFeatures,
      updatedAt: nowIso
    });

    this.profiles.set(validId, nextProfile);
    this.syncTrackedMarketSymbols();
    await this.persistProfiles();

    // Keep global settings in sync when editing the 'default' profile.
    if (validId === 'default') {
      this.settings = {
        propertyName: nextProfile.propertyName,
        primaryLocation: { ...nextProfile.primaryLocation },
        secondaryLocation: { ...nextProfile.secondaryLocation },
        fontScale: nextProfile.fontScale,
        rainForecastDays: nextProfile.rainForecastDays,
        rainThresholdPct: nextProfile.rainThresholdPct,
        severeAlertsEnabled: nextProfile.features.enableSevereAlerts,
        severeAlertMinSeverity: nextProfile.severeAlertMinSeverity
      };
      this.weather.forecastDaysWindow = nextProfile.rainForecastDays;
      this.weather.rainThresholdPct = nextProfile.rainThresholdPct;
      this.secondaryWeather.forecastDaysWindow = nextProfile.rainForecastDays;
      this.secondaryWeather.rainThresholdPct = nextProfile.rainThresholdPct;
      await fs.writeFile(this.settingsFile, JSON.stringify(this.settings, null, 2), 'utf8');
    }

    this.emit();
    return {
      ...nextProfile,
      primaryLocation: { ...nextProfile.primaryLocation },
      secondaryLocation: { ...nextProfile.secondaryLocation },
      features: { ...nextProfile.features }
    };
  }

  async deleteProfile(id: string): Promise<'deleted' | 'protected' | 'missing'> {
    if (id === 'default') {
      return 'protected';
    }
    if (!this.profiles.has(id)) {
      return 'missing';
    }
    this.profiles.delete(id);
    await this.persistProfiles();
    this.emit();
    return 'deleted';
  }

  async triggerSevereAlert(input: TriggerSevereAlertInput): Promise<SevereWeatherAlert[]> {
    if (input.enableOptIn !== undefined) {
      const targetId = input.profileId ?? 'default';
      const existingProfile = this.profiles.get(targetId);
      if (existingProfile) {
        const updatedProfile: DisplayProfile = {
          ...existingProfile,
          features: {
            ...existingProfile.features,
            enableSevereAlerts: input.enableOptIn
          },
          updatedAt: new Date().toISOString()
        };
        this.profiles.set(targetId, updatedProfile);
        await this.persistProfiles();
      }

      if (targetId === 'default') {
        this.settings.severeAlertsEnabled = input.enableOptIn;
        await fs.mkdir(this.config.dataDir, { recursive: true });
        await fs.writeFile(this.settingsFile, JSON.stringify(this.settings, null, 2), 'utf8');
      }
    }

    if (input.action === 'clear') {
      this.rawSevereAlerts = [];
      this.emit();
      return [];
    }

    const now = new Date();
    const expires = new Date(now.getTime() + input.durationMinutes * 60_000);
    const locationName =
      input.locationTarget === 'secondary'
        ? this.settings.secondaryLocation.name
        : this.settings.propertyName;

    const preset = input.preset ?? 'tornado-warning';
    const meta =
      preset === 'tornado-warning'
        ? {
            event: 'Tornado Warning',
            severity: 'warning' as const,
            headline:
              'Radar-indicated rotation moving northeast at 35 mph. Take shelter in an interior room immediately.'
          }
        : preset === 'tornado-watch'
          ? {
              event: 'Tornado Watch',
              severity: 'watch' as const,
              headline:
                'Conditions are favorable for the development of severe thunderstorms and isolated tornadoes.'
            }
          : {
              event: 'Severe Thunderstorm Warning',
              severity: 'warning' as const,
              headline:
                'Damaging wind gusts up to 65 mph and quarter-size hail approaching the waterfront.'
            };

    const nextAlert: SevereWeatherAlert = {
      id: crypto.randomUUID(),
      locationName,
      event: meta.event,
      severity: meta.severity,
      headline: meta.headline,
      issuedAtIso: now.toISOString(),
      expiresAtIso: expires.toISOString(),
      source: this.config.displayMode === 'mock' ? 'MOCK-NWS' : 'NWS'
    };

    // Replace existing alert of same event+location to avoid duplicates
    this.rawSevereAlerts = [
      nextAlert,
      ...this.rawSevereAlerts.filter(
        (a) => !(a.event === nextAlert.event && a.locationName === nextAlert.locationName)
      )
    ];

    this.emit();
    return filterActiveSevereAlerts(this.rawSevereAlerts, this.settings, now.getTime());
  }

  private getSurfaceHealth(): SurfaceHealth {
    const wledEnabled = this.config.wledEnabled === 'true';
    const mcpEnabled = this.config.mcpEnabled === 'true';
    const acpEnabled = this.config.acpEnabled === 'true';
    const tgDetail = this.config.hasTelegramToken
      ? this.config.telegramMode === 'hybrid'
        ? this.config.hasLlmKey
          ? 'hybrid+llm'
          : 'hybrid-zero-ai'
        : this.config.telegramMode
      : 'ready (token pending)';

    return {
      wled: {
        state: wledEnabled ? 'ready' : 'standby',
        detail: wledEnabled ? 'Rack-Display contract queued' : 'disabled'
      },
      mcp: {
        state: mcpEnabled ? 'ready' : 'standby',
        detail: mcpEnabled ? 'Streamable HTTP + stdio core' : 'disabled'
      },
      acp: {
        state: acpEnabled ? 'ready' : 'standby',
        detail: acpEnabled ? 'JSON-RPC + self-mount core' : 'disabled'
      },
      telegram: {
        state: this.config.hasTelegramToken ? 'online' : 'ready',
        detail: tgDetail
      },
      homeAssistant: {
        state:
          this.integrations.homeAssistant.enabled &&
          this.integrations.homeAssistant.baseUrl
            ? 'ready'
            : this.config.displayMode === 'mock'
              ? 'mock'
              : 'ready',
        detail:
          this.integrations.homeAssistant.enabled &&
          this.integrations.homeAssistant.baseUrl
            ? 'configured'
            : this.config.displayMode === 'mock'
              ? 'simulated vitals'
              : 'WS live'
      },
      weather: {
        state:
          this.integrations.weather.provider !== 'mock'
            ? 'ready'
            : this.config.displayMode === 'mock'
              ? 'mock'
              : 'ready',
        detail:
          this.integrations.weather.provider !== 'mock'
            ? this.integrations.weather.provider
            : this.config.displayMode === 'mock'
              ? 'synthetic atmosphere'
              : 'Open-Meteo'
      },
      adsb: {
        state: this.config.displayMode === 'mock' ? 'mock' : 'ready',
        detail: this.config.displayMode === 'mock' ? 'geofence simulator' : 'ADS-B live'
      }
    };
  }

  getSnapshot(): AtriumSnapshot {
    const now = new Date();
    const sunEvents = calculateSunEvents(
      this.settings.primaryLocation.lat,
      this.settings.primaryLocation.lon,
      now
    );

    let secondaryLocation: SecondaryLocationWeather | null = null;
    if (this.settings.secondaryLocation.enabled) {
      const secPos = calculateSolarPosition(
        this.settings.secondaryLocation.lat,
        this.settings.secondaryLocation.lon,
        now
      );
      const secSun = calculateSunEvents(
        this.settings.secondaryLocation.lat,
        this.settings.secondaryLocation.lon,
        now
      );
      secondaryLocation = {
        name: this.settings.secondaryLocation.name,
        timezone: this.settings.secondaryLocation.timezone,
        solar: {
          elevationDeg: secPos.elevationDeg,
          azimuthDeg: secPos.azimuthDeg,
          phase: secPos.phase,
          sunriseIso: secSun.sunriseIso,
          sunsetIso: secSun.sunsetIso,
          nextEventType: secSun.nextEventType,
          nextEventIso: secSun.nextEventIso,
          simulated: this.config.displayMode === 'mock',
          timelapse: false
        },
        weather: {
          ...this.secondaryWeather,
          forecastDaysWindow: this.settings.rainForecastDays,
          rainThresholdPct: this.settings.rainThresholdPct
        }
      };
    }

    const rawSevereAlerts = this.rawSevereAlerts.filter(
      (a) => Date.parse(a.expiresAtIso) > now.getTime()
    );
    const severeAlerts = filterActiveSevereAlerts(
      rawSevereAlerts,
      this.settings,
      now.getTime()
    );

    return {
      propertyName: this.settings.propertyName,
      theme: this.theme,
      themeLockUntilIso: this.themeLockUntilIso,
      accentOverrideRgb: this.accentOverrideRgb,
      dimming: this.dimming,
      screenOn: this.screenOn,
      solar: {
        elevationDeg: Number(this.solarElevationDeg.toFixed(2)),
        azimuthDeg: Number(this.solarAzimuthDeg.toFixed(1)),
        phase: classifySolarPhase(this.solarElevationDeg),
        sunriseIso: sunEvents.sunriseIso,
        sunsetIso: sunEvents.sunsetIso,
        nextEventType: sunEvents.nextEventType,
        nextEventIso: sunEvents.nextEventIso,
        simulated: this.solarSimulated,
        timelapse: this.solarTimelapse
      },
      weather: { ...this.weather },
      settings: this.getSettings(),
      secondaryLocation,
      secondaryWeatherBaseline: { ...this.secondaryWeather },
      severeAlerts,
      rawSevereAlerts,
      profiles: this.listProfiles(),
      haVitals: this.haVitals.map((v) => ({ ...v })),
      proxmoxVitals: this.proxmoxVitals.map((v) => ({ ...v })),
      receiverOnline: true,
      markets: this.markets.map((m) => ({ ...m })),
      marketThresholdPct: this.config.marketAlertThresholdPct,
      horizon: { ...this.horizon },
      overlay: this.sm.getActive(),
      surfaces: this.getSurfaceHealth(),
      integrations: this.getIntegrationsStatus(),
      cameras: this.listCameras(),
      calendarEvents: this.calendarEvents,
      iss: this.buildIssState(now.getTime()),
      simulationMode: this.config.displayMode === 'mock',
      serverTimeIso: now.toISOString()
    };
  }

  async saveHorizon(input: Omit<HorizonConfig, 'updatedAt'>): Promise<HorizonConfig> {
    const next: HorizonConfig = {
      ...input,
      updatedAt: new Date().toISOString()
    };
    this.horizon = next;
    await fs.mkdir(this.config.dataDir, { recursive: true });
    await fs.writeFile(this.horizonFile, JSON.stringify(next, null, 2), 'utf8');
    this.emit();
    return next;
  }

  applyPreset(presetName: SimulatePresetName): AtriumSnapshot {
    const preset = SIMULATION_PRESETS[presetName];
    this.theme = preset.theme;
    this.accentOverrideRgb = null;
    this.solarSimulated = true;
    this.solarElevationDeg = preset.solarElevationDeg;
    this.solarAzimuthDeg = preset.solarAzimuthDeg;
    this.weather = {
      ...preset.weather,
      forecastDaysWindow: this.weather.forecastDaysWindow,
      rainThresholdPct: this.weather.rainThresholdPct,
      dailyForecast: buildMockDailyForecast(preset.rainForecastMode),
      updatedAt: new Date().toISOString()
    };
    this.emit();
    return this.getSnapshot();
  }

  private onTick(): void {
    this.tickCount += 1;
    let changed = false;

    const prevOverlay = this.sm.getActive();
    const nextOverlay = this.sm.tick(1);
    if (
      prevOverlay.mode !== nextOverlay.mode ||
      nextOverlay.mode === 'SECURITY_EVENT' ||
      nextOverlay.mode === 'FEATURES_EVENT'
    ) {
      changed = true;
    }

    // Prune expired severe weather alerts automatically
    const nowMs = Date.now();
    const beforeCount = this.rawSevereAlerts.length;
    this.rawSevereAlerts = this.rawSevereAlerts.filter(
      (a) => Date.parse(a.expiresAtIso) > nowMs
    );
    if (this.rawSevereAlerts.length !== beforeCount) {
      changed = true;
    }

    // Advance active simulated aircraft smoothly along its glide path
    if (this.sm.getSuspendedState().hasAircraft && nextOverlay.mode === 'AIRCRAFT_EVENT') {
      const a = nextOverlay.aircraft;
      const nextProgress = a.progress + 0.012;
      if (nextProgress >= 1) {
        this.sm.clearAircraft();
      } else {
        this.sm.updateAircraft({
          ...a,
          progress: Number(nextProgress.toFixed(3)),
          distanceNm: Number(Math.max(0.4, (1 - Math.abs(nextProgress - 0.5) * 1.4) * 9.5).toFixed(1)),
          altitudeFt: Math.max(1200, Math.round(a.altitudeFt + a.verticalRateFpm / 60))
        });
      }
      changed = true;
    }

    // Smooth solar timelapse progression when enabled in simulation mode
    if (this.solarTimelapse) {
      this.solarSimulated = true;
      this.solarElevationDeg += 1.4;
      if (this.solarElevationDeg > 72) {
        this.solarElevationDeg = -18;
      }
      this.solarAzimuthDeg = (this.solarAzimuthDeg + 2.5) % 360;
      changed = true;
    } else if (!this.solarSimulated && this.tickCount % 60 === 0) {
      this.syncRealSolar();
      changed = true;
    }

    // Subtle organic jitter for mock HA & Proxmox vitals every 5s
    if (this.tickCount % 5 === 0) {
      this.haVitals = this.haVitals.map((vital) => {
        if (vital.id === 'rack-temp') {
          const val = Number((73.2 + Math.sin(this.tickCount / 19) * 0.8).toFixed(1));
          return { ...vital, value: val, status: val > 82 ? 'warn' : 'nominal' };
        }
        if (vital.id === 'ups-load') {
          const val = Math.round(37 + Math.sin(this.tickCount / 13) * 3);
          return { ...vital, value: val };
        }
        if (vital.id === 'dock-kw') {
          const val = Number((1.3 + Math.abs(Math.cos(this.tickCount / 17)) * 0.4).toFixed(1));
          return { ...vital, value: val };
        }
        return vital;
      });
      this.proxmoxVitals = this.proxmoxVitals.map((vital) => {
        if (vital.id === 'pve-cpu') {
          const val = Math.round(24 + Math.sin(this.tickCount / 11) * 7);
          return { ...vital, value: val };
        }
        if (vital.id === 'pve-ram') {
          const val = Math.round(62 + Math.cos(this.tickCount / 23) * 2);
          return { ...vital, value: val };
        }
        return vital;
      });
      changed = true;
    }

    // Staggered organic mock market drift: update one symbol every 3s (~15s per symbol)
    if (this.tickCount % 3 === 0 && this.markets.length > 0) {
      const targetIdx = ((this.tickCount / 3) * 2) % this.markets.length;
      this.markets = this.markets.map((quote, idx) => {
        if (idx !== targetIdx) return quote;
        const wave = Math.sin(this.tickCount / 14 + idx * 1.7);
        const dir = wave >= 0 ? 1 : -1;
        const magnitudePct = 0.08 + Math.abs(wave) * 0.16;
        const pctStep = magnitudePct * dir;
        const isLarge = quote.price > 1000;
        const minDelta = quote.symbol === 'BTC' ? 18 : isLarge ? 3 : 0.08;
        const rawNext = quote.price * (1 + pctStep / 100);
        const roundedNext = isLarge ? Math.round(rawNext) : Number(rawNext.toFixed(2));
        const nextPrice =
          Math.abs(roundedNext - quote.price) < minDelta
            ? isLarge
              ? Math.round(quote.price + dir * minDelta)
              : Number((quote.price + dir * minDelta).toFixed(2))
            : roundedNext;
        return {
          ...quote,
          price: Math.max(isLarge ? 1 : 0.01, nextPrice),
          changePct24h: Number((quote.changePct24h + pctStep * 0.5).toFixed(2))
        };
      });
      changed = true;
    }

    // Periodic calendar ICS refresh every 5 minutes
    if (this.tickCount % 300 === 0) {
      void fetchCalendarFeeds(this.integrations.calendar.feeds, nowMs).then((events) => {
        this.calendarEvents = events;
        this.emit();
      });
    }

    // Advance simulated ISS overhead flyover smoothly at 1Hz, or track orbital/live position
    if (this.issFlyover) {
      const elapsed = nowMs - this.issFlyover.startedAt;
      if (elapsed >= this.issFlyover.durationMs) {
        this.issFlyover = null;
      } else {
        const progress = elapsed / this.issFlyover.durationMs;
        const pos = computeSimulatedIssPosition(nowMs, {
          observerLat: this.settings.primaryLocation.lat,
          observerLon: this.settings.primaryLocation.lon,
          progress01: progress
        });
        this.issTelemetry = {
          lat: pos.lat,
          lon: pos.lon,
          altitudeKm: pos.altitudeKm,
          velocityKmh: pos.velocityKmh,
          visibility: pos.visibility,
          source: 'simulated'
        };
      }
      changed = true;
    } else if (this.integrations.iss.mode === 'live' && this.tickCount % 15 === 0) {
      void fetchLiveIssTelemetry(nowMs).then((tel) => {
        this.issTelemetry = tel;
        this.emit();
      });
    } else if (this.tickCount % 5 === 0 && this.integrations.iss.mode === 'mock') {
      const sim = computeSimulatedIssPosition(nowMs);
      this.issTelemetry = {
        lat: sim.lat,
        lon: sim.lon,
        altitudeKm: sim.altitudeKm,
        velocityKmh: sim.velocityKmh,
        visibility: sim.visibility,
        source: 'simulated'
      };
      changed = true;
    }

    if (changed) {
      this.emit();
    }
  }

  private buildIssState(nowMs: number): IssState {
    const metrics = computeIssObserverMetrics(
      this.settings.primaryLocation.lat,
      this.settings.primaryLocation.lon,
      this.issTelemetry.lat,
      this.issTelemetry.lon,
      this.issTelemetry.altitudeKm
    );
    const flyoverProgress = this.issFlyover
      ? Math.max(
          0,
          Math.min(1, (nowMs - this.issFlyover.startedAt) / this.issFlyover.durationMs)
        )
      : null;

    // Deterministic next pass prediction (~93 min orbital cadence)
    const orbitalStep = 92.9 * 60_000;
    const nextPassMs =
      Math.ceil((nowMs + 24 * 60_000) / orbitalStep) * orbitalStep + 18 * 60_000;
    const maxElev = 38 + (Math.round(nextPassMs / orbitalStep) % 44);

    return {
      lat: this.issTelemetry.lat,
      lon: this.issTelemetry.lon,
      altitudeKm: this.issTelemetry.altitudeKm,
      velocityKmh: this.issTelemetry.velocityKmh,
      visibility: this.issTelemetry.visibility,
      distanceMi: metrics.distanceMi,
      elevationDeg: metrics.elevationDeg,
      azimuthDeg: metrics.azimuthDeg,
      compassDir: metrics.compassDir,
      overhead:
        metrics.elevationDeg >= this.integrations.iss.minPassElevDeg ||
        flyoverProgress !== null,
      flyoverProgress,
      nextPassIso: new Date(nextPassMs).toISOString(),
      nextPassMaxElevDeg: maxElev,
      nextPassDurationSec: 340,
      source: this.issTelemetry.source,
      updatedAt: new Date(nowMs).toISOString()
    };
  }

  async testIntegrationConnection(
    target: 'homeAssistant' | 'proxmox'
  ): Promise<{ ok: boolean; message: string }> {
    const requestJson = (
      rawUrl: string,
      authHeader: string,
      allowSelfSigned: boolean
    ): Promise<{ status: number; body: string }> =>
      new Promise((resolve, reject) => {
        let parsed: URL;
        try {
          parsed = new URL(rawUrl);
        } catch {
          reject(new Error('Invalid URL format.'));
          return;
        }
        const isHttps = parsed.protocol === 'https:';
        const client = isHttps ? https : http;
        const req = client.request(
          parsed,
          {
            method: 'GET',
            headers: {
              Authorization: authHeader,
              Accept: 'application/json'
            },
            timeout: 4000,
            ...(isHttps ? { rejectUnauthorized: !allowSelfSigned } : {})
          },
          (res) => {
            let body = '';
            res.setEncoding('utf8');
            res.on('data', (chunk) => {
              if (body.length < 4096) body += chunk;
            });
            res.on('end', () => {
              resolve({ status: res.statusCode ?? 0, body });
            });
          }
        );
        req.on('timeout', () => {
          req.destroy(new Error('Connection timed out after 4s.'));
        });
        req.on('error', reject);
        req.end();
      });

    if (target === 'homeAssistant') {
      const baseUrl = this.integrations.homeAssistant.baseUrl.replace(/\/+$/, '');
      const token =
        this.integrations.homeAssistant.token.trim() || this.config.haToken.trim();
      if (!baseUrl) {
        return { ok: false, message: 'Enter a Home Assistant URL first.' };
      }
      if (!token) {
        return { ok: false, message: 'Enter a Long-Lived Access Token first.' };
      }
      try {
        const res = await requestJson(`${baseUrl}/api/`, `Bearer ${token}`, true);
        if (res.status >= 200 && res.status < 300) {
          return { ok: true, message: 'Connected to Home Assistant API.' };
        }
        if (res.status === 401 || res.status === 403) {
          return { ok: false, message: `Authentication failed (HTTP ${res.status}). Check token.` };
        }
        return { ok: false, message: `Home Assistant responded with HTTP ${res.status}.` };
      } catch (err) {
        return {
          ok: false,
          message: `Could not reach Home Assistant: ${err instanceof Error ? err.message : 'network error'}`
        };
      }
    }

    const baseUrl = this.integrations.proxmox.baseUrl.replace(/\/+$/, '');
    const tokenId = this.integrations.proxmox.tokenId.trim();
    const tokenSecret =
      this.integrations.proxmox.tokenSecret.trim() ||
      this.config.proxmoxTokenSecret.trim();
    if (!baseUrl) {
      return { ok: false, message: 'Enter a Proxmox URL first (e.g. https://192.168.1.10:8006).' };
    }
    if (!tokenId || !tokenSecret) {
      return { ok: false, message: 'Enter both Proxmox Token ID and Token Secret.' };
    }
    try {
      const res = await requestJson(
        `${baseUrl}/api2/json/version`,
        `PVEAPIToken=${tokenId}=${tokenSecret}`,
        this.integrations.proxmox.allowSelfSignedTls
      );
      if (res.status >= 200 && res.status < 300) {
        let verLabel = '';
        try {
          const json = JSON.parse(res.body) as { data?: { version?: string } };
          if (json.data?.version) verLabel = ` v${json.data.version}`;
        } catch {
          // Ignore JSON parse notice
        }
        return { ok: true, message: `Connected to Proxmox VE${verLabel}.` };
      }
      if (res.status === 401 || res.status === 403) {
        return { ok: false, message: `Authentication failed (HTTP ${res.status}). Verify PVEAuditor token.` };
      }
      return { ok: false, message: `Proxmox responded with HTTP ${res.status}.` };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'network error';
      const tlsHint = /cert|self[- ]signed|unauthori/i.test(msg)
        ? ' Try turning ON Allow Self-Signed TLS.'
        : '';
      return { ok: false, message: `Could not reach Proxmox: ${msg}.${tlsHint}` };
    }
  }

  private registerCapabilities(): void {
    this.registry.register({
      id: 'set_theme',
      title: 'Set Display Theme',
      description: 'Switches the active visual theme immediately with optional lock duration.',
      tags: ['theme', 'display', 'wled'],
      riskTier: 'auto-allow',
      idempotent: true,
      supportsStreaming: false,
      estimatedDurationMs: 25,
      requiredScopes: [],
      inputSchema: SetThemeInputSchema,
      execute: async ({ theme, durationMinutes }) => {
        this.theme = theme;
        this.accentOverrideRgb = null;
        this.themeLockUntilIso = durationMinutes
          ? new Date(Date.now() + durationMinutes * 60_000).toISOString()
          : null;
        this.emit();
        return { theme: this.theme, themeLockUntilIso: this.themeLockUntilIso };
      }
    });

    this.registry.register({
      id: 'trigger_overlay',
      title: 'Trigger Display Overlay',
      description: 'Forces an aircraft, secret features, or security camera overlay, or clears active overlays.',
      tags: ['overlay', 'events', 'display'],
      riskTier: 'auto-allow',
      idempotent: false,
      supportsStreaming: false,
      estimatedDurationMs: 30,
      requiredScopes: [],
      inputSchema: TriggerOverlayInputSchema,
      execute: async ({ mode, ttlSeconds, payload }, ctx) => {
        if (mode === 'clear') {
          this.sm.clearOverlay();
        } else if (mode === 'aircraft') {
          const sample =
            SAMPLE_AIRCRAFT_LIST[this.aircraftIndex % SAMPLE_AIRCRAFT_LIST.length]!;
          this.aircraftIndex += 1;
          this.sm.triggerAircraft({
            ...sample,
            ...(typeof payload?.callsign === 'string'
              ? { callsign: payload.callsign }
              : {}),
            ...(typeof payload?.origin === 'string'
              ? { origin: payload.origin }
              : {}),
            ...(typeof payload?.destination === 'string'
              ? { destination: payload.destination }
              : {})
          });
        } else if (mode === 'features') {
          const section =
            typeof payload?.highlightSection === 'string'
              ? payload.highlightSection
              : undefined;
          this.sm.triggerFeatures(ctx.surface, ttlSeconds ?? 45, section);
        } else if (mode === 'security') {
          const enabledCams = this.cameras.filter((c) => c.enabled);
          const requestedId =
            typeof payload?.cameraId === 'string' ? payload.cameraId : undefined;
          const requestedCam = requestedId
            ? this.cameras.find((c) => c.id === requestedId)
            : undefined;

          if (requestedCam) {
            this.sm.triggerSecurity({
              cameraId: requestedCam.id,
              cameraName: requestedCam.name.toUpperCase(),
              streamType: requestedCam.streamType,
              streamUrl: requestedCam.streamUrl
                ? scrubCameraUrl(requestedCam.streamUrl)
                : undefined,
              detectedLabel:
                typeof payload?.detectedLabel === 'string'
                  ? payload.detectedLabel
                  : 'TEST OVERLAY',
              ttlSeconds: ttlSeconds ?? requestedCam.defaultTtlSeconds,
              triggeredAt: new Date().toISOString()
            });
          } else if (enabledCams.length > 0) {
            const cycleCam = payload?.reset === true ? false : true;
            const camIdx = cycleCam
              ? this.cameraIndex % enabledCams.length
              : (this.cameraIndex - 1 + enabledCams.length) % enabledCams.length;
            const baseCam = enabledCams[camIdx]!;
            if (cycleCam) {
              this.cameraIndex += 1;
            }
            this.sm.triggerSecurity({
              cameraId: baseCam.id,
              cameraName: baseCam.name.toUpperCase(),
              streamType: baseCam.streamType,
              streamUrl: baseCam.streamUrl
                ? scrubCameraUrl(baseCam.streamUrl)
                : undefined,
              detectedLabel:
                typeof payload?.detectedLabel === 'string'
                  ? payload.detectedLabel
                  : 'MOTION DETECTED',
              ttlSeconds: ttlSeconds ?? baseCam.defaultTtlSeconds,
              triggeredAt: new Date().toISOString()
            });
          } else {
            const cycleCam = payload?.reset === true ? false : true;
            const camIdx = cycleCam
              ? this.cameraIndex % SAMPLE_CAMERAS.length
              : (this.cameraIndex - 1 + SAMPLE_CAMERAS.length) % SAMPLE_CAMERAS.length;
            const baseCam = SAMPLE_CAMERAS[camIdx]!;
            if (cycleCam) {
              this.cameraIndex += 1;
            }
            this.sm.triggerSecurity({
              ...baseCam,
              ttlSeconds: ttlSeconds ?? 30,
              detectedLabel:
                typeof payload?.detectedLabel === 'string'
                  ? payload.detectedLabel
                  : baseCam.detectedLabel,
              triggeredAt: new Date().toISOString()
            });
          }
        }
        this.emit();
        return this.sm.getActive();
      }
    });

    this.registry.register({
      id: 'show_features',
      title: 'Show Secret Features Overlay',
      description: 'Displays the live architectural capabilities showcase for a brief TTL.',
      tags: ['features', 'showcase', 'telegram', 'mcp'],
      riskTier: 'auto-allow',
      idempotent: false,
      supportsStreaming: false,
      estimatedDurationMs: 25,
      requiredScopes: [],
      inputSchema: ShowFeaturesInputSchema,
      execute: async ({ ttlSeconds, highlightSection }, ctx) => {
        const overlay = this.sm.triggerFeatures(
          ctx.surface,
          ttlSeconds,
          highlightSection
        );
        this.emit();
        return overlay;
      }
    });

    this.registry.register({
      id: 'set_dimming',
      title: 'Set Global Dimming',
      description: 'Applies manual display brightness override mapped 0 to 255 (WLED compatible).',
      tags: ['dimming', 'wled', 'display'],
      riskTier: 'auto-allow',
      idempotent: true,
      supportsStreaming: false,
      estimatedDurationMs: 20,
      requiredScopes: [],
      inputSchema: SetDimmingInputSchema,
      execute: async ({ level }) => {
        this.dimming = level;
        this.emit();
        return { dimming: this.dimming };
      }
    });

    this.registry.register({
      id: 'set_screen_power',
      title: 'Set Screen Power',
      description: 'Toggles ambient blanking sleep state without stopping telemetry.',
      tags: ['power', 'wled', 'display'],
      riskTier: 'auto-allow',
      idempotent: true,
      supportsStreaming: false,
      estimatedDurationMs: 20,
      requiredScopes: [],
      inputSchema: SetScreenPowerInputSchema,
      execute: async ({ on }) => {
        this.screenOn = on;
        this.emit();
        return { screenOn: this.screenOn };
      }
    });

    this.registry.register({
      id: 'set_accent_color',
      title: 'Set Live Accent Override',
      description: 'Overrides the active theme accent RGB (for WLED segment sync) or clears override.',
      tags: ['color', 'wled', 'display'],
      riskTier: 'auto-allow',
      idempotent: true,
      supportsStreaming: false,
      estimatedDurationMs: 20,
      requiredScopes: [],
      inputSchema: SetAccentColorInputSchema,
      execute: async ({ rgb }) => {
        this.accentOverrideRgb = rgb;
        this.emit();
        return { accentOverrideRgb: this.accentOverrideRgb };
      }
    });

    this.registry.register({
      id: 'set_horizon_silhouette',
      title: 'Set Horizon Silhouette',
      description: 'Switches the lower horizon architectural anchor between default lakehouse and custom upload.',
      tags: ['horizon', 'customization', 'telegram'],
      riskTier: 'auto-allow',
      idempotent: true,
      supportsStreaming: false,
      estimatedDurationMs: 60,
      requiredScopes: [],
      inputSchema: SetHorizonInputSchema,
      execute: async (input) => {
        return this.saveHorizon(input);
      }
    });

    this.registry.register({
      id: 'simulate_scenario',
      title: 'Simulate Atmosphere Scenario',
      description: 'Applies presets or direct solar and weather overrides for rapid iteration.',
      tags: ['simulation', 'weather', 'solar'],
      riskTier: 'auto-allow',
      idempotent: true,
      supportsStreaming: false,
      estimatedDurationMs: 25,
      requiredScopes: [],
      inputSchema: SimulateScenarioInputSchema,
      execute: async (input) => {
        if (input.preset) {
          this.applyPreset(input.preset);
        }
        if (input.solarElevationDeg !== undefined) {
          this.solarSimulated = true;
          this.solarElevationDeg = input.solarElevationDeg;
        }
        if (input.solarTimelapse !== undefined) {
          this.solarTimelapse = input.solarTimelapse;
        }
        if (input.weatherCondition !== undefined) {
          const derived = defaultPrecipForCondition(input.weatherCondition);
          this.weather = {
            ...this.weather,
            condition: input.weatherCondition,
            ...derived,
            tempF:
              input.weatherCondition === 'snow'
                ? 29
                : input.weatherCondition === 'storm'
                  ? 68
                  : 76,
            updatedAt: new Date().toISOString()
          };
        }
        if (input.windSpeedMph !== undefined) {
          this.weather.windSpeedMph = input.windSpeedMph;
        }
        if (input.windDirectionDeg !== undefined) {
          this.weather.windDirectionDeg = input.windDirectionDeg;
        }
        if (input.lightningActive !== undefined) {
          this.weather.lightningActive = input.lightningActive;
        }
        if (input.rainForecastDays !== undefined) {
          this.weather.forecastDaysWindow = input.rainForecastDays;
          const defProfile = this.profiles.get('default');
          if (defProfile) {
            this.profiles.set('default', {
              ...defProfile,
              rainForecastDays: input.rainForecastDays,
              updatedAt: new Date().toISOString()
            });
            await this.persistProfiles();
          }
        }
        if (input.rainForecastMode !== undefined) {
          this.weather.dailyForecast = buildMockDailyForecast(input.rainForecastMode);
        }
        this.emit();
        return this.getSnapshot();
      }
    });

    this.registry.register({
      id: 'update_settings',
      title: 'Update Atrium Settings',
      description: 'Persists location, font scale, rain forecast window, and severe weather alert opt-in settings.',
      tags: ['settings', 'locations', 'alerts'],
      riskTier: 'auto-allow',
      idempotent: true,
      supportsStreaming: false,
      estimatedDurationMs: 40,
      requiredScopes: [],
      inputSchema: UpdateSettingsInputSchema,
      execute: async (input) => this.updateSettings(input)
    });

    this.registry.register({
      id: 'trigger_severe_alert',
      title: 'Trigger or Clear Severe Weather Alert',
      description: 'Issues a simulated NWS severe weather alert (e.g. Tornado Warning/Watch) or clears active alerts.',
      tags: ['weather', 'alerts', 'safety'],
      riskTier: 'auto-allow',
      idempotent: false,
      supportsStreaming: false,
      estimatedDurationMs: 30,
      requiredScopes: [],
      inputSchema: TriggerSevereAlertInputSchema,
      execute: async (input) => this.triggerSevereAlert(input)
    });

    this.registry.register({
      id: 'upsert_profile',
      title: 'Create or Update Display Profile',
      description: 'Saves a server-managed display profile with custom widget toggles and locations.',
      tags: ['profiles', 'settings', 'admin'],
      riskTier: 'auto-allow',
      idempotent: true,
      supportsStreaming: false,
      estimatedDurationMs: 40,
      requiredScopes: [],
      inputSchema: UpsertProfileInputSchema,
      execute: async (input) => this.upsertProfile(input.id ?? 'default', input)
    });

    this.registry.register({
      id: 'delete_profile',
      title: 'Delete Display Profile',
      description: 'Deletes a non-default server-managed display profile.',
      tags: ['profiles', 'settings', 'admin'],
      riskTier: 'auto-allow',
      idempotent: true,
      supportsStreaming: false,
      estimatedDurationMs: 30,
      requiredScopes: [],
      inputSchema: DeleteProfileInputSchema,
      execute: async ({ id }) => {
        const result = await this.deleteProfile(id);
        return { id, result };
      }
    });

    this.registry.register({
      id: 'get_display_state',
      title: 'Get Display State',
      description: 'Returns the active theme, solar elevation, overlay state, and surface health.',
      tags: ['state', 'health', 'mcp'],
      riskTier: 'auto-allow',
      idempotent: true,
      supportsStreaming: false,
      estimatedDurationMs: 15,
      requiredScopes: [],
      inputSchema: GetDisplayStateInputSchema,
      execute: async () => this.getSnapshot()
    });

    this.registry.register({
      id: 'trigger_iss_flyover',
      title: 'Simulate ISS Overhead Flyover',
      description: 'Runs a smooth overhead ISS sky pass arc across the Atrium horizon.',
      tags: ['iss', 'celestial', 'simulation'],
      riskTier: 'auto-allow',
      idempotent: false,
      supportsStreaming: false,
      estimatedDurationMs: 25,
      requiredScopes: [],
      inputSchema: TriggerIssFlyoverInputSchema,
      execute: async ({ durationSeconds }) => {
        const nowMs = Date.now();
        this.issFlyover = {
          startedAt: nowMs,
          durationMs: durationSeconds * 1000
        };
        const pos = computeSimulatedIssPosition(nowMs, {
          observerLat: this.settings.primaryLocation.lat,
          observerLon: this.settings.primaryLocation.lon,
          progress01: 0.48
        });
        this.issTelemetry = {
          lat: pos.lat,
          lon: pos.lon,
          altitudeKm: pos.altitudeKm,
          velocityKmh: pos.velocityKmh,
          visibility: pos.visibility,
          source: 'simulated'
        };
        this.emit();
        return this.buildIssState(nowMs);
      }
    });
  }
}
