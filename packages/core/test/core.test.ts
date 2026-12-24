import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ApiIntegrationsStatusSchema,
  CapabilityError,
  CapabilityRegistry,
  DEFAULT_MARKET_SYMBOLS,
  DEFAULT_SPOTIFY_PLAYLIST_URL,
  DisplayProfileSchema,
  OverlayStateMachine,
  ProfileFeaturesSchema,
  SecurityCameraSchema,
  SetDimmingInputSchema,
  SustainedMotionGate,
  UpdateApiIntegrationsInputSchema,
  UpsertSecurityCameraInputSchema,
  calculateSolarPosition,
  calculateSunEvents,
  classifySolarPhase,
  computeAdaptiveDisplayTokens,
  computeIssObserverMetrics,
  computeSolarWeights,
  contrastRatio,
  filterActiveSevereAlerts,
  formatCountdownHms,
  parseIcsEvents,
  parseSpotifyResource,
  sampleAtmosphereColors
} from '../src/index.js';

const sampleAircraft = {
  icao24: 'a4f1b2',
  callsign: 'DAL418',
  aircraftType: 'A321',
  registration: 'N321DN',
  origin: 'MSP',
  destination: 'MIA',
  altitudeFt: 8400,
  groundSpeedKt: 265,
  headingDeg: 148,
  distanceNm: 6.2,
  progress: 0.42,
  verticalRateFpm: -1150
};

test('OverlayStateMachine enforces strict priority preemption and resumption', () => {
  const sm = new OverlayStateMachine();
  assert.equal(sm.getActive().mode, 'IDLE');

  // Aircraft overrides IDLE
  sm.triggerAircraft(sampleAircraft);
  assert.equal(sm.getActive().mode, 'AIRCRAFT_EVENT');
  assert.equal(sm.getActive().priority, 1);

  // Features (1.5) overrides Aircraft (1)
  sm.triggerFeatures('telegram', 10);
  const featActive = sm.getActive();
  assert.equal(featActive.mode, 'FEATURES_EVENT');
  assert.equal(featActive.priority, 1.5);

  // Security (2) overrides Features (1.5)
  sm.triggerSecurity({
    cameraId: 'cam-dock',
    cameraName: 'DOCK APPROACH',
    streamType: 'mock-canvas',
    detectedLabel: 'MOTION',
    triggeredAt: new Date().toISOString(),
    ttlSeconds: 30
  });
  const secActive = sm.getActive();
  assert.equal(secActive.mode, 'SECURITY_EVENT');
  assert.equal(secActive.priority, 2);

  // Tick down 12 seconds: Features (10s TTL) expires in background while Security continues
  sm.tick(12);
  const secAfterTick = sm.getActive();
  assert.equal(secAfterTick.mode, 'SECURITY_EVENT');
  if (secAfterTick.mode === 'SECURITY_EVENT') {
    assert.equal(secAfterTick.security.remainingSeconds, 18);
  }

  // Continued motion resets security countdown back to 30s
  sm.triggerSecurity({
    cameraId: 'cam-dock',
    cameraName: 'DOCK APPROACH',
    streamType: 'mock-canvas',
    detectedLabel: 'PERSON',
    triggeredAt: new Date().toISOString(),
    ttlSeconds: 30
  });
  const secReset = sm.getActive();
  assert.equal(secReset.mode, 'SECURITY_EVENT');
  if (secReset.mode === 'SECURITY_EVENT') {
    assert.equal(secReset.security.remainingSeconds, 30);
    assert.equal(secReset.security.detectedLabel, 'PERSON');
  }

  // Security expires -> falls back to still-active Aircraft (Features already expired)
  sm.tick(30);
  assert.equal(sm.getActive().mode, 'AIRCRAFT_EVENT');

  // Clear aircraft -> returns to IDLE
  sm.clearAircraft();
  assert.equal(sm.getActive().mode, 'IDLE');
});

