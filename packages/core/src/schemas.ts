import { z } from 'zod';

export const ThemeIdSchema = z.enum(['art-deco', 'midcentury', 'obsidian-slate']);
export type ThemeId = z.infer<typeof ThemeIdSchema>;

export const WeatherConditionSchema = z.enum([
  'clear',
  'partly-cloudy',
  'overcast',
  'rain',
  'storm',
  'snow',
  'fog'
]);
export type WeatherCondition = z.infer<typeof WeatherConditionSchema>;

export const SolarPhaseSchema = z.enum([
  'night',
  'twilight',
  'golden-hour',
  'daylight'
]);
export type SolarPhase = z.infer<typeof SolarPhaseSchema>;

export const DailyRainForecastSchema = z.object({
  dateIso: z.string(),
  dayLabel: z.string(),
  precipProbPct: z.number().int().min(0).max(100)
});
export type DailyRainForecast = z.infer<typeof DailyRainForecastSchema>;

export const SolarStateSchema = z.object({
  elevationDeg: z.number().min(-90).max(90),
  azimuthDeg: z.number().min(0).max(360),
  phase: SolarPhaseSchema,
  sunriseIso: z.string(),
  sunsetIso: z.string(),
  nextEventType: z.enum(['sunrise', 'sunset']),
  nextEventIso: z.string(),
  simulated: z.boolean(),
  timelapse: z.boolean().default(false)
});
export type SolarState = z.infer<typeof SolarStateSchema>;

export const WeatherStateSchema = z.object({
  condition: WeatherConditionSchema,
  tempF: z.number(),
  feelsLikeF: z.number(),
  humidityPct: z.number().min(0).max(100),
  windSpeedMph: z.number().min(0),
  windDirectionDeg: z.number().min(0).max(360),
  cloudCoverPct: z.number().min(0).max(100),
  precipIntensity: z.number().min(0).max(1),
  lightningActive: z.boolean(),
  pressureInHg: z.number(),
  forecastDaysWindow: z.number().int().min(1).max(7).default(7),
  rainThresholdPct: z.number().int().min(5).max(100).default(25),
  dailyForecast: z.array(DailyRainForecastSchema).max(7).default([]),
  updatedAt: z.string()
});
export type WeatherState = z.infer<typeof WeatherStateSchema>;

export const HomeAssistantVitalSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.number(),
  unit: z.string(),
  status: z.enum(['nominal', 'warn', 'alert'])
});
export type HomeAssistantVital = z.infer<typeof HomeAssistantVitalSchema>;

export const MarketQuoteSchema = z.object({
  symbol: z.string(),
  name: z.string(),
  price: z.number(),
  changePct24h: z.number(),
  kind: z.enum(['stock', 'crypto'])
});
export type MarketQuote = z.infer<typeof MarketQuoteSchema>;

export const AircraftEventSchema = z.object({
  icao24: z.string(),
  callsign: z.string(),
  aircraftType: z.string(),
  registration: z.string(),
  origin: z.string(),
  destination: z.string(),
  altitudeFt: z.number(),
  groundSpeedKt: z.number(),
  headingDeg: z.number().min(0).max(360),
  distanceNm: z.number().min(0),
  progress: z.number().min(0).max(1),
  verticalRateFpm: z.number()
});
export type AircraftEvent = z.infer<typeof AircraftEventSchema>;

export const CameraStreamTypeSchema = z.enum([
  'webrtc',
  'hls',
  'mjpeg',
  'rtsp',
  'snapshot',
  'mock-canvas'
]);
export type CameraStreamType = z.infer<typeof CameraStreamTypeSchema>;

export const CameraProviderSchema = z.enum([
  'go2rtc',
  'frigate',
  'unifi-protect',
  'scrypted',
  'blue-iris',
  'home-assistant',
  'reolink',
  'rtsp-direct',
  'mock'
]);
export type CameraProvider = z.infer<typeof CameraProviderSchema>;

const OptionalCameraUrlSchema = z
  .string()
  .trim()
  .max(512)
  .refine(
    (v) => v === '' || /^(https?|rtsps?|wss?):\/\//i.test(v),
    'Stream URL must be empty or start with http://, https://, rtsp://, rtsps://, ws://, or wss://'
  );

