import { useCallback, useEffect, useState } from 'react';
import {
  computeAdaptiveDisplayTokens,
  computeSolarWeights,
  filterActiveSevereAlerts,
  rgbToCss
} from '@lakehouse/core';
import { AircraftOverlay } from './components/AircraftOverlay';
import { AmbientHud } from './components/AmbientHud';
import { DevSimDrawer } from './components/DevSimDrawer';
import { FeaturesOverlay } from './components/FeaturesOverlay';
import { HorizonSilhouette } from './components/HorizonSilhouette';
import { MotionSettingsTrigger } from './components/MotionSettingsTrigger';
import { SecurityOverlay } from './components/SecurityOverlay';
import { SevereWeatherBanner } from './components/SevereWeatherBanner';
import { SpotifyPlayerDeck } from './components/SpotifyPlayerDeck';
import { WeatherCanvas } from './components/WeatherCanvas';
import { useAtriumSocket } from './hooks/useAtriumSocket';
import { useDeviceProfile } from './hooks/useDeviceProfile';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  const {
    snapshot,
    connected,
    burnIn,
    invokeCapability,
    applyPreset,
    uploadHorizon,
    updateIntegrations,
    upsertCamera,
    deleteCamera,
    upsertProfile,
    deleteProfile
  } = useAtriumSocket();

  const {
    activeProfile,
    activeProfileId,
    storedProfileId,
    isUrlPinned,
    setDeviceProfileId
  } = useDeviceProfile(snapshot?.profiles ?? []);

  const [canvasFps, setCanvasFps] = useState(60);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [simOpen, setSimOpen] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('sim') === '1';
  });

  const isSettingsRoute =
    typeof window !== 'undefined' &&
    window.location.pathname.replace(/\/+$/, '') === '/settings';

  const handleFpsSample = useCallback((fps: number) => {
    setCanvasFps(fps);
  }, []);

  useEffect(() => {
    const handle = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(handle);
  }, []);

  // Keyboard toggle (Shift+D) for local development inspection; zero chrome on kiosk.
  useEffect(() => {
    if (isSettingsRoute) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.shiftKey && e.key.toLowerCase() === 'd') {
        setSimOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isSettingsRoute]);

  // Allow scrolling when viewing the /settings GUI console.
  useEffect(() => {
    if (!isSettingsRoute) return;
    document.documentElement.style.overflow = 'auto';
    document.body.style.overflow = 'auto';
    const rootEl = document.getElementById('root');
    if (rootEl) rootEl.style.overflow = 'auto';
    return () => {
      document.documentElement.style.overflow = 'hidden';
      document.body.style.overflow = 'hidden';
      if (rootEl) rootEl.style.overflow = 'hidden';
    };
  }, [isSettingsRoute]);

  const effectiveTheme = activeProfile?.theme ?? snapshot?.theme ?? 'art-deco';
  const effectiveFontScale = activeProfile?.fontScale ?? snapshot?.settings.fontScale ?? 1.0;

  // Sync effective theme, solar weights, dimming, font scale, and adaptive WCAG contrast.
  useEffect(() => {
    if (!snapshot) return;
    const root = document.documentElement;
    const weights = computeSolarWeights(snapshot.solar.elevationDeg);
    const adaptive = computeAdaptiveDisplayTokens(
      effectiveTheme,
      snapshot.solar.elevationDeg,
      snapshot.weather.condition,
      snapshot.accentOverrideRgb
    );

    root.setAttribute('data-theme', effectiveTheme);
    root.style.setProperty('--sun-elev', String(snapshot.solar.elevationDeg));
    root.style.setProperty('--w-night', String(weights.nightWeight));
    root.style.setProperty('--w-twilight', String(weights.twilightWeight));
    root.style.setProperty('--w-day', String(weights.dayWeight));
    root.style.setProperty('--font-scale', String(effectiveFontScale));
    root.style.setProperty(
      '--display-bri',
      String(Math.max(0.18, snapshot.dimming / 255).toFixed(3))
    );

    root.style.setProperty('--ink-adaptive', rgbToCss(adaptive.inkSky));
    root.style.setProperty('--ink-muted-adaptive', rgbToCss(adaptive.inkMutedSky));
    root.style.setProperty('--accent-sky-adaptive', rgbToCss(adaptive.accentSky));
    root.style.setProperty('--accent-mid-adaptive', rgbToCss(adaptive.accentMid));
    root.style.setProperty(
      '--nominal-horizon-adaptive',
      rgbToCss(adaptive.nominalHorizon)
    );
    root.style.setProperty('--text-adaptive-shadow', adaptive.textShadow);
    root.style.setProperty('--text-accent-shadow', adaptive.accentTextShadow);
    root.style.setProperty('--text-accent-mid-shadow', adaptive.accentMidShadow);

    if (snapshot.accentOverrideRgb) {
      const [r, g, b] = snapshot.accentOverrideRgb;
      root.style.setProperty('--accent-override', `rgb(${r}, ${g}, ${b})`);
    } else {
      root.style.removeProperty('--accent-override');
    }
  }, [snapshot, effectiveTheme, effectiveFontScale]);

  if (!snapshot || !activeProfile) {
    return (
      <main className="atrium-shell flex items-center justify-center">
        <span className="atrium-mono text-xs tracking-[0.28em] opacity-60">
          CONNECTING TO ATRIUM
        </span>
      </main>
    );
  }

  if (isSettingsRoute) {
    return (
      <SettingsPage
        snapshot={snapshot}
        connected={connected}
        activeProfileId={activeProfileId}
        storedProfileId={storedProfileId}
        isUrlPinned={isUrlPinned}
        setDeviceProfileId={setDeviceProfileId}
        upsertProfile={upsertProfile}
        deleteProfile={deleteProfile}
        updateIntegrations={updateIntegrations}
        upsertCamera={upsertCamera}
        deleteCamera={deleteCamera}
        invokeCapability={invokeCapability}
        uploadHorizon={uploadHorizon}
      />
    );
  }

  const effectiveAlerts = filterActiveSevereAlerts(
    snapshot.rawSevereAlerts,
    {
      severeAlertsEnabled: activeProfile.features.enableSevereAlerts,
      severeAlertMinSeverity: activeProfile.severeAlertMinSeverity
    },
    nowMs
  );

  const isAircraft =
    activeProfile.features.enableAircraftOverlay &&
    snapshot.overlay.mode === 'AIRCRAFT_EVENT';
  const isFeatures = snapshot.overlay.mode === 'FEATURES_EVENT';
  const isSecurity =
    activeProfile.features.enableSecurityOverlay &&
    snapshot.overlay.mode === 'SECURITY_EVENT';
  const shouldDimBackground = isAircraft || isFeatures || isSecurity;
  const hasSevereBanner = effectiveAlerts.length > 0;

  return (
    <main className="atrium-shell">
      {/* Opt-in Severe Weather Alert Banner (per-profile opt-in) */}
      {hasSevereBanner && <SevereWeatherBanner alerts={effectiveAlerts} />}

      {/* Stationary atmospheric background canvas and architectural horizon */}
      <div
        className={`atrium-canvas-stage ${shouldDimBackground ? 'atrium-canvas-stage--dimmed' : ''}`}
      >
        <WeatherCanvas
          theme={effectiveTheme}
          solar={snapshot.solar}
          weather={snapshot.weather}
          sceneryMode={activeProfile.sceneryMode}
          horizonMode={snapshot.horizon.mode}
          showHorizon={activeProfile.features.showHorizon}
          iss={snapshot.iss}
          showIssArc={
            activeProfile.features.showIss && activeProfile.issShowSkyArc
          }
          issShowTelemetryDetails={activeProfile.issShowTelemetryDetails}
          onFpsSample={handleFpsSample}
        />
        {activeProfile.features.showHorizon && (
          <HorizonSilhouette
            horizon={snapshot.horizon}
            solarElevationDeg={snapshot.solar.elevationDeg}
          />
        )}
      </div>

      {/* Subtle Art Deco stepped corner hairline marks */}
      {effectiveTheme === 'art-deco' && !hasSevereBanner && (
        <>
          <div className="deco-corner deco-corner--tl" />
          <div className="deco-corner deco-corner--tr" />
          <div className="deco-corner deco-corner--bl" />
          <div className="deco-corner deco-corner--br" />
        </>
      )}

      {/* Priority 0: Ambient HUD with burn-in pixel shift & per-profile widget toggles */}
      <AmbientHud
        snapshot={snapshot}
        profile={activeProfile}
        effectiveTheme={effectiveTheme}
        connected={connected}
        dimmed={isFeatures || isSecurity}
        hasSevereBanner={hasSevereBanner}
      />

      {/* Priority 1: Overhead Aircraft Vector Callout */}
      {isAircraft && snapshot.overlay.mode === 'AIRCRAFT_EVENT' && (
        <AircraftOverlay
          aircraft={snapshot.overlay.aircraft}
          theme={effectiveTheme}
        />
      )}

      {/* Priority 1.5: Secret Features Showcase Overlay */}
      {isFeatures && snapshot.overlay.mode === 'FEATURES_EVENT' && (
        <FeaturesOverlay
          features={snapshot.overlay.features}
          snapshot={snapshot}
          burnIn={burnIn}
          canvasFps={canvasFps}
        />
      )}

      {/* Priority 2: Security Camera Motion Override */}
      {isSecurity && snapshot.overlay.mode === 'SECURITY_EVENT' && (
        <SecurityOverlay security={snapshot.overlay.security} />
      )}

      {/* Optional Persistent Spotify Soundscape Deck */}
      <SpotifyPlayerDeck
        enabled={
          activeProfile.features.showSpotify ||
          snapshot.integrations.spotify.enabled
        }
        playlistUrl={snapshot.integrations.spotify.playlistUrl}
        embedCompact={snapshot.integrations.spotify.embedCompact}
        suppressed={isSecurity || !snapshot.screenOn}
      />

      {/* Global WLED dimming veil */}
      <div className="atrium-dim-veil" />

      {/* Screen sleep blanking veil */}
      <div
        className={`atrium-sleep-veil ${!snapshot.screenOn ? 'atrium-sleep-veil--active' : ''}`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-white/30 atrium-pulse" />
      </div>

      {/* Vibration-resistant sustained mouse motion Settings reveal button */}
      <MotionSettingsTrigger
        delaySec={activeProfile.settingsRevealDelaySec}
        suppressed={isSecurity || !snapshot.screenOn}
      />

      {/* Hidden dev simulator drawer (?sim=1 or Shift+D) */}
      <DevSimDrawer
        open={simOpen}
        onClose={() => setSimOpen(false)}
        snapshot={snapshot}
        activeProfileId={activeProfileId}
        setDeviceProfileId={setDeviceProfileId}
        invokeCapability={invokeCapability}
        applyPreset={applyPreset}
        uploadHorizon={uploadHorizon}
      />
    </main>
  );
}
export default App;