test('Solar phase classification and weights cover full day/night boundaries', () => {
  assert.equal(classifySolarPhase(-18), 'night');
  assert.equal(classifySolarPhase(-6.1), 'night');
  assert.equal(classifySolarPhase(-6), 'twilight');
  assert.equal(classifySolarPhase(0), 'twilight');
  assert.equal(classifySolarPhase(8), 'golden-hour');
  assert.equal(classifySolarPhase(45), 'daylight');

  const nightW = computeSolarWeights(-16);
  assert.ok(nightW.nightWeight > 0.9);
  assert.ok(Math.abs(nightW.nightWeight + nightW.twilightWeight + nightW.dayWeight - 1) < 0.01);

  const dayW = computeSolarWeights(45);
  assert.ok(dayW.dayWeight > 0.9);

  // Solar noon near Miami summer solstice should be high positive elevation
  const noon = calculateSolarPosition(25.7617, -80.1918, new Date('2026-06-21T17:20:00Z'));
  assert.ok(noon.elevationDeg > 60, `Expected high noon angle, got ${noon.elevationDeg}`);
  assert.equal(noon.phase, 'daylight');

  // Midnight should be deeply negative elevation
  const midnight = calculateSolarPosition(25.7617, -80.1918, new Date('2026-06-21T05:20:00Z'));
  assert.ok(midnight.elevationDeg < -18, `Expected night angle, got ${midnight.elevationDeg}`);
  assert.equal(midnight.phase, 'night');
});

test('CapabilityRegistry validates Zod schemas and enforces unknown/invalid errors', async () => {
  let dimming = 200;
  const registry = new CapabilityRegistry();
  registry.register({
    id: 'set_dimming',
    title: 'Set Dimming',
    description: 'Adjust global display dimming',
    tags: ['display', 'wled'],
    riskTier: 'auto-allow',
    idempotent: true,
    supportsStreaming: false,
    estimatedDurationMs: 20,
    requiredScopes: [],
    inputSchema: SetDimmingInputSchema,
    execute: async ({ level }) => {
      dimming = level;
      return { level };
    }
  });

  const ctx = {
    requestId: 'req-1',
    correlationId: 'cor-1',
    surface: 'http',
    actorId: 'test',
    scopes: []
  };

  const res = await registry.invoke('set_dimming', { level: 128 }, ctx);
  assert.deepEqual(res, { level: 128 });
  assert.equal(dimming, 128);

  await assert.rejects(
    () => registry.invoke('set_dimming', { level: 999 }, ctx),
    (err: unknown) => err instanceof CapabilityError && err.code === 'INVALID_INPUT'
  );

  await assert.rejects(
    () => registry.invoke('missing_cap', {}, ctx),
    (err: unknown) => err instanceof CapabilityError && err.code === 'NOT_FOUND'
  );
});