export const SecurityCameraSchema = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/),
  name: z.string().min(1).max(60),
  provider: CameraProviderSchema,
  streamType: CameraStreamTypeSchema,
  streamUrl: z.string().default(''),
  hasCredentials: z.boolean(),
  credentialsMasked: z.string().nullable(),
  defaultTtlSeconds: z.number().int().min(5).max(300).default(30),
  motionTriggerTopic: z.string().max(160).default(''),
  enabled: z.boolean().default(true),
  updatedAt: z.string()
});
export type SecurityCamera = z.infer<typeof SecurityCameraSchema>;

export const UpsertSecurityCameraInputSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  provider: CameraProviderSchema.optional(),
  streamType: CameraStreamTypeSchema.optional(),
  streamUrl: OptionalCameraUrlSchema.optional(),
  credentials: z.string().trim().max(256).optional(),
  clearCredentials: z.boolean().optional(),
  defaultTtlSeconds: z.number().int().min(5).max(300).optional(),
  motionTriggerTopic: z.string().trim().max(160).optional(),
  enabled: z.boolean().optional()
});
export type UpsertSecurityCameraInput = z.infer<typeof UpsertSecurityCameraInputSchema>;

export const SecurityEventSchema = z.object({
  cameraId: z.string(),
  cameraName: z.string(),
  streamType: CameraStreamTypeSchema,
  streamUrl: z.string().optional(),
  detectedLabel: z.string(),
  triggeredAt: z.string(),
  ttlSeconds: z.number().positive(),
  remainingSeconds: z.number().min(0)
});
export type SecurityEvent = z.infer<typeof SecurityEventSchema>;

export const FeaturesEventSchema = z.object({
  triggeredBy: z.string(),
  triggeredAt: z.string(),
  ttlSeconds: z.number().positive(),
  remainingSeconds: z.number().min(0),
  highlightSection: z.string().optional()
});
export type FeaturesEvent = z.infer<typeof FeaturesEventSchema>;

export const HorizonConfigSchema = z.object({
  mode: z.enum(['generic-lakehouse', 'custom-svg', 'custom-silhouette']),
  label: z.string().min(1).max(80),
  svgPath: z.string().max(120000).optional(),
  imageDataUrl: z.string().max(2000000).optional(),
  updatedAt: z.string()
});
export type HorizonConfig = z.infer<typeof HorizonConfigSchema>;

export const SurfaceStatusSchema = z.object({
  state: z.enum(['online', 'ready', 'mock', 'standby', 'offline']),
  detail: z.string()
});
export type SurfaceStatus = z.infer<typeof SurfaceStatusSchema>;

export const SurfaceHealthSchema = z.object({
  wled: SurfaceStatusSchema,
  mcp: SurfaceStatusSchema,
  acp: SurfaceStatusSchema,
  telegram: SurfaceStatusSchema,
  homeAssistant: SurfaceStatusSchema,
  weather: SurfaceStatusSchema,
  adsb: SurfaceStatusSchema
});
export type SurfaceHealth = z.infer<typeof SurfaceHealthSchema>;

export const DisplayOverlaySchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('IDLE'),
    priority: z.literal(0)
  }),
  z.object({
    mode: z.literal('AIRCRAFT_EVENT'),
    priority: z.literal(1),
    aircraft: AircraftEventSchema
  }),
  z.object({
    mode: z.literal('FEATURES_EVENT'),
    priority: z.literal(1.5),
    features: FeaturesEventSchema
  }),
  z.object({
    mode: z.literal('SECURITY_EVENT'),
    priority: z.literal(2),
    security: SecurityEventSchema
  })
]);
export type DisplayOverlay = z.infer<typeof DisplayOverlaySchema>;

export const RgbTupleSchema = z.tuple([
  z.number().int().min(0).max(255),
  z.number().int().min(0).max(255),
  z.number().int().min(0).max(255)
]);
export type RgbTuple = z.infer<typeof RgbTupleSchema>;

export const SevereWeatherAlertSchema = z.object({
  id: z.string(),
  locationName: z.string(),
  event: z.string(),
  severity: z.enum(['advisory', 'watch', 'warning', 'emergency']),
  headline: z.string(),
  issuedAtIso: z.string(),
  expiresAtIso: z.string(),
  source: z.string()
});
export type SevereWeatherAlert = z.infer<typeof SevereWeatherAlertSchema>;

