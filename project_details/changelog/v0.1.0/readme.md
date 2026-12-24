# Release v0.1.0

Initial baseline release of **THEE Lakehouse Atrium**, a zero input luxury ambient dashboard engineered for a 27 inch 16:9 rack mounted monitor running on low power hardware.

## Release Summary

* Initial TypeScript `pnpm` monorepo architecture (`packages/core`, `apps/server`, `apps/web`) with shared Zod schemas, continuous solar geometry engine, priority overlay state machine, and real time WebSocket snapshot streaming.
* Living Scenery HTML5 Canvas 2D engine supporting `minimal`, `normal`, and `skibide` intensity modes with padded feathered offscreen cloud sprites (`destination-in` elliptical masking), staggered gossamer cirrus puffs, crepuscular god rays, branching storm lightning, parallax rain and snow, three layer aerial mountain ridges, swaying pines, reflective lake water, woodsmoke, bird flocks, shoreline fireflies, and shooting stars.
* Adaptive WCAG luminosity contrast engine applying subtle text glow on darker backgrounds and shadow depth on brighter backgrounds so weather, clock, and telemetry stay crisp across dawn, daylight, golden hour, and night.
* Dual location weather support with city name geocoding, automatic sunrise and sunset swap countdown, conditional multi day rain outlook, and periodic rotation across multiple active severe weather banners.
* Borderless locked CSS Grid market ticker with clipped per digit odometer rolls, CSS native `oklch` color flash cues, staggered single symbol drift, MOVER alert toggle, and per profile custom watchlists.
* Multi device Display Profiles selectable via a searchable combo box plus an instant auto save `/settings` console with delayed cursor reveal, floating `48x48` close control, and 12 organized configuration sections.
* Server side masked integration storage (`DATA_DIR`) supporting Weather (14 providers), Stocks (23 providers), Crypto (14 providers), Home Assistant, Proxmox VE (with live connection testing and selectable cluster display modes), Calendar ICS feeds (3 luxury presentation modes with RRULE expansion), ISS flyover tracking and orbital sky arc (3 modes), persistent Spotify audio deck (oEmbed metadata with offline fallback), and Security Cameras (WebRTC, HLS, MJPEG, Snapshot, and Mock overlay).
* Node.js 24 native GitHub Actions CI pipeline running `pnpm typecheck`, `pnpm test`, and `pnpm build` on push and pull request events.
* Known bundle note: Vite production bundle `index-*.js` currently logs an informational size notice above 500 kB; runtime passes cleanly with zero errors.

## Visual Showcase

### Primary Ambient Kiosk (`skibide` Golden Hour)

![Primary ambient kiosk view](./demo_main.png)

### Art Deco Golden Hour Idle

![Art Deco golden hour idle view](./demo_splash.png)

### ISS Overhead Flyover Arc

![ISS overhead flyover arc](./demo_final.png)

### Obsidian Night Storm (`skibide`)

![Obsidian night storm view](./obsidian-night-storm-skibide.png)

### Dual Location Severe Alert Banner

![Dual location tornado warning view](./dual-location-tornado-warning.png)

### Instant Auto Save Settings Console

![Settings console view](./settings-gui.png)

## Decisions (Why X over Y)

### DEC-001: TypeScript monorepo with Fastify backend and Vite React 19 kiosk frontend

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-23`
* **Context:** The application ships as one container serving both a 60fps ambient kiosk SPA and multiple control plane surfaces.
* **Chosen:** End to end TypeScript workspace using `pnpm`, Fastify on Node 22+, and Vite with React 19 and Tailwind CSS.
* **Rejected:** Mixing a Go backend with a separate TypeScript frontend, which would duplicate Zod state schemas and complicate SDK sharing.
* **Consequences:**
  * Good, because: Zero schema drift across UI, WebSocket snapshots, REST endpoints, and AgentWire adapters.
  * Bad, because: Node runtime carries slightly higher baseline RAM than a static Go binary.
* **Confirmation:** Run `pnpm typecheck` and `pnpm build` across all workspace packages.
* **Revisit Trigger:** Revisit if container memory usage exceeds 256 MB under sustained kiosk playback.

### DEC-002: HTML5 Canvas 2D and CSS GPU transforms over WebGL shaders

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-23`
* **Context:** Target display hardware is a 27 inch 16:9 monitor driven by a Raspberry Pi running Chromium in kiosk mode with no discrete GPU.
* **Chosen:** Decoupled HTML5 Canvas 2D weather sky with preallocated particle pools plus CSS `oklch()` solar interpolation and GPU composited transforms.
* **Rejected:** Full screen WebGL shader pipelines and Three.js scenes, which increase CPU load and thermal throttling on GPU constrained hardware.
* **Consequences:**
  * Good, because: Predictable 60fps ambient playback, low heat, and crisp tabular numerals.
  * Bad, because: Volumetric lighting effects remain stylized atmospheric layers rather than raymarched shaders.
* **Confirmation:** Verify Canvas 2D playback and 1920x1080 Playwright visual checks.
* **Revisit Trigger:** Revisit if display client moves to hardware with a dedicated GPU.