test('Adaptive WCAG contrast guarantees readable sky and horizon colors across all themes', () => {
  const themes = ['art-deco', 'midcentury', 'obsidian-slate'] as const;
  const elevations = [-12, 0, 7.5, 42];
  const conditions = ['clear', 'storm'] as const;
  const lightAnchor = { r: 246, g: 245, b: 240 };
  const darkAnchor = { r: 16, g: 20, b: 24 };
  const maxAchievable = (bg: { r: number; g: number; b: number }) =>
    Math.max(contrastRatio(lightAnchor, bg), contrastRatio(darkAnchor, bg));

  for (const theme of themes) {
    for (const elev of elevations) {
      for (const condition of conditions) {
        const atm = sampleAtmosphereColors(theme, elev, condition);
        const tokens = computeAdaptiveDisplayTokens(theme, elev, condition);

        const inkTarget = Math.min(7.0, maxAchievable(atm.skyTop));
        const mutedTarget = Math.min(4.8, maxAchievable(atm.skyTop));
        const accentTopTarget = Math.min(5.4, maxAchievable(atm.skyTop));
        const accentMidTarget = Math.min(5.4, maxAchievable(atm.skyMid));
        const nominalTarget = Math.min(5.4, maxAchievable(atm.horizonBg));

        assert.ok(
          contrastRatio(tokens.inkSky, atm.skyTop) >= inkTarget - 0.01,
          `${theme} ${elev} ${condition} inkSky ratio too low`
        );
        assert.ok(
          contrastRatio(tokens.inkMutedSky, atm.skyTop) >= mutedTarget - 0.01,
          `${theme} ${elev} ${condition} inkMutedSky ratio too low`
        );
        assert.ok(
          contrastRatio(tokens.accentSky, atm.skyTop) >= accentTopTarget - 0.01,
          `${theme} ${elev} ${condition} accentSky ratio too low`
        );
        assert.ok(
          contrastRatio(tokens.accentMid, atm.skyMid) >= accentMidTarget - 0.01,
          `${theme} ${elev} ${condition} accentMid ratio too low`
        );
        assert.ok(
          contrastRatio(tokens.nominalHorizon, atm.horizonBg) >= nominalTarget - 0.01,
          `${theme} ${elev} ${condition} nominalHorizon ratio too low`
        );
        assert.ok(tokens.textShadow.length > 0);
        assert.ok(tokens.accentTextShadow.length > 0);
        assert.ok(tokens.accentMidShadow.length > 0);
      }
    }
  }

  // Daylight dark ink receives a light separation halo (not a dark drop shadow)
  const dayTokens = computeAdaptiveDisplayTokens('obsidian-slate', 42, 'clear');
  assert.ok(
    dayTokens.textShadow.includes('rgba(248, 247, 242'),
    `Expected light separation halo for daylight dark ink, got: ${dayTokens.textShadow}`
  );
  assert.ok(
    dayTokens.accentTextShadow.includes('rgba(248, 247, 242'),
    `Expected light separation halo for daylight accent ink, got: ${dayTokens.accentTextShadow}`
  );

  // Night storm light ink receives a luminous glow
  const nightTokens = computeAdaptiveDisplayTokens('obsidian-slate', -12, 'storm');
  assert.ok(
    nightTokens.textShadow.includes('0 0 18px'),
    `Expected luminous glow for night light ink, got: ${nightTokens.textShadow}`
  );
});

test('calculateSunEvents rolls over cleanly between sunrise and sunset', () => {
  const lat = 25.7617;
  const lon = -80.1918;

  // Pre-sunrise in Miami (~04:00 EDT)
  const preSunrise = new Date('2026-06-21T08:00:00Z');
  const e1 = calculateSunEvents(lat, lon, preSunrise);
  assert.equal(e1.nextEventType, 'sunrise');
  assert.ok(Date.parse(e1.nextEventIso) > preSunrise.getTime());

  // Midday in Miami (~13:00 EDT)
  const midday = new Date('2026-06-21T17:00:00Z');
  const e2 = calculateSunEvents(lat, lon, midday);
  assert.equal(e2.nextEventType, 'sunset');
  assert.ok(Date.parse(e2.nextEventIso) > midday.getTime());

  // Late evening after sunset (~22:00 EDT -> rolls to next morning's sunrise)
  const lateEvening = new Date('2026-06-22T02:00:00Z');
  const e3 = calculateSunEvents(lat, lon, lateEvening);
  assert.equal(e3.nextEventType, 'sunrise');
  assert.ok(Date.parse(e3.nextEventIso) > lateEvening.getTime());

  // Countdown formatting
  const baseMs = 1_700_000_000_000;
  const targetMs = baseMs + (7 * 3600 + 41 * 60 + 16) * 1000;
  assert.equal(formatCountdownHms(targetMs, baseMs), '07:41:16');
  assert.equal(formatCountdownHms(baseMs - 5000, baseMs), '00:00:00');
});

