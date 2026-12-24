# Living Operational Page Map and Blast Radius Runbook

**Last Updated Release:** `v0.1.0`
**Disclosure Tier:** `public-safe`
**Note on Public Repositories:** Under `public-safe`, omit internal IPs, private hostnames, customer identifiers, org slugs, internal dashboards, and credential values. Place restricted internal topology notes in a gitignored `page-map.local.md` overlay.

## 1. Application Overview

THEE Lakehouse Atrium is a zero input ambient dashboard designed for a 27 inch 16:9 rack mounted monitor. A single Fastify backend serves the Vite React 19 kiosk frontend, runs continuous solar geometry and telemetry simulation, manages server side masked integrations and multi device profiles, broadcasts state updates over WebSocket, and hosts a shared Zod Capability Core prepared for WLED emulation, MCP, ACP, and Hybrid Telegram control surfaces.

```mermaid
flowchart LR
    K["Kiosk Browser (16:9)"] -->|"HTTP and WS /ws/display"| S["Atrium Fastify Server"]
    CFG["Settings Console (/settings)"] -->|"PUT /api/settings, /api/profiles, /api/integrations, /api/cameras"| S
    DEV["Operator Dev Drawer (?sim=1)"] -->|"POST /api/capabilities/:id"| S
    S -->|"Read and Persist"| D["Data Volume (JSON Stores)"]
    S -->|"Masked Outbound Connectors"| EXT["Weather, Markets, HA, Proxmox, ICS, ISS, Spotify"]
    S -.->|"Phase 3: Planned"| WLED["WLED Emulation Surface"]
    S -.->|"Phase 3: Planned"| AW["AgentWire (MCP, ACP, Telegram)"]
```

## 2. Page and Surface Inventory

| Surface or Route | Purpose and User Job | Access Tier | Upstream Dependencies | Capture Slot |
| :--- | :--- | :--- | :--- | :--- |
| `/` | Ambient kiosk viewport with borderless horizon split, Living Scenery Canvas 2D sky, weather, telemetry, market ticker, and state machine overlays | Local Display | `Atrium Server`, `WebSocket /ws/display` | `main` |
| `/settings` | Instant auto save configuration console with floating close button across 12 sections for profiles, locations, alerts, markets, APIs, homelab, calendar, ISS, Spotify, cameras, and appearance | Local Operator | `Atrium Server`, `/api/settings`, `/api/profiles`, `/api/integrations`, `/api/cameras` | `settings` |
| `/?sim=1` | Kiosk viewport with interactive dev simulation drawer for themes, scenery intensity, solar elevation, weather, aircraft, Spotify deck, ISS flyover, and horizon uploads | Local Operator | `Atrium Server`, `POST /api/capabilities/:id`, `POST /api/horizon/upload` | `sim` |
| `/healthz` | Service health, uptime, active mode, and surface readiness status | Local Health Probe | `Atrium Server` | `probe` |
| `/api/state` | Full JSON snapshot of display state, weather, dual locations, solar position, markets, HA and Proxmox vitals, calendar, ISS, masked integrations, and active overlay | Local API | `Atrium Store` | `api` |
| `/api/settings` | Read and persist active device settings and profile preferences | Local API | `Atrium Store`, `Data Volume` | `api` |
| `/api/profiles` | List, create, update, and delete named display profiles for multi display management | Local API | `Atrium Store`, `Data Volume` | `api` |
| `/api/integrations` | Read masked integration status and persist provider credentials server side | Local Operator API | `Atrium Store`, `Data Volume` | `api` |
| `/api/integrations/test` | Probe live Home Assistant or Proxmox VE connectivity using configured credentials | Local Operator API | `Home Assistant`, `Proxmox VE` | `api` |
| `/api/cameras` | List masked camera entries and perform CRUD management for security camera overrides | Local Operator API | `Atrium Store`, `Data Volume` | `api` |
| `/api/geocode` | Resolve city name queries into latitude, longitude, and timezone metadata for primary and secondary locations | Local API | `Weather Provider` | `api` |
| `/api/spotify/metadata` | Retrieve cached Spotify oEmbed title, artist, and cover metadata for the persistent audio deck | Local API | `Spotify Embed` | `api` |
| `/api/capabilities` | Registry listing of available canonical capabilities with metadata and risk tiers | Local API | `CapabilityRegistry` | `api` |
| `/api/capabilities/:id` | Execute validated capability command against the live store | Local API | `CapabilityRegistry`, `Atrium Store` | `api` |
| `/api/horizon/upload` | Validate and persist custom architectural horizon SVG path or silhouette image | Local API | `Data Volume` | `api` |
| `/ws/display` | Real time WebSocket push feed transmitting masked snapshots on state change and 1s tick | Local Display | `Atrium Store` | `stream` |