export const LocationConfigSchema = z.object({
  name: z.string().min(1).max(60),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  timezone: z.string().min(1).max(64)
});
export type LocationConfig = z.infer<typeof LocationConfigSchema>;

export const SecondaryLocationConfigSchema = LocationConfigSchema.extend({
  enabled: z.boolean().default(false),
  displayMode: z.enum(['side-by-side', 'rotate']).default('side-by-side')
});
export type SecondaryLocationConfig = z.infer<typeof SecondaryLocationConfigSchema>;

export const AtriumSettingsSchema = z.object({
  propertyName: z.string().min(1).max(80),
  primaryLocation: LocationConfigSchema,
  secondaryLocation: SecondaryLocationConfigSchema,
  fontScale: z.number().min(0.8).max(1.4).default(1.0),
  rainForecastDays: z.number().int().min(1).max(7).default(7),
  rainThresholdPct: z.number().int().min(5).max(100).default(25),
  severeAlertsEnabled: z.boolean().default(false),
  severeAlertMinSeverity: z.enum(['advisory', 'watch', 'warning']).default('watch')
});
export type AtriumSettings = z.infer<typeof AtriumSettingsSchema>;

export const SecondaryLocationWeatherSchema = z.object({
  name: z.string(),
  timezone: z.string(),
  solar: SolarStateSchema,
  weather: WeatherStateSchema
});
export type SecondaryLocationWeather = z.infer<typeof SecondaryLocationWeatherSchema>;

export const ProfileFeaturesSchema = z.object({
  showWordmark: z.boolean().default(true),
  showClock: z.boolean().default(true),
  showDate: z.boolean().default(true),
  showWeather: z.boolean().default(true),
  showSolarPhase: z.boolean().default(true),
  showSunEvents: z.boolean().default(true),
  showRainForecast: z.boolean().default(true),
  showSecondaryLocation: z.boolean().default(false),
  showHaVitals: z.boolean().default(true),
  showProxmoxVitals: z.boolean().default(false),
  showMarketTicker: z.boolean().default(true),
  showMarketMover: z.boolean().default(true),
  showSpotify: z.boolean().default(false),
  showCalendar: z.boolean().default(true),
  showIss: z.boolean().default(true),
  showReceiverStatus: z.boolean().default(true),
  showHorizon: z.boolean().default(true),
  enableAircraftOverlay: z.boolean().default(true),
  enableSecurityOverlay: z.boolean().default(true),
  enableSevereAlerts: z.boolean().default(false)
});
export type ProfileFeatures = z.infer<typeof ProfileFeaturesSchema>;

export const DEFAULT_MARKET_SYMBOLS = ['SPY', 'NVDA', 'AAPL', 'BTC', 'ETH'] as const;
export const MarketSymbolSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9.-]{1,12}$/);

export const ProfileIdSchema = z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/);

export const SceneryModeSchema = z.enum(['minimal', 'normal', 'skibide']);
export type SceneryMode = z.infer<typeof SceneryModeSchema>;

export const CalendarDisplayModeSchema = z.enum([
  'editorial-focus',
  'horizon-ribbon',
  'spacious-list'
]);
export type CalendarDisplayMode = z.infer<typeof CalendarDisplayModeSchema>;

export const IssDisplayModeSchema = z.enum([
  'silent-until-pass',
  'footer-whisper',
  'celestial-orb'
]);
export type IssDisplayMode = z.infer<typeof IssDisplayModeSchema>;

export const HomelabDisplayModeSchema = z.enum(['always', 'alerts-only']);
export type HomelabDisplayMode = z.infer<typeof HomelabDisplayModeSchema>;

export const ProxmoxDisplayModeSchema = z.enum([
  'alerts-only',
  'rotate-with-ha',
  'merged-vitals',
  'hidden'
]);
export type ProxmoxDisplayMode = z.infer<typeof ProxmoxDisplayModeSchema>;

export const ProxmoxMetricKeySchema = z.enum([
  'cpu',
  'ram',
  'vms',
  'storage',
  'uptime'
]);
export type ProxmoxMetricKey = z.infer<typeof ProxmoxMetricKeySchema>;