test('filterActiveSevereAlerts enforces opt-in, severity rank, expiry, and ordering', () => {
  const nowMs = Date.parse('2026-12-24T06:00:00Z');
  const alerts = [
    {
      id: 'a-adv',
      locationName: 'Miami',
      event: 'Wind Advisory',
      severity: 'advisory' as const,
      headline: 'Gusty winds expected',
      issuedAtIso: '2026-12-24T05:00:00Z',
      expiresAtIso: '2026-12-24T09:00:00Z',
      source: 'MOCK-NWS'
    },
    {
      id: 'a-watch',
      locationName: 'Miami',
      event: 'Tornado Watch',
      severity: 'watch' as const,
      headline: 'Conditions favorable for tornadoes',
      issuedAtIso: '2026-12-24T05:00:00Z',
      expiresAtIso: '2026-12-24T08:00:00Z',
      source: 'MOCK-NWS'
    },
    {
      id: 'a-warn',
      locationName: 'Miami',
      event: 'Tornado Warning',
      severity: 'warning' as const,
      headline: 'Radar-indicated rotation near lakefront',
      issuedAtIso: '2026-12-24T05:45:00Z',
      expiresAtIso: '2026-12-24T06:30:00Z',
      source: 'MOCK-NWS'
    },
    {
      id: 'a-expired',
      locationName: 'Miami',
      event: 'Tornado Warning',
      severity: 'warning' as const,
      headline: 'Expired test warning',
      issuedAtIso: '2026-12-24T04:00:00Z',
      expiresAtIso: '2026-12-24T05:59:00Z',
      source: 'MOCK-NWS'
    }
  ];

  // Opt-out strictly suppresses all alerts
  assert.deepEqual(
    filterActiveSevereAlerts(
      alerts,
      { severeAlertsEnabled: false, severeAlertMinSeverity: 'advisory' },
      nowMs
    ),
    []
  );

  // Opt-in at 'watch' hides advisory and expired, orders warning ahead of watch
  const visible = filterActiveSevereAlerts(
    alerts,
    { severeAlertsEnabled: true, severeAlertMinSeverity: 'watch' },
    nowMs
  );
  assert.deepEqual(
    visible.map((a) => a.id),
    ['a-warn', 'a-watch']
  );
});

test('DisplayProfileSchema enforces slug IDs and per-profile severe alert isolation', () => {
  const defaultFeatures = ProfileFeaturesSchema.parse({});
  assert.equal(defaultFeatures.showWordmark, true);
  assert.equal(defaultFeatures.showMarketTicker, true);
  assert.equal(defaultFeatures.showSecondaryLocation, false);
  assert.equal(defaultFeatures.enableSevereAlerts, false);

  const validProfile = DisplayProfileSchema.parse({
    id: 'rack-main',
    name: 'Rack Main',
    primaryLocation: {
      name: 'Miami Lakehouse',
      lat: 25.7617,
      lon: -80.1918,
      timezone: 'America/New_York'
    },
    secondaryLocation: {
      name: 'North Cabin',
      lat: 44.9778,
      lon: -93.265,
      timezone: 'America/Chicago',
      enabled: false,
      displayMode: 'side-by-side'
    },
    features: { enableSevereAlerts: true },
    updatedAt: '2026-12-24T06:00:00Z'
  });
  assert.equal(validProfile.features.enableSevereAlerts, true);
  assert.equal(validProfile.sceneryMode, 'normal');

  assert.equal(
    DisplayProfileSchema.parse({ ...validProfile, sceneryMode: 'minimal' }).sceneryMode,
    'minimal'
  );
  assert.equal(
    DisplayProfileSchema.parse({ ...validProfile, sceneryMode: 'skibide' }).sceneryMode,
    'skibide'
  );
  assert.equal(
    DisplayProfileSchema.safeParse({ ...validProfile, sceneryMode: 'extreme' }).success,
    false
  );

  // Reject uppercase or spaces in profile ID
  assert.equal(
    DisplayProfileSchema.safeParse({ ...validProfile, id: 'Bad Profile!' }).success,
    false
  );

  // Verify two profiles filter the same raw severe alert list independently
  const nowMs = Date.parse('2026-12-24T06:00:00Z');
  const raw = [
    {
      id: 'w1',
      locationName: 'THEE LakehoUse',
      event: 'Tornado Warning',
      severity: 'warning' as const,
      headline: 'Active warning',
      issuedAtIso: '2026-12-24T05:50:00Z',
      expiresAtIso: '2026-12-24T06:40:00Z',
      source: 'MOCK-NWS'
    }
  ];
  assert.equal(
    filterActiveSevereAlerts(
      raw,
      { severeAlertsEnabled: false, severeAlertMinSeverity: 'watch' },
      nowMs
    ).length,
    0
  );
  assert.equal(
    filterActiveSevereAlerts(
      raw,
      {
        severeAlertsEnabled: validProfile.features.enableSevereAlerts,
        severeAlertMinSeverity: validProfile.severeAlertMinSeverity
      },
      nowMs
    ).length,
    1
  );
});

