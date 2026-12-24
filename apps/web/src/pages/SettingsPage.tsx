import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SPOTIFY_PLAYLIST_URL,
  type AtriumSnapshot,
  type CalendarDisplayMode,
  type CameraProvider,
  type CameraStreamType,
  type CryptoApiProvider,
  type DisplayProfile,
  type FinanceApiProvider,
  type HomelabDisplayMode,
  type HorizonConfig,
  type IssDisplayMode,
  type ProfileFeatures,
  type ProxmoxDisplayMode,
  type ProxmoxMetricKey,
  type SceneryMode,
  type SecurityCamera,
  type SpotifyMetadata,
  type ThemeId,
  type UpdateApiIntegrationsInput,
  type UpsertProfileInput,
  type UpsertSecurityCameraInput,
  type WeatherApiProvider
} from '@lakehouse/core';
import { ProfileCombobox } from '../components/ProfileCombobox';
import { CitySearchCombobox, type GeocodeResult } from '../components/CitySearchCombobox';

interface SettingsPageProps {
  snapshot: AtriumSnapshot;
  connected: boolean;
  activeProfileId: string;
  storedProfileId: string | null;
  isUrlPinned: boolean;
  setDeviceProfileId: (id: string) => void;
  upsertProfile: (id: string, payload: UpsertProfileInput) => Promise<unknown>;
  deleteProfile: (id: string) => Promise<unknown>;
  updateIntegrations: (patch: UpdateApiIntegrationsInput) => Promise<unknown>;
  upsertCamera: (id: string, payload: UpsertSecurityCameraInput) => Promise<unknown>;
  deleteCamera: (id: string) => Promise<unknown>;
  invokeCapability: (id: string, payload?: Record<string, unknown>) => Promise<unknown>;
  uploadHorizon: (horizon: Omit<HorizonConfig, 'updatedAt'>) => Promise<unknown>;
}

const STARTER_LOCATIONS = [
  { name: 'North Cabin', lat: 44.9778, lon: -93.265, timezone: 'America/Chicago', label: 'Minneapolis' },
  { name: 'Mountain Chalet', lat: 39.7392, lon: -104.9903, timezone: 'America/Denver', label: 'Denver' },
  { name: 'Pacific Dock', lat: 47.6062, lon: -122.3321, timezone: 'America/Los_Angeles', label: 'Seattle' }
];

const FEATURE_META: {
  key: keyof ProfileFeatures;
  label: string;
  detail: string;
}[] = [
  { key: 'showWordmark', label: 'Wordmark', detail: 'BlowBrush property title' },
  { key: 'showClock', label: 'Clock', detail: 'Primary 24-hour time' },
  { key: 'showDate', label: 'Date', detail: 'Weekday and month label' },
  { key: 'showWeather', label: 'Weather Summary', detail: 'Temp, condition, and wind' },
  { key: 'showSolarPhase', label: 'Solar Phase', detail: 'Elevation angle and phase' },
  { key: 'showSunEvents', label: 'Sunrise / Sunset', detail: 'Live next-event countdown' },
  { key: 'showRainForecast', label: 'Rain Forecast', detail: 'Conditional lookahead alert' },
  { key: 'showSecondaryLocation', label: 'Second Location', detail: 'Dual location weather view' },
  { key: 'showHaVitals', label: 'Home Assistant', detail: 'Top-right vital numbers' },
  { key: 'showProxmoxVitals', label: 'Proxmox Vitals', detail: 'Hypervisor CPU, RAM, VMs & pool' },
  { key: 'showMarketTicker', label: 'Market Ticker', detail: 'Bottom stocks & crypto line' },
  { key: 'showMarketMover', label: 'Market Mover', detail: 'Secondary high-delta callout' },
  { key: 'showSpotify', label: 'Spotify Player', detail: 'Ambient soundscape & embed deck' },
  { key: 'showCalendar', label: 'Calendar Agenda', detail: 'Upcoming ICS/webcal events' },
  { key: 'showIss', label: 'ISS & Celestial', detail: 'Live station & sky flyover arc' },
  { key: 'showReceiverStatus', label: 'Receiver Status', detail: 'Horizon & ADS-B readout' },
  { key: 'showHorizon', label: 'House Horizon', detail: 'Lower architectural silhouette' },
  { key: 'enableAircraftOverlay', label: 'Aviation Overlay', detail: 'Geofence flight callouts' },
  { key: 'enableSecurityOverlay', label: 'Security Cameras', detail: 'Motion override stream' },
  { key: 'enableSevereAlerts', label: 'Severe Alerts', detail: 'Opt-in watch/warning banner' }
];

const THEME_OPTIONS: { id: ThemeId | 'global'; label: string }[] = [
  { id: 'global', label: 'Follow Global / WLED' },
  { id: 'art-deco', label: 'Art Deco' },
  { id: 'midcentury', label: 'Midcentury' },
  { id: 'obsidian-slate', label: 'Obsidian Slate' }
];

const SCENERY_MODES: { id: SceneryMode; label: string; detail: string }[] = [
  {
    id: 'minimal',
    label: 'MINIMAL',
    detail: 'Ultra-calm sky, soft clouds, clean mirror lake.'
  },
  {
    id: 'normal',
    label: 'NORMAL',
    detail: 'Sculpted clouds, subtle rays, gentle wildlife & smoke.'
  },
  {
    id: 'skibide',
    label: 'SKIBIDE',
    detail: 'Richer rays, bigger flocks, denser fireflies & drama.'
  }
];

const QUICK_ADD_SYMBOLS = ['TSLA', 'MSFT', 'QQQ', 'SOL', 'AMZN', 'AMD', 'PLTR', 'GLD'];

interface ProviderOption<T extends string> {
  id: T;
  label: string;
  keyless?: boolean;
  hint: string;
}

interface ProviderGroup<T extends string> {
  label: string;
  options: ProviderOption<T>[];
}

const WEATHER_API_GROUPS: ProviderGroup<WeatherApiProvider>[] = [
  {
    label: 'Simulated & Free Keyless',
    options: [
      { id: 'mock', label: 'Mock (Synthetic)', keyless: true, hint: 'Synthetic weather cycles for instant preview.' },
      { id: 'open-meteo', label: 'Open-Meteo (No Key)', keyless: true, hint: 'Free global forecast & radar data, no key required.' },
      { id: 'noaa-nws', label: 'NOAA / NWS (No Key)', keyless: true, hint: 'Official US alerts & forecasts, no key required.' }
    ]
  },
  {
    label: 'Commercial Weather APIs',
    options: [
      { id: 'openweathermap', label: 'OpenWeatherMap', hint: 'Requires OpenWeather API key (One Call 3.0).' },
      { id: 'weatherapi', label: 'WeatherAPI.com', hint: 'Requires WeatherAPI key for current & 7-day data.' },
      { id: 'tomorrow-io', label: 'Tomorrow.io', hint: 'Requires Tomorrow.io API key for hyperlocal data.' },
      { id: 'visual-crossing', label: 'Visual Crossing', hint: 'Requires Visual Crossing timeline API key.' },
      { id: 'accuweather', label: 'AccuWeather', hint: 'Requires AccuWeather developer API key.' },
      { id: 'pirateweather', label: 'Pirate Weather', hint: 'Dark Sky compatible API key.' },
      { id: 'apple-weatherkit', label: 'Apple WeatherKit', hint: 'Requires WeatherKit JWT / developer token.' }
    ]
  },
  {
    label: 'Personal Weather Stations',
    options: [
      { id: 'tempest', label: 'Tempest / WeatherFlow', hint: 'Requires Tempest personal access token.' },
      { id: 'ambient-weather', label: 'Ambient Weather', hint: 'Requires Ambient Weather API key.' },
      { id: 'wunderground', label: 'Weather Underground / PWS', hint: 'Requires WU PWS API key.' }
    ]
  },
  {
    label: 'Custom',
    options: [
      { id: 'custom', label: 'Custom Endpoint', hint: 'Bring your own HTTP/JSON weather endpoint.' }
    ]
  }
];

const FINANCE_API_GROUPS: ProviderGroup<FinanceApiProvider>[] = [
  {
    label: 'Simulated & Keyless Feeds',
    options: [
      { id: 'mock', label: 'Mock (Synthetic)', keyless: true, hint: 'Staggered mock ticks for local preview.' },
      { id: 'yahoo', label: 'Yahoo Finance', keyless: true, hint: 'Unofficial public quote feed, no key required.' },
      { id: 'msn', label: 'MSN Money', keyless: true, hint: 'MSN Money public feed or custom proxy endpoint.' }
    ]
  },
  {
    label: 'Brokerages & Trading',
    options: [
      { id: 'robinhood', label: 'Robinhood', hint: 'Requires API/OAuth bearer token via server proxy.' },
      { id: 'schwab-td', label: 'Charles Schwab / TD Ameritrade', hint: 'Uses Schwab Trader API OAuth token (formerly TD).' },
      { id: 'alpaca', label: 'Alpaca Markets', hint: 'Requires Alpaca market data API key.' },
      { id: 'ibkr', label: 'Interactive Brokers', hint: 'Requires IBKR Client Portal gateway session/URL.' }
    ]
  },
  {
    label: 'Market Data APIs',
    options: [
      { id: 'finnhub', label: 'Finnhub', hint: 'Requires Finnhub free or paid API token.' },
      { id: 'alphavantage', label: 'Alpha Vantage', hint: 'Requires Alpha Vantage API key.' },
      { id: 'polygon', label: 'Polygon.io', hint: 'Requires Polygon.io API key.' },
      { id: 'twelvedata', label: 'Twelve Data', hint: 'Requires Twelve Data API key.' },
      { id: 'fmp', label: 'Financial Modeling Prep', hint: 'Requires FMP API key.' },
      { id: 'tiingo', label: 'Tiingo', hint: 'Requires Tiingo API token.' },
      { id: 'eodhd', label: 'EODHD', hint: 'Requires EODHD API token.' },
      { id: 'marketstack', label: 'Marketstack', hint: 'Requires Marketstack access key.' },
      { id: 'iex', label: 'IEX Cloud', hint: 'Legacy IEX Cloud endpoint or compatible proxy.' }
    ]
  },
  {
    label: 'Crypto & Multi-Asset',
    options: [
      { id: 'coinbase', label: 'Coinbase', hint: 'Coinbase Exchange / Advanced Trade public or key.' },
      { id: 'coinmarketcap', label: 'CoinMarketCap', hint: 'Requires CoinMarketCap Pro API key.' },
      { id: 'coingecko', label: 'CoinGecko', keyless: true, hint: 'Public tier keyless; optional Demo/Pro API key.' },
      { id: 'gemini', label: 'Gemini', hint: 'Gemini public market data or API key.' },
      { id: 'kraken', label: 'Kraken', keyless: true, hint: 'Public ticker keyless; optional API key.' },
      { id: 'binance', label: 'Binance', keyless: true, hint: 'Public ticker keyless; optional API key.' }
    ]
  },
  {
    label: 'Custom',
    options: [
      { id: 'custom', label: 'Custom Endpoint', hint: 'Bring your own HTTP/JSON quotes endpoint.' }
    ]
  }
];

const CRYPTO_API_GROUPS: ProviderGroup<CryptoApiProvider>[] = [
  {
    label: 'Default & Simulated',
    options: [
      { id: 'same-as-finance', label: 'Use Finance Provider Above', keyless: true, hint: 'Routes crypto symbols through the finance provider.' },
      { id: 'mock', label: 'Mock (Synthetic)', keyless: true, hint: 'Synthetic crypto ticks for local preview.' }
    ]
  },
  {
    label: 'Exchanges',
    options: [
      { id: 'coinbase', label: 'Coinbase', hint: 'Coinbase Exchange / Advanced Trade API.' },
      { id: 'gemini', label: 'Gemini', hint: 'Gemini exchange spot ticker API.' },
      { id: 'kraken', label: 'Kraken', keyless: true, hint: 'Kraken public ticker; optional key.' },
      { id: 'binance', label: 'Binance', keyless: true, hint: 'Binance spot ticker; optional key.' },
      { id: 'binance-us', label: 'Binance.US', keyless: true, hint: 'Binance.US spot ticker; optional key.' },
      { id: 'robinhood-crypto', label: 'Robinhood Crypto', hint: 'Requires Robinhood Crypto API key.' }
    ]
  },
  {
    label: 'Aggregators & Data APIs',
    options: [
      { id: 'coingecko', label: 'CoinGecko', keyless: true, hint: 'Public tier keyless; optional Demo/Pro API key.' },
      { id: 'coinmarketcap', label: 'CoinMarketCap', hint: 'Requires CoinMarketCap Pro API key.' },
      { id: 'cryptocompare', label: 'CryptoCompare', hint: 'Requires CryptoCompare API key.' },
      { id: 'messari', label: 'Messari', hint: 'Requires Messari API key.' },
      { id: 'coinpaprika', label: 'CoinPaprika', keyless: true, hint: 'Free tier available; optional Pro key.' }
    ]
  },
  {
    label: 'Custom',
    options: [
      { id: 'custom', label: 'Custom Endpoint', hint: 'Bring your own HTTP/JSON crypto endpoint.' }
    ]
  }
];

function findProviderMeta<T extends string>(
  groups: ProviderGroup<T>[],
  id: T
): ProviderOption<T> | undefined {
  for (const g of groups) {
    const found = g.options.find((opt) => opt.id === id);
    if (found) return found;
  }
  return undefined;
}

const CAMERA_PROVIDERS: { id: CameraProvider; label: string }[] = [
  { id: 'go2rtc', label: 'go2rtc' },
  { id: 'frigate', label: 'Frigate NVR' },
  { id: 'unifi-protect', label: 'UniFi Protect' },
  { id: 'scrypted', label: 'Scrypted' },
  { id: 'blue-iris', label: 'Blue Iris' },
  { id: 'home-assistant', label: 'Home Assistant' },
  { id: 'reolink', label: 'Reolink' },
  { id: 'rtsp-direct', label: 'Direct RTSP' },
  { id: 'mock', label: 'Mock (Simulated)' }
];

const CAMERA_STREAM_TYPES: { id: CameraStreamType; label: string }[] = [
  { id: 'webrtc', label: 'WebRTC / Embed' },
  { id: 'hls', label: 'HLS Video' },
  { id: 'mjpeg', label: 'MJPEG Stream' },
  { id: 'snapshot', label: 'Snapshot JPEG' },
  { id: 'rtsp', label: 'RTSP (Relay Needed)' },
  { id: 'mock-canvas', label: 'Mock Canvas' }
];

interface CameraRowProps {
  camera: SecurityCamera;
  onUpdate: (id: string, patch: UpsertSecurityCameraInput, message: string) => Promise<void>;
  onDelete: (id: string, name: string) => Promise<void>;
  onTest: (camera: SecurityCamera) => void;
}

function CameraRow({ camera, onUpdate, onDelete, onTest }: CameraRowProps) {
  const [nameDraft, setNameDraft] = useState(camera.name);
  const [urlDraft, setUrlDraft] = useState(camera.streamUrl);
  const [topicDraft, setTopicDraft] = useState(camera.motionTriggerTopic);
  const [ttlDraft, setTtlDraft] = useState(String(camera.defaultTtlSeconds));
  const [credDraft, setCredDraft] = useState('');

  useEffect(() => setNameDraft(camera.name), [camera.name]);
  useEffect(() => setUrlDraft(camera.streamUrl), [camera.streamUrl]);
  useEffect(() => setTopicDraft(camera.motionTriggerTopic), [camera.motionTriggerTopic]);
  useEffect(() => setTtlDraft(String(camera.defaultTtlSeconds)), [camera.defaultTtlSeconds]);

  const commitName = () => {
    const clean = nameDraft.trim();
    if (!clean || clean === camera.name) {
      setNameDraft(camera.name);
      return;
    }
    void onUpdate(camera.id, { name: clean }, `Renamed camera to '${clean}'`);
  };

  const commitUrl = () => {
    const clean = urlDraft.trim();
    if (clean === camera.streamUrl) return;
    void onUpdate(camera.id, { streamUrl: clean }, `Updated stream URL for '${camera.name}'`);
  };

  const commitTopic = () => {
    const clean = topicDraft.trim();
    if (clean === camera.motionTriggerTopic) return;
    void onUpdate(
      camera.id,
      { motionTriggerTopic: clean },
      `Updated motion trigger for '${camera.name}'`
    );
  };

  const commitTtl = () => {
    const parsed = Math.max(5, Math.min(300, Math.round(Number(ttlDraft) || 30)));
    setTtlDraft(String(parsed));
    if (parsed === camera.defaultTtlSeconds) return;
    void onUpdate(
      camera.id,
      { defaultTtlSeconds: parsed },
      `Updated hold time for '${camera.name}' to ${parsed}s`
    );
  };

  const commitCreds = () => {
    const clean = credDraft.trim();
    if (!clean) return;
    setCredDraft('');
    void onUpdate(
      camera.id,
      { credentials: clean },
      `Saved masked credentials for '${camera.name}'`
    );
  };

  return (
    <div className="flex flex-col gap-3 border-t border-white/10 pt-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/45">
            {camera.id.toUpperCase()}
          </span>
          <span
            className="atrium-mono rounded-sm border px-2 py-0.5 text-[10px] tracking-[0.16em]"
            style={{
              borderColor: camera.hasCredentials
                ? 'rgba(76,168,130,0.5)'
                : 'rgba(255,255,255,0.14)',
              color: camera.hasCredentials ? '#7ed6b2' : 'rgba(255,255,255,0.5)'
            }}
          >
            {camera.hasCredentials ? `AUTH · ${camera.credentialsMasked}` : 'NO AUTH'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={camera.enabled}
            onClick={() =>
              void onUpdate(
                camera.id,
                { enabled: !camera.enabled },
                `${camera.name}: ${!camera.enabled ? 'ENABLED' : 'DISABLED'}`
              )
            }
            className="atrium-mono min-h-[48px] cursor-pointer border px-3.5 text-xs tracking-[0.14em]"
            style={{
              borderColor: camera.enabled
                ? 'rgba(76,168,130,0.5)'
                : 'rgba(255,255,255,0.16)',
              color: camera.enabled ? '#7ed6b2' : 'rgba(255,255,255,0.5)'
            }}
          >
            {camera.enabled ? 'ENABLED' : 'DISABLED'}
          </button>
          <button
            type="button"
            onClick={() => onTest(camera)}
            className="atrium-mono min-h-[48px] cursor-pointer border border-white/22 px-3.5 text-xs tracking-[0.14em] text-white/90 hover:border-[#d4af37] hover:text-[#f2d982]"
          >
            TEST OVERLAY
          </button>
          <button
            type="button"
            onClick={() => void onDelete(camera.id, camera.name)}
            className="atrium-mono min-h-[48px] cursor-pointer border border-[#c96a52]/45 px-3.5 text-xs tracking-[0.14em] text-[#f08b74] hover:border-[#c96a52]"
          >
            DELETE
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
        <input
          type="text"
          aria-label={`Camera name ${camera.id}`}
          value={nameDraft}
          onChange={(e) => setNameDraft(e.target.value)}
          onBlur={commitName}
          onKeyDown={(e) => e.key === 'Enter' && commitName()}
          className="min-h-[48px] border border-white/18 bg-white/[0.03] px-3 text-sm text-white outline-none focus:border-white/50"
        />
        <select
          aria-label={`Camera provider ${camera.id}`}
          value={camera.provider}
          onChange={(e) =>
            void onUpdate(
              camera.id,
              { provider: e.target.value as CameraProvider },
              `Updated provider for '${camera.name}'`
            )
          }
          className="atrium-mono min-h-[48px] border border-white/18 bg-[#161c24] px-3 text-xs text-white outline-none"
        >
          {CAMERA_PROVIDERS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <select
          aria-label={`Camera stream type ${camera.id}`}
          value={camera.streamType}
          onChange={(e) =>
            void onUpdate(
              camera.id,
              { streamType: e.target.value as CameraStreamType },
              `Updated stream type for '${camera.name}'`
            )
          }
          className="atrium-mono min-h-[48px] border border-white/18 bg-[#161c24] px-3 text-xs text-white outline-none"
        >
          {CAMERA_STREAM_TYPES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
        <input
          type="number"
          min={5}
          max={300}
          aria-label={`Camera hold time ${camera.id}`}
          value={ttlDraft}
          onChange={(e) => setTtlDraft(e.target.value)}
          onBlur={commitTtl}
          onKeyDown={(e) => e.key === 'Enter' && commitTtl()}
          className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3 text-sm text-white outline-none focus:border-white/50"
          placeholder="Hold (sec)"
        />
        <input
          type="text"
          aria-label={`Camera stream URL ${camera.id}`}
          value={urlDraft}
          onChange={(e) => setUrlDraft(e.target.value)}
          onBlur={commitUrl}
          onKeyDown={(e) => e.key === 'Enter' && commitUrl()}
          placeholder="Stream URL (http://, https://, rtsp://...)"
          className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3 text-xs text-white outline-none focus:border-white/50 md:col-span-2"
        />
        <input
          type="text"
          aria-label={`Camera motion trigger ${camera.id}`}
          value={topicDraft}
          onChange={(e) => setTopicDraft(e.target.value)}
          onBlur={commitTopic}
          onKeyDown={(e) => e.key === 'Enter' && commitTopic()}
          placeholder="HA entity / MQTT topic"
          className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3 text-xs text-white outline-none focus:border-white/50"
        />
        <input
          type="password"
          autoComplete="off"
          aria-label={`Camera credentials ${camera.id}`}
          value={credDraft}
          onChange={(e) => setCredDraft(e.target.value)}
          onBlur={commitCreds}
          onKeyDown={(e) => e.key === 'Enter' && commitCreds()}
          placeholder={camera.hasCredentials ? 'Replace auth token' : 'Optional token/pass'}
          className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3 text-xs text-white outline-none focus:border-white/50"
        />
      </div>
    </div>
  );
}

function sanitizeSymbolToken(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase();
  if (!/^[A-Z0-9.-]{1,12}$/.test(cleaned)) return null;
  return cleaned;
}

function slugifyId(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
}

export function SettingsPage({
  snapshot,
  connected,
  activeProfileId,
  storedProfileId,
  isUrlPinned,
  setDeviceProfileId,
  upsertProfile,
  deleteProfile,
  updateIntegrations,
  upsertCamera,
  deleteCamera,
  invokeCapability,
  uploadHorizon
}: SettingsPageProps) {
  const [selectedId, setSelectedId] = useState(activeProfileId);
  const selectedServerProfile =
    snapshot.profiles.find((p) => p.id === selectedId) ?? snapshot.profiles[0]!;
  const [draft, setDraft] = useState<DisplayProfile>(selectedServerProfile);
  const [status, setStatus] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
  const [symbolInput, setSymbolInput] = useState('');
  const [weatherKeyDraft, setWeatherKeyDraft] = useState('');
  const [financeKeyDraft, setFinanceKeyDraft] = useState('');
  const [cryptoKeyDraft, setCryptoKeyDraft] = useState('');
  const [weatherUrlDraft, setWeatherUrlDraft] = useState(
    snapshot.integrations.weather.baseUrl
  );
  const [financeUrlDraft, setFinanceUrlDraft] = useState(
    snapshot.integrations.finance.baseUrl
  );
  const [cryptoUrlDraft, setCryptoUrlDraft] = useState(
    snapshot.integrations.crypto.baseUrl
  );
  const [showWeatherKey, setShowWeatherKey] = useState(false);
  const [showFinanceKey, setShowFinanceKey] = useState(false);
  const [showCryptoKey, setShowCryptoKey] = useState(false);
  const [haUrlDraft, setHaUrlDraft] = useState(snapshot.integrations.homeAssistant.baseUrl);
  const [haTokenDraft, setHaTokenDraft] = useState('');
  const [haEntitiesDraft, setHaEntitiesDraft] = useState(
    snapshot.integrations.homeAssistant.entities
  );
  const [showHaToken, setShowHaToken] = useState(false);
  const [pveUrlDraft, setPveUrlDraft] = useState(snapshot.integrations.proxmox.baseUrl);
  const [pveNodeDraft, setPveNodeDraft] = useState(snapshot.integrations.proxmox.nodeName);
  const [pveTokenIdDraft, setPveTokenIdDraft] = useState(
    snapshot.integrations.proxmox.tokenId
  );
  const [pveSecretDraft, setPveSecretDraft] = useState('');
  const [showPveSecret, setShowPveSecret] = useState(false);
  const [haTestResult, setHaTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [pveTestResult, setPveTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingTarget, setTestingTarget] = useState<'homeAssistant' | 'proxmox' | null>(null);
  const [spotifyUrlDraft, setSpotifyUrlDraft] = useState(
    snapshot.integrations.spotify.playlistUrl
  );
  const [spotifyClientIdDraft, setSpotifyClientIdDraft] = useState(
    snapshot.integrations.spotify.clientId
  );
  const [spotifySecretDraft, setSpotifySecretDraft] = useState('');
  const [showSpotifySecret, setShowSpotifySecret] = useState(false);
  const [spotifyPreview, setSpotifyPreview] = useState<SpotifyMetadata | null>(null);
  const [newCalName, setNewCalName] = useState('');
  const [newCalUrl, setNewCalUrl] = useState('');
  const [newCamName, setNewCamName] = useState('');
  const [newCamProvider, setNewCamProvider] = useState<CameraProvider>('go2rtc');
  const [newCamStreamType, setNewCamStreamType] = useState<CameraStreamType>('webrtc');
  const [newCamUrl, setNewCamUrl] = useState('');
  const [newCamTopic, setNewCamTopic] = useState('');
  const [newCamTtl, setNewCamTtl] = useState('30');
  const [newCamCreds, setNewCamCreds] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<{ next: DisplayProfile; message: string } | null>(null);
  const prevSelectedIdRef = useRef(selectedId);

  useEffect(() => {
    setWeatherUrlDraft(snapshot.integrations.weather.baseUrl);
  }, [snapshot.integrations.weather.baseUrl]);

  useEffect(() => {
    setFinanceUrlDraft(snapshot.integrations.finance.baseUrl);
  }, [snapshot.integrations.finance.baseUrl]);

  useEffect(() => {
    setCryptoUrlDraft(snapshot.integrations.crypto.baseUrl);
  }, [snapshot.integrations.crypto.baseUrl]);

  useEffect(() => {
    setHaUrlDraft(snapshot.integrations.homeAssistant.baseUrl);
  }, [snapshot.integrations.homeAssistant.baseUrl]);

  useEffect(() => {
    setHaEntitiesDraft(snapshot.integrations.homeAssistant.entities);
  }, [snapshot.integrations.homeAssistant.entities]);

  useEffect(() => {
    setPveUrlDraft(snapshot.integrations.proxmox.baseUrl);
  }, [snapshot.integrations.proxmox.baseUrl]);

  useEffect(() => {
    setPveNodeDraft(snapshot.integrations.proxmox.nodeName);
  }, [snapshot.integrations.proxmox.nodeName]);

  useEffect(() => {
    setPveTokenIdDraft(snapshot.integrations.proxmox.tokenId);
  }, [snapshot.integrations.proxmox.tokenId]);

  useEffect(() => {
    setSpotifyUrlDraft(snapshot.integrations.spotify.playlistUrl);
  }, [snapshot.integrations.spotify.playlistUrl]);

  useEffect(() => {
    setSpotifyClientIdDraft(snapshot.integrations.spotify.clientId);
  }, [snapshot.integrations.spotify.clientId]);

  useEffect(() => {
    let active = true;
    const url =
      snapshot.integrations.spotify.playlistUrl.trim() ||
      DEFAULT_SPOTIFY_PLAYLIST_URL;
    const loadPreview = async () => {
      try {
        const res = await fetch(
          `/api/spotify/metadata?url=${encodeURIComponent(url)}`
        );
        if (!res.ok || !active) return;
        const json = (await res.json()) as { metadata?: SpotifyMetadata };
        if (active && json.metadata) {
          setSpotifyPreview(json.metadata);
        }
      } catch {
        // Ignore offline preview errors
      }
    };
    void loadPreview();
    return () => {
      active = false;
    };
  }, [snapshot.integrations.spotify.playlistUrl]);

  useEffect(() => {
    const idChanged = prevSelectedIdRef.current !== selectedId;
    prevSelectedIdRef.current = selectedId;

    // Preserve active local typing while a debounced auto-save is pending.
    if (!idChanged && (pendingSaveRef.current !== null || saveState === 'saving')) {
      return;
    }

    const match = snapshot.profiles.find((p) => p.id === selectedId);
    if (match) {
      setDraft(match);
    } else if (snapshot.profiles[0]) {
      setSelectedId(snapshot.profiles[0].id);
      setDraft(snapshot.profiles[0]);
    }
  }, [selectedId, snapshot.profiles, saveState]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const persistIntegrations = async (
    patch: UpdateApiIntegrationsInput,
    message: string
  ) => {
    setSaveState('saving');
    try {
      await updateIntegrations(patch);
      setStatus(message);
    } catch (err) {
      setStatus(
        err instanceof Error ? err.message : 'Failed to save API integration settings'
      );
    } finally {
      setSaveState('saved');
    }
  };

  const handleAddSymbols = (rawText: string) => {
    const tokens = rawText
      .split(/[,\s]+/)
      .map(sanitizeSymbolToken)
      .filter((t): t is string => Boolean(t));
    if (tokens.length === 0) {
      setStatus('Enter valid ticker symbols (letters, numbers, dot, or hyphen)');
      return;
    }
    const merged = Array.from(new Set([...draft.marketSymbols, ...tokens])).slice(0, 24);
    if (merged.length === draft.marketSymbols.length) {
      setSymbolInput('');
      setStatus(`Already following ${tokens.join(', ')}`);
      return;
    }
    const next: DisplayProfile = { ...draft, marketSymbols: merged };
    setDraft(next);
    setSymbolInput('');
    void persistDraft(next, `Updated watchlist: ${merged.join(', ')}`);
  };

  const handleRemoveSymbol = (symbol: string) => {
    if (draft.marketSymbols.length <= 1) return;
    const nextList = draft.marketSymbols.filter((s) => s !== symbol);
    const next: DisplayProfile = { ...draft, marketSymbols: nextList };
    setDraft(next);
    void persistDraft(next, `Removed ${symbol} from watchlist`);
  };

  const commitWeatherKey = () => {
    const trimmed = weatherKeyDraft.trim();
    if (!trimmed) return;
    setWeatherKeyDraft('');
    void persistIntegrations(
      { weather: { apiKey: trimmed } },
      'Saved Weather API key (masked on kiosk broadcasts)'
    );
  };

  const commitFinanceKey = () => {
    const trimmed = financeKeyDraft.trim();
    if (!trimmed) return;
    setFinanceKeyDraft('');
    void persistIntegrations(
      { finance: { apiKey: trimmed } },
      'Saved Finance API key (masked on kiosk broadcasts)'
    );
  };

  const commitWeatherUrl = () => {
    const trimmed = weatherUrlDraft.trim();
    if (trimmed === snapshot.integrations.weather.baseUrl) return;
    if (trimmed !== '' && !/^https?:\/\//i.test(trimmed)) {
      setStatus('Weather endpoint URL must start with http:// or https://');
      return;
    }
    void persistIntegrations(
      { weather: { baseUrl: trimmed } },
      trimmed ? 'Saved Weather API endpoint URL' : 'Cleared Weather API endpoint URL'
    );
  };

  const commitFinanceUrl = () => {
    const trimmed = financeUrlDraft.trim();
    if (trimmed === snapshot.integrations.finance.baseUrl) return;
    if (trimmed !== '' && !/^https?:\/\//i.test(trimmed)) {
      setStatus('Finance endpoint URL must start with http:// or https://');
      return;
    }
    void persistIntegrations(
      { finance: { baseUrl: trimmed } },
      trimmed ? 'Saved Finance API endpoint URL' : 'Cleared Finance API endpoint URL'
    );
  };

  const commitCryptoKey = () => {
    const trimmed = cryptoKeyDraft.trim();
    if (!trimmed) return;
    setCryptoKeyDraft('');
    void persistIntegrations(
      { crypto: { apiKey: trimmed } },
      'Saved Crypto API key (masked on kiosk broadcasts)'
    );
  };

  const commitCryptoUrl = () => {
    const trimmed = cryptoUrlDraft.trim();
    if (trimmed === snapshot.integrations.crypto.baseUrl) return;
    if (trimmed !== '' && !/^https?:\/\//i.test(trimmed)) {
      setStatus('Crypto endpoint URL must start with http:// or https://');
      return;
    }
    void persistIntegrations(
      { crypto: { baseUrl: trimmed } },
      trimmed ? 'Saved Crypto API endpoint URL' : 'Cleared Crypto API endpoint URL'
    );
  };

  const commitHaUrl = () => {
    const trimmed = haUrlDraft.trim();
    if (trimmed === snapshot.integrations.homeAssistant.baseUrl) return;
    if (trimmed !== '' && !/^https?:\/\//i.test(trimmed)) {
      setStatus('Home Assistant URL must start with http:// or https://');
      return;
    }
    void persistIntegrations(
      { homeAssistant: { baseUrl: trimmed } },
      trimmed ? 'Saved Home Assistant URL' : 'Cleared Home Assistant URL'
    );
  };

  const commitHaToken = () => {
    const trimmed = haTokenDraft.trim();
    if (!trimmed) return;
    setHaTokenDraft('');
    void persistIntegrations(
      { homeAssistant: { token: trimmed } },
      'Saved Home Assistant token (masked on kiosk broadcasts)'
    );
  };

  const commitHaEntities = () => {
    const trimmed = haEntitiesDraft.trim();
    if (trimmed === snapshot.integrations.homeAssistant.entities) return;
    void persistIntegrations(
      { homeAssistant: { entities: trimmed } },
      'Saved Home Assistant tracked entities'
    );
  };

  const commitPveUrl = () => {
    const trimmed = pveUrlDraft.trim();
    if (trimmed === snapshot.integrations.proxmox.baseUrl) return;
    if (trimmed !== '' && !/^https?:\/\//i.test(trimmed)) {
      setStatus('Proxmox URL must start with http:// or https://');
      return;
    }
    void persistIntegrations(
      { proxmox: { baseUrl: trimmed } },
      trimmed ? 'Saved Proxmox URL' : 'Cleared Proxmox URL'
    );
  };

  const commitPveNode = () => {
    const trimmed = pveNodeDraft.trim();
    if (trimmed === snapshot.integrations.proxmox.nodeName) return;
    void persistIntegrations(
      { proxmox: { nodeName: trimmed } },
      trimmed ? `Saved Proxmox node: ${trimmed}` : 'Cleared Proxmox node filter'
    );
  };

  const commitPveTokenId = () => {
    const trimmed = pveTokenIdDraft.trim();
    if (trimmed === snapshot.integrations.proxmox.tokenId) return;
    void persistIntegrations(
      { proxmox: { tokenId: trimmed } },
      trimmed ? 'Saved Proxmox token ID' : 'Cleared Proxmox token ID'
    );
  };

  const commitPveSecret = () => {
    const trimmed = pveSecretDraft.trim();
    if (!trimmed) return;
    setPveSecretDraft('');
    void persistIntegrations(
      { proxmox: { tokenSecret: trimmed } },
      'Saved Proxmox token secret (masked on kiosk broadcasts)'
    );
  };

  const handleTestHomelab = async (target: 'homeAssistant' | 'proxmox') => {
    setTestingTarget(target);
    try {
      const res = await fetch('/api/integrations/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target })
      });
      const json = (await res.json()) as { ok: boolean; message: string };
      if (target === 'homeAssistant') setHaTestResult(json);
      else setPveTestResult(json);
    } catch (err) {
      const fail = {
        ok: false,
        message: err instanceof Error ? err.message : 'Request failed'
      };
      if (target === 'homeAssistant') setHaTestResult(fail);
      else setPveTestResult(fail);
    } finally {
      setTestingTarget(null);
    }
  };

  const commitSpotifyUrl = () => {
    const trimmed = spotifyUrlDraft.trim();
    if (!trimmed || trimmed === snapshot.integrations.spotify.playlistUrl) return;
    void persistIntegrations(
      { spotify: { playlistUrl: trimmed } },
      'Saved Spotify playlist URL'
    );
  };

  const commitSpotifyClientId = () => {
    const trimmed = spotifyClientIdDraft.trim();
    if (trimmed === snapshot.integrations.spotify.clientId) return;
    void persistIntegrations(
      { spotify: { clientId: trimmed } },
      trimmed ? 'Saved Spotify client ID' : 'Cleared Spotify client ID'
    );
  };

  const commitSpotifySecret = () => {
    const trimmed = spotifySecretDraft.trim();
    if (!trimmed) return;
    setSpotifySecretDraft('');
    void persistIntegrations(
      { spotify: { clientSecret: trimmed } },
      'Saved Spotify client secret (masked on kiosk broadcasts)'
    );
  };

  const handleAddCamera = async () => {
    const name = newCamName.trim();
    if (!name) {
      setStatus('Enter a camera name first');
      return;
    }
    const id = slugifyId(name);
    if (!id) {
      setStatus('Camera name must contain letters or numbers');
      return;
    }
    const url = newCamUrl.trim();
    if (url !== '' && !/^(https?|rtsps?|wss?):\/\//i.test(url)) {
      setStatus('Stream URL must start with http://, https://, rtsp://, rtsps://, ws://, or wss://');
      return;
    }
    const ttl = Math.max(5, Math.min(300, Math.round(Number(newCamTtl) || 30)));
    setSaveState('saving');
    try {
      await upsertCamera(id, {
        name,
        provider: newCamProvider,
        streamType: newCamStreamType,
        streamUrl: url,
        motionTriggerTopic: newCamTopic.trim(),
        defaultTtlSeconds: ttl,
        ...(newCamCreds.trim() ? { credentials: newCamCreds.trim() } : {}),
        enabled: true
      });
      setNewCamName('');
      setNewCamUrl('');
      setNewCamTopic('');
      setNewCamTtl('30');
      setNewCamCreds('');
      setStatus(`Added security camera '${name}' (${id})`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to add camera');
    } finally {
      setSaveState('saved');
    }
  };

  const handleUpdateCamera = async (
    id: string,
    patch: UpsertSecurityCameraInput,
    message: string
  ) => {
    setSaveState('saving');
    try {
      await upsertCamera(id, patch);
      setStatus(message);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to update camera');
    } finally {
      setSaveState('saved');
    }
  };

  const handleDeleteCamera = async (id: string, name: string) => {
    setSaveState('saving');
    try {
      await deleteCamera(id);
      setStatus(`Deleted camera '${name}'`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to delete camera');
    } finally {
      setSaveState('saved');
    }
  };

  const handleTestCamera = (camera: SecurityCamera) => {
    void invokeCapability('trigger_overlay', {
      mode: 'security',
      ttlSeconds: camera.defaultTtlSeconds,
      payload: {
        cameraId: camera.id,
        detectedLabel: 'TEST OVERLAY'
      }
    }).then(() => setStatus(`Triggered test overlay for '${camera.name}'`));
  };

  const handleAddCalendarFeed = async () => {
    const name = newCalName.trim();
    const url = newCalUrl.trim();
    if (!name || !url) {
      setStatus('Enter both a calendar name and an ICS / webcal URL');
      return;
    }
    if (!/^(https?|webcal):\/\//i.test(url)) {
      setStatus('Calendar URL must start with https://, http://, or webcal://');
      return;
    }
    await persistIntegrations(
      { calendar: { addFeed: { name, url } } },
      `Added calendar feed '${name}' (URL masked on kiosk broadcasts)`
    );
    setNewCalName('');
    setNewCalUrl('');
  };

  const persistDraft = async (next: DisplayProfile, message: string) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingSaveRef.current = null;
    setSaveState('saving');
    try {
      await upsertProfile(next.id, {
        name: next.name,
        description: next.description,
        theme: next.theme,
        sceneryMode: next.sceneryMode,
        fontScale: next.fontScale,
        propertyName: next.propertyName,
        primaryLocation: next.primaryLocation,
        secondaryLocation: next.secondaryLocation,
        rainForecastDays: next.rainForecastDays,
        rainThresholdPct: next.rainThresholdPct,
        severeAlertMinSeverity: next.severeAlertMinSeverity,
        settingsRevealDelaySec: next.settingsRevealDelaySec,
        marketSymbols: next.marketSymbols,
        marketMoverThresholdPct: next.marketMoverThresholdPct,
        calendarMaxEvents: next.calendarMaxEvents,
        calendarLookaheadDays: next.calendarLookaheadDays,
        calendarDisplayMode: next.calendarDisplayMode,
        calendarShowTime: next.calendarShowTime,
        calendarShowLocation: next.calendarShowLocation,
        calendarShowDescription: next.calendarShowDescription,
        calendarShowSource: next.calendarShowSource,
        calendarShowAllDay: next.calendarShowAllDay,
        issDisplayMode: next.issDisplayMode,
        issShowSkyArc: next.issShowSkyArc,
        issPrePassNotice: next.issPrePassNotice,
        issShowTelemetryDetails: next.issShowTelemetryDetails,
        issMinPassElevDeg: next.issMinPassElevDeg,
        haDisplayMode: next.haDisplayMode,
        haMaxVitals: next.haMaxVitals,
        proxmoxDisplayMode: next.proxmoxDisplayMode,
        proxmoxMetrics: next.proxmoxMetrics,
        proxmoxWarnThresholdPct: next.proxmoxWarnThresholdPct,
        features: next.features
      });
      setStatus(message);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Failed to save profile');
    } finally {
      setSaveState('saved');
    }
  };

  const scheduleAutoSave = (next: DisplayProfile, message: string) => {
    setDraft(next);
    setSaveState('saving');
    pendingSaveRef.current = { next, message };
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      const pending = pendingSaveRef.current;
      if (pending) {
        void persistDraft(pending.next, pending.message);
      }
    }, 350);
  };

  const flushAutoSave = () => {
    const pending = pendingSaveRef.current;
    if (pending) {
      void persistDraft(pending.next, pending.message);
    }
  };

  const toggleFeature = (key: keyof ProfileFeatures) => {
    const nextVal = !draft.features[key];
    const nextDraft: DisplayProfile = {
      ...draft,
      features: { ...draft.features, [key]: nextVal },
      secondaryLocation:
        key === 'showSecondaryLocation'
          ? { ...draft.secondaryLocation, enabled: nextVal }
          : draft.secondaryLocation
    };
    setDraft(nextDraft);
    void persistDraft(nextDraft, `${key}: ${nextVal ? 'ON' : 'OFF'}`);
  };

  const handleCreateFromName = async (rawName: string) => {
    const cleanName = rawName.trim();
    if (!cleanName) {
      setStatus('Enter a name for the new profile first');
      return;
    }
    const id = slugifyId(cleanName);
    if (!id) {
      setStatus('Profile name must include letters or numbers');
      return;
    }
    const nextProfile: DisplayProfile = {
      ...draft,
      id,
      name: cleanName,
      description: `Custom profile cloned from ${draft.name}`
    };
    setSelectedId(id);
    await persistDraft(nextProfile, `Created profile '${cleanName}' (${id})`);
  };

  const handleCopyKioskUrl = async () => {
    const fullUrl = `${window.location.origin}${kioskUrl}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setStatus(`Copied kiosk URL: ${fullUrl}`);
    } catch {
      setStatus(`Kiosk URL: ${fullUrl}`);
    }
  };

  const handleDeleteProfile = async () => {
    if (draft.id === 'default') return;
    try {
      await deleteProfile(draft.id);
      if (storedProfileId === draft.id) {
        setDeviceProfileId('default');
      }
      setSelectedId('default');
      setStatus(`Deleted profile '${draft.name}'`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleHorizonFile = async (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      try {
        await uploadHorizon({
          mode: 'custom-silhouette',
          label: file.name.replace(/\.[^.]+$/, '').slice(0, 48),
          imageDataUrl: result
        });
        setStatus(`Horizon updated: ${file.name}`);
      } catch (err) {
        setStatus(err instanceof Error ? err.message : 'Upload failed');
      }
    };
    reader.readAsDataURL(file);
  };

  const applyPrimaryGeocode = (geo: GeocodeResult) => {
    const label = geo.admin1 && geo.countryCode === 'US'
      ? `${geo.name}, ${geo.admin1}`
      : geo.name;
    const next: DisplayProfile = {
      ...draft,
      primaryLocation: {
        name: label.slice(0, 60),
        lat: geo.lat,
        lon: geo.lon,
        timezone: geo.timezone
      }
    };
    setDraft(next);
    void persistDraft(next, `Resolved primary location: ${geo.displayLabel}`);
  };

  const applySecondaryGeocode = (geo: GeocodeResult) => {
    const label = geo.admin1 && geo.countryCode === 'US'
      ? `${geo.name}, ${geo.admin1}`
      : geo.name;
    const next: DisplayProfile = {
      ...draft,
      features: { ...draft.features, showSecondaryLocation: true },
      secondaryLocation: {
        ...draft.secondaryLocation,
        name: label.slice(0, 60),
        lat: geo.lat,
        lon: geo.lon,
        timezone: geo.timezone,
        enabled: true
      }
    };
    setDraft(next);
    void persistDraft(next, `Resolved secondary location: ${geo.displayLabel}`);
  };

  const isActiveOnDevice = activeProfileId === draft.id;
  const kioskUrl = `/?profile=${encodeURIComponent(draft.id)}`;
  const returnUrl =
    activeProfileId === 'default'
      ? '/'
      : `/?profile=${encodeURIComponent(activeProfileId)}`;

  return (
    <div
      className="min-h-screen w-full overflow-y-auto px-6 py-8 md:px-12"
      style={{
        backgroundColor: '#10151b',
        color: '#eae8e2'
      }}
    >
      <a
        href={returnUrl}
        aria-label="Close settings and return to kiosk"
        title="Close settings and return to kiosk"
        className="fixed right-5 top-5 z-50 inline-flex h-[48px] w-[48px] items-center justify-center border border-white/25 bg-[#10151b]/90 text-white/85 shadow-lg backdrop-blur-md transition hover:border-white/60 hover:text-white md:right-6 md:top-6"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <line x1="6" y1="6" x2="18" y2="18" />
          <line x1="18" y1="6" x2="6" y2="18" />
        </svg>
      </a>

      <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 pb-16">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/12 pb-6 pr-14 sm:pr-16">
          <div className="flex flex-col gap-1.5">
            <span className="atrium-mono text-xs tracking-[0.24em] text-white/55">
              THEE LAKEHOUSE ATRIUM // PROFILE ADMIN
            </span>
            <h1 className="m-0 text-3xl font-light tracking-wide text-white">
              Profiles &amp; Feature Toggles
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <span
              className="atrium-mono rounded-sm border border-white/15 px-2.5 py-1 text-[11px] tracking-[0.18em]"
              style={{
                color: saveState === 'saving' ? '#f2d982' : '#7ed6b2'
              }}
            >
              {saveState === 'saving' ? 'SAVING...' : 'SAVED'}
            </span>
            <span className="atrium-mono flex items-center gap-2 text-xs tracking-[0.18em] text-white/65">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: connected ? '#4ca882' : '#c96a52' }}
              />
              {connected ? 'LIVE SYNC' : 'OFFLINE'}
            </span>
            <a
              href={kioskUrl}
              className="atrium-mono inline-flex min-h-[48px] items-center border border-white/20 px-5 text-xs tracking-[0.2em] text-white/90 transition hover:border-white/50"
            >
              OPEN {draft.id.toUpperCase()} KIOSK
            </a>
          </div>
        </header>

        {/* Scalable Combobox Profile Selector & Per-Device Binding Bar */}
        <section className="flex flex-col gap-4 border-b border-white/10 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
              <ProfileCombobox
                profiles={snapshot.profiles}
                selectedId={draft.id}
                deviceActiveId={activeProfileId}
                onSelect={(id) => setSelectedId(id)}
                allowCreate
                onCreate={handleCreateFromName}
                placeholder="Filter 50+ profiles or type name to create..."
              />
              <button
                type="button"
                onClick={() => {
                  setDeviceProfileId(draft.id);
                  setStatus(`This device is now bound to '${draft.name}'`);
                }}
                className="atrium-mono min-h-[48px] shrink-0 cursor-pointer border px-4 text-xs tracking-[0.16em]"
                style={{
                  borderColor: isActiveOnDevice
                    ? '#4ca882'
                    : 'rgba(255,255,255,0.24)',
                  color: isActiveOnDevice ? '#7ed6b2' : 'rgba(255,255,255,0.9)'
                }}
              >
                {isActiveOnDevice ? 'ACTIVE ON THIS DEVICE' : 'USE ON THIS DEVICE'}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => void handleCopyKioskUrl()}
                className="atrium-mono min-h-[48px] cursor-pointer border border-white/18 bg-white/[0.02] px-4 text-xs tracking-[0.12em] text-white/80 hover:border-white/45"
                title="Copy full kiosk URL for this profile"
              >
                COPY {kioskUrl}
                {isUrlPinned ? ' (PINNED)' : ''}
              </button>
              {draft.id !== 'default' && (
                <button
                  type="button"
                  onClick={() => void handleDeleteProfile()}
                  className="atrium-mono min-h-[48px] cursor-pointer border border-[#c96a52]/45 px-4 text-xs tracking-[0.16em] text-[#f08b74] hover:border-[#c96a52]"
                >
                  DELETE
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                PROFILE NAME ({draft.id})
              </span>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.trim().length === 0) {
                    setDraft({ ...draft, name: val });
                    return;
                  }
                  scheduleAutoSave(
                    { ...draft, name: val },
                    `Saved profile name: ${val}`
                  );
                }}
                onBlur={flushAutoSave}
                className="min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                DESCRIPTION
              </span>
              <input
                type="text"
                value={draft.description}
                onChange={(e) =>
                  scheduleAutoSave(
                    { ...draft, description: e.target.value },
                    'Saved profile description'
                  )
                }
                onBlur={flushAutoSave}
                className="min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />
            </label>
          </div>

          {status && (
            <div
              role="status"
              className="atrium-mono border border-white/15 bg-white/[0.04] px-4 py-2.5 text-xs tracking-[0.14em] text-white/85"
            >
              {status}
            </div>
          )}
        </section>

        {/* Section 01: Full Feature Toggle Grid (15 customizable toggles) */}
        <section className="flex flex-col gap-4 border-b border-white/10 pb-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="atrium-mono m-0 text-xs tracking-[0.24em] text-white/60">
              01 // FEATURE TOGGLES FOR {draft.name.toUpperCase()}
            </h2>
            <span className="atrium-mono text-[11px] tracking-[0.16em] text-white/45">
              Changes apply live to any device using this profile
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_META.map((item) => {
              const on = draft.features[item.key];
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleFeature(item.key)}
                  className="flex min-h-[60px] cursor-pointer items-center justify-between gap-4 border px-4 py-3 text-left transition"
                  style={{
                    borderColor: on
                      ? item.key === 'enableSevereAlerts'
                        ? 'rgba(201,106,82,0.6)'
                        : 'rgba(76,168,130,0.52)'
                      : 'rgba(255,255,255,0.12)',
                    backgroundColor: on
                      ? item.key === 'enableSevereAlerts'
                        ? 'rgba(142,21,27,0.2)'
                        : 'rgba(76,168,130,0.09)'
                      : 'rgba(255,255,255,0.015)'
                  }}
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="text-sm font-normal text-white/95">
                      {item.label}
                    </span>
                    <span className="text-xs text-white/50">{item.detail}</span>
                  </div>
                  <span
                    className="atrium-mono shrink-0 text-[11px] font-medium tracking-[0.18em]"
                    style={{
                      color: on
                        ? item.key === 'enableSevereAlerts'
                          ? '#f08b74'
                          : '#7ed6b2'
                        : 'rgba(255,255,255,0.4)'
                    }}
                  >
                    {on ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 02: Primary Location */}
        <section className="flex flex-col gap-4 border-b border-white/10 pb-8">
          <h2 className="atrium-mono m-0 text-xs tracking-[0.24em] text-white/60">
            02 // PRIMARY LOCATION
          </h2>
          <CitySearchCombobox
            label="SEARCH CITY OR POSTAL CODE"
            ariaLabel="Primary location city search"
            onSelect={applyPrimaryGeocode}
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                PROPERTY WORDMARK
              </span>
              <input
                type="text"
                value={draft.propertyName}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.trim().length === 0) {
                    setDraft({ ...draft, propertyName: val });
                    return;
                  }
                  scheduleAutoSave(
                    { ...draft, propertyName: val },
                    `Saved wordmark: ${val}`
                  );
                }}
                onBlur={flushAutoSave}
                className="min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                LOCATION LABEL
              </span>
              <input
                type="text"
                value={draft.primaryLocation.name}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.trim().length === 0) {
                    setDraft({
                      ...draft,
                      primaryLocation: { ...draft.primaryLocation, name: val }
                    });
                    return;
                  }
                  scheduleAutoSave(
                    {
                      ...draft,
                      primaryLocation: { ...draft.primaryLocation, name: val }
                    },
                    `Saved primary location: ${val}`
                  );
                }}
                onBlur={flushAutoSave}
                className="min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                LATITUDE
              </span>
              <input
                type="number"
                step="0.0001"
                value={draft.primaryLocation.lat}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isNaN(val)) return;
                  scheduleAutoSave(
                    {
                      ...draft,
                      primaryLocation: { ...draft.primaryLocation, lat: val }
                    },
                    'Saved primary coordinates'
                  );
                }}
                onBlur={flushAutoSave}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                LONGITUDE
              </span>
              <input
                type="number"
                step="0.0001"
                value={draft.primaryLocation.lon}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isNaN(val)) return;
                  scheduleAutoSave(
                    {
                      ...draft,
                      primaryLocation: { ...draft.primaryLocation, lon: val }
                    },
                    'Saved primary coordinates'
                  );
                }}
                onBlur={flushAutoSave}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />
            </label>
            <label className="flex flex-col gap-1.5 md:col-span-2">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                TIMEZONE (IANA)
              </span>
              <input
                type="text"
                value={draft.primaryLocation.timezone}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.trim().length === 0) {
                    setDraft({
                      ...draft,
                      primaryLocation: { ...draft.primaryLocation, timezone: val }
                    });
                    return;
                  }
                  scheduleAutoSave(
                    {
                      ...draft,
                      primaryLocation: { ...draft.primaryLocation, timezone: val }
                    },
                    `Saved primary timezone: ${val}`
                  );
                }}
                onBlur={flushAutoSave}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />
            </label>
          </div>
        </section>

        {/* Section 03: Second Location */}
        <section className="flex flex-col gap-4 border-b border-white/10 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="atrium-mono m-0 text-xs tracking-[0.24em] text-white/60">
              03 // SECOND LOCATION DETAILS
            </h2>
            <div className="flex flex-wrap gap-2">
              {STARTER_LOCATIONS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    const next: DisplayProfile = {
                      ...draft,
                      features: { ...draft.features, showSecondaryLocation: true },
                      secondaryLocation: {
                        ...draft.secondaryLocation,
                        name: preset.name,
                        lat: preset.lat,
                        lon: preset.lon,
                        timezone: preset.timezone,
                        enabled: true
                      }
                    };
                    setDraft(next);
                    void persistDraft(next, `Loaded starter: ${preset.name}`);
                  }}
                  className="atrium-mono min-h-[48px] cursor-pointer border border-white/15 bg-white/[0.02] px-4 text-xs tracking-[0.14em] text-white/80 hover:border-white/40"
                >
                  {preset.label.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          <CitySearchCombobox
            label="SEARCH CITY OR POSTAL CODE"
            ariaLabel="Secondary location city search"
            onSelect={applySecondaryGeocode}
          />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                DISPLAY MODE
              </span>
              <select
                value={draft.secondaryLocation.displayMode}
                onChange={(e) => {
                  const mode = e.target.value as 'side-by-side' | 'rotate';
                  const next = {
                    ...draft,
                    secondaryLocation: { ...draft.secondaryLocation, displayMode: mode }
                  };
                  setDraft(next);
                  void persistDraft(next, `Secondary layout: ${mode}`);
                }}
                className="atrium-mono min-h-[48px] border border-white/18 bg-[#161c24] px-3.5 text-sm text-white outline-none"
              >
                <option value="side-by-side">Side by Side</option>
                <option value="rotate">Rotate Every 15s</option>
              </select>
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                SECOND LOCATION NAME
              </span>
              <input
                type="text"
                value={draft.secondaryLocation.name}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.trim().length === 0) {
                    setDraft({
                      ...draft,
                      secondaryLocation: { ...draft.secondaryLocation, name: val }
                    });
                    return;
                  }
                  scheduleAutoSave(
                    {
                      ...draft,
                      secondaryLocation: { ...draft.secondaryLocation, name: val }
                    },
                    `Saved second location: ${val}`
                  );
                }}
                onBlur={flushAutoSave}
                className="min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                LATITUDE
              </span>
              <input
                type="number"
                step="0.0001"
                value={draft.secondaryLocation.lat}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isNaN(val)) return;
                  scheduleAutoSave(
                    {
                      ...draft,
                      secondaryLocation: { ...draft.secondaryLocation, lat: val }
                    },
                    'Saved second location coordinates'
                  );
                }}
                onBlur={flushAutoSave}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                LONGITUDE
              </span>
              <input
                type="number"
                step="0.0001"
                value={draft.secondaryLocation.lon}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isNaN(val)) return;
                  scheduleAutoSave(
                    {
                      ...draft,
                      secondaryLocation: { ...draft.secondaryLocation, lon: val }
                    },
                    'Saved second location coordinates'
                  );
                }}
                onBlur={flushAutoSave}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />
            </label>
            <label className="flex flex-col gap-1.5 md:col-span-2">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                TIMEZONE (IANA)
              </span>
              <input
                type="text"
                value={draft.secondaryLocation.timezone}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val.trim().length === 0) {
                    setDraft({
                      ...draft,
                      secondaryLocation: { ...draft.secondaryLocation, timezone: val }
                    });
                    return;
                  }
                  scheduleAutoSave(
                    {
                      ...draft,
                      secondaryLocation: { ...draft.secondaryLocation, timezone: val }
                    },
                    `Saved second location timezone: ${val}`
                  );
                }}
                onBlur={flushAutoSave}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />
            </label>
          </div>
        </section>

        {/* Section 04: Rain Window & Severe Alert Controls */}
        <section className="flex flex-col gap-4 border-b border-white/10 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="atrium-mono m-0 text-xs tracking-[0.24em] text-white/60">
              04 // RAIN WINDOW &amp; SEVERE ALERT CONTROLS
            </h2>
            {snapshot.rawSevereAlerts.length > 0 && (
              <span className="atrium-mono rounded-sm border border-[#c96a52]/60 bg-[#8e151b]/45 px-2.5 py-1 text-[11px] tracking-[0.16em] text-white">
                ACTIVE ON SERVER: {snapshot.rawSevereAlerts.length}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                RAIN LOOKAHEAD DAYS ({draft.rainForecastDays})
              </span>
              <input
                type="range"
                min={1}
                max={7}
                step={1}
                value={draft.rainForecastDays}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  const next = { ...draft, rainForecastDays: val };
                  setDraft(next);
                  void persistDraft(next, `Rain window: ${val} days`);
                }}
                className="sim-slider my-4"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                RAIN THRESHOLD ({draft.rainThresholdPct}%)
              </span>
              <input
                type="range"
                min={10}
                max={80}
                step={5}
                value={draft.rainThresholdPct}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  const next = { ...draft, rainThresholdPct: val };
                  setDraft(next);
                  void persistDraft(next, `Rain threshold: ${val}%`);
                }}
                className="sim-slider my-4"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                MINIMUM SEVERITY
              </span>
              <select
                value={draft.severeAlertMinSeverity}
                onChange={(e) => {
                  const sev = e.target.value as 'advisory' | 'watch' | 'warning';
                  const next = { ...draft, severeAlertMinSeverity: sev };
                  setDraft(next);
                  void persistDraft(next, `Minimum severity: ${sev}`);
                }}
                className="atrium-mono min-h-[48px] border border-white/18 bg-[#161c24] px-3.5 text-sm text-white outline-none"
              >
                <option value="advisory">Advisory and higher</option>
                <option value="watch">Watch and higher</option>
                <option value="warning">Warning only</option>
              </select>
            </label>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={() =>
                void invokeCapability('trigger_severe_alert', {
                  action: 'trigger',
                  preset: 'tornado-warning',
                  locationTarget: 'primary',
                  durationMinutes: 45,
                  profileId: draft.id,
                  enableOptIn: true
                }).then(() =>
                  setStatus(
                    `Issued Tornado Warning and enabled Severe Alerts on '${draft.name}'`
                  )
                )
              }
              className="atrium-mono min-h-[48px] cursor-pointer border border-[#c96a52]/60 bg-[#8e151b]/45 px-4 text-xs tracking-[0.18em] text-white hover:bg-[#ad1f26]/65"
            >
              TEST TORNADO WARNING
            </button>
            <button
              type="button"
              onClick={() =>
                void invokeCapability('trigger_severe_alert', {
                  action: 'trigger',
                  preset: 'tornado-watch',
                  locationTarget: 'primary',
                  durationMinutes: 120,
                  profileId: draft.id,
                  enableOptIn: true
                }).then(() =>
                  setStatus(
                    `Issued Tornado Watch and enabled Severe Alerts on '${draft.name}'`
                  )
                )
              }
              className="atrium-mono min-h-[48px] cursor-pointer border border-[#d4943a]/60 bg-[#7c2d12]/45 px-4 text-xs tracking-[0.18em] text-white hover:bg-[#a33a16]/65"
            >
              TEST TORNADO WATCH
            </button>
            <button
              type="button"
              onClick={() =>
                void invokeCapability('trigger_severe_alert', {
                  action: 'clear'
                }).then(() => setStatus('Cleared all severe weather alerts'))
              }
              className="atrium-mono min-h-[48px] cursor-pointer border border-white/18 px-4 text-xs tracking-[0.18em] text-white/80 hover:border-white/45"
            >
              CLEAR ALERTS
            </button>
          </div>
        </section>

        {/* Section 05: Markets, MOVER & Watchlist Symbols */}
        <section className="flex flex-col gap-5 border-b border-white/10 pb-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="atrium-mono m-0 text-xs tracking-[0.24em] text-white/60">
              05 // MARKETS, MOVER &amp; WATCHLIST SYMBOLS
            </h2>
            <span className="atrium-mono text-[11px] tracking-[0.16em] text-white/45">
              {draft.marketSymbols.length} / 24 SYMBOLS
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <button
              type="button"
              aria-pressed={draft.features.showMarketMover}
              onClick={() => toggleFeature('showMarketMover')}
              className="flex min-h-[60px] cursor-pointer items-center justify-between gap-4 border px-4 py-3 text-left transition"
              style={{
                borderColor: draft.features.showMarketMover
                  ? 'rgba(76,168,130,0.52)'
                  : 'rgba(255,255,255,0.12)',
                backgroundColor: draft.features.showMarketMover
                  ? 'rgba(76,168,130,0.09)'
                  : 'rgba(255,255,255,0.015)'
              }}
            >
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-normal text-white/95">
                  MOVER Callout
                </span>
                <span className="text-xs text-white/50">
                  Show secondary high-delta symbol beside the main ticker
                </span>
              </div>
              <span
                className="atrium-mono shrink-0 text-[11px] font-medium tracking-[0.18em]"
                style={{
                  color: draft.features.showMarketMover
                    ? '#7ed6b2'
                    : 'rgba(255,255,255,0.4)'
                }}
              >
                {draft.features.showMarketMover ? 'ON' : 'OFF'}
              </span>
            </button>

            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                MOVER THRESHOLD ({draft.marketMoverThresholdPct.toFixed(1)}%)
              </span>
              <input
                type="range"
                min={0.5}
                max={15}
                step={0.5}
                value={draft.marketMoverThresholdPct}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  const next = { ...draft, marketMoverThresholdPct: val };
                  setDraft(next);
                  void persistDraft(next, `MOVER threshold: ${val.toFixed(1)}%`);
                }}
                className="sim-slider my-4"
              />
            </label>
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
              ACTIVE WATCHLIST
            </span>
            <div className="flex flex-wrap gap-2">
              {draft.marketSymbols.map((sym) => {
                const onlyOne = draft.marketSymbols.length <= 1;
                return (
                  <button
                    key={sym}
                    type="button"
                    disabled={onlyOne}
                    onClick={() => handleRemoveSymbol(sym)}
                    aria-label={onlyOne ? `${sym} (minimum 1 required)` : `Remove ${sym}`}
                    className="atrium-mono inline-flex min-h-[48px] items-center gap-2.5 border border-white/18 bg-white/[0.03] px-4 text-xs tracking-[0.16em] text-white/90 transition hover:border-[#c96a52]/65 hover:text-white disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span>{sym}</span>
                    {!onlyOne && (
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        aria-hidden="true"
                      >
                        <line x1="6" y1="6" x2="18" y2="18" />
                        <line x1="18" y1="6" x2="6" y2="18" />
                      </svg>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="text"
                aria-label="Add custom market symbol"
                placeholder="Add symbol(s), e.g. TSLA, SOL, BRK.B"
                value={symbolInput}
                onChange={(e) => setSymbolInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSymbols(symbolInput);
                  }
                }}
                className="atrium-mono min-h-[48px] min-w-[240px] flex-1 border border-white/18 bg-white/[0.03] px-3.5 text-sm uppercase text-white outline-none focus:border-[#d4af37]"
              />
              <button
                type="button"
                onClick={() => handleAddSymbols(symbolInput)}
                className="atrium-mono min-h-[48px] cursor-pointer border border-white/25 bg-white/[0.04] px-5 text-xs tracking-[0.18em] text-white/90 transition hover:border-[#d4af37] hover:text-[#f2d982]"
              >
                ADD
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="atrium-mono mr-1 text-[10px] tracking-[0.18em] text-white/45">
                QUICK ADD
              </span>
              {QUICK_ADD_SYMBOLS.filter(
                (sym) => !draft.marketSymbols.includes(sym)
              ).map((sym) => (
                <button
                  key={sym}
                  type="button"
                  onClick={() => handleAddSymbols(sym)}
                  className="atrium-mono min-h-[48px] cursor-pointer border border-white/14 bg-white/[0.015] px-3.5 text-xs tracking-[0.14em] text-white/75 transition hover:border-white/45 hover:text-white"
                >
                  + {sym}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Section 06: Weather, Stocks & Crypto APIs (Server-Wide, Masked Secrets) */}
        <section className="flex flex-col gap-5 border-b border-white/10 pb-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="atrium-mono m-0 text-xs tracking-[0.24em] text-white/60">
              06 // WEATHER, STOCKS &amp; CRYPTO APIS
            </h2>
            <span className="atrium-mono text-[11px] tracking-[0.14em] text-white/45">
              Server-side only &middot; Keys masked on every kiosk broadcast
            </span>
          </div>

          <div className="grid grid-cols-1 gap-7 xl:grid-cols-3">
            {/* Weather API */}
            {(() => {
              const meta = findProviderMeta(
                WEATHER_API_GROUPS,
                snapshot.integrations.weather.provider
              );
              const badge =
                snapshot.integrations.weather.keySource === 'saved'
                  ? `KEY SAVED · ${snapshot.integrations.weather.apiKeyMasked}`
                  : snapshot.integrations.weather.keySource === 'env'
                    ? `FROM .ENV · ${snapshot.integrations.weather.apiKeyMasked}`
                    : meta?.keyless
                      ? 'KEYLESS'
                      : 'NOT SET';
              return (
                <div className="flex flex-col gap-3.5 border-l border-white/15 pl-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="atrium-mono text-xs tracking-[0.2em] text-white/85">
                      WEATHER PROVIDER
                    </span>
                    <span
                      className="atrium-mono rounded-sm border px-2 py-0.5 text-[10px] tracking-[0.16em]"
                      style={{
                        borderColor: snapshot.integrations.weather.hasApiKey
                          ? 'rgba(76,168,130,0.5)'
                          : 'rgba(255,255,255,0.16)',
                        color: snapshot.integrations.weather.hasApiKey
                          ? '#7ed6b2'
                          : 'rgba(255,255,255,0.55)'
                      }}
                    >
                      {badge}
                    </span>
                  </div>

                  <select
                    aria-label="Weather API provider"
                    value={snapshot.integrations.weather.provider}
                    onChange={(e) => {
                      const provider = e.target.value as WeatherApiProvider;
                      void persistIntegrations(
                        { weather: { provider } },
                        `Weather provider: ${provider}`
                      );
                    }}
                    className="atrium-mono min-h-[48px] border border-white/18 bg-[#161c24] px-3.5 text-sm text-white outline-none focus:border-white/50"
                  >
                    {WEATHER_API_GROUPS.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.options.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  {meta && (
                    <span className="text-xs text-white/50">{meta.hint}</span>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type={showWeatherKey ? 'text' : 'password'}
                      aria-label="Weather API key"
                      autoComplete="off"
                      placeholder={
                        snapshot.integrations.weather.hasApiKey
                          ? 'Enter new key to replace'
                          : 'Paste Weather API key'
                      }
                      value={weatherKeyDraft}
                      onChange={(e) => setWeatherKeyDraft(e.target.value)}
                      onBlur={commitWeatherKey}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitWeatherKey();
                        }
                      }}
                      className="atrium-mono min-h-[48px] min-w-[140px] flex-1 border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
                    />
                    <button
                      type="button"
                      aria-label={showWeatherKey ? 'Hide Weather API key' : 'Show Weather API key'}
                      onClick={() => setShowWeatherKey((prev) => !prev)}
                      className="atrium-mono min-h-[48px] cursor-pointer border border-white/18 px-3 text-xs tracking-[0.14em] text-white/75 hover:border-white/45"
                    >
                      {showWeatherKey ? 'HIDE' : 'SHOW'}
                    </button>
                    {snapshot.integrations.weather.keySource === 'saved' && (
                      <button
                        type="button"
                        onClick={() =>
                          void persistIntegrations(
                            { weather: { clearApiKey: true } },
                            'Cleared saved Weather API key'
                          )
                        }
                        className="atrium-mono min-h-[48px] cursor-pointer border border-[#c96a52]/45 px-3 text-xs tracking-[0.14em] text-[#f08b74] hover:border-[#c96a52]"
                      >
                        CLEAR
                      </button>
                    )}
                  </div>

                  <input
                    type="url"
                    aria-label="Weather API custom endpoint URL"
                    placeholder="Optional custom endpoint (https://...)"
                    value={weatherUrlDraft}
                    onChange={(e) => setWeatherUrlDraft(e.target.value)}
                    onBlur={commitWeatherUrl}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitWeatherUrl();
                      }
                    }}
                    className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
                  />
                </div>
              );
            })()}

            {/* Stocks & Finance API */}
            {(() => {
              const meta = findProviderMeta(
                FINANCE_API_GROUPS,
                snapshot.integrations.finance.provider
              );
              const badge =
                snapshot.integrations.finance.keySource === 'saved'
                  ? `KEY SAVED · ${snapshot.integrations.finance.apiKeyMasked}`
                  : snapshot.integrations.finance.keySource === 'env'
                    ? `FROM .ENV · ${snapshot.integrations.finance.apiKeyMasked}`
                    : meta?.keyless
                      ? 'KEYLESS'
                      : 'NOT SET';
              return (
                <div className="flex flex-col gap-3.5 border-l border-white/15 pl-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="atrium-mono text-xs tracking-[0.2em] text-white/85">
                      STOCKS &amp; FINANCE
                    </span>
                    <span
                      className="atrium-mono rounded-sm border px-2 py-0.5 text-[10px] tracking-[0.16em]"
                      style={{
                        borderColor: snapshot.integrations.finance.hasApiKey
                          ? 'rgba(76,168,130,0.5)'
                          : 'rgba(255,255,255,0.16)',
                        color: snapshot.integrations.finance.hasApiKey
                          ? '#7ed6b2'
                          : 'rgba(255,255,255,0.55)'
                      }}
                    >
                      {badge}
                    </span>
                  </div>

                  <select
                    aria-label="Finance API provider"
                    value={snapshot.integrations.finance.provider}
                    onChange={(e) => {
                      const provider = e.target.value as FinanceApiProvider;
                      void persistIntegrations(
                        { finance: { provider } },
                        `Finance provider: ${provider}`
                      );
                    }}
                    className="atrium-mono min-h-[48px] border border-white/18 bg-[#161c24] px-3.5 text-sm text-white outline-none focus:border-white/50"
                  >
                    {FINANCE_API_GROUPS.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.options.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  {meta && (
                    <span className="text-xs text-white/50">{meta.hint}</span>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type={showFinanceKey ? 'text' : 'password'}
                      aria-label="Finance API key"
                      autoComplete="off"
                      placeholder={
                        snapshot.integrations.finance.hasApiKey
                          ? 'Enter new key to replace'
                          : 'Paste Finance API key'
                      }
                      value={financeKeyDraft}
                      onChange={(e) => setFinanceKeyDraft(e.target.value)}
                      onBlur={commitFinanceKey}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitFinanceKey();
                        }
                      }}
                      className="atrium-mono min-h-[48px] min-w-[140px] flex-1 border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
                    />
                    <button
                      type="button"
                      aria-label={showFinanceKey ? 'Hide Finance API key' : 'Show Finance API key'}
                      onClick={() => setShowFinanceKey((prev) => !prev)}
                      className="atrium-mono min-h-[48px] cursor-pointer border border-white/18 px-3 text-xs tracking-[0.14em] text-white/75 hover:border-white/45"
                    >
                      {showFinanceKey ? 'HIDE' : 'SHOW'}
                    </button>
                    {snapshot.integrations.finance.keySource === 'saved' && (
                      <button
                        type="button"
                        onClick={() =>
                          void persistIntegrations(
                            { finance: { clearApiKey: true } },
                            'Cleared saved Finance API key'
                          )
                        }
                        className="atrium-mono min-h-[48px] cursor-pointer border border-[#c96a52]/45 px-3 text-xs tracking-[0.14em] text-[#f08b74] hover:border-[#c96a52]"
                      >
                        CLEAR
                      </button>
                    )}
                  </div>

                  <input
                    type="url"
                    aria-label="Finance API custom endpoint URL"
                    placeholder="Optional custom endpoint (https://...)"
                    value={financeUrlDraft}
                    onChange={(e) => setFinanceUrlDraft(e.target.value)}
                    onBlur={commitFinanceUrl}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitFinanceUrl();
                      }
                    }}
                    className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
                  />
                </div>
              );
            })()}

            {/* Crypto API */}
            {(() => {
              const meta = findProviderMeta(
                CRYPTO_API_GROUPS,
                snapshot.integrations.crypto.provider
              );
              const badge =
                snapshot.integrations.crypto.keySource === 'saved'
                  ? `KEY SAVED · ${snapshot.integrations.crypto.apiKeyMasked}`
                  : snapshot.integrations.crypto.keySource === 'env'
                    ? `FROM .ENV · ${snapshot.integrations.crypto.apiKeyMasked}`
                    : snapshot.integrations.crypto.provider === 'same-as-finance'
                      ? 'FOLLOWS FINANCE'
                      : meta?.keyless
                        ? 'KEYLESS'
                        : 'NOT SET';
              return (
                <div className="flex flex-col gap-3.5 border-l border-white/15 pl-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="atrium-mono text-xs tracking-[0.2em] text-white/85">
                      CRYPTO PROVIDER
                    </span>
                    <span
                      className="atrium-mono rounded-sm border px-2 py-0.5 text-[10px] tracking-[0.16em]"
                      style={{
                        borderColor: snapshot.integrations.crypto.hasApiKey
                          ? 'rgba(76,168,130,0.5)'
                          : 'rgba(255,255,255,0.16)',
                        color: snapshot.integrations.crypto.hasApiKey
                          ? '#7ed6b2'
                          : 'rgba(255,255,255,0.55)'
                      }}
                    >
                      {badge}
                    </span>
                  </div>

                  <select
                    aria-label="Crypto API provider"
                    value={snapshot.integrations.crypto.provider}
                    onChange={(e) => {
                      const provider = e.target.value as CryptoApiProvider;
                      void persistIntegrations(
                        { crypto: { provider } },
                        `Crypto provider: ${provider}`
                      );
                    }}
                    className="atrium-mono min-h-[48px] border border-white/18 bg-[#161c24] px-3.5 text-sm text-white outline-none focus:border-white/50"
                  >
                    {CRYPTO_API_GROUPS.map((group) => (
                      <optgroup key={group.label} label={group.label}>
                        {group.options.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>

                  {meta && (
                    <span className="text-xs text-white/50">{meta.hint}</span>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type={showCryptoKey ? 'text' : 'password'}
                      aria-label="Crypto API key"
                      autoComplete="off"
                      placeholder={
                        snapshot.integrations.crypto.hasApiKey
                          ? 'Enter new key to replace'
                          : 'Paste Crypto API key'
                      }
                      value={cryptoKeyDraft}
                      onChange={(e) => setCryptoKeyDraft(e.target.value)}
                      onBlur={commitCryptoKey}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitCryptoKey();
                        }
                      }}
                      className="atrium-mono min-h-[48px] min-w-[140px] flex-1 border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
                    />
                    <button
                      type="button"
                      aria-label={showCryptoKey ? 'Hide Crypto API key' : 'Show Crypto API key'}
                      onClick={() => setShowCryptoKey((prev) => !prev)}
                      className="atrium-mono min-h-[48px] cursor-pointer border border-white/18 px-3 text-xs tracking-[0.14em] text-white/75 hover:border-white/45"
                    >
                      {showCryptoKey ? 'HIDE' : 'SHOW'}
                    </button>
                    {snapshot.integrations.crypto.keySource === 'saved' && (
                      <button
                        type="button"
                        onClick={() =>
                          void persistIntegrations(
                            { crypto: { clearApiKey: true } },
                            'Cleared saved Crypto API key'
                          )
                        }
                        className="atrium-mono min-h-[48px] cursor-pointer border border-[#c96a52]/45 px-3 text-xs tracking-[0.14em] text-[#f08b74] hover:border-[#c96a52]"
                      >
                        CLEAR
                      </button>
                    )}
                  </div>

                  <input
                    type="url"
                    aria-label="Crypto API custom endpoint URL"
                    placeholder="Optional custom endpoint (https://...)"
                    value={cryptoUrlDraft}
                    onChange={(e) => setCryptoUrlDraft(e.target.value)}
                    onBlur={commitCryptoUrl}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        commitCryptoUrl();
                      }
                    }}
                    className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
                  />
                </div>
              );
            })()}
          </div>

          <p className="m-0 text-xs text-white/45">
            Keys persist in DATA_DIR/integrations.json on the server and are never exposed in full to display clients. Changes auto-save on blur or Enter.
          </p>
        </section>

        {/* Section 07: Homelab Integrations (Home Assistant & Proxmox VE) */}
        <section className="flex flex-col gap-5 border-b border-white/10 pb-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="atrium-mono m-0 text-xs tracking-[0.24em] text-white/60">
              07 // HOMELAB INTEGRATIONS (HOME ASSISTANT &amp; PROXMOX)
            </h2>
            <span className="atrium-mono text-[11px] tracking-[0.14em] text-white/45">
              Server-side only &middot; Tokens masked on every kiosk broadcast
            </span>
          </div>

          <div className="grid grid-cols-1 gap-7 lg:grid-cols-2">
            {/* Home Assistant Column */}
            <div className="flex flex-col gap-3.5 border-l border-white/15 pl-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="atrium-mono text-xs tracking-[0.2em] text-white/85">
                    HOME ASSISTANT
                  </span>
                  <span
                    className="atrium-mono rounded-sm border px-2 py-0.5 text-[10px] tracking-[0.16em]"
                    style={{
                      borderColor: snapshot.integrations.homeAssistant.hasToken
                        ? 'rgba(76,168,130,0.5)'
                        : 'rgba(255,255,255,0.16)',
                      color: snapshot.integrations.homeAssistant.hasToken
                        ? '#7ed6b2'
                        : 'rgba(255,255,255,0.55)'
                    }}
                  >
                    {snapshot.integrations.homeAssistant.tokenSource === 'saved'
                      ? `TOKEN SAVED · ${snapshot.integrations.homeAssistant.tokenMasked}`
                      : snapshot.integrations.homeAssistant.tokenSource === 'env'
                        ? `FROM .ENV · ${snapshot.integrations.homeAssistant.tokenMasked}`
                        : 'NOT SET'}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Toggle Home Assistant integration"
                  aria-pressed={snapshot.integrations.homeAssistant.enabled}
                  onClick={() =>
                    void persistIntegrations(
                      {
                        homeAssistant: {
                          enabled: !snapshot.integrations.homeAssistant.enabled
                        }
                      },
                      `Home Assistant: ${!snapshot.integrations.homeAssistant.enabled ? 'ENABLED' : 'DISABLED'}`
                    )
                  }
                  className="atrium-mono min-h-[48px] cursor-pointer border px-3.5 text-xs tracking-[0.14em]"
                  style={{
                    borderColor: snapshot.integrations.homeAssistant.enabled
                      ? 'rgba(76,168,130,0.5)'
                      : 'rgba(255,255,255,0.16)',
                    color: snapshot.integrations.homeAssistant.enabled
                      ? '#7ed6b2'
                      : 'rgba(255,255,255,0.5)'
                  }}
                >
                  {snapshot.integrations.homeAssistant.enabled ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>

              <input
                type="url"
                aria-label="Home Assistant URL"
                placeholder="http://homeassistant.local:8123"
                value={haUrlDraft}
                onChange={(e) => setHaUrlDraft(e.target.value)}
                onBlur={commitHaUrl}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitHaUrl();
                  }
                }}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type={showHaToken ? 'text' : 'password'}
                  aria-label="Home Assistant access token"
                  autoComplete="off"
                  placeholder={
                    snapshot.integrations.homeAssistant.hasToken
                      ? 'Enter new token to replace'
                      : 'Long-Lived Access Token'
                  }
                  value={haTokenDraft}
                  onChange={(e) => setHaTokenDraft(e.target.value)}
                  onBlur={commitHaToken}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitHaToken();
                    }
                  }}
                  className="atrium-mono min-h-[48px] min-w-[160px] flex-1 border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
                />
                <button
                  type="button"
                  onClick={() => setShowHaToken((prev) => !prev)}
                  className="atrium-mono min-h-[48px] cursor-pointer border border-white/18 px-3 text-xs tracking-[0.14em] text-white/75 hover:border-white/45"
                >
                  {showHaToken ? 'HIDE' : 'SHOW'}
                </button>
                {snapshot.integrations.homeAssistant.tokenSource === 'saved' && (
                  <button
                    type="button"
                    onClick={() =>
                      void persistIntegrations(
                        { homeAssistant: { clearToken: true } },
                        'Cleared saved Home Assistant token'
                      )
                    }
                    className="atrium-mono min-h-[48px] cursor-pointer border border-[#c96a52]/45 px-3 text-xs tracking-[0.14em] text-[#f08b74] hover:border-[#c96a52]"
                  >
                    CLEAR
                  </button>
                )}
              </div>

              <input
                type="text"
                aria-label="Home Assistant tracked entities"
                placeholder="sensor.rack_temp, sensor.ups_load, sensor.dock_power"
                value={haEntitiesDraft}
                onChange={(e) => setHaEntitiesDraft(e.target.value)}
                onBlur={commitHaEntities}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitHaEntities();
                  }
                }}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-xs text-white outline-none focus:border-white/50"
              />

              {/* What Connecting Unlocks */}
              <div className="flex flex-col gap-1 border-l border-white/12 pl-3 text-xs text-white/55">
                <span className="atrium-mono text-[10px] tracking-[0.18em] text-white/45">
                  WHAT CONNECTING UNLOCKS
                </span>
                <span>* Live top-right vitals from any Home Assistant sensor entity.</span>
                <span>* Motion override triggers via binary_sensor.* linked in Section 11.</span>
                <span>* Automated WLED-style night dimming, sleep mode, and theme pushes.</span>
              </div>

              {/* Test Connection + Inline Result */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={testingTarget === 'homeAssistant'}
                  onClick={() => void handleTestHomelab('homeAssistant')}
                  className="atrium-mono min-h-[48px] cursor-pointer border border-white/22 px-4 text-xs tracking-[0.14em] text-white/85 hover:border-[#d4af37] hover:text-[#f2d982] disabled:opacity-50"
                >
                  {testingTarget === 'homeAssistant' ? 'TESTING...' : 'TEST CONNECTION'}
                </button>
                {haTestResult && (
                  <span
                    className="atrium-mono text-[11px]"
                    style={{ color: haTestResult.ok ? '#7ed6b2' : '#f08b74' }}
                  >
                    {haTestResult.message}
                  </span>
                )}
              </div>

              {/* Per-Profile Home Assistant Display Options */}
              <div className="flex flex-col gap-2.5 border-t border-white/10 pt-3">
                <span className="atrium-mono text-[10px] tracking-[0.18em] text-white/50">
                  DISPLAY OPTIONS ({draft.name.toUpperCase()})
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['always', 'ALWAYS SHOW'],
                      ['alerts-only', 'ALERTS ONLY']
                    ] as [HomelabDisplayMode, string][]
                  ).map(([mode, label]) => {
                    const active = draft.haDisplayMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          const next: DisplayProfile = {
                            ...draft,
                            haDisplayMode: mode,
                            features: { ...draft.features, showHaVitals: true }
                          };
                          setDraft(next);
                          void persistDraft(next, `Home Assistant display: ${label}`);
                        }}
                        className="atrium-mono min-h-[48px] cursor-pointer border px-3 text-[11px] tracking-[0.14em]"
                        style={{
                          borderColor: active ? '#d4af37' : 'rgba(255,255,255,0.16)',
                          color: active ? '#f2d982' : 'rgba(255,255,255,0.72)'
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <label className="flex flex-col gap-1">
                  <span className="atrium-mono text-[10px] tracking-[0.16em] text-white/50">
                    MAX VITALS SHOWN ({draft.haMaxVitals})
                  </span>
                  <input
                    type="range"
                    min={1}
                    max={6}
                    step={1}
                    value={draft.haMaxVitals}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      const next = { ...draft, haMaxVitals: val };
                      setDraft(next);
                      void persistDraft(next, `Home Assistant max vitals: ${val}`);
                    }}
                    className="sim-slider my-3"
                  />
                </label>
              </div>
            </div>

            {/* Proxmox VE Column */}
            <div className="flex flex-col gap-3.5 border-l border-white/15 pl-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="atrium-mono text-xs tracking-[0.2em] text-white/85">
                    PROXMOX VE
                  </span>
                  <span
                    className="atrium-mono rounded-sm border px-2 py-0.5 text-[10px] tracking-[0.16em]"
                    style={{
                      borderColor: snapshot.integrations.proxmox.hasTokenSecret
                        ? 'rgba(76,168,130,0.5)'
                        : 'rgba(255,255,255,0.16)',
                      color: snapshot.integrations.proxmox.hasTokenSecret
                        ? '#7ed6b2'
                        : 'rgba(255,255,255,0.55)'
                    }}
                  >
                    {snapshot.integrations.proxmox.tokenSource === 'saved'
                      ? `SECRET SAVED · ${snapshot.integrations.proxmox.tokenSecretMasked}`
                      : snapshot.integrations.proxmox.tokenSource === 'env'
                        ? `FROM .ENV · ${snapshot.integrations.proxmox.tokenSecretMasked}`
                        : 'NOT SET'}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label="Toggle Proxmox integration"
                  aria-pressed={snapshot.integrations.proxmox.enabled}
                  onClick={() =>
                    void persistIntegrations(
                      {
                        proxmox: {
                          enabled: !snapshot.integrations.proxmox.enabled
                        }
                      },
                      `Proxmox VE: ${!snapshot.integrations.proxmox.enabled ? 'ENABLED' : 'DISABLED'}`
                    )
                  }
                  className="atrium-mono min-h-[48px] cursor-pointer border px-3.5 text-xs tracking-[0.14em]"
                  style={{
                    borderColor: snapshot.integrations.proxmox.enabled
                      ? 'rgba(76,168,130,0.5)'
                      : 'rgba(255,255,255,0.16)',
                    color: snapshot.integrations.proxmox.enabled
                      ? '#7ed6b2'
                      : 'rgba(255,255,255,0.5)'
                  }}
                >
                  {snapshot.integrations.proxmox.enabled ? 'ENABLED' : 'DISABLED'}
                </button>
              </div>

              <input
                type="url"
                aria-label="Proxmox URL"
                placeholder="https://192.168.1.10:8006"
                value={pveUrlDraft}
                onChange={(e) => setPveUrlDraft(e.target.value)}
                onBlur={commitPveUrl}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitPveUrl();
                  }
                }}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  aria-label="Proxmox node name"
                  placeholder="Node name (optional, e.g. pve)"
                  value={pveNodeDraft}
                  onChange={(e) => setPveNodeDraft(e.target.value)}
                  onBlur={commitPveNode}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitPveNode();
                    }
                  }}
                  className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-xs text-white outline-none focus:border-white/50"
                />
                <input
                  type="text"
                  aria-label="Proxmox token ID"
                  placeholder="Token ID (atrium@pam!readonly)"
                  value={pveTokenIdDraft}
                  onChange={(e) => setPveTokenIdDraft(e.target.value)}
                  onBlur={commitPveTokenId}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitPveTokenId();
                    }
                  }}
                  className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-xs text-white outline-none focus:border-white/50"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type={showPveSecret ? 'text' : 'password'}
                  aria-label="Proxmox token secret"
                  autoComplete="off"
                  placeholder={
                    snapshot.integrations.proxmox.hasTokenSecret
                      ? 'Enter new secret to replace'
                      : 'API Token Secret'
                  }
                  value={pveSecretDraft}
                  onChange={(e) => setPveSecretDraft(e.target.value)}
                  onBlur={commitPveSecret}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitPveSecret();
                    }
                  }}
                  className="atrium-mono min-h-[48px] min-w-[160px] flex-1 border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
                />
                <button
                  type="button"
                  onClick={() => setShowPveSecret((prev) => !prev)}
                  className="atrium-mono min-h-[48px] cursor-pointer border border-white/18 px-3 text-xs tracking-[0.14em] text-white/75 hover:border-white/45"
                >
                  {showPveSecret ? 'HIDE' : 'SHOW'}
                </button>
                {snapshot.integrations.proxmox.tokenSource === 'saved' && (
                  <button
                    type="button"
                    onClick={() =>
                      void persistIntegrations(
                        { proxmox: { clearTokenSecret: true } },
                        'Cleared saved Proxmox token secret'
                      )
                    }
                    className="atrium-mono min-h-[48px] cursor-pointer border border-[#c96a52]/45 px-3 text-xs tracking-[0.14em] text-[#f08b74] hover:border-[#c96a52]"
                  >
                    CLEAR
                  </button>
                )}
              </div>

              <button
                type="button"
                aria-label="Allow self-signed TLS for Proxmox"
                aria-pressed={snapshot.integrations.proxmox.allowSelfSignedTls}
                onClick={() =>
                  void persistIntegrations(
                    {
                      proxmox: {
                        allowSelfSignedTls: !snapshot.integrations.proxmox.allowSelfSignedTls
                      }
                    },
                    `Proxmox self-signed TLS: ${!snapshot.integrations.proxmox.allowSelfSignedTls ? 'ON' : 'OFF'}`
                  )
                }
                className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 border px-4 py-2 text-left transition"
                style={{
                  borderColor: snapshot.integrations.proxmox.allowSelfSignedTls
                    ? 'rgba(212,175,55,0.45)'
                    : 'rgba(255,255,255,0.14)',
                  backgroundColor: snapshot.integrations.proxmox.allowSelfSignedTls
                    ? 'rgba(212,175,55,0.08)'
                    : 'rgba(255,255,255,0.015)'
                }}
              >
                <span className="atrium-mono text-[11px] tracking-[0.16em] text-white/80">
                  ALLOW SELF-SIGNED TLS
                </span>
                <span
                  className="atrium-mono text-[11px] tracking-[0.16em]"
                  style={{
                    color: snapshot.integrations.proxmox.allowSelfSignedTls
                      ? '#f2d982'
                      : 'rgba(255,255,255,0.45)'
                  }}
                >
                  {snapshot.integrations.proxmox.allowSelfSignedTls ? 'ON' : 'OFF'}
                </span>
              </button>

              {/* What Connecting Unlocks */}
              <div className="flex flex-col gap-1 border-l border-white/12 pl-3 text-xs text-white/55">
                <span className="atrium-mono text-[10px] tracking-[0.18em] text-white/45">
                  WHAT CONNECTING UNLOCKS
                </span>
                <span>* Live node CPU, RAM, running VMs/LXCs, storage pool, and uptime.</span>
                <span>* Luxury Alerts-Only mode keeps display calm until a threshold hits.</span>
                <span>* Safe read-only access using a PVEAuditor API token (no root password).</span>
              </div>

              {/* Test Connection + Inline Result */}
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={testingTarget === 'proxmox'}
                  onClick={() => void handleTestHomelab('proxmox')}
                  className="atrium-mono min-h-[48px] cursor-pointer border border-white/22 px-4 text-xs tracking-[0.14em] text-white/85 hover:border-[#d4af37] hover:text-[#f2d982] disabled:opacity-50"
                >
                  {testingTarget === 'proxmox' ? 'TESTING...' : 'TEST CONNECTION'}
                </button>
                {pveTestResult && (
                  <span
                    className="atrium-mono text-[11px]"
                    style={{ color: pveTestResult.ok ? '#7ed6b2' : '#f08b74' }}
                  >
                    {pveTestResult.message}
                  </span>
                )}
              </div>

              {/* Per-Profile Proxmox Display Options */}
              <div className="flex flex-col gap-2.5 border-t border-white/10 pt-3">
                <span className="atrium-mono text-[10px] tracking-[0.18em] text-white/50">
                  PROXMOX DISPLAY MODE ({draft.name.toUpperCase()})
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      ['alerts-only', 'ALERTS ONLY'],
                      ['rotate-with-ha', 'ROTATE WITH HA'],
                      ['merged-vitals', 'MERGED STRIP'],
                      ['hidden', 'HIDDEN']
                    ] as [ProxmoxDisplayMode, string][]
                  ).map(([mode, label]) => {
                    const active = draft.proxmoxDisplayMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          const next: DisplayProfile = {
                            ...draft,
                            proxmoxDisplayMode: mode,
                            features: {
                              ...draft.features,
                              showProxmoxVitals: mode !== 'hidden'
                            }
                          };
                          setDraft(next);
                          void persistDraft(next, `Proxmox display mode: ${label}`);
                        }}
                        className="atrium-mono min-h-[48px] cursor-pointer border px-3 text-[11px] tracking-[0.14em]"
                        style={{
                          borderColor: active ? '#d4af37' : 'rgba(255,255,255,0.16)',
                          color: active ? '#f2d982' : 'rgba(255,255,255,0.72)'
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <span className="atrium-mono pt-1 text-[10px] tracking-[0.16em] text-white/50">
                  METRICS TO DISPLAY
                </span>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['cpu', 'CPU %'],
                      ['ram', 'RAM %'],
                      ['vms', 'VMs'],
                      ['storage', 'Pool %'],
                      ['uptime', 'Uptime']
                    ] as [ProxmoxMetricKey, string][]
                  ).map(([key, label]) => {
                    const active = draft.proxmoxMetrics.includes(key);
                    const onlyOne = active && draft.proxmoxMetrics.length <= 1;
                    return (
                      <button
                        key={key}
                        type="button"
                        disabled={onlyOne}
                        aria-pressed={active}
                        onClick={() => {
                          const nextList = active
                            ? draft.proxmoxMetrics.filter((k) => k !== key)
                            : [...draft.proxmoxMetrics, key];
                          const next = { ...draft, proxmoxMetrics: nextList };
                          setDraft(next);
                          void persistDraft(next, `Proxmox metrics: ${nextList.join(', ')}`);
                        }}
                        className="atrium-mono min-h-[48px] cursor-pointer border px-3.5 text-[11px] tracking-[0.14em] disabled:opacity-60"
                        style={{
                          borderColor: active
                            ? 'rgba(76,168,130,0.52)'
                            : 'rgba(255,255,255,0.14)',
                          color: active ? '#7ed6b2' : 'rgba(255,255,255,0.55)'
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <label className="flex flex-col gap-1">
                  <span className="atrium-mono text-[10px] tracking-[0.16em] text-white/50">
                    WARN THRESHOLD ({draft.proxmoxWarnThresholdPct}%)
                  </span>
                  <input
                    type="range"
                    min={50}
                    max={98}
                    step={1}
                    value={draft.proxmoxWarnThresholdPct}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      const next = { ...draft, proxmoxWarnThresholdPct: val };
                      setDraft(next);
                      void persistDraft(next, `Proxmox warn threshold: ${val}%`);
                    }}
                    className="sim-slider my-3"
                  />
                </label>
              </div>
            </div>
          </div>
        </section>

        {/* Section 08: Calendar & ICS Feeds */}
        <section className="flex flex-col gap-5 border-b border-white/10 pb-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="atrium-mono m-0 text-xs tracking-[0.24em] text-white/60">
              08 // CALENDAR &amp; ICS FEEDS
            </h2>
            <span className="atrium-mono text-[11px] tracking-[0.14em] text-white/45">
              {snapshot.integrations.calendar.feeds.length} FEEDS &middot; Private ICS tokens masked
            </span>
          </div>

          <div className="flex flex-col gap-3 border-l border-white/15 pl-5">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <input
                type="text"
                aria-label="New calendar feed name"
                placeholder="Feed name (e.g. Lakehouse)"
                value={newCalName}
                onChange={(e) => setNewCalName(e.target.value)}
                className="min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-[#d4af37]"
              />
              <input
                type="url"
                aria-label="New calendar ICS URL"
                placeholder="https://... or webcal://... (.ics feed)"
                value={newCalUrl}
                onChange={(e) => setNewCalUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddCalendarFeed();
                  }
                }}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-xs text-white outline-none focus:border-white/50 md:col-span-2"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleAddCalendarFeed()}
                className="atrium-mono min-h-[48px] cursor-pointer border border-white/25 bg-white/[0.04] px-5 text-xs tracking-[0.18em] text-white/95 transition hover:border-[#d4af37] hover:text-[#f2d982]"
              >
                ADD FEED
              </button>
              <span className="text-xs text-white/45">
                Supports Google Calendar, Apple iCloud (webcal://), Outlook, Nextcloud, and Home Assistant ICS URLs.
              </span>
            </div>

            {snapshot.integrations.calendar.feeds.length > 0 && (
              <div className="flex flex-col gap-2 pt-2">
                {snapshot.integrations.calendar.feeds.map((feed) => (
                  <div
                    key={feed.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-2.5"
                  >
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-sm text-white/90">{feed.name}</span>
                      <span className="atrium-mono truncate text-[11px] text-white/45">
                        {feed.urlMasked}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-pressed={feed.enabled}
                        onClick={() =>
                          void persistIntegrations(
                            {
                              calendar: {
                                toggleFeed: { id: feed.id, enabled: !feed.enabled }
                              }
                            },
                            `${feed.name}: ${!feed.enabled ? 'ENABLED' : 'DISABLED'}`
                          )
                        }
                        className="atrium-mono min-h-[48px] cursor-pointer border px-3.5 text-xs tracking-[0.14em]"
                        style={{
                          borderColor: feed.enabled
                            ? 'rgba(76,168,130,0.5)'
                            : 'rgba(255,255,255,0.16)',
                          color: feed.enabled ? '#7ed6b2' : 'rgba(255,255,255,0.5)'
                        }}
                      >
                        {feed.enabled ? 'ENABLED' : 'DISABLED'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void persistIntegrations(
                            { calendar: { removeFeedId: feed.id } },
                            `Removed calendar feed '${feed.name}'`
                          )
                        }
                        className="atrium-mono min-h-[48px] cursor-pointer border border-[#c96a52]/45 px-3.5 text-xs tracking-[0.14em] text-[#f08b74] hover:border-[#c96a52]"
                      >
                        DELETE
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
              CALENDAR PRESENTATION
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {(
                [
                  {
                    id: 'editorial-focus',
                    label: 'EDITORIAL FOCUS',
                    detail: 'One calm event at a time, dissolving softly with indicator dots.'
                  },
                  {
                    id: 'horizon-ribbon',
                    label: 'HORIZON RIBBON',
                    detail: 'Whisper-thin timeline above the footer with luminous event beads.'
                  },
                  {
                    id: 'spacious-list',
                    label: 'SPACIOUS LIST',
                    detail: 'Detached multi-event editorial list with soft relative phrasing.'
                  }
                ] as { id: CalendarDisplayMode; label: string; detail: string }[]
              ).map((m) => {
                const active = draft.calendarDisplayMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      const next: DisplayProfile = {
                        ...draft,
                        calendarDisplayMode: m.id,
                        features: { ...draft.features, showCalendar: true }
                      };
                      setDraft(next);
                      void persistDraft(next, `Calendar presentation: ${m.label}`);
                    }}
                    className="flex min-h-[60px] cursor-pointer flex-col items-start justify-center gap-1 border px-4 py-3 text-left transition"
                    style={{
                      borderColor: active ? '#d4af37' : 'rgba(255,255,255,0.16)',
                      backgroundColor: active
                        ? 'rgba(212, 175, 55, 0.1)'
                        : 'rgba(255,255,255,0.015)'
                    }}
                  >
                    <span
                      className="atrium-mono text-xs tracking-[0.16em]"
                      style={{ color: active ? '#f2d982' : 'rgba(255,255,255,0.9)' }}
                    >
                      {m.label}
                    </span>
                    <span className="text-xs text-white/55">{m.detail}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                EVENTS TO SHOW ({draft.calendarMaxEvents})
              </span>
              <input
                type="range"
                min={1}
                max={8}
                step={1}
                value={draft.calendarMaxEvents}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  const next = { ...draft, calendarMaxEvents: val };
                  setDraft(next);
                  void persistDraft(next, `Calendar max events: ${val}`);
                }}
                className="sim-slider my-4"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                LOOKAHEAD DAYS ({draft.calendarLookaheadDays}d)
              </span>
              <input
                type="range"
                min={1}
                max={14}
                step={1}
                value={draft.calendarLookaheadDays}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  const next = { ...draft, calendarLookaheadDays: val };
                  setDraft(next);
                  void persistDraft(next, `Calendar lookahead: ${val} days`);
                }}
                className="sim-slider my-4"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {(
              [
                ['calendarShowTime', 'Show Time'],
                ['calendarShowLocation', 'Show Location'],
                ['calendarShowDescription', 'Show Description'],
                ['calendarShowSource', 'Show Feed Tag'],
                ['calendarShowAllDay', 'Show All-Day']
              ] as const
            ).map(([key, label]) => {
              const on = draft[key];
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    const next = { ...draft, [key]: !on };
                    setDraft(next);
                    void persistDraft(next, `${label}: ${!on ? 'ON' : 'OFF'}`);
                  }}
                  className="flex min-h-[48px] cursor-pointer items-center justify-between gap-2 border px-3.5 text-left transition"
                  style={{
                    borderColor: on
                      ? 'rgba(76,168,130,0.52)'
                      : 'rgba(255,255,255,0.12)',
                    backgroundColor: on
                      ? 'rgba(76,168,130,0.09)'
                      : 'rgba(255,255,255,0.015)'
                  }}
                >
                  <span className="text-xs text-white/90">{label}</span>
                  <span
                    className="atrium-mono text-[10px] tracking-[0.16em]"
                    style={{ color: on ? '#7ed6b2' : 'rgba(255,255,255,0.4)' }}
                  >
                    {on ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Section 09: ISS & Celestial Tracking */}
        <section className="flex flex-col gap-5 border-b border-white/10 pb-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="atrium-mono m-0 text-xs tracking-[0.24em] text-white/60">
              09 // ISS &amp; CELESTIAL TRACKING
            </h2>
            <span className="atrium-mono text-[11px] tracking-[0.14em] text-white/45">
              Keyless live orbit via WhereTheISS.at &middot; Source: {snapshot.iss.source.toUpperCase()}
            </span>
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
              ISS PRESENTATION
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {(
                [
                  {
                    id: 'silent-until-pass',
                    label: 'SILENT UNTIL PASS',
                    detail: 'Zero idle text. Sky arc blooms only during a real pass.'
                  },
                  {
                    id: 'footer-whisper',
                    label: 'FOOTER WHISPER',
                    detail: 'Plain-language pass note in the open center lake footer.'
                  },
                  {
                    id: 'celestial-orb',
                    label: 'CELESTIAL ORB',
                    detail: 'Detached minimal floating orbital badge in upper-center sky.'
                  }
                ] as { id: IssDisplayMode; label: string; detail: string }[]
              ).map((m) => {
                const active = draft.issDisplayMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      const next: DisplayProfile = {
                        ...draft,
                        issDisplayMode: m.id,
                        issShowSkyArc:
                          m.id === 'silent-until-pass' ? true : draft.issShowSkyArc,
                        features: { ...draft.features, showIss: true }
                      };
                      setDraft(next);
                      void persistDraft(
                        next,
                        m.id === 'silent-until-pass'
                          ? 'ISS mode: SILENT UNTIL PASS (sky arc kept ON)'
                          : `ISS mode: ${m.label}`
                      );
                    }}
                    className="flex min-h-[60px] cursor-pointer flex-col items-start justify-center gap-1 border px-4 py-3 text-left transition"
                    style={{
                      borderColor: active ? '#d4af37' : 'rgba(255,255,255,0.16)',
                      backgroundColor: active
                        ? 'rgba(212, 175, 55, 0.1)'
                        : 'rgba(255,255,255,0.015)'
                    }}
                  >
                    <span
                      className="atrium-mono text-xs tracking-[0.16em]"
                      style={{ color: active ? '#f2d982' : 'rgba(255,255,255,0.9)' }}
                    >
                      {m.label}
                    </span>
                    <span className="text-xs text-white/55">{m.detail}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="flex flex-col gap-3.5 border-l border-white/15 pl-5">
              <div className="grid grid-cols-2 gap-2.5">
                {(['mock', 'live'] as const).map((m) => {
                  const active = snapshot.integrations.iss.mode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        void persistIntegrations(
                          { iss: { mode: m } },
                          `ISS tracking mode: ${m.toUpperCase()}`
                        )
                      }
                      className="atrium-mono min-h-[48px] cursor-pointer border px-4 text-xs tracking-[0.16em]"
                      style={{
                        borderColor: active ? '#d4af37' : 'rgba(255,255,255,0.16)',
                        color: active ? '#f2d982' : 'rgba(255,255,255,0.75)'
                      }}
                    >
                      {m === 'mock' ? 'MOCK / SIMULATED' : 'LIVE (NO KEY)'}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                aria-pressed={draft.issShowSkyArc}
                onClick={() => {
                  const nextArc = !draft.issShowSkyArc;
                  const forcedMode: IssDisplayMode =
                    !nextArc && draft.issDisplayMode === 'silent-until-pass'
                      ? 'footer-whisper'
                      : draft.issDisplayMode;
                  const next: DisplayProfile = {
                    ...draft,
                    issShowSkyArc: nextArc,
                    issDisplayMode: forcedMode
                  };
                  setDraft(next);
                  void persistDraft(
                    next,
                    !nextArc && draft.issDisplayMode === 'silent-until-pass'
                      ? 'Sky arc OFF — switched ISS mode to FOOTER WHISPER'
                      : `ISS sky arc: ${nextArc ? 'ON' : 'OFF'}`
                  );
                }}
                className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 border px-4 text-left transition"
                style={{
                  borderColor: draft.issShowSkyArc
                    ? 'rgba(76,168,130,0.52)'
                    : 'rgba(255,255,255,0.12)',
                  backgroundColor: draft.issShowSkyArc
                    ? 'rgba(76,168,130,0.09)'
                    : 'rgba(255,255,255,0.015)'
                }}
              >
                <span className="text-xs text-white/90">
                  Show Overhead Sky Arc &amp; Station Beacon
                </span>
                <span
                  className="atrium-mono text-[11px] tracking-[0.16em]"
                  style={{
                    color: draft.issShowSkyArc
                      ? '#7ed6b2'
                      : 'rgba(255,255,255,0.4)'
                  }}
                >
                  {draft.issShowSkyArc ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={draft.issPrePassNotice}
                onClick={() => {
                  const nextVal = !draft.issPrePassNotice;
                  const next: DisplayProfile = {
                    ...draft,
                    issPrePassNotice: nextVal,
                    features: nextVal
                      ? { ...draft.features, showIss: true }
                      : draft.features
                  };
                  setDraft(next);
                  void persistDraft(
                    next,
                    `30-min pre-pass whisper: ${nextVal ? 'ON' : 'OFF'}`
                  );
                }}
                className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 border px-4 text-left transition"
                style={{
                  borderColor: draft.issPrePassNotice
                    ? 'rgba(76,168,130,0.52)'
                    : 'rgba(255,255,255,0.12)',
                  backgroundColor: draft.issPrePassNotice
                    ? 'rgba(76,168,130,0.09)'
                    : 'rgba(255,255,255,0.015)'
                }}
              >
                <span className="text-xs text-white/90">
                  30-Min Pre-Pass Whisper
                </span>
                <span
                  className="atrium-mono text-[11px] tracking-[0.16em]"
                  style={{
                    color: draft.issPrePassNotice
                      ? '#7ed6b2'
                      : 'rgba(255,255,255,0.4)'
                  }}
                >
                  {draft.issPrePassNotice ? 'ON' : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={draft.issShowTelemetryDetails}
                onClick={() => {
                  const nextVal = !draft.issShowTelemetryDetails;
                  const next: DisplayProfile = {
                    ...draft,
                    issShowTelemetryDetails: nextVal
                  };
                  setDraft(next);
                  void persistDraft(
                    next,
                    `Engineering telemetry details: ${nextVal ? 'ON' : 'OFF'}`
                  );
                }}
                className="flex min-h-[48px] cursor-pointer items-center justify-between gap-4 border px-4 text-left transition"
                style={{
                  borderColor: draft.issShowTelemetryDetails
                    ? 'rgba(212,175,55,0.52)'
                    : 'rgba(255,255,255,0.12)',
                  backgroundColor: draft.issShowTelemetryDetails
                    ? 'rgba(212,175,55,0.09)'
                    : 'rgba(255,255,255,0.015)'
                }}
              >
                <span className="text-xs text-white/90">
                  Engineering Telemetry Details (EL / MPH / Azimuth)
                </span>
                <span
                  className="atrium-mono text-[11px] tracking-[0.16em]"
                  style={{
                    color: draft.issShowTelemetryDetails
                      ? '#f2d982'
                      : 'rgba(255,255,255,0.4)'
                  }}
                >
                  {draft.issShowTelemetryDetails ? 'ON' : 'OFF'}
                </span>
              </button>

              <label className="flex flex-col gap-1.5">
                <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                  MIN PASS ELEVATION ({snapshot.integrations.iss.minPassElevDeg}&deg;)
                </span>
                <input
                  type="range"
                  min={5}
                  max={45}
                  step={1}
                  value={snapshot.integrations.iss.minPassElevDeg}
                  onChange={(e) => {
                    const deg = Number(e.target.value);
                    void persistIntegrations(
                      { iss: { minPassElevDeg: deg } },
                      `ISS min pass elevation: ${deg} deg`
                    );
                  }}
                  className="sim-slider my-3"
                />
              </label>
            </div>

            <div className="flex flex-col justify-between gap-4 border-l border-white/15 pl-5">
              <div className="grid grid-cols-2 gap-y-3 text-xs sm:grid-cols-3">
                <div className="flex flex-col gap-0.5">
                  <span className="atrium-mono text-[10px] tracking-[0.16em] text-white/45">
                    COORDINATES
                  </span>
                  <span className="atrium-mono text-white/90">
                    {snapshot.iss.lat.toFixed(1)}, {snapshot.iss.lon.toFixed(1)}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="atrium-mono text-[10px] tracking-[0.16em] text-white/45">
                    ALTITUDE
                  </span>
                  <span className="atrium-mono text-white/90">
                    {Math.round(snapshot.iss.altitudeKm * 0.621371)} MI
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="atrium-mono text-[10px] tracking-[0.16em] text-white/45">
                    VELOCITY
                  </span>
                  <span className="atrium-mono text-white/90">
                    {Math.round(snapshot.iss.velocityKmh * 0.621371).toLocaleString('en-US')} MPH
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="atrium-mono text-[10px] tracking-[0.16em] text-white/45">
                    RANGE
                  </span>
                  <span className="atrium-mono text-white/90">
                    {snapshot.iss.distanceMi.toLocaleString('en-US')} MI {snapshot.iss.compassDir}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="atrium-mono text-[10px] tracking-[0.16em] text-white/45">
                    ELEVATION
                  </span>
                  <span
                    className="atrium-mono"
                    style={{ color: snapshot.iss.overhead ? '#f2d982' : 'rgba(255,255,255,0.9)' }}
                  >
                    {snapshot.iss.elevationDeg.toFixed(1)}&deg; {snapshot.iss.overhead ? '(OVERHEAD)' : ''}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="atrium-mono text-[10px] tracking-[0.16em] text-white/45">
                    NEXT PASS
                  </span>
                  <span className="atrium-mono text-white/90">
                    {snapshot.iss.nextPassMaxElevDeg}&deg; MAX
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  void invokeCapability('trigger_iss_flyover', {
                    durationSeconds: 30
                  }).then(() =>
                    setStatus('Simulating overhead ISS sky flyover for 30s')
                  )
                }
                className="atrium-mono min-h-[48px] w-fit cursor-pointer border border-[#d4af37]/55 bg-[#d4af37]/10 px-5 text-xs tracking-[0.18em] text-[#f2d982] transition hover:border-[#d4af37]"
              >
                SIMULATE OVERHEAD FLYOVER
              </button>
            </div>
          </div>
        </section>

        {/* Section 10: Spotify Audio & Soundscape */}
        <section className="flex flex-col gap-5 border-b border-white/10 pb-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="atrium-mono m-0 text-xs tracking-[0.24em] text-white/60">
              10 // SPOTIFY AUDIO &amp; SOUNDSCAPE
            </h2>
            <span className="atrium-mono text-[11px] tracking-[0.14em] text-white/45">
              Persistent OpenPrevue-style embed deck &middot; OAuth secret masked
            </span>
          </div>

          <div className="grid grid-cols-1 gap-7 lg:grid-cols-2">
            {/* Playlist & Deck Settings */}
            <div className="flex flex-col gap-3.5 border-l border-white/15 pl-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="atrium-mono text-xs tracking-[0.2em] text-white/85">
                  SOUNDSCAPE DECK
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-label="Toggle compact Spotify player"
                    aria-pressed={snapshot.integrations.spotify.embedCompact}
                    onClick={() =>
                      void persistIntegrations(
                        {
                          spotify: {
                            embedCompact: !snapshot.integrations.spotify.embedCompact
                          }
                        },
                        `Spotify player size: ${!snapshot.integrations.spotify.embedCompact ? 'COMPACT (152px)' : 'FULL (352px)'}`
                      )
                    }
                    className="atrium-mono min-h-[48px] cursor-pointer border px-3 text-xs tracking-[0.14em]"
                    style={{
                      borderColor: snapshot.integrations.spotify.embedCompact
                        ? 'rgba(212,175,55,0.45)'
                        : 'rgba(255,255,255,0.16)',
                      color: snapshot.integrations.spotify.embedCompact
                        ? '#f2d982'
                        : 'rgba(255,255,255,0.65)'
                    }}
                  >
                    {snapshot.integrations.spotify.embedCompact ? 'COMPACT' : 'FULL'}
                  </button>
                  <button
                    type="button"
                    aria-label="Toggle Spotify deck globally"
                    aria-pressed={snapshot.integrations.spotify.enabled}
                    onClick={() =>
                      void persistIntegrations(
                        {
                          spotify: {
                            enabled: !snapshot.integrations.spotify.enabled
                          }
                        },
                        `Spotify deck: ${!snapshot.integrations.spotify.enabled ? 'ENABLED' : 'DISABLED'}`
                      )
                    }
                    className="atrium-mono min-h-[48px] cursor-pointer border px-3.5 text-xs tracking-[0.14em]"
                    style={{
                      borderColor: snapshot.integrations.spotify.enabled
                        ? 'rgba(76,168,130,0.5)'
                        : 'rgba(255,255,255,0.16)',
                      color: snapshot.integrations.spotify.enabled
                        ? '#7ed6b2'
                        : 'rgba(255,255,255,0.5)'
                    }}
                  >
                    {snapshot.integrations.spotify.enabled ? 'ENABLED' : 'DISABLED'}
                  </button>
                </div>
              </div>

              <input
                type="url"
                aria-label="Spotify playlist URL"
                placeholder="https://open.spotify.com/playlist/... or spotify:playlist:..."
                value={spotifyUrlDraft}
                onChange={(e) => setSpotifyUrlDraft(e.target.value)}
                onBlur={commitSpotifyUrl}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitSpotifyUrl();
                  }
                }}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-xs text-white outline-none focus:border-white/50"
              />

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setSpotifyUrlDraft(DEFAULT_SPOTIFY_PLAYLIST_URL);
                    void persistIntegrations(
                      { spotify: { playlistUrl: DEFAULT_SPOTIFY_PLAYLIST_URL } },
                      'Loaded OpenPrevue default soundscape playlist'
                    );
                  }}
                  className="atrium-mono min-h-[48px] cursor-pointer border border-white/18 bg-white/[0.02] px-4 text-xs tracking-[0.14em] text-white/80 hover:border-[#d4af37] hover:text-[#f2d982]"
                >
                  OPENPREVUE SOUNDSCAPE
                </button>
                {spotifyPreview && (
                  <div className="flex min-w-0 flex-1 items-center gap-3 pl-1">
                    {spotifyPreview.thumbnailUrl && (
                      <img
                        src={spotifyPreview.thumbnailUrl}
                        alt={spotifyPreview.title}
                        loading="lazy"
                        className="h-10 w-10 shrink-0 object-cover"
                      />
                    )}
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate text-sm text-white/90">
                        {spotifyPreview.title}
                      </span>
                      <span className="atrium-mono truncate text-[10px] tracking-[0.14em] text-white/50">
                        {spotifyPreview.authorName
                          ? `${spotifyPreview.authorName.toUpperCase()} · ${spotifyPreview.resourceType.toUpperCase()}`
                          : spotifyPreview.resourceType.toUpperCase()}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Optional Web API Credentials */}
            <div className="flex flex-col gap-3.5 border-l border-white/15 pl-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="atrium-mono text-xs tracking-[0.2em] text-white/85">
                  OPTIONAL WEB API CREDENTIALS
                </span>
                <span
                  className="atrium-mono rounded-sm border px-2 py-0.5 text-[10px] tracking-[0.16em]"
                  style={{
                    borderColor: snapshot.integrations.spotify.hasClientSecret
                      ? 'rgba(76,168,130,0.5)'
                      : 'rgba(255,255,255,0.16)',
                    color: snapshot.integrations.spotify.hasClientSecret
                      ? '#7ed6b2'
                      : 'rgba(255,255,255,0.55)'
                  }}
                >
                  {snapshot.integrations.spotify.secretSource === 'saved'
                    ? `SECRET SAVED · ${snapshot.integrations.spotify.clientSecretMasked}`
                    : snapshot.integrations.spotify.secretSource === 'env'
                      ? `FROM .ENV · ${snapshot.integrations.spotify.clientSecretMasked}`
                      : 'OPTIONAL'}
                </span>
              </div>

              <input
                type="text"
                aria-label="Spotify client ID"
                placeholder="Spotify App Client ID (optional for Now Playing OAuth)"
                value={spotifyClientIdDraft}
                onChange={(e) => setSpotifyClientIdDraft(e.target.value)}
                onBlur={commitSpotifyClientId}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitSpotifyClientId();
                  }
                }}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-xs text-white outline-none focus:border-white/50"
              />

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type={showSpotifySecret ? 'text' : 'password'}
                  aria-label="Spotify client secret"
                  autoComplete="off"
                  placeholder={
                    snapshot.integrations.spotify.hasClientSecret
                      ? 'Enter new secret to replace'
                      : 'Spotify App Client Secret (optional)'
                  }
                  value={spotifySecretDraft}
                  onChange={(e) => setSpotifySecretDraft(e.target.value)}
                  onBlur={commitSpotifySecret}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitSpotifySecret();
                    }
                  }}
                  className="atrium-mono min-h-[48px] min-w-[160px] flex-1 border border-white/18 bg-white/[0.03] px-3.5 text-xs text-white outline-none focus:border-white/50"
                />
                <button
                  type="button"
                  onClick={() => setShowSpotifySecret((prev) => !prev)}
                  className="atrium-mono min-h-[48px] cursor-pointer border border-white/18 px-3 text-xs tracking-[0.14em] text-white/75 hover:border-white/45"
                >
                  {showSpotifySecret ? 'HIDE' : 'SHOW'}
                </button>
                {snapshot.integrations.spotify.secretSource === 'saved' && (
                  <button
                    type="button"
                    onClick={() =>
                      void persistIntegrations(
                        { spotify: { clearClientSecret: true } },
                        'Cleared saved Spotify client secret'
                      )
                    }
                    className="atrium-mono min-h-[48px] cursor-pointer border border-[#c96a52]/45 px-3 text-xs tracking-[0.14em] text-[#f08b74] hover:border-[#c96a52]"
                  >
                    CLEAR
                  </button>
                )}
              </div>

              <span className="text-xs text-white/45">
                Embedded playback and oEmbed metadata work out of the box with zero API keys. Credentials are stored for future OAuth Now Playing sync.
              </span>
            </div>
          </div>
        </section>

        {/* Section 11: Security Cameras */}
        <section className="flex flex-col gap-5 border-b border-white/10 pb-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="atrium-mono m-0 text-xs tracking-[0.24em] text-white/60">
              11 // SECURITY CAMERAS
            </h2>
            <span className="atrium-mono text-[11px] tracking-[0.16em] text-white/45">
              {snapshot.cameras.length} CONFIGURED &middot; Credentials masked on broadcast
            </span>
          </div>

          {/* Add New Camera Form */}
          <div className="flex flex-col gap-3 border-l border-white/15 pl-5">
            <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
              ADD CAMERA
            </span>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
              <input
                type="text"
                aria-label="New camera name"
                placeholder="Camera name (e.g. Boathouse Pier)"
                value={newCamName}
                onChange={(e) => setNewCamName(e.target.value)}
                className="min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-[#d4af37]"
              />
              <select
                aria-label="New camera provider"
                value={newCamProvider}
                onChange={(e) => setNewCamProvider(e.target.value as CameraProvider)}
                className="atrium-mono min-h-[48px] border border-white/18 bg-[#161c24] px-3.5 text-xs text-white outline-none"
              >
                {CAMERA_PROVIDERS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="New camera stream type"
                value={newCamStreamType}
                onChange={(e) => setNewCamStreamType(e.target.value as CameraStreamType)}
                className="atrium-mono min-h-[48px] border border-white/18 bg-[#161c24] px-3.5 text-xs text-white outline-none"
              >
                {CAMERA_STREAM_TYPES.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={5}
                max={300}
                aria-label="New camera hold seconds"
                placeholder="Hold sec (30)"
                value={newCamTtl}
                onChange={(e) => setNewCamTtl(e.target.value)}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-white/50"
              />
              <input
                type="text"
                aria-label="New camera stream URL"
                placeholder="Stream URL (go2rtc / HLS / MJPEG / RTSP)"
                value={newCamUrl}
                onChange={(e) => setNewCamUrl(e.target.value)}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-xs text-white outline-none focus:border-white/50 md:col-span-2"
              />
              <input
                type="text"
                aria-label="New camera motion trigger"
                placeholder="Motion trigger (HA entity / MQTT)"
                value={newCamTopic}
                onChange={(e) => setNewCamTopic(e.target.value)}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-xs text-white outline-none focus:border-white/50"
              />
              <input
                type="password"
                autoComplete="off"
                aria-label="New camera credentials"
                placeholder="Optional auth token / password"
                value={newCamCreds}
                onChange={(e) => setNewCamCreds(e.target.value)}
                className="atrium-mono min-h-[48px] border border-white/18 bg-white/[0.03] px-3.5 text-xs text-white outline-none focus:border-white/50"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => void handleAddCamera()}
                className="atrium-mono min-h-[48px] cursor-pointer border border-white/25 bg-white/[0.04] px-5 text-xs tracking-[0.18em] text-white/95 transition hover:border-[#d4af37] hover:text-[#f2d982]"
              >
                ADD CAMERA
              </button>
              <span className="text-xs text-white/45">
                Tip: for raw RTSP cameras, relay through go2rtc or Frigate and paste the WebRTC or HLS URL here.
              </span>
            </div>
          </div>

          {/* Configured Cameras List */}
          {snapshot.cameras.length > 0 ? (
            <div className="flex flex-col gap-5 pt-2">
              {snapshot.cameras.map((cam) => (
                <CameraRow
                  key={cam.id}
                  camera={cam}
                  onUpdate={handleUpdateCamera}
                  onDelete={handleDeleteCamera}
                  onTest={handleTestCamera}
                />
              ))}
            </div>
          ) : (
            <p className="m-0 text-xs text-white/50">
              No cameras configured yet. Add one above to enable live security motion overrides.
            </p>
          )}
        </section>

        {/* Section 12: Appearance, Font Scale, & Horizon */}
        <section className="flex flex-col gap-5">
          <h2 className="atrium-mono m-0 text-xs tracking-[0.24em] text-white/60">
            12 // APPEARANCE, FONT SCALE, &amp; HORIZON
          </h2>

          <div className="flex flex-wrap gap-2.5">
            {THEME_OPTIONS.map((t) => {
              const active = (draft.theme ?? 'global') === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    const nextTheme = t.id === 'global' ? null : t.id;
                    const next = { ...draft, theme: nextTheme };
                    setDraft(next);
                    void persistDraft(next, `Palette override: ${t.label}`);
                  }}
                  className="atrium-mono min-h-[48px] cursor-pointer border px-5 text-xs tracking-[0.16em]"
                  style={{
                    borderColor: active ? '#d4af37' : 'rgba(255,255,255,0.18)',
                    color: active ? '#d4af37' : 'rgba(255,255,255,0.82)'
                  }}
                >
                  {t.label.toUpperCase()}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col gap-2.5 border-t border-white/10 pt-4">
            <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
              SCENERY INTENSITY
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {SCENERY_MODES.map((m) => {
                const active = draft.sceneryMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      const next = { ...draft, sceneryMode: m.id };
                      setDraft(next);
                      void persistDraft(next, `Scenery intensity: ${m.label}`);
                    }}
                    className="flex min-h-[60px] cursor-pointer flex-col items-start justify-center gap-1 border px-4 py-3 text-left transition"
                    style={{
                      borderColor: active ? '#d4af37' : 'rgba(255,255,255,0.16)',
                      backgroundColor: active
                        ? 'rgba(212, 175, 55, 0.1)'
                        : 'rgba(255,255,255,0.015)'
                    }}
                  >
                    <span
                      className="atrium-mono text-xs tracking-[0.18em]"
                      style={{ color: active ? '#f2d982' : 'rgba(255,255,255,0.9)' }}
                    >
                      {m.label}
                    </span>
                    <span className="text-xs text-white/55">{m.detail}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
              CALENDAR PRESENTATION
            </span>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {(
                [
                  {
                    id: 'editorial-focus',
                    label: 'EDITORIAL FOCUS',
                    detail: 'One calm event at a time, dissolving softly with indicator dots.'
                  },
                  {
                    id: 'horizon-ribbon',
                    label: 'HORIZON RIBBON',
                    detail: 'Whisper-thin timeline above the footer with luminous event beads.'
                  },
                  {
                    id: 'spacious-list',
                    label: 'SPACIOUS LIST',
                    detail: 'Detached multi-event editorial list with soft relative phrasing.'
                  }
                ] as { id: CalendarDisplayMode; label: string; detail: string }[]
              ).map((m) => {
                const active = draft.calendarDisplayMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      const next: DisplayProfile = {
                        ...draft,
                        calendarDisplayMode: m.id,
                        features: { ...draft.features, showCalendar: true }
                      };
                      setDraft(next);
                      void persistDraft(next, `Calendar presentation: ${m.label}`);
                    }}
                    className="flex min-h-[60px] cursor-pointer flex-col items-start justify-center gap-1 border px-4 py-3 text-left transition"
                    style={{
                      borderColor: active ? '#d4af37' : 'rgba(255,255,255,0.16)',
                      backgroundColor: active
                        ? 'rgba(212, 175, 55, 0.1)'
                        : 'rgba(255,255,255,0.015)'
                    }}
                  >
                    <span
                      className="atrium-mono text-xs tracking-[0.16em]"
                      style={{ color: active ? '#f2d982' : 'rgba(255,255,255,0.9)' }}
                    >
                      {m.label}
                    </span>
                    <span className="text-xs text-white/55">{m.detail}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                FONT SCALE ({draft.fontScale.toFixed(2)}x)
              </span>
              <input
                type="range"
                min={0.85}
                max={1.3}
                step={0.05}
                value={draft.fontScale}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  const next = { ...draft, fontScale: val };
                  setDraft(next);
                  void persistDraft(next, `Font scale: ${val.toFixed(2)}x`);
                }}
                className="sim-slider my-4"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
                GLOBAL BRIGHTNESS ({snapshot.dimming}/255)
              </span>
              <input
                type="range"
                min={40}
                max={255}
                step={1}
                value={snapshot.dimming}
                onChange={(e) => {
                  void invokeCapability('set_dimming', { level: Number(e.target.value) });
                }}
                className="sim-slider my-4"
              />
            </label>
          </div>

          {/* Settings Button Reveal Delay (anti-vibration mouse motion threshold) */}
          <div className="flex flex-col gap-2.5 border-t border-white/10 pt-4">
            <span className="atrium-mono text-[11px] tracking-[0.18em] text-white/55">
              SETTINGS BUTTON REVEAL DELAY (SECONDS &mdash; 0 FOR INSTANT, UP TO 30S)
            </span>
            <div className="flex flex-wrap items-center gap-2.5">
              <input
                type="number"
                min={0}
                max={30}
                step={0.5}
                aria-label="Settings button reveal delay seconds"
                value={draft.settingsRevealDelaySec}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  if (Number.isNaN(raw)) return;
                  const clamped = Math.max(0, Math.min(30, raw));
                  scheduleAutoSave(
                    { ...draft, settingsRevealDelaySec: clamped },
                    `Settings reveal delay: ${clamped}s`
                  );
                }}
                onBlur={flushAutoSave}
                className="atrium-mono min-h-[48px] w-28 border border-white/20 bg-white/[0.03] px-3.5 text-sm text-white outline-none focus:border-[#d4af37]"
              />
              {[0, 1, 3, 5, 10].map((sec) => {
                const active = draft.settingsRevealDelaySec === sec;
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => {
                      const next = { ...draft, settingsRevealDelaySec: sec };
                      setDraft(next);
                      void persistDraft(
                        next,
                        sec === 0
                          ? 'Settings reveal delay: Instant (0s)'
                          : `Settings reveal delay: ${sec}s`
                      );
                    }}
                    className="atrium-mono min-h-[48px] cursor-pointer border px-4 text-xs tracking-[0.16em] transition"
                    style={{
                      borderColor: active ? '#d4af37' : 'rgba(255,255,255,0.16)',
                      color: active ? '#f2d982' : 'rgba(255,255,255,0.78)'
                    }}
                  >
                    {sec === 0 ? '0s INSTANT' : `${sec}s`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleHorizonFile(f);
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="atrium-mono min-h-[48px] cursor-pointer border border-white/18 px-4 text-xs tracking-[0.18em] text-white/85"
            >
              UPLOAD HORIZON IMAGE
            </button>
            <button
              type="button"
              onClick={() =>
                void uploadHorizon({
                  mode: 'generic-lakehouse',
                  label: 'Generic Modern Lakehouse'
                }).then(() => setStatus('Restored default lakehouse silhouette'))
              }
              className="atrium-mono min-h-[48px] cursor-pointer border border-white/18 px-4 text-xs tracking-[0.18em] text-white/85"
            >
              RESET HORIZON
            </button>
            <button
              type="button"
              onClick={() =>
                void invokeCapability('show_features', { ttlSeconds: 45 }).then(() =>
                  setStatus('Triggered System Capabilities overlay')
                )
              }
              className="atrium-mono min-h-[48px] cursor-pointer border border-white/18 px-4 text-xs tracking-[0.18em] text-white/85"
            >
              SHOW FEATURES OVERLAY
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