## 3. Connections and Integration Registry

| Component | Direction and Protocol | Data Exchanged | Config Key | Criticality |
| :--- | :--- | :--- | :--- | :--- |
| `Data Volume` | Local filesystem JSON | Persisted `horizon.json`, `settings.json`, `profiles.json`, `integrations.json`, `cameras.json` | `DATA_DIR` | `P1 Degraded` |
| `Weather Provider` | Outbound HTTPS (mock default in v0.1) | Current weather, dual locations, forecasts, severe alerts, city geocoding | `WEATHER_PROVIDER`, `WEATHER_API_KEY`, `WEATHER_API_URL` | `P1 Degraded` |
| `Home Assistant` | Bidirectional WebSocket or REST (mock default in v0.1) | Numeric vitals, anomaly states, motion triggers | `HA_PROVIDER`, `HA_URL`, `HA_TOKEN`, `HA_ENTITIES` | `P1 Degraded` |
| `Proxmox VE` | Outbound HTTPS API with optional self signed TLS (mock default in v0.1) | Cluster node CPU, memory, storage, uptime, and alert status | `PROXMOX_URL`, `PROXMOX_NODE`, `PROXMOX_TOKEN_ID`, `PROXMOX_TOKEN_SECRET`, `PROXMOX_ALLOW_SELF_SIGNED` | `P1 Degraded` |
| `Flight Geofence` | Inbound ADS B or API (mock default in v0.1) | Aircraft callsign, altitude, speed, route, position | `FLIGHT_PROVIDER`, `FLIGHT_GEOFENCE_NM` | `P1 Degraded` |
| `Market Feed` | Outbound cached HTTPS (mock default in v0.1) | Stock and crypto quotes, 24h deltas, custom watchlist symbols | `MARKET_PROVIDER`, `FINANCE_API_KEY`, `FINANCE_API_URL`, `CRYPTO_PROVIDER`, `CRYPTO_API_KEY`, `CRYPTO_API_URL`, `MARKET_ALERT_THRESHOLD_PCT` | `P2 Optional` |
| `Camera Stream` | Low latency WebRTC, HLS, MJPEG, or Snapshot (mock default in v0.1) | Motion triggered camera feed frames | `CAMERA_PROVIDER`, `GO2RTC_URL` | `P1 Degraded` |
| `Calendar ICS Feeds` | Outbound cached HTTPS or `webcal` | RFC 5545 `VEVENT` agenda items with RRULE expansion | Configured via `/settings` masked feed store | `P2 Optional` |
| `ISS Tracker` | Outbound cached HTTPS with local orbital fallback | Real time orbital latitude, longitude, elevation, and pass predictions | Keyless public API with simulation fallback | `P2 Optional` |
| `Spotify Embed` | Outbound HTTPS oEmbed and persistent iframe | Playlist or track metadata and embedded audio playback | `SPOTIFY_PLAYLIST_URL`, `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET` | `P2 Optional` |
| `WLED Emulation` | Inbound HTTP and WS (Phase 3) | Dimming, power, accent RGB, theme preset | `WLED_ENABLED`, `WLED_DEVICE_NAME` | `P2 Optional` |
| `AgentWire Surfaces` | MCP HTTP/stdio, ACP JSON RPC, Telegram (Phase 3) | Validated capability invocations and state reads | `MCP_AUTH_TOKEN`, `TELEGRAM_BOT_TOKEN`, `LLM_API_KEY` | `P2 Optional` |

## 4. Blast Radius and Failure Matrix