test('SustainedMotionGate ignores jitter/bumps and honors instant and delayed reveals', () => {
  const gate = new SustainedMotionGate({ delayMs: 1000 });

  // Sub-4px vibration jitter over 2+ seconds must NOT illuminate
  let t = 0;
  for (let i = 0; i < 25; i += 1) {
    assert.equal(gate.recordMove(100 + (i % 2) * 2, 100, t), false);
    t += 100;
  }

  // Single bump followed by > 450ms pause resets streak
  gate.reset();
  assert.equal(gate.recordMove(100, 100, 0), false);
  assert.equal(gate.recordMove(140, 100, 100), false);
  assert.equal(gate.recordMove(180, 100, 700), false); // gap=600ms > 450ms resets
  assert.equal(gate.recordMove(220, 100, 1100), false); // only 400ms into new streak

  // Sustained movement for >= 1000ms illuminates, then auto-hides after 4000ms idle
  gate.reset();
  assert.equal(gate.recordMove(0, 0, 0), false);
  for (let step = 1; step <= 9; step += 1) {
    assert.equal(gate.recordMove(step * 15, step * 5, step * 100), false);
  }
  assert.equal(gate.recordMove(160, 50, 1050), true);
  assert.equal(gate.isVisible(3000), true);
  assert.equal(gate.isVisible(5200), false);

  // Instant mode (delayMs = 0) illuminates on first deliberate move
  const instant = new SustainedMotionGate({ delayMs: 0 });
  assert.equal(instant.recordMove(10, 10, 0), false);
  assert.equal(instant.recordMove(30, 10, 50), true);
});