export const WeatherApiProviderSchema = z.enum([
  'mock',
  'open-meteo',
  'noaa-nws',
  'openweathermap',
  'weatherapi',
  'tomorrow-io',
  'visual-crossing',
  'accuweather',
  'pirateweather',
  'apple-weatherkit',
  'tempest',
  'ambient-weather',
  'wunderground',
  'custom'
]);
export type WeatherApiProvider = z.infer<typeof WeatherApiProviderSchema>;

export const FinanceApiProviderSchema = z.enum([
  'mock',
  'yahoo',
  'msn',
  'robinhood',
  'schwab-td',
  'alpaca',
  'ibkr',
  'finnhub',
  'alphavantage',
  'polygon',
  'twelvedata',
  'fmp',
  'tiingo',
  'eodhd',
  'marketstack',
  'iex',
  'coinbase',
  'coinmarketcap',
  'coingecko',
  'gemini',
  'kraken',
  'binance',
  'custom'
]);
export type FinanceApiProvider = z.infer<typeof FinanceApiProviderSchema>;

export const CryptoApiProviderSchema = z.enum([
  'same-as-finance',
  'mock',
  'coinbase',
  'gemini',
  'kraken',
  'binance',
  'binance-us',
  'robinhood-crypto',
  'coingecko',
  'coinmarketcap',
  'cryptocompare',
  'messari',
  'coinpaprika',
  'custom'
]);
export type CryptoApiProvider = z.infer<typeof CryptoApiProviderSchema>;

const OptionalBaseUrlSchema = z
  .string()
  .trim()
  .max(240)
  .refine(
    (v) => v === '' || /^https?:\/\//i.test(v),
    'Endpoint URL must be empty or start with http:// or https://'
  );

export const ApiProviderStatusSchema = z.object({
  provider: z.string(),
  baseUrl: z.string().default(''),
  hasApiKey: z.boolean(),
  apiKeyMasked: z.string().nullable(),
  keySource: z.enum(['saved', 'env', 'none'])
});

export const SpotifyMetadataSchema = z.object({
  title: z.string(),
  authorName: z.string().nullable(),
  thumbnailUrl: z.string().nullable(),
  embedUrl: z.string(),
  sourceUrl: z.string(),
  resourceType: z.enum(['playlist', 'album', 'track', 'artist', 'show', 'episode']),
  provider: z.string().default('Spotify')
});
export type SpotifyMetadata = z.infer<typeof SpotifyMetadataSchema>;

export const CalendarEventSchema = z.object({
  id: z.string(),
  title: z.string(),
  startIso: z.string(),
  endIso: z.string(),
  allDay: z.boolean().default(false),
  location: z.string().default(''),
  description: z.string().default(''),
  calendarName: z.string().default('Calendar')
});
export type CalendarEvent = z.infer<typeof CalendarEventSchema>;

export const CalendarFeedSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  urlMasked: z.string(),
  hasUrl: z.boolean(),
  enabled: z.boolean()
});
export type CalendarFeedSummary = z.infer<typeof CalendarFeedSummarySchema>;

export const IssStateSchema = z.object({
  lat: z.number(),
  lon: z.number(),
  altitudeKm: z.number(),
  velocityKmh: z.number(),
  visibility: z.enum(['daylight', 'eclipsed', 'twilight']),
  distanceMi: z.number(),
  elevationDeg: z.number(),
  azimuthDeg: z.number(),
  compassDir: z.string(),
  overhead: z.boolean(),
  flyoverProgress: z.number().min(0).max(1).nullable(),
  nextPassIso: z.string(),
  nextPassMaxElevDeg: z.number(),
  nextPassDurationSec: z.number(),
  source: z.enum(['live', 'simulated']),
  updatedAt: z.string()
});
export type IssState = z.infer<typeof IssStateSchema>;

