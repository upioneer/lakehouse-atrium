import { useRef, useState } from 'react';
import type {
  AtriumSnapshot,
  HorizonConfig,
  SceneryMode,
  SimulatePresetName,
  ThemeId,
  WeatherCondition
} from '@lakehouse/core';
import { ProfileCombobox } from './ProfileCombobox';

interface DevSimDrawerProps {
  open: boolean;
  onClose: () => void;
  snapshot: AtriumSnapshot;
  activeProfileId: string;
  setDeviceProfileId: (id: string) => void;
  invokeCapability: (id: string, payload?: Record<string, unknown>) => Promise<unknown>;
  applyPreset: (preset: SimulatePresetName) => Promise<unknown>;
  uploadHorizon: (horizon: Omit<HorizonConfig, 'updatedAt'>) => Promise<unknown>;
}

const THEMES: { id: ThemeId; label: string }[] = [
  { id: 'art-deco', label: 'Art Deco' },
  { id: 'midcentury', label: 'Midcentury' },
  { id: 'obsidian-slate', label: 'Obsidian' }
];

const WEATHER_OPTIONS: WeatherCondition[] = [
  'clear',
  'partly-cloudy',
  'overcast',
  'rain',
  'storm',
  'snow',
  'fog'
];

const PRESETS: { id: SimulatePresetName; label: string }[] = [
  { id: 'art-deco-golden-hour', label: 'Golden Hour' },
  { id: 'midcentury-daylight', label: 'Daylight' },
  { id: 'obsidian-night-storm', label: 'Night Storm' },
  { id: 'alpine-dusk-snow', label: 'Dusk Snow' }
];

