import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('../.skills/playwright/node_modules/playwright');

const PORT = 3099;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const PROOF_DIR = path.resolve(process.cwd(), 'project_details/proof');
const AUDIT_DATA_DIR = path.resolve(PROOF_DIR, '.audit-data');

async function waitForHealth(timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE_URL}/healthz`);
      if (res.ok) return true;
    } catch {
      // Wait for server startup
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server did not become healthy on ${BASE_URL}/healthz`);
}

async function postJson(route, body) {
  const res = await fetch(`${BASE_URL}${route}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Atrium-Surface': 'visual-audit'
    },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    throw new Error(`POST ${route} failed with ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

async function checkOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth,
    scrollH: document.documentElement.scrollHeight,
    innerH: window.innerHeight
  }));
  if (metrics.scrollW > metrics.innerW || metrics.scrollH > metrics.innerH) {
    throw new Error(
      `Overflow detected on ${label}: scroll=${metrics.scrollW}x${metrics.scrollH}, inner=${metrics.innerW}x${metrics.innerH}`
    );
  }
}

async function putJson(route, body) {
  const res = await fetch(`${BASE_URL}${route}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) {
    throw new Error(`PUT ${route} failed with ${res.status}: ${await res.text()}`);
  }
  return res.json();
}

async function checkHorizontalOverflow(page, label) {
  const metrics = await page.evaluate(() => ({
    scrollW: document.documentElement.scrollWidth,
    innerW: window.innerWidth
  }));
  if (metrics.scrollW > metrics.innerW) {
    throw new Error(
      `Horizontal overflow detected on ${label}: scrollW=${metrics.scrollW}, innerW=${metrics.innerW}`
    );
  }
}

async function main() {
  await fs.mkdir(PROOF_DIR, { recursive: true });
  await fs.rm(AUDIT_DATA_DIR, { recursive: true, force: true });

  const server = spawn(process.execPath, ['apps/server/dist/index.js'], {
    env: {
      ...process.env,
      PORT: String(PORT),
      HOST: '127.0.0.1',
      DATA_DIR: AUDIT_DATA_DIR,
      DISPLAY_MODE: 'mock'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let browser;
  const pageErrors = [];
  const consoleErrors = [];

  try {
    await waitForHealth();
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1
    });
    const page = await context.newPage();

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });

    await page.goto(BASE_URL, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);

    // 1. Art Deco Golden Hour (IDLE, normal scenery)
    await putJson('/api/profiles/default', { sceneryMode: 'normal' });
    await postJson('/api/sim/preset', { preset: 'art-deco-golden-hour' });
    await postJson('/api/capabilities/trigger_overlay', { mode: 'clear' });
    await page.waitForTimeout(1600);
    await checkOverflow(page, 'art-deco-golden-hour-idle');
    await page.screenshot({
      path: path.join(PROOF_DIR, 'art-deco-golden-hour-idle.png'),
      fullPage: false
    });

    // 1b. Art Deco Golden Hour (skibide scenery: richer clouds, god-rays, birds, smoke, water reflections)
    await putJson('/api/profiles/default', { sceneryMode: 'skibide' });
    await postJson('/api/sim/preset', { preset: 'art-deco-golden-hour' });
    await page.waitForTimeout(2200);
    await checkOverflow(page, 'skibide-golden-hour');
    await page.screenshot({
      path: path.join(PROOF_DIR, 'skibide-golden-hour.png'),
      fullPage: false
    });

    // 1c. Obsidian Night Storm (skibide scenery: rain ripples, dramatic clouds, warm window reflections)
    await postJson('/api/sim/preset', { preset: 'obsidian-night-storm' });
    await page.waitForTimeout(1800);
    await checkOverflow(page, 'obsidian-night-storm-skibide');
    await page.screenshot({
      path: path.join(PROOF_DIR, 'obsidian-night-storm-skibide.png'),
      fullPage: false
    });

    // 1d. Clear Night Sky + Simulated ISS Overhead Flyover Arc
    await postJson('/api/capabilities/set_theme', { theme: 'obsidian-slate' });
    await postJson('/api/capabilities/simulate_scenario', {
      solarElevationDeg: -14,
      solarTimelapse: false,
      weatherCondition: 'clear'
    });
    await postJson('/api/capabilities/trigger_iss_flyover', { durationSeconds: 30 });
    await page.waitForTimeout(1200);
    await checkOverflow(page, 'iss-overhead-flyover');
    await page.screenshot({
      path: path.join(PROOF_DIR, 'iss-overhead-flyover.png'),
      fullPage: false
    });
    await putJson('/api/profiles/default', { sceneryMode: 'normal' });

    // 2. Midcentury Daylight + Aircraft Event
    await postJson('/api/sim/preset', { preset: 'midcentury-daylight' });
    await postJson('/api/capabilities/trigger_overlay', { mode: 'aircraft' });
    await page.waitForTimeout(1400);
    await checkOverflow(page, 'midcentury-daylight-aircraft');
    await page.screenshot({
      path: path.join(PROOF_DIR, 'midcentury-daylight-aircraft.png'),
      fullPage: false
    });

    // 3. Obsidian Slate Night Storm + Secret Features Overlay
    await postJson('/api/sim/preset', { preset: 'obsidian-night-storm' });
    await postJson('/api/capabilities/show_features', { ttlSeconds: 45 });
    await page.waitForTimeout(1400);
    await checkOverflow(page, 'obsidian-night-storm-features');
    await page.screenshot({
      path: path.join(PROOF_DIR, 'obsidian-night-storm-features.png'),
      fullPage: false
    });

    // 4. Security Camera Override
    await postJson('/api/capabilities/trigger_overlay', {
      mode: 'security',
      ttlSeconds: 30
    });
    await page.waitForTimeout(1400);
    await checkOverflow(page, 'security-camera-override');
    await page.screenshot({
      path: path.join(PROOF_DIR, 'security-camera-override.png'),
      fullPage: false
    });

    // 5. Obsidian Slate Daylight (verifies green accent minimum contrast on bright sky)
    await postJson('/api/capabilities/trigger_overlay', { mode: 'clear' });
    await postJson('/api/capabilities/set_theme', { theme: 'obsidian-slate' });
    await postJson('/api/capabilities/simulate_scenario', {
      solarElevationDeg: 42,
      solarTimelapse: false,
      weatherCondition: 'partly-cloudy'
    });
    await page.waitForTimeout(1400);
    await checkOverflow(page, 'obsidian-daylight-idle');
    await page.screenshot({
      path: path.join(PROOF_DIR, 'obsidian-daylight-idle.png'),
      fullPage: false
    });

    // 6. Dual Location Ops profile (?profile=dual-ops) + multiple severe alerts (rotation badge 1 / 2) + Aircraft Event
    await postJson('/api/sim/preset', { preset: 'art-deco-golden-hour' });
    await postJson('/api/capabilities/trigger_overlay', { mode: 'aircraft' });
    await postJson('/api/capabilities/trigger_severe_alert', {
      action: 'trigger',
      preset: 'tornado-warning',
      locationTarget: 'primary',
      durationMinutes: 45
    });
    await postJson('/api/capabilities/trigger_severe_alert', {
      action: 'trigger',
      preset: 'tornado-watch',
      locationTarget: 'primary',
      durationMinutes: 120
    });
    await page.goto(`${BASE_URL}/?profile=dual-ops`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await checkOverflow(page, 'dual-location-tornado-warning');
    const dualAlertCount = await page.locator('[role="alert"]').count();
    const dualAlertText = await page.locator('[role="alert"]').innerText();
    const dualAircraftCount = await page.locator('section[aria-label="Overhead aircraft telemetry"]').count();
    if (dualAlertCount !== 1 || dualAircraftCount !== 1 || !dualAlertText.includes('1 / 2')) {
      throw new Error(
        `Expected dual-ops to show rotating alert (1 / 2) & aircraft overlay (alert=${dualAlertCount}, aircraft=${dualAircraftCount}, text=${JSON.stringify(dualAlertText)})`
      );
    }
    await page.screenshot({
      path: path.join(PROOF_DIR, 'dual-location-tornado-warning.png'),
      fullPage: false
    });

    // 7. Regression check: trigger_severe_alert with profileId='default' & enableOptIn=true shows on '/'
    await postJson('/api/capabilities/trigger_severe_alert', {
      action: 'trigger',
      preset: 'tornado-warning',
      locationTarget: 'primary',
      durationMinutes: 45,
      profileId: 'default',
      enableOptIn: true
    });
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const defaultAlertCount = await page.locator('[role="alert"]').count();
    if (defaultAlertCount !== 1) {
      throw new Error(
        `Regression: expected Tornado Warning alert on '/' after enableOptIn for default profile, got ${defaultAlertCount}`
      );
    }

    // 8. Quiet Minimal profile (?profile=quiet-minimal) with SAME server warning & aircraft active
    await page.goto(`${BASE_URL}/?profile=quiet-minimal`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await checkOverflow(page, 'profile-quiet-minimal');
    const quietChecks = {
      alert: await page.locator('[role="alert"]').count(),
      aircraft: await page.locator('section[aria-label="Overhead aircraft telemetry"]').count(),
      vitals: await page.locator('aside[aria-label="Home Assistant telemetry"]').count(),
      ticker: await page.locator('[aria-label="Market ticker"]').count(),
      h1: await page.locator('h1').count()
    };
    if (
      quietChecks.alert !== 0 ||
      quietChecks.aircraft !== 0 ||
      quietChecks.vitals !== 0 ||
      quietChecks.ticker !== 0 ||
      quietChecks.h1 !== 1
    ) {
      throw new Error(
        `Per-device profile isolation failed on quiet-minimal: ${JSON.stringify(quietChecks)}`
      );
    }
    await page.screenshot({
      path: path.join(PROOF_DIR, 'profile-quiet-minimal.png'),
      fullPage: false
    });

    // 8. Dedicated /settings Profile & Feature Toggles Admin Console (with Motion Trigger, Combobox, City Search, and X Close verification)
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(400);
    const settingsTrigger = page.locator('[aria-label="Open display settings"]');
    const initialOpacity = await settingsTrigger.evaluate((el) => getComputedStyle(el).opacity);
    if (initialOpacity !== '0') {
      throw new Error(`Expected Settings trigger hidden on idle load, got opacity=${initialOpacity}`);
    }
    // Simulate sustained deliberate pointer motion > 1.1s
    for (let step = 0; step <= 11; step += 1) {
      await page.mouse.move(400 + step * 45, 420 + (step % 3) * 18);
      await page.waitForTimeout(120);
    }
    await page.waitForTimeout(550);
    const revealedOpacity = await settingsTrigger.evaluate((el) => getComputedStyle(el).opacity);
    if (Number(revealedOpacity) < 0.9) {
      throw new Error(`Expected Settings trigger illuminated after sustained motion, got opacity=${revealedOpacity}`);
    }
    await settingsTrigger.click();
    await page.waitForURL(`${BASE_URL}/settings`);
    await page.waitForTimeout(600);
    await checkHorizontalOverflow(page, 'settings-gui');
    const closeBtn = page.locator('[aria-label="Close settings and return to kiosk"]');
    if ((await closeBtn.count()) !== 1) {
      throw new Error('Missing X close button on /settings header');
    }
    const saveBtnCount = await page.getByRole('button', { name: /save profile/i }).count();
    if (saveBtnCount !== 0) {
      throw new Error(`Expected zero SAVE PROFILE buttons on /settings, found ${saveBtnCount}`);
    }
    const profileBox = page.locator('[role="combobox"][aria-label="Display profile"]');
    if ((await profileBox.count()) !== 1) {
      throw new Error(`Expected 1 Display profile combobox on /settings, got ${await profileBox.count()}`);
    }
    await profileBox.click();
    await page.waitForSelector('[role="listbox"]');
    await profileBox.fill('quiet');
    const quietFilteredCount = await page.locator('[role="option"]').count();
    if (quietFilteredCount < 1 || quietFilteredCount > 2) {
      throw new Error(`Unexpected filtered option count for 'quiet': ${quietFilteredCount}`);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);

    // Test Secondary Location City Search resolution
    const secCityBox = page.locator('[role="combobox"][aria-label="Secondary location city search"]');
    await secCityBox.fill('Duluth, MN');
    await page.waitForSelector('[role="listbox"][aria-label="Secondary location city search results"]');
    await page.locator('[role="listbox"][aria-label="Secondary location city search results"] [role="option"]').first().click();
    await page.waitForTimeout(500);

    // Test adding custom watchlist symbol TSLA and persisting masked Finance API key
    const symInput = page.locator('[aria-label="Add custom market symbol"]');
    await symInput.fill('TSLA');
    await symInput.press('Enter');
    await page.waitForTimeout(400);
    const profilesRes = await (await fetch(`${BASE_URL}/api/profiles`)).json();
    const defProfile = profilesRes.profiles.find((p) => p.id === 'default');
    if (!defProfile || !defProfile.marketSymbols.includes('TSLA')) {
      throw new Error(`Expected custom symbol TSLA persisted on default profile, got: ${JSON.stringify(defProfile?.marketSymbols)}`);
    }

    const finProvider = page.locator('[aria-label="Finance API provider"]');
    await finProvider.selectOption('schwab-td');
    await page.waitForTimeout(300);

    const finKeyInput = page.locator('[aria-label="Finance API key"]');
    await finKeyInput.fill('test-key-9876');
    await finKeyInput.blur();
    await page.waitForTimeout(400);

    const cryptoProvider = page.locator('[aria-label="Crypto API provider"]');
    await cryptoProvider.selectOption('coinbase');
    await page.waitForTimeout(300);

    const cryptoKeyInput = page.locator('[aria-label="Crypto API key"]');
    await cryptoKeyInput.fill('cb-secret-5544');
    await cryptoKeyInput.blur();
    await page.waitForTimeout(500);

    const rawStateText = await (await fetch(`${BASE_URL}/api/state`)).text();
    if (rawStateText.includes('test-key-9876') || rawStateText.includes('cb-secret-5544')) {
      throw new Error('SECURITY VIOLATION: raw API key leaked in /api/state!');
    }
    const stateJson = JSON.parse(rawStateText);
    if (
      stateJson.integrations?.finance?.provider !== 'schwab-td' ||
      stateJson.integrations?.finance?.hasApiKey !== true ||
      stateJson.integrations?.finance?.apiKeyMasked !== '••••9876' ||
      stateJson.integrations?.crypto?.provider !== 'coinbase' ||
      stateJson.integrations?.crypto?.hasApiKey !== true ||
      stateJson.integrations?.crypto?.apiKeyMasked !== '••••5544'
    ) {
      throw new Error(
        `Unexpected masked API integration status: ${JSON.stringify(stateJson.integrations)}`
      );
    }

    // Test adding custom security camera with masked credentials
    await page.locator('[aria-label="New camera name"]').fill('Boathouse Pier');
    await page.locator('[aria-label="New camera provider"]').selectOption('go2rtc');
    await page.locator('[aria-label="New camera stream type"]').selectOption('webrtc');
    await page.locator('[aria-label="New camera stream URL"]').fill('http://192.168.1.50:1984/stream.html?src=boathouse');
    await page.locator('[aria-label="New camera credentials"]').fill('cam-pass-7788');
    await page.getByRole('button', { name: 'ADD CAMERA' }).click();
    await page.waitForTimeout(500);

    const camStateRaw = await (await fetch(`${BASE_URL}/api/state`)).text();
    if (camStateRaw.includes('cam-pass-7788')) {
      throw new Error('SECURITY VIOLATION: raw camera credentials leaked in /api/state!');
    }
    const camStateJson = JSON.parse(camStateRaw);
    const addedCam = camStateJson.cameras?.find((c) => c.id === 'boathouse-pier');
    if (!addedCam || addedCam.credentialsMasked !== '••••7788') {
      throw new Error(`Expected boathouse-pier camera with masked creds, got: ${JSON.stringify(camStateJson.cameras)}`);
    }

    // Test Home Assistant & Proxmox VE integrations with masked secrets
    await page.locator('[aria-label="Home Assistant URL"]').fill('http://homeassistant.local:8123');
    await page.locator('[aria-label="Home Assistant URL"]').blur();
    await page.locator('[aria-label="Home Assistant access token"]').fill('ha-longlived-4321');
    await page.locator('[aria-label="Home Assistant access token"]').blur();
    await page.locator('[aria-label="Proxmox URL"]').fill('https://192.168.1.10:8006');
    await page.locator('[aria-label="Proxmox URL"]').blur();
    await page.locator('[aria-label="Proxmox node name"]').fill('pve');
    await page.locator('[aria-label="Proxmox node name"]').blur();
    await page.locator('[aria-label="Proxmox token ID"]').fill('atrium@pam!readonly');
    await page.locator('[aria-label="Proxmox token ID"]').blur();
    await page.locator('[aria-label="Proxmox token secret"]').fill('pve-secret-6789');
    await page.locator('[aria-label="Proxmox token secret"]').blur();
    await page.waitForTimeout(600);

    const hlStateRaw = await (await fetch(`${BASE_URL}/api/state`)).text();
    if (hlStateRaw.includes('ha-longlived-4321') || hlStateRaw.includes('pve-secret-6789')) {
      throw new Error('SECURITY VIOLATION: raw Home Assistant or Proxmox secret leaked in /api/state!');
    }
    const hlStateJson = JSON.parse(hlStateRaw);
    if (
      hlStateJson.integrations?.homeAssistant?.tokenMasked !== '••••4321' ||
      hlStateJson.integrations?.proxmox?.tokenSecretMasked !== '••••6789' ||
      hlStateJson.integrations?.proxmox?.nodeName !== 'pve'
    ) {
      throw new Error(
        `Unexpected masked homelab integration status: ${JSON.stringify(hlStateJson.integrations)}`
      );
    }

    // Test Spotify URL, masked client secret, and oEmbed metadata endpoint
    await page.locator('[aria-label="Spotify playlist URL"]').fill('https://open.spotify.com/playlist/3jiPmIT4RugR8TPhli5Obk');
    await page.locator('[aria-label="Spotify playlist URL"]').blur();
    await page.locator('[aria-label="Spotify client ID"]').fill('sp-client-demo');
    await page.locator('[aria-label="Spotify client ID"]').blur();
    await page.locator('[aria-label="Spotify client secret"]').fill('sp-secret-2468');
    await page.locator('[aria-label="Spotify client secret"]').blur();
    await page.waitForTimeout(500);

    const spStateRaw = await (await fetch(`${BASE_URL}/api/state`)).text();
    if (spStateRaw.includes('sp-secret-2468')) {
      throw new Error('SECURITY VIOLATION: raw Spotify client secret leaked in /api/state!');
    }
    const spStateJson = JSON.parse(spStateRaw);
    if (spStateJson.integrations?.spotify?.clientSecretMasked !== '••••2468') {
      throw new Error(`Unexpected masked Spotify status: ${JSON.stringify(spStateJson.integrations?.spotify)}`);
    }
    const spMetaRes = await (await fetch(`${BASE_URL}/api/spotify/metadata`)).json();
    if (!spMetaRes?.metadata?.embedUrl?.startsWith('https://open.spotify.com/embed/')) {
      throw new Error(`Unexpected Spotify metadata response: ${JSON.stringify(spMetaRes)}`);
    }

    // Test private ICS calendar feed masking
    await page.locator('[aria-label="New calendar feed name"]').fill('Lakehouse Calendar');
    await page.locator('[aria-label="New calendar ICS URL"]').fill('https://calendar.google.com/calendar/ical/private-token-9988/basic.ics');
    await page.getByRole('button', { name: 'ADD FEED' }).click();
    await page.waitForTimeout(600);
    const calStateRaw = await (await fetch(`${BASE_URL}/api/state`)).text();
    if (calStateRaw.includes('private-token-9988')) {
      throw new Error('SECURITY VIOLATION: raw private ICS URL token leaked in /api/state!');
    }
    const calStateJson = JSON.parse(calStateRaw);
    if (!calStateJson.integrations?.calendar?.feeds?.some((f) => f.name === 'Lakehouse Calendar')) {
      throw new Error(`Expected Lakehouse Calendar feed in state, got: ${JSON.stringify(calStateJson.integrations?.calendar)}`);
    }

    await page.screenshot({
      path: path.join(PROOF_DIR, 'settings-gui.png'),
      fullPage: true
    });

    // Verify X close button stays floating near top of viewport after scrolling down
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(200);
    const closeRect = await closeBtn.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return { top: r.top, right: r.right, width: r.width, height: r.height };
    });
    if (closeRect.top < 0 || closeRect.top > 48) {
      throw new Error(
        `Expected floating X close button pinned near top after scrolling, got top=${closeRect.top}`
      );
    }

    // Click X close button to verify clean return to kiosk
    await closeBtn.click();
    await page.waitForURL(`${BASE_URL}/`);

    if (pageErrors.length > 0 || consoleErrors.length > 0) {
      throw new Error(
        `Runtime errors detected.\nPage errors: ${JSON.stringify(pageErrors)}\nConsole errors: ${JSON.stringify(consoleErrors)}`
      );
    }

    console.log('Visual audit PASSED: 11 screenshots saved to project_details/proof/');
  } finally {
    if (browser) {
      await browser.close();
    }
    server.kill('SIGTERM');
    await fs.rm(AUDIT_DATA_DIR, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Visual audit FAILED:', err);
  process.exit(1);
});