export const ApiIntegrationsStatusSchema = z.object({
  weather: ApiProviderStatusSchema.extend({
    provider: WeatherApiProviderSchema
  }),
  finance: ApiProviderStatusSchema.extend({
    provider: FinanceApiProviderSchema
  }),
  crypto: ApiProviderStatusSchema.extend({
    provider: CryptoApiProviderSchema
  }),
  homeAssistant: z.object({
    enabled: z.boolean(),
    baseUrl: z.string().default(''),
    hasToken: z.boolean(),
    tokenMasked: z.string().nullable(),
    tokenSource: z.enum(['saved', 'env', 'none']),
    entities: z.string().default('')
  }),
  proxmox: z.object({
    enabled: z.boolean(),
    baseUrl: z.string().default(''),
    nodeName: z.string().default(''),
    tokenId: z.string().default(''),
    hasTokenSecret: z.boolean(),
    tokenSecretMasked: z.string().nullable(),
    tokenSource: z.enum(['saved', 'env', 'none']),
    allowSelfSignedTls: z.boolean().default(true)
  }),
  spotify: z.object({
    enabled: z.boolean(),
    playlistUrl: z.string().default(''),
    embedCompact: z.boolean().default(true),
    clientId: z.string().default(''),
    hasClientSecret: z.boolean(),
    clientSecretMasked: z.string().nullable(),
    secretSource: z.enum(['saved', 'env', 'none'])
  }),
  calendar: z.object({
    feeds: z.array(CalendarFeedSummarySchema)
  }),
  iss: z.object({
    mode: z.enum(['mock', 'live']),
    minPassElevDeg: z.number().int().min(5).max(45)
  }),
  updatedAt: z.string()
});
export type ApiIntegrationsStatus = z.infer<typeof ApiIntegrationsStatusSchema>;

export const UpdateApiIntegrationsInputSchema = z.object({
  weather: z
    .object({
      provider: WeatherApiProviderSchema.optional(),
      baseUrl: OptionalBaseUrlSchema.optional(),
      apiKey: z.string().trim().max(256).optional(),
      clearApiKey: z.boolean().optional()
    })
    .optional(),
  finance: z
    .object({
      provider: FinanceApiProviderSchema.optional(),
      baseUrl: OptionalBaseUrlSchema.optional(),
      apiKey: z.string().trim().max(256).optional(),
      clearApiKey: z.boolean().optional()
    })
    .optional(),
  crypto: z
    .object({
      provider: CryptoApiProviderSchema.optional(),
      baseUrl: OptionalBaseUrlSchema.optional(),
      apiKey: z.string().trim().max(256).optional(),
      clearApiKey: z.boolean().optional()
    })
    .optional(),
  homeAssistant: z
    .object({
      enabled: z.boolean().optional(),
      baseUrl: OptionalBaseUrlSchema.optional(),
      token: z.string().trim().max(512).optional(),
      clearToken: z.boolean().optional(),
      entities: z.string().trim().max(512).optional()
    })
    .optional(),
  proxmox: z
    .object({
      enabled: z.boolean().optional(),
      baseUrl: OptionalBaseUrlSchema.optional(),
      nodeName: z.string().trim().max(64).optional(),
      tokenId: z.string().trim().max(128).optional(),
      tokenSecret: z.string().trim().max(256).optional(),
      clearTokenSecret: z.boolean().optional(),
      allowSelfSignedTls: z.boolean().optional()
    })
    .optional(),
  spotify: z
    .object({
      enabled: z.boolean().optional(),
      playlistUrl: z.string().trim().max(320).optional(),
      embedCompact: z.boolean().optional(),
      clientId: z.string().trim().max(128).optional(),
      clientSecret: z.string().trim().max(256).optional(),
      clearClientSecret: z.boolean().optional()
    })
    .optional(),
  calendar: z
    .object({
      addFeed: z
        .object({
          name: z.string().trim().min(1).max(60),
          url: z
            .string()
            .trim()
            .max(512)
            .refine(
              (v) => /^(https?|webcal):\/\//i.test(v),
              'ICS feed URL must start with https://, http://, or webcal://'
            )
        })
        .optional(),
      removeFeedId: z.string().trim().min(1).max(48).optional(),
      toggleFeed: z
        .object({
          id: z.string().trim().min(1).max(48),
          enabled: z.boolean()
        })
        .optional()
    })
    .optional(),
  iss: z
    .object({
      mode: z.enum(['mock', 'live']).optional(),
      minPassElevDeg: z.number().int().min(5).max(45).optional()
    })
    .optional()
});
export type UpdateApiIntegrationsInput = z.infer<typeof UpdateApiIntegrationsInputSchema>;