test('DisplayProfile market symbols, showMarketMover, and API integration schemas validate cleanly', () => {
  const features = ProfileFeaturesSchema.parse({});
  assert.equal(features.showMarketMover, true);

  const profile = DisplayProfileSchema.parse({
    id: 'finance-wall',
    name: 'Finance Wall',
    primaryLocation: {
      name: 'Austin, TX',
      lat: 30.2672,
      lon: -97.7431,
      timezone: 'America/Chicago'
    },
    secondaryLocation: {
      name: 'North Cabin',
      lat: 44.9778,
      lon: -93.265,
      timezone: 'America/Chicago',
      enabled: false,
      displayMode: 'side-by-side'
    },
    marketSymbols: ['spy', ' tsla ', 'brk.b'],
    features: { showMarketMover: false },
    updatedAt: '2026-12-24T06:00:00Z'
  });

  assert.deepEqual(profile.marketSymbols, ['SPY', 'TSLA', 'BRK.B']);
  assert.equal(profile.marketMoverThresholdPct, 3.0);
  assert.equal(profile.features.showMarketMover, false);

  const defaulted = DisplayProfileSchema.parse({
    id: 'defaults-check',
    name: 'Defaults Check',
    primaryLocation: profile.primaryLocation,
    secondaryLocation: profile.secondaryLocation,
    features: {},
    updatedAt: '2026-12-24T06:00:00Z'
  });
  assert.deepEqual(defaulted.marketSymbols, [...DEFAULT_MARKET_SYMBOLS]);
  assert.equal(defaulted.calendarDisplayMode, 'editorial-focus');
  assert.equal(defaulted.issDisplayMode, 'silent-until-pass');
  assert.equal(defaulted.issPrePassNotice, true);
  assert.equal(defaulted.issShowTelemetryDetails, false);
  assert.equal(defaulted.haDisplayMode, 'always');
  assert.equal(defaulted.haMaxVitals, 5);
  assert.equal(defaulted.proxmoxDisplayMode, 'alerts-only');
  assert.deepEqual(defaulted.proxmoxMetrics, ['cpu', 'ram', 'vms', 'storage']);
  assert.equal(defaulted.proxmoxWarnThresholdPct, 85);
  assert.equal(defaulted.features.showProxmoxVitals, false);
  assert.equal(
    DisplayProfileSchema.parse({ ...defaulted, calendarDisplayMode: 'horizon-ribbon' })
      .calendarDisplayMode,
    'horizon-ribbon'
  );
  assert.equal(
    DisplayProfileSchema.parse({ ...defaulted, issDisplayMode: 'celestial-orb' })
      .issDisplayMode,
    'celestial-orb'
  );

  assert.equal(
    DisplayProfileSchema.safeParse({ ...profile, marketSymbols: ['BAD SYMBOL!'] }).success,
    false
  );

  const patch = UpdateApiIntegrationsInputSchema.parse({
    weather: { provider: 'noaa-nws', apiKey: 'owm-secret-1234', baseUrl: '' },
    finance: { provider: 'schwab-td', baseUrl: 'https://api.schwabapi.com' },
    crypto: { provider: 'coinbase', apiKey: 'cb-key-5544' },
    homeAssistant: {
      enabled: true,
      baseUrl: 'http://homeassistant.local:8123',
      token: 'ha-token-4321',
      entities: 'sensor.rack_temp, sensor.ups_load'
    },
    proxmox: {
      enabled: true,
      baseUrl: 'https://192.168.1.10:8006',
      nodeName: 'pve',
      tokenId: 'atrium@pam!readonly',
      tokenSecret: 'pve-secret-6789',
      allowSelfSignedTls: true
    }
  });
  assert.equal(patch.weather?.provider, 'noaa-nws');
  assert.equal(patch.finance?.provider, 'schwab-td');
  assert.equal(patch.crypto?.provider, 'coinbase');
  assert.equal(patch.homeAssistant?.enabled, true);
  assert.equal(patch.proxmox?.nodeName, 'pve');

  // Verify broad top-name coverage across weather, finance, and crypto
  for (const w of ['open-meteo', 'noaa-nws', 'tempest', 'ambient-weather', 'tomorrow-io'] as const) {
    assert.equal(UpdateApiIntegrationsInputSchema.parse({ weather: { provider: w } }).weather?.provider, w);
  }
  for (const f of ['msn', 'yahoo', 'robinhood', 'schwab-td', 'coinbase', 'coinmarketcap', 'coingecko', 'gemini'] as const) {
    assert.equal(UpdateApiIntegrationsInputSchema.parse({ finance: { provider: f } }).finance?.provider, f);
  }
  for (const c of ['same-as-finance', 'coinbase', 'gemini', 'kraken', 'binance', 'coinmarketcap', 'coingecko'] as const) {
    assert.equal(UpdateApiIntegrationsInputSchema.parse({ crypto: { provider: c } }).crypto?.provider, c);
  }

  assert.equal(
    UpdateApiIntegrationsInputSchema.safeParse({
      finance: { baseUrl: 'ftp://invalid.local' }
    }).success,
    false
  );
  assert.equal(
    UpdateApiIntegrationsInputSchema.safeParse({
      proxmox: { baseUrl: 'javascript:alert(1)' }
    }).success,
    false
  );

  const status = ApiIntegrationsStatusSchema.parse({
    weather: {
      provider: 'open-meteo',
      baseUrl: '',
      hasApiKey: false,
      apiKeyMasked: null,
      keySource: 'none'
    },
    finance: {
      provider: 'schwab-td',
      baseUrl: '',
      hasApiKey: true,
      apiKeyMasked: '••••1234',
      keySource: 'saved'
    },
    crypto: {
      provider: 'coinbase',
      baseUrl: '',
      hasApiKey: true,
      apiKeyMasked: '••••5544',
      keySource: 'saved'
    },
    homeAssistant: {
      enabled: true,
      baseUrl: 'http://homeassistant.local:8123',
      hasToken: true,
      tokenMasked: '••••4321',
      tokenSource: 'saved',
      entities: 'sensor.rack_temp'
    },
    proxmox: {
      enabled: true,
      baseUrl: 'https://192.168.1.10:8006',
      nodeName: 'pve',
      tokenId: 'atrium@pam!readonly',
      hasTokenSecret: true,
      tokenSecretMasked: '••••6789',
      tokenSource: 'saved',
      allowSelfSignedTls: true
    },
    spotify: {
      enabled: true,
      playlistUrl: DEFAULT_SPOTIFY_PLAYLIST_URL,
      embedCompact: true,
      clientId: 'sp-client-demo',
      hasClientSecret: true,
      clientSecretMasked: '••••2468',
      secretSource: 'saved'
    },
    calendar: {
      feeds: [
        {
          id: 'cal-lake',
          name: 'Lakehouse',
          urlMasked: 'https://calendar.google.com/••••/basic.ics',
          hasUrl: true,
          enabled: true
        }
      ]
    },
    iss: {
      mode: 'live',
      minPassElevDeg: 10
    },
    updatedAt: '2026-12-24T06:00:00Z'
  });
  assert.equal(status.finance.apiKeyMasked, '••••1234');
  assert.equal(status.crypto.apiKeyMasked, '••••5544');
  assert.equal(status.homeAssistant.tokenMasked, '••••4321');
  assert.equal(status.proxmox.tokenSecretMasked, '••••6789');
  assert.equal(status.spotify.clientSecretMasked, '••••2468');
});