### DEC-003: AgentWire shared Zod Capability Core with Hybrid Telegram mode

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-23`
* **Context:** The display must be controllable by Home Assistant and WLED schedules, AI agents via MCP and ACP, and remote operators via Telegram without requiring an LLM API key.
* **Chosen:** Define every capability once in `packages/core` using Zod schemas and risk tiers. Support deterministic Telegram commands immediately with optional LLM routing when configured.
* **Rejected:** Hard wiring LLM inference as a mandatory dependency or writing ad hoc handlers separately per protocol.
* **Consequences:**
  * Good, because: Full remote control works at zero token cost out of the box and scales across protocols.
  * Bad, because: Initial core contract design requires strict upfront schema definitions.
* **Confirmation:** Run `pnpm test` to verify `CapabilityRegistry` validation and dispatch behavior.
* **Revisit Trigger:** Revisit if new control surfaces require streaming binary protocols beyond JSON RPC and HTTP.

### DEC-004: Mock first simulation engine with runtime provider toggles

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-23`
* **Context:** Rapid visual iteration on themes, solar elevation transitions, weather regimes, aircraft callouts, security overrides, and the secret features showcase should not depend on live sensors or API keys.
* **Chosen:** Ship a realistic simulation engine inside `apps/server` paired with a dev drawer (`?sim=1` or `Shift+D`) while structuring provider keys in `.env.example`.
* **Rejected:** Connecting directly to live external APIs during initial layout and state machine engineering.
* **Consequences:**
  * Good, because: Deterministic screenshots, instant scenario testing, and zero external secret requirements during development.
  * Bad, because: Live connector integration and error handling remain scheduled for Phase 4.
* **Confirmation:** Capture 1920x1080 states via Playwright against the running mock server.
* **Revisit Trigger:** Revisit as live providers are implemented in Phase 4.

### DEC-005: Server side masked credentials and per device display profiles

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-24`
* **Context:** External integrations and dozens of independent displays require distinct layout toggles without exposing raw tokens to kiosk browsers.
* **Chosen:** Persist integration credentials strictly on the server inside `DATA_DIR` (`integrations.json`, `cameras.json`), return masked values from APIs and WebSockets, and organize toggles into server stored profiles selectable per client.
* **Rejected:** Storing raw API keys in browser `localStorage` or broadcasting unmasked integration configs over `/ws/display`.
* **Consequences:**
  * Good, because: Zero raw secret leakage to kiosk displays or screenshots and scalable management across many displays.
  * Bad, because: Operators must re enter a secret when replacing it rather than viewing the plain text value.
* **Confirmation:** Run `node tests/visual-audit.mjs` asserting zero raw secret leaks across API responses and rendered UI views.
* **Revisit Trigger:** Revisit if multi user RBAC or external secret vault integration is introduced.

### DEC-006: Padded feathered cloud sprites and locked grid odometer market ticker

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-24`
* **Context:** Early ambient builds showed rectangular clipping edges on offscreen cloud sprites and horizontal layout jitter in the bottom market ticker.
* **Chosen:** Increase offscreen cloud sprite dimensions with `destination-in` elliptical feather masks and staggered gossamer cirrus puffs, paired with borderless locked CSS Grid ticker tracks, clipped per digit odometer rolls, and staggered single symbol drift.
* **Rejected:** Unmasked overlapping radial puffs on tight canvases and variable width flexbox or bordered pill ticker blocks.
* **Consequences:**
  * Good, because: Natural soft clouds and zero horizontal bounce during live quote updates.
  * Bad, because: Slightly larger offscreen sprite memory allocation and explicit column width tuning for extreme symbols.
* **Confirmation:** Inspect `obsidian-daylight-idle.png` and `skibide-golden-hour.png` produced by `node tests/visual-audit.mjs`.
* **Revisit Trigger:** Revisit if custom ticker symbols exceed `3.8em` column width or offscreen sprite count strains low RAM kiosk hardware.

### DEC-007: Quiet luxury progressive disclosure modes for Calendar, ISS, and Homelab vitals

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-24`
* **Context:** Adding Calendar ICS events, ISS flyovers, Home Assistant metrics, and Proxmox VE cluster stats risked crowding the upper quarter of the ambient viewport.
* **Chosen:** Default to calm editorial modes (`editorial-focus`, `silent-until-pass`, `alerts-only` / `rotate-with-ha`) with opt in richer display modes and smart coupled toggles inside `/settings`.
* **Rejected:** Rendering stacked multi row event lists, continuous orbital coordinates under weather, and always on dense server bars by default.
* **Consequences:**
  * Good, because: Preserves luxury negative space while exposing deep telemetry on demand or during notable events.
  * Bad, because: Operators preferring dense monitoring layouts must opt in via `/settings`.
* **Confirmation:** Verify clean top left sky spacing across `demo_splash.png`, `demo_final.png`, and `profile-quiet-minimal.png`.
* **Revisit Trigger:** Revisit if operator feedback calls for additional adaptive modes driven by occupancy or schedules.

## Page Map and Blast Radius Delta

* Initial `public-safe` operational topology published in [page-map.md](../page-map.md).
* Documented primary surfaces (`/`, `/settings`, `/?sim=1`, `/healthz`, `/ws/display`) and API routes (`/api/state`, `/api/settings`, `/api/profiles`, `/api/integrations`, `/api/integrations/test`, `/api/cameras`, `/api/geocode`, `/api/spotify/metadata`, `/api/capabilities`, `/api/capabilities/:id`, `/api/horizon/upload`).
* Registered all `P1 Degraded` and `P2 Optional` integrations (`Data Volume`, `Weather Provider`, `Home Assistant`, `Proxmox VE`, `Flight Geofence`, `Market Feed`, `Camera Stream`, `Calendar ICS Feeds`, `ISS Tracker`, `Spotify Embed`, `WLED Emulation`, `AgentWire Surfaces`) with full Blast Radius matrix coverage and zero private topology leaks.
* Verification summary: 13 of 13 `@lakehouse/core` tests passing, 11 of 11 Playwright visual audit screenshots passing, clean `pnpm typecheck` and `pnpm build`.