export const DisplayProfileSchema = z.object({
  id: ProfileIdSchema,
  name: z.string().min(1).max(60),
  description: z.string().max(160).default(''),
  theme: ThemeIdSchema.nullable().default(null),
  sceneryMode: SceneryModeSchema.default('normal'),
  fontScale: z.number().min(0.8).max(1.4).default(1.0),
  propertyName: z.string().min(1).max(80).default('THEE LakehoUse'),
  primaryLocation: LocationConfigSchema,
  secondaryLocation: SecondaryLocationConfigSchema,
  rainForecastDays: z.number().int().min(1).max(7).default(7),
  rainThresholdPct: z.number().int().min(5).max(100).default(25),
  severeAlertMinSeverity: z.enum(['advisory', 'watch', 'warning']).default('watch'),
  settingsRevealDelaySec: z.number().min(0).max(30).default(1.0),
  marketSymbols: z
    .array(MarketSymbolSchema)
    .min(1)
    .max(24)
    .default([...DEFAULT_MARKET_SYMBOLS]),
  marketMoverThresholdPct: z.number().min(0.5).max(25).default(3.0),
  calendarMaxEvents: z.number().int().min(1).max(8).default(3),
  calendarLookaheadDays: z.number().int().min(1).max(14).default(7),
  calendarDisplayMode: CalendarDisplayModeSchema.default('editorial-focus'),
  calendarShowTime: z.boolean().default(true),
  calendarShowLocation: z.boolean().default(true),
  calendarShowDescription: z.boolean().default(false),
  calendarShowSource: z.boolean().default(false),
  calendarShowAllDay: z.boolean().default(true),
  issDisplayMode: IssDisplayModeSchema.default('silent-until-pass'),
  issShowSkyArc: z.boolean().default(true),
  issPrePassNotice: z.boolean().default(true),
  issShowTelemetryDetails: z.boolean().default(false),
  issMinPassElevDeg: z.number().int().min(5).max(45).default(10),
  haDisplayMode: HomelabDisplayModeSchema.default('always'),
  haMaxVitals: z.number().int().min(1).max(6).default(5),
  proxmoxDisplayMode: ProxmoxDisplayModeSchema.default('alerts-only'),
  proxmoxMetrics: z
    .array(ProxmoxMetricKeySchema)
    .min(1)
    .max(5)
    .default(['cpu', 'ram', 'vms', 'storage']),
  proxmoxWarnThresholdPct: z.number().int().min(50).max(98).default(85),
  features: ProfileFeaturesSchema,
  updatedAt: z.string()
});
export type DisplayProfile = z.infer<typeof DisplayProfileSchema>;

export const AtriumSnapshotSchema = z.object({
  propertyName: z.string(),
  theme: ThemeIdSchema,
  themeLockUntilIso: z.string().nullable(),
  accentOverrideRgb: RgbTupleSchema.nullable(),
  dimming: z.number().int().min(0).max(255),
  screenOn: z.boolean(),
  solar: SolarStateSchema,
  weather: WeatherStateSchema,
  settings: AtriumSettingsSchema,
  secondaryLocation: SecondaryLocationWeatherSchema.nullable(),
  secondaryWeatherBaseline: WeatherStateSchema,
  severeAlerts: z.array(SevereWeatherAlertSchema),
  rawSevereAlerts: z.array(SevereWeatherAlertSchema),
  profiles: z.array(DisplayProfileSchema),
  haVitals: z.array(HomeAssistantVitalSchema),
  proxmoxVitals: z.array(HomeAssistantVitalSchema),
  receiverOnline: z.boolean(),
  markets: z.array(MarketQuoteSchema),
  marketThresholdPct: z.number().min(0),
  horizon: HorizonConfigSchema,
  overlay: DisplayOverlaySchema,
  surfaces: SurfaceHealthSchema,
  integrations: ApiIntegrationsStatusSchema,
  cameras: z.array(SecurityCameraSchema),
  calendarEvents: z.array(CalendarEventSchema),
  iss: IssStateSchema,
  simulationMode: z.boolean(),
  serverTimeIso: z.string()
});
export type AtriumSnapshot = z.infer<typeof AtriumSnapshotSchema>;