| Component | Affected Pages and Flows | User Visible Symptom | Data and Integrity Risk | Graceful Degradation |
| :--- | :--- | :--- | :--- | :--- |
| `Data Volume` | `/api/horizon/upload`, `/api/settings`, `/api/profiles`, `/api/integrations`, `/api/cameras` | Persistence writes return error; display retains in memory state or default lakehouse horizon | None; default generic lakehouse and base profile remain intact | Fallback automatically to `generic-lakehouse` SVG and in memory defaults |
| `Weather Provider` | Sky canvas, temperature whisper, dual locations, `/api/geocode` | Stale atmospheric telemetry retained with older timestamp; city search returns empty results | None | Hold last valid snapshot until next successful poll or keep manual coordinates |
| `Home Assistant` | Top right vitals, security motion alerts, `/api/integrations/test` | Vitals hold last state; anomaly dots muted; connection test reports unreachable | None | Continue ambient weather and clock without interruption |
| `Proxmox VE` | Homelab cluster vitals modes and `/api/integrations/test` | Cluster node metrics pause or hide in `alerts-only` mode; connection test returns error | None | Display continues ambient mode and Home Assistant vitals uninterrupted |
| `Flight Geofence` | `AIRCRAFT_EVENT` overlay | Receiver indicator dims; no aircraft callouts triggered | None | Remain cleanly in `IDLE` ambient mode |
| `Market Feed` | Bottom 10 percent baseline ticker | Baseline cross fade pauses on last cached quotes | None | Hide stale quotes if cache exceeds limit |
| `Camera Stream` | `SECURITY_EVENT` viewport and `/api/cameras` | Overlay renders unavailable frame message and countdown still completes | None | Auto dissolve back to prior state when TTL expires |
| `Calendar ICS Feeds` | Calendar editorial focus, horizon ribbon, or spacious list | Agenda panel hides or falls back to cached/mock events | None | Ambient dashboard remains unaffected |
| `ISS Tracker` | ISS orbital arc and celestial whisper | Orbital readout falls back to deterministic local orbital simulation | None | Ambient sky remains smooth and uncluttered |
| `Spotify Embed` | Persistent audio dock and player modal | oEmbed preview shows fallback title; iframe waits for connectivity | None | Ambient visuals continue without blocking |
| `WLED Emulation` | Automated schedule pushes | Manual themes remain active | None | Local solar interpolation continues uninterrupted |
| `AgentWire Surfaces` | Remote MCP, ACP, and Telegram triggers | Remote commands unreachable | None | Kiosk display remains autonomous |

## 5. Validation and Health Probes

* **`Atrium Server`:** Request `GET /healthz` against the active local server port; expect `200 OK` with JSON `{ "status": "ok" }`.
* **`State Snapshot`:** Request `GET /api/state`; expect `200 OK` containing `theme`, `solar`, `weather`, `horizon`, `integrations`, and `overlay` with all secrets masked.
* **`Capability Dispatch`:** Post `{}` to `/api/capabilities/get_display_state`; expect `200 OK` with `{ "ok": true }`.
* **`Core Unit Tests`:** Run `pnpm test` to execute all `@lakehouse/core` schema, solar, contrast, alert, ICS, ISS, Spotify, and capability tests.
* **`Kiosk Render and Secret Leak Check`:** Run `node tests/visual-audit.mjs` to capture 1920x1080 views and assert zero page errors, zero scroll overflow, and zero raw secret leaks.

## 6. Degraded Mode Navigation and Recovery

* **Immediate Workarounds and Bypasses:**
  * Run with `DISPLAY_MODE=mock` and individual provider keys set to `mock` to isolate external network or credential failures cleanly.
  * If custom horizon artwork renders poorly, trigger `set_horizon_silhouette` with `mode: "generic-lakehouse"` to restore the default architectural elevation immediately.
  * If dense Calendar, ISS, or Homelab overlays crowd a screen, switch the active profile to quiet defaults (`editorial-focus`, `silent-until-pass`, `alerts-only`) inside `/settings`.
* **Recovery Replay Sequence:**
  1. Confirm `GET /healthz` returns `200 OK`.
  2. Reconnect kiosk WebSocket automatically via client exponential backoff.
  3. Re run `pnpm test`, `pnpm typecheck`, `pnpm build`, and `node tests/visual-audit.mjs` after any corrective change.
* **Rollback Criteria:** Revert to the prior immutable release snapshot if `GET /healthz` fails consistently or the kiosk canvas drops into persistent console errors or scroll overflow.