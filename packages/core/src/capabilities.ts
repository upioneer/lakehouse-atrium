import { z } from 'zod';
import {
  CalendarDisplayModeSchema,
  HomelabDisplayModeSchema,
  HorizonConfigSchema,
  IssDisplayModeSchema,
  LocationConfigSchema,
  MarketSymbolSchema,
  ProfileFeaturesSchema,
  ProfileIdSchema,
  ProxmoxDisplayModeSchema,
  ProxmoxMetricKeySchema,
  RgbTupleSchema,
  SceneryModeSchema,
  SecondaryLocationConfigSchema,
  ThemeIdSchema,
  WeatherConditionSchema
} from './schemas.js';

export type RiskTier = 'auto-allow' | 'pocket-approve' | 'deny';

export interface ProgressEvent {
  correlationId: string;
  stage: 'thinking' | 'plan' | 'chunk' | 'diff' | 'complete' | 'error';
  text?: string;
  progress?: number;
  artifact?: { name: string; mimeType: string; content: string };
}

export interface CapabilityContext {
  requestId: string;
  correlationId: string;
  surface: 'mcp' | 'acp' | 'telegram' | 'wled' | 'http' | string;
  actorId: string;
  scopes: string[];
  signal?: AbortSignal;
  emitProgress?: (event: ProgressEvent) => Promise<void>;
}

export interface CapabilityDefinition<
  TInput extends z.ZodTypeAny = z.ZodTypeAny,
  TOutput = unknown
> {
  id: string;
  title: string;
  description: string;
  tags: string[];
  riskTier: RiskTier;
  idempotent: boolean;
  supportsStreaming: boolean;
  estimatedDurationMs: number;
  requiredScopes: string[];
  inputSchema: TInput;
  execute: (input: z.infer<TInput>, ctx: CapabilityContext) => Promise<TOutput>;
}

export interface CapabilityMetadata {
  id: string;
  title: string;
  description: string;
  tags: string[];
  riskTier: RiskTier;
  idempotent: boolean;
  supportsStreaming: boolean;
  estimatedDurationMs: number;
}

export class CapabilityError extends Error {
  constructor(
    public readonly code: 'NOT_FOUND' | 'INVALID_INPUT' | 'DENIED',
    message: string,
    public readonly details?: unknown
  ) {
    super(message);
    this.name = 'CapabilityError';
  }
}

export class CapabilityRegistry {
  private readonly capabilities = new Map<string, CapabilityDefinition>();

  register<TInput extends z.ZodTypeAny, TOutput>(
    definition: CapabilityDefinition<TInput, TOutput>
  ): this {
    this.capabilities.set(
      definition.id,
      definition as unknown as CapabilityDefinition
    );
    return this;
  }

  get(id: string): CapabilityDefinition | undefined {
    return this.capabilities.get(id);
  }

  listMetadata(): CapabilityMetadata[] {
    return Array.from(this.capabilities.values()).map((cap) => ({
      id: cap.id,
      title: cap.title,
      description: cap.description,
      tags: [...cap.tags],
      riskTier: cap.riskTier,
      idempotent: cap.idempotent,
      supportsStreaming: cap.supportsStreaming,
      estimatedDurationMs: cap.estimatedDurationMs
    }));
  }

  async invoke(
    id: string,
    rawInput: unknown,
    ctx: CapabilityContext
  ): Promise<unknown> {
    const cap = this.capabilities.get(id);
    if (!cap) {
      throw new CapabilityError('NOT_FOUND', `Unknown capability: ${id}`);
    }
    if (cap.riskTier === 'deny') {
      throw new CapabilityError('DENIED', `Capability is denied: ${id}`);
    }

    const parsed = cap.inputSchema.safeParse(rawInput ?? {});
    if (!parsed.success) {
      throw new CapabilityError(
        'INVALID_INPUT',
        `Invalid arguments for capability '${id}'`,
        parsed.error.flatten()
      );
    }

    return cap.execute(parsed.data, ctx);
  }
}

// Canonical input schemas shared across HTTP, WebSocket, WLED, MCP, ACP, and Telegram.

export const SetThemeInputSchema = z.object({
  theme: ThemeIdSchema,
  durationMinutes: z.number().int().min(1).max(1440).optional()
});
export type SetThemeInput = z.infer<typeof SetThemeInputSchema>;

export const TriggerOverlayInputSchema = z.object({
  mode: z.enum(['aircraft', 'features', 'security', 'clear']),
  ttlSeconds: z.number().int().min(5).max(300).optional(),
  payload: z.record(z.string(), z.unknown()).optional()
});
export type TriggerOverlayInput = z.infer<typeof TriggerOverlayInputSchema>;

export const SetDimmingInputSchema = z.object({
  level: z.number().int().min(0).max(255)
});
export type SetDimmingInput = z.infer<typeof SetDimmingInputSchema>;

export const SetScreenPowerInputSchema = z.object({
  on: z.boolean()
});
export type SetScreenPowerInput = z.infer<typeof SetScreenPowerInputSchema>;

export const SetAccentColorInputSchema = z.object({
  rgb: RgbTupleSchema.nullable()
});
export type SetAccentColorInput = z.infer<typeof SetAccentColorInputSchema>;

export const ShowFeaturesInputSchema = z.object({
  ttlSeconds: z.number().int().min(5).max(300).default(45),
  highlightSection: z.string().max(64).optional()
});
export type ShowFeaturesInput = z.infer<typeof ShowFeaturesInputSchema>;

export const SetHorizonInputSchema = HorizonConfigSchema.omit({
  updatedAt: true
});
export type SetHorizonInput = z.infer<typeof SetHorizonInputSchema>;

export const GetDisplayStateInputSchema = z.object({});

export const SimulatePresetNameSchema = z.enum([
  'art-deco-golden-hour',
  'midcentury-daylight',
  'obsidian-night-storm',
  'alpine-dusk-snow'
]);
export type SimulatePresetName = z.infer<typeof SimulatePresetNameSchema>;

export const SimulateScenarioInputSchema = z.object({
  preset: SimulatePresetNameSchema.optional(),
  solarElevationDeg: z.number().min(-18).max(90).optional(),
  solarTimelapse: z.boolean().optional(),
  weatherCondition: WeatherConditionSchema.optional(),
  windSpeedMph: z.number().min(0).max(90).optional(),
  windDirectionDeg: z.number().min(0).max(360).optional(),
  lightningActive: z.boolean().optional(),
  rainForecastDays: z.number().int().min(1).max(7).optional(),
  rainForecastMode: z.enum(['rain', 'dry']).optional()
});
export type SimulateScenarioInput = z.infer<typeof SimulateScenarioInputSchema>;

export const UpdateSettingsInputSchema = z.object({
  propertyName: z.string().min(1).max(80).optional(),
  primaryLocation: LocationConfigSchema.partial().optional(),
  secondaryLocation: SecondaryLocationConfigSchema.partial().optional(),
  fontScale: z.number().min(0.8).max(1.4).optional(),
  rainForecastDays: z.number().int().min(1).max(7).optional(),
  rainThresholdPct: z.number().int().min(5).max(100).optional(),
  severeAlertsEnabled: z.boolean().optional(),
  severeAlertMinSeverity: z.enum(['advisory', 'watch', 'warning']).optional()
});
export type UpdateSettingsInput = z.infer<typeof UpdateSettingsInputSchema>;

export const TriggerSevereAlertInputSchema = z.object({
  action: z.enum(['trigger', 'clear']),
  preset: z.enum(['tornado-warning', 'tornado-watch', 'severe-tstorm']).optional(),
  locationTarget: z.enum(['primary', 'secondary']).default('primary'),
  durationMinutes: z.number().int().min(1).max(720).default(45),
  enableOptIn: z.boolean().optional(),
  profileId: ProfileIdSchema.optional()
});
export type TriggerSevereAlertInput = z.infer<typeof TriggerSevereAlertInputSchema>;

export const UpsertProfileInputSchema = z.object({
  id: ProfileIdSchema.optional(),
  name: z.string().min(1).max(60).optional(),
  description: z.string().max(160).optional(),
  theme: ThemeIdSchema.nullable().optional(),
  sceneryMode: SceneryModeSchema.optional(),
  fontScale: z.number().min(0.8).max(1.4).optional(),
  propertyName: z.string().min(1).max(80).optional(),
  primaryLocation: LocationConfigSchema.partial().optional(),
  secondaryLocation: SecondaryLocationConfigSchema.partial().optional(),
  rainForecastDays: z.number().int().min(1).max(7).optional(),
  rainThresholdPct: z.number().int().min(5).max(100).optional(),
  severeAlertMinSeverity: z.enum(['advisory', 'watch', 'warning']).optional(),
  settingsRevealDelaySec: z.number().min(0).max(30).optional(),
  marketSymbols: z.array(MarketSymbolSchema).min(1).max(24).optional(),
  marketMoverThresholdPct: z.number().min(0.5).max(25).optional(),
  calendarMaxEvents: z.number().int().min(1).max(8).optional(),
  calendarLookaheadDays: z.number().int().min(1).max(14).optional(),
  calendarDisplayMode: CalendarDisplayModeSchema.optional(),
  calendarShowTime: z.boolean().optional(),
  calendarShowLocation: z.boolean().optional(),
  calendarShowDescription: z.boolean().optional(),
  calendarShowSource: z.boolean().optional(),
  calendarShowAllDay: z.boolean().optional(),
  issDisplayMode: IssDisplayModeSchema.optional(),
  issShowSkyArc: z.boolean().optional(),
  issPrePassNotice: z.boolean().optional(),
  issShowTelemetryDetails: z.boolean().optional(),
  issMinPassElevDeg: z.number().int().min(5).max(45).optional(),
  haDisplayMode: HomelabDisplayModeSchema.optional(),
  haMaxVitals: z.number().int().min(1).max(6).optional(),
  proxmoxDisplayMode: ProxmoxDisplayModeSchema.optional(),
  proxmoxMetrics: z.array(ProxmoxMetricKeySchema).min(1).max(5).optional(),
  proxmoxWarnThresholdPct: z.number().int().min(50).max(98).optional(),
  features: ProfileFeaturesSchema.partial().optional()
});
export type UpsertProfileInput = z.infer<typeof UpsertProfileInputSchema>;

export const DeleteProfileInputSchema = z.object({
  id: ProfileIdSchema
});
export type DeleteProfileInput = z.infer<typeof DeleteProfileInputSchema>;

export const TriggerIssFlyoverInputSchema = z.object({
  durationSeconds: z.number().int().min(10).max(120).default(30)
});
export type TriggerIssFlyoverInput = z.infer<typeof TriggerIssFlyoverInputSchema>;
