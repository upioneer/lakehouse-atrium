import path from 'node:path';
import dotenv from 'dotenv';
import {
  CryptoApiProviderSchema,
  FinanceApiProviderSchema,
  WeatherApiProviderSchema,
  type CryptoApiProvider,
  type FinanceApiProvider,
  type WeatherApiProvider
} from '@lakehouse/core';
import { z } from 'zod';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });

const ConfigSchema = z.object({
  port: z.coerce.number().int().min(1).max(65535).default(3080),
  host: z.string().default('0.0.0.0'),
  dataDir: z.string().default('./data'),
  displayMode: z.enum(['mock', 'live']).default('mock'),
  propertyName: z.string().default('THEE LakehoUse'),
  propertyLat: z.coerce.number().min(-90).max(90).default(25.7617),
  propertyLon: z.coerce.number().min(-180).max(180).default(-80.1918),
  propertyTimezone: z.string().default('America/New_York'),
  marketAlertThresholdPct: z.coerce.number().min(0).default(3.0),
  weatherProvider: WeatherApiProviderSchema.default('mock'),
  weatherApiKey: z.string().default(''),
  weatherApiUrl: z.string().default(''),
  financeProvider: FinanceApiProviderSchema.default('mock'),
  financeApiKey: z.string().default(''),
  financeApiUrl: z.string().default(''),
  cryptoProvider: CryptoApiProviderSchema.default('same-as-finance'),
  cryptoApiKey: z.string().default(''),
  cryptoApiUrl: z.string().default(''),
  haUrl: z.string().default(''),
  haToken: z.string().default(''),
  haEntities: z.string().default(''),
  proxmoxUrl: z.string().default(''),
  proxmoxNode: z.string().default(''),
  proxmoxTokenId: z.string().default(''),
  proxmoxTokenSecret: z.string().default(''),
  proxmoxAllowSelfSigned: z.boolean().default(true),
  spotifyPlaylistUrl: z.string().default(''),
  spotifyClientId: z.string().default(''),
  spotifyClientSecret: z.string().default(''),
  wledEnabled: z.string().default('true'),
  mcpEnabled: z.string().default('true'),
  acpEnabled: z.string().default('true'),
  telegramMode: z.enum(['zero-ai', 'hybrid', 'agentic']).default('hybrid'),
  hasTelegramToken: z.boolean(),
  hasLlmKey: z.boolean()
});

export type AppConfig = z.infer<typeof ConfigSchema>;

function parseWeatherProvider(raw?: string): WeatherApiProvider {
  const parsed = WeatherApiProviderSchema.safeParse((raw ?? '').trim().toLowerCase());
  return parsed.success ? parsed.data : 'mock';
}

function parseFinanceProvider(raw?: string): FinanceApiProvider {
  const parsed = FinanceApiProviderSchema.safeParse((raw ?? '').trim().toLowerCase());
  return parsed.success ? parsed.data : 'mock';
}

function parseCryptoProvider(raw?: string): CryptoApiProvider {
  const parsed = CryptoApiProviderSchema.safeParse((raw ?? '').trim().toLowerCase());
  return parsed.success ? parsed.data : 'same-as-finance';
}

export function loadConfig(): AppConfig {
  const raw = ConfigSchema.parse({
    port: process.env.PORT || 3080,
    host: process.env.HOST || '0.0.0.0',
    dataDir: process.env.DATA_DIR || './data',
    displayMode: process.env.DISPLAY_MODE === 'live' ? 'live' : 'mock',
    propertyName: process.env.PROPERTY_NAME || 'THEE LakehoUse',
    propertyLat: process.env.PROPERTY_LAT || 25.7617,
    propertyLon: process.env.PROPERTY_LON || -80.1918,
    propertyTimezone: process.env.PROPERTY_TIMEZONE || 'America/New_York',
    marketAlertThresholdPct: process.env.MARKET_ALERT_THRESHOLD_PCT || 3.0,
    weatherProvider: parseWeatherProvider(process.env.WEATHER_PROVIDER),
    weatherApiKey: (process.env.WEATHER_API_KEY ?? '').trim(),
    weatherApiUrl: (process.env.WEATHER_API_URL ?? '').trim(),
    financeProvider: parseFinanceProvider(process.env.MARKET_PROVIDER),
    financeApiKey: (process.env.FINANCE_API_KEY ?? '').trim(),
    financeApiUrl: (process.env.FINANCE_API_URL ?? '').trim(),
    cryptoProvider: parseCryptoProvider(process.env.CRYPTO_PROVIDER),
    cryptoApiKey: (process.env.CRYPTO_API_KEY ?? '').trim(),
    cryptoApiUrl: (process.env.CRYPTO_API_URL ?? '').trim(),
    haUrl: (process.env.HA_URL ?? '').trim(),
    haToken: (process.env.HA_TOKEN ?? '').trim(),
    haEntities: (process.env.HA_ENTITIES ?? '').trim(),
    proxmoxUrl: (process.env.PROXMOX_URL ?? '').trim(),
    proxmoxNode: (process.env.PROXMOX_NODE ?? '').trim(),
    proxmoxTokenId: (process.env.PROXMOX_TOKEN_ID ?? '').trim(),
    proxmoxTokenSecret: (process.env.PROXMOX_TOKEN_SECRET ?? '').trim(),
    proxmoxAllowSelfSigned: process.env.PROXMOX_ALLOW_SELF_SIGNED !== 'false',
    spotifyPlaylistUrl: (process.env.SPOTIFY_PLAYLIST_URL ?? '').trim(),
    spotifyClientId: (process.env.SPOTIFY_CLIENT_ID ?? '').trim(),
    spotifyClientSecret: (process.env.SPOTIFY_CLIENT_SECRET ?? '').trim(),
    wledEnabled: process.env.WLED_ENABLED || 'true',
    mcpEnabled: process.env.MCP_ENABLED || 'true',
    acpEnabled: process.env.ACP_ENABLED || 'true',
    telegramMode:
      process.env.TELEGRAM_MODE === 'zero-ai' ||
      process.env.TELEGRAM_MODE === 'agentic'
        ? process.env.TELEGRAM_MODE
        : 'hybrid',
    hasTelegramToken: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
    hasLlmKey: Boolean(process.env.LLM_API_KEY?.trim())
  });

  return {
    ...raw,
    dataDir: path.resolve(process.cwd(), raw.dataDir)
  };
}