test('parseSpotifyResource handles URLs, locale paths, URIs, and rejects invalid inputs', () => {
  const fromUrl = parseSpotifyResource(
    'https://open.spotify.com/playlist/3jiPmIT4RugR8TPhli5Obk?si=22d007e309134d4f'
  );
  assert.equal(fromUrl?.type, 'playlist');
  assert.equal(fromUrl?.id, '3jiPmIT4RugR8TPhli5Obk');
  assert.equal(
    fromUrl?.embedUrl,
    'https://open.spotify.com/embed/playlist/3jiPmIT4RugR8TPhli5Obk?utm_source=generator&theme=0'
  );

  const fromLocale = parseSpotifyResource(
    'https://open.spotify.com/intl-es/album/4aawyAB9vmqN3uQ7FjRGTy'
  );
  assert.equal(fromLocale?.type, 'album');
  assert.equal(fromLocale?.id, '4aawyAB9vmqN3uQ7FjRGTy');

  const fromUri = parseSpotifyResource('spotify:track:11dFghVXANMlKmJXsNCbNl');
  assert.equal(fromUri?.type, 'track');
  assert.equal(fromUri?.id, '11dFghVXANMlKmJXsNCbNl');

  assert.equal(parseSpotifyResource('https://example.com/playlist/3jiPmIT4RugR8TPhli5Obk'), null);
  assert.equal(parseSpotifyResource('not a url'), null);
  assert.equal(ProfileFeaturesSchema.parse({}).showSpotify, false);
});

test('SecurityCameraSchema and UpsertSecurityCameraInputSchema enforce URLs and TTL bounds', () => {
  const cam = SecurityCameraSchema.parse({
    id: 'cam-dock',
    name: 'Dock Approach',
    provider: 'go2rtc',
    streamType: 'webrtc',
    streamUrl: 'http://192.168.1.50:1984/stream.html?src=dock',
    hasCredentials: true,
    credentialsMasked: '••••7788',
    defaultTtlSeconds: 45,
    motionTriggerTopic: 'binary_sensor.dock_motion',
    enabled: true,
    updatedAt: '2026-12-24T06:00:00Z'
  });
  assert.equal(cam.id, 'cam-dock');
  assert.equal(cam.credentialsMasked, '••••7788');

  assert.equal(
    UpsertSecurityCameraInputSchema.parse({
      streamUrl: 'rtsp://192.168.1.20:554/stream1',
      defaultTtlSeconds: 30
    }).streamUrl,
    'rtsp://192.168.1.20:554/stream1'
  );

  // Reject dangerous or unsupported schemes and out-of-range TTLs
  assert.equal(
    UpsertSecurityCameraInputSchema.safeParse({
      streamUrl: 'javascript:alert(1)'
    }).success,
    false
  );
  assert.equal(
    UpsertSecurityCameraInputSchema.safeParse({
      streamUrl: 'ftp://192.168.1.10/cam'
    }).success,
    false
  );
  assert.equal(
    UpsertSecurityCameraInputSchema.safeParse({
      defaultTtlSeconds: 999
    }).success,
    false
  );
});

test('parseIcsEvents unfolds lines, expands weekly RRULE, skips CANCELLED, and handles all-day dates', () => {
  const nowMs = Date.parse('2026-12-24T12:00:00Z');
  const sampleIcs = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'BEGIN:VEVENT',
    'UID:evt-1',
    'SUMMARY:Board Sync\\, Q1',
    'LOCATION:Main Study',
    'DESCRIPTION:Line one',
    ' folded line two\\nnext',
    'DTSTART:20261224T150000Z',
    'DTEND:20261224T160000Z',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:evt-cancel',
    'SUMMARY:Cancelled Meeting',
    'STATUS:CANCELLED',
    'DTSTART:20261224T170000Z',
    'DTEND:20261224T180000Z',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:evt-allday',
    'SUMMARY:Dock Inspection',
    'DTSTART;VALUE=DATE:20261226',
    'END:VEVENT',
    'BEGIN:VEVENT',
    'UID:evt-weekly',
    'SUMMARY:Backup Check',
    'DTSTART:20261218T140000Z',
    'DTEND:20261218T143000Z',
    'RRULE:FREQ=WEEKLY',
    'END:VEVENT',
    'END:VCALENDAR'
  ].join('\r\n');

  const events = parseIcsEvents(sampleIcs, {
    calendarName: 'Homelab',
    nowMs,
    lookaheadDays: 7
  });

  assert.equal(events.some((e) => e.title === 'Cancelled Meeting'), false);
  const board = events.find((e) => e.title === 'Board Sync, Q1');
  assert.ok(board);
  assert.equal(board.location, 'Main Study');
  assert.equal(board.description, 'Line onefolded line two\nnext');

  const weekly = events.find((e) => e.title === 'Backup Check');
  assert.ok(weekly);
  assert.equal(weekly.startIso, '2026-12-25T14:00:00.000Z');

  const allDay = events.find((e) => e.title === 'Dock Inspection');
  assert.ok(allDay);
  assert.equal(allDay.allDay, true);
});

test('computeIssObserverMetrics accurately reports overhead pass vs far-side horizon', () => {
  const zenith = computeIssObserverMetrics(25.7617, -80.1918, 25.7617, -80.1918, 420);
  assert.equal(zenith.elevationDeg, 90);
  assert.equal(zenith.overhead, true);
  assert.ok(zenith.distanceMi > 240 && zenith.distanceMi < 280);

  const farSide = computeIssObserverMetrics(25.7617, -80.1918, -25.7617, 99.8082, 420);
  assert.ok(farSide.elevationDeg < 0);
  assert.equal(farSide.overhead, false);
});