export function DevSimDrawer({
  open,
  onClose,
  snapshot,
  activeProfileId,
  setDeviceProfileId,
  invokeCapability,
  applyPreset,
  uploadHorizon
}: DevSimDrawerProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!open) return null;

  const activeProfile =
    snapshot.profiles.find((p) => p.id === activeProfileId) ?? snapshot.profiles[0];
  const rainDays = activeProfile?.rainForecastDays ?? snapshot.weather.forecastDaysWindow;
  const secondaryOn = Boolean(activeProfile?.features.showSecondaryLocation);

  const run = async (label: string, fn: () => Promise<unknown>) => {
    try {
      await fn();
      setStatusMsg(label);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleHorizonFile = async (file: File) => {
    const reader = new FileReader();
    reader.onload = async () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) return;
      const mode = file.type === 'image/svg+xml' ? 'custom-silhouette' : 'custom-silhouette';
      await run(`Horizon updated: ${file.name}`, () =>
        uploadHorizon({
          mode,
          label: file.name.replace(/\.[^.]+$/, '').slice(0, 48),
          imageDataUrl: result
        })
      );
    };
    reader.readAsDataURL(file);
  };

  return (
    <aside
      aria-label="Simulation control drawer"
      className="fixed bottom-4 right-4 z-[80] flex max-h-[88vh] w-80 flex-col gap-4 overflow-y-auto rounded-sm p-5 text-xs text-white/90 shadow-2xl"
      style={{
        backgroundColor: 'rgba(14, 18, 24, 0.9)',
        backdropFilter: 'blur(16px)',
        border: '1px solid rgba(255, 255, 255, 0.14)'
      }}
    >
      <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
        <span className="atrium-mono text-[11px] tracking-[0.22em] text-white/90">
          ATRIUM SIMULATOR
        </span>
        <div className="flex items-center gap-2">
          <a
            href="/settings"
            className="atrium-mono border border-white/20 px-2 py-0.5 text-[10px] tracking-widest text-white/85 hover:text-white"
          >
            /SETTINGS
          </a>
          <button
            type="button"
            onClick={onClose}
            className="atrium-mono cursor-pointer border border-white/15 px-2 py-0.5 text-[10px] tracking-widest text-white/70 hover:text-white"
          >
            CLOSE
          </button>
        </div>
      </div>

      {/* Per-device Display Profile combobox */}
      <div className="flex flex-col gap-1.5">
        <span className="atrium-mono text-[10px] tracking-[0.2em] text-white/50">
          THIS DEVICE PROFILE
        </span>
        <ProfileCombobox
          profiles={snapshot.profiles}
          selectedId={activeProfileId}
          deviceActiveId={activeProfileId}
          onSelect={(id) => {
            setDeviceProfileId(id);
            setStatusMsg(`Device profile: ${id}`);
          }}
          compact
          placeholder="Search profiles..."
        />
      </div>

      {/* Presets */}
      <div className="flex flex-col gap-2">
        <span className="atrium-mono text-[10px] tracking-[0.2em] text-white/50">
          SCENARIOS
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => run(`Preset: ${p.label}`, () => applyPreset(p.id))}
              className="atrium-mono cursor-pointer border border-white/15 px-2.5 py-1.5 text-left text-[10px] tracking-wider hover:border-white/40"
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Theme */}
      <div className="flex flex-col gap-2">
        <span className="atrium-mono text-[10px] tracking-[0.2em] text-white/50">
          THEME
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {THEMES.map((t) => {
            const active = snapshot.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  run(`Theme: ${t.label}`, () =>
                    invokeCapability('set_theme', { theme: t.id })
                  )
                }
                className="atrium-mono cursor-pointer border px-2 py-1.5 text-[10px] tracking-wider"
                style={{
                  borderColor: active ? 'var(--accent)' : 'rgba(255,255,255,0.16)',
                  color: active ? 'var(--accent)' : 'rgba(255,255,255,0.8)'
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scenery Intensity */}
      <div className="flex flex-col gap-2">
        <span className="atrium-mono text-[10px] tracking-[0.2em] text-white/50">
          SCENERY
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {(['minimal', 'normal', 'skibide'] as SceneryMode[]).map((mode) => {
            const active = (activeProfile?.sceneryMode ?? 'normal') === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() =>
                  run(`Scenery: ${mode.toUpperCase()}`, () =>
                    invokeCapability('upsert_profile', {
                      id: activeProfileId,
                      sceneryMode: mode
                    })
                  )
                }
                className="atrium-mono cursor-pointer border px-2 py-1.5 text-[10px] uppercase tracking-wider"
                style={{
                  borderColor: active ? 'var(--accent)' : 'rgba(255,255,255,0.16)',
                  color: active ? 'var(--accent)' : 'rgba(255,255,255,0.8)'
                }}
              >
                {mode}
              </button>
            );
          })}
        </div>
      </div>

      {/* Solar elevation & timelapse */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="atrium-mono text-[10px] tracking-[0.2em] text-white/50">
            SOLAR ELEVATION
          </span>
          <span className="atrium-mono text-[11px]">
            {snapshot.solar.elevationDeg.toFixed(1)} deg
          </span>
        </div>
        <input
          type="range"
          min={-18}
          max={75}
          step={0.5}
          value={snapshot.solar.elevationDeg}
          onChange={(e) => {
            const val = Number(e.target.value);
            void invokeCapability('simulate_scenario', {
              solarElevationDeg: val,
              solarTimelapse: false
            });
          }}
          className="sim-slider"
        />
        <button
          type="button"
          onClick={() =>
            run('Toggled timelapse', () =>
              invokeCapability('simulate_scenario', {
                solarTimelapse: !snapshot.solar.timelapse
              })
            )
          }
          className="atrium-mono cursor-pointer border border-white/15 px-2.5 py-1 text-[10px] tracking-wider"
        >
          TIMELAPSE: {snapshot.solar.timelapse ? 'ON' : 'OFF'}
        </button>
      </div>

      {/* Weather */}
      <div className="flex flex-col gap-2">
        <span className="atrium-mono text-[10px] tracking-[0.2em] text-white/50">
          WEATHER
        </span>
        <div className="flex flex-wrap gap-1.5">
          {WEATHER_OPTIONS.map((w) => {
            const active = snapshot.weather.condition === w;
            return (
              <button
                key={w}
                type="button"
                onClick={() =>
                  run(`Weather: ${w}`, () =>
                    invokeCapability('simulate_scenario', { weatherCondition: w })
                  )
                }
                className="atrium-mono cursor-pointer border px-2 py-1 text-[10px] tracking-wider"
                style={{
                  borderColor: active ? 'var(--accent)' : 'rgba(255,255,255,0.16)',
                  color: active ? 'var(--accent)' : 'rgba(255,255,255,0.75)'
                }}
              >
                {w}
              </button>
            );
          })}
        </div>
      </div>

      {/* Rain Forecast Window */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="atrium-mono text-[10px] tracking-[0.2em] text-white/50">
            RAIN FORECAST
          </span>
          <span className="atrium-mono text-[11px]">{rainDays}d</span>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              run('Forecast: Rain', () =>
                invokeCapability('simulate_scenario', { rainForecastMode: 'rain' })
              )
            }
            className="atrium-mono cursor-pointer border border-white/15 px-2 py-1 text-[10px] tracking-wider"
          >
            RAIN
          </button>
          <button
            type="button"
            onClick={() =>
              run('Forecast: Dry', () =>
                invokeCapability('simulate_scenario', { rainForecastMode: 'dry' })
              )
            }
            className="atrium-mono cursor-pointer border border-white/15 px-2 py-1 text-[10px] tracking-wider"
          >
            DRY
          </button>
        </div>
        <input
          type="range"
          min={1}
          max={7}
          step={1}
          value={rainDays}
          onChange={(e) => {
            void invokeCapability('upsert_profile', {
              id: activeProfileId,
              rainForecastDays: Number(e.target.value)
            });
          }}
          className="sim-slider"
        />
      </div>

      {/* Severe Weather Alert & Second Location quick tests */}
      <div className="flex flex-col gap-2">
        <span className="atrium-mono text-[10px] tracking-[0.2em] text-white/50">
          ALERTS &amp; 2ND LOCATION
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              run('Triggered Tornado Warning', () =>
                invokeCapability('trigger_severe_alert', {
                  action: 'trigger',
                  preset: 'tornado-warning',
                  locationTarget: 'primary',
                  durationMinutes: 45,
                  profileId: activeProfileId,
                  enableOptIn: true
                })
              )
            }
            className="atrium-mono cursor-pointer border border-[#c96a52]/50 px-2 py-1 text-[10px] tracking-wider text-[#f08b74]"
          >
            TORNADO WARN
          </button>
          <button
            type="button"
            onClick={() =>
              run('Cleared Alerts', () =>
                invokeCapability('trigger_severe_alert', { action: 'clear' })
              )
            }
            className="atrium-mono cursor-pointer border border-white/15 px-2 py-1 text-[10px] tracking-wider"
          >
            CLEAR ALERT
          </button>
        </div>
        <button
          type="button"
          onClick={() =>
            run('Toggled 2nd Location', () =>
              invokeCapability('upsert_profile', {
                id: activeProfileId,
                features: {
                  showSecondaryLocation: !secondaryOn
                }
              })
            )
          }
          className="atrium-mono cursor-pointer border border-white/15 px-2 py-1 text-[10px] tracking-wider"
        >
          2ND LOC: {secondaryOn ? 'ON' : 'OFF'}
        </button>
        <button
          type="button"
          onClick={() =>
            run('Toggled Spotify Deck', () =>
              invokeCapability('upsert_profile', {
                id: activeProfileId,
                features: {
                  showSpotify: !activeProfile?.features.showSpotify
                }
              })
            )
          }
          className="atrium-mono cursor-pointer border border-white/15 px-2 py-1 text-[10px] tracking-wider"
        >
          SPOTIFY DECK: {activeProfile?.features.showSpotify ? 'ON' : 'OFF'}
        </button>
        <button
          type="button"
          onClick={() =>
            run('Triggered ISS Flyover', () =>
              invokeCapability('trigger_iss_flyover', { durationSeconds: 30 })
            )
          }
          className="atrium-mono cursor-pointer border border-white/15 px-2 py-1 text-[10px] tracking-wider"
        >
          ISS FLYOVER
        </button>
      </div>

      {/* WLED Dimming & Power */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="atrium-mono text-[10px] tracking-[0.2em] text-white/50">
            BRIGHTNESS (WLED)
          </span>
          <span className="atrium-mono text-[11px]">{snapshot.dimming}/255</span>
        </div>
        <input
          type="range"
          min={40}
          max={255}
          step={1}
          value={snapshot.dimming}
          onChange={(e) => {
            void invokeCapability('set_dimming', { level: Number(e.target.value) });
          }}
          className="sim-slider"
        />
        <button
          type="button"
          onClick={() =>
            run(`Power: ${!snapshot.screenOn ? 'ON' : 'SLEEP'}`, () =>
              invokeCapability('set_screen_power', { on: !snapshot.screenOn })
            )
          }
          className="atrium-mono cursor-pointer border border-white/15 px-2.5 py-1 text-[10px] tracking-wider"
        >
          SCREEN: {snapshot.screenOn ? 'ON' : 'SLEEP'}
        </button>
      </div>

      {/* Overlay Event State Machine */}
      <div className="flex flex-col gap-2">
        <span className="atrium-mono text-[10px] tracking-[0.2em] text-white/50">
          OVERLAY STATE ({snapshot.overlay.mode})
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() =>
              run('Triggered Aircraft', () =>
                invokeCapability('trigger_overlay', { mode: 'aircraft' })
              )
            }
            className="atrium-mono cursor-pointer border border-white/15 px-2 py-1.5 text-[10px] tracking-wider"
          >
            AIRCRAFT
          </button>
          <button
            type="button"
            onClick={() =>
              run('Triggered Features', () =>
                invokeCapability('show_features', { ttlSeconds: 45 })
              )
            }
            className="atrium-mono cursor-pointer border border-white/15 px-2 py-1.5 text-[10px] tracking-wider"
          >
            FEATURES
          </button>
          <button
            type="button"
            onClick={() =>
              run('Triggered Security', () =>
                invokeCapability('trigger_overlay', { mode: 'security', ttlSeconds: 30 })
              )
            }
            className="atrium-mono cursor-pointer border border-white/15 px-2 py-1.5 text-[10px] tracking-wider"
          >
            SECURITY
          </button>
          <button
            type="button"
            onClick={() =>
              run('Reset Security Timer', () =>
                invokeCapability('trigger_overlay', {
                  mode: 'security',
                  ttlSeconds: 30,
                  payload: { reset: true, detectedLabel: 'CONTINUED MOTION' }
                })
              )
            }
            className="atrium-mono cursor-pointer border border-white/15 px-2 py-1.5 text-[10px] tracking-wider"
          >
            RESET 30s
          </button>
        </div>
        <button
          type="button"
          onClick={() =>
            run('Cleared Overlays', () =>
              invokeCapability('trigger_overlay', { mode: 'clear' })
            )
          }
          className="atrium-mono cursor-pointer border border-white/15 px-2 py-1 text-[10px] tracking-wider text-white/75"
        >
          CLEAR TO IDLE
        </button>
      </div>

      {/* Custom Horizon Upload */}
      <div className="flex flex-col gap-2">
        <span className="atrium-mono text-[10px] tracking-[0.2em] text-white/50">
          CUSTOM HOUSE HORIZON
        </span>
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
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="atrium-mono cursor-pointer border border-white/15 px-2 py-1.5 text-[10px] tracking-wider"
          >
            UPLOAD IMAGE
          </button>
          <button
            type="button"
            onClick={() =>
              run('Restored Generic Lakehouse', () =>
                uploadHorizon({
                  mode: 'generic-lakehouse',
                  label: 'Generic Modern Lakehouse'
                })
              )
            }
            className="atrium-mono cursor-pointer border border-white/15 px-2 py-1.5 text-[10px] tracking-wider"
          >
            RESET DEFAULT
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="atrium-mono border-t border-white/10 pt-2 text-[10px] tracking-wider text-white/60">
          {statusMsg}
        </div>
      )}
    </aside>
  );
}
