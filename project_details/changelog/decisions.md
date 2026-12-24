# Architectural Decision Ledger

**Ledger Policy:** Append only. Published `DEC` entries are never edited or deleted after release. If a choice changes in a later version, append a new `DEC` record and mark the superseded record status as `Superseded by DEC-MMM (vX.Y.Z)`.

## Decision Index

| ID | Release | Title | Status | Chosen (X) | Rejected (Y) | Revisit Trigger |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `DEC-001` | `v0.1.0` | TypeScript monorepo with Fastify backend and Vite React 19 kiosk frontend | Accepted | Single TypeScript workspace (`packages/core`, `apps/server`, `apps/web`) | Polyglot Go backend with separate SPA toolchain | Backend memory footprint exceeds homelab container target |
| `DEC-002` | `v0.1.0` | HTML5 Canvas 2D and CSS GPU transforms over WebGL shaders | Accepted | Lightweight Canvas 2D particle engine and `oklch()` CSS interpolation | Heavy Three.js or WebGL fragment shaders | Raspberry Pi hardware gains reliable discrete GPU acceleration |
| `DEC-003` | `v0.1.0` | AgentWire shared Zod Capability Core with Hybrid Telegram mode | Accepted | Single Zod registry projected to MCP, ACP, Telegram, and WLED | Separate duplicated handler stacks per protocol | External protocol SDK diverges from JSON Schema contract |
| `DEC-004` | `v0.1.0` | Mock first simulation engine with runtime provider toggles | Accepted | Full local telemetry simulator and dev drawer before live API wiring | Blocking UI work on live homelab credentials and sensors | Phase 4 live connector integration completes |
| `DEC-005` | `v0.1.0` | Server side masked credentials and per device display profiles | Accepted | Store API keys and secrets in server `DATA_DIR` with masked responses and localized device profile selection | Storing raw API tokens in browser `localStorage` or shipping secrets in WebSocket snapshots | Multi tenant RBAC or external secret vault becomes required |
| `DEC-006` | `v0.1.0` | Padded feathered cloud sprites and locked grid odometer market ticker | Accepted | Offscreen elliptical feather masks (`destination-in`) and fixed CSS Grid numeric tracks with clipped digit rolls | Raw radial gradient puffs clipping canvas edges and flexbox ticker reflows | Display hardware gains full GPU compositing budget or variable font metrics break track widths |
| `DEC-007` | `v0.1.0` | Quiet luxury progressive disclosure modes for Calendar, ISS, and Homelab vitals | Accepted | Default to calm editorial modes (`editorial-focus`, `silent-until-pass`, `alerts-only`) with opt in dense modes | Always rendering multi row calendar lists, persistent orbital telemetry, and full cluster stats | User research prefers persistent telemetry dashboards over ambient sanctuary aesthetics |

## Decision Entries

### DEC-001: TypeScript monorepo with Fastify backend and Vite React 19 kiosk frontend

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-23`
* **Context:** The application ships as one Docker container serving both a 60fps ambient kiosk SPA and multiple control plane surfaces (REST, WebSocket, WLED JSON emulation, MCP, ACP, Telegram).
* **Chosen:** End to end TypeScript workspace using `pnpm`, Fastify on Node 22+, and Vite with React 19 and Tailwind CSS.
* **Rejected:** Mixing a Go backend with a separate TypeScript frontend, which would duplicate Zod state schemas and complicate multi surface SDK sharing.
* **Consequences:**
  * Good, because: Zero schema drift across UI, WebSocket snapshots, REST endpoints, and AgentWire adapters, plus simple single container Docker packaging.
  * Bad, because: Node runtime carries slightly higher baseline RAM than a static Go binary.
* **Confirmation:** Run `pnpm typecheck` and `pnpm build` across all workspace packages.
* **Revisit Trigger:** Revisit if container memory usage exceeds 256 MB under sustained kiosk playback.

### DEC-002: HTML5 Canvas 2D and CSS GPU transforms over WebGL shaders

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-23`
* **Context:** Target display hardware is a 27 inch 16:9 monitor driven by a Raspberry Pi running Chromium in kiosk mode with no discrete GPU.
* **Chosen:** Decoupled HTML5 Canvas 2D weather sky with preallocated particle pools (capped DPR) plus CSS `oklch()` / `color-mix()` solar interpolation and GPU composited transforms.
* **Rejected:** Full screen WebGL shader pipelines and Three.js scenes, which raise CPU load, thermal throttling, and frame drops on GPU constrained Pis.
* **Consequences:**
  * Good, because: Predictable 60fps ambient playback, low heat, and crisp typography with tabular numeric stability.
  * Bad, because: Volumetric lighting effects remain stylized atmospheric layers rather than raymarched shaders.
* **Confirmation:** Verify Canvas 2D frame rate readout inside the secret Features overlay and 1920x1080 Playwright visual checks.
* **Revisit Trigger:** Revisit if display client moves to hardware with a dedicated GPU.

### DEC-003: AgentWire shared Zod Capability Core with Hybrid Telegram mode

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-23`
* **Context:** The display must be controllable by Home Assistant and WLED schedules, AI agents via MCP and ACP, and remote operators via Telegram without requiring an LLM API key.
* **Chosen:** Define every capability once in `packages/core` using Zod schemas and risk tiers. Support deterministic Telegram commands immediately with optional LLM natural language routing when `LLM_API_KEY` is configured.
* **Rejected:** Hard wiring LLM inference as a mandatory dependency or writing ad hoc handlers separately for each protocol.
* **Consequences:**
  * Good, because: Full remote control works at zero token cost out of the box and scales cleanly across MCP, ACP, and Telegram.
  * Bad, because: Initial core contract design requires strict upfront schema definitions.
* **Confirmation:** Run `pnpm test` to verify `CapabilityRegistry` validation and dispatch behavior.
* **Revisit Trigger:** Revisit if new control surfaces require streaming binary protocols beyond JSON RPC and HTTP.

### DEC-004: Mock first simulation engine with runtime provider toggles

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-23`
* **Context:** Rapid visual iteration on themes, solar elevation transitions, weather regimes, aircraft callouts, security overrides, and the secret features showcase should not depend on live sensors or API keys.
* **Chosen:** Ship a realistic simulation engine inside `apps/server` paired with an invisible dev drawer (`?sim=1` or `Shift+D`) while structuring provider keys in `.env.example` for live connectors in Phase 4.
* **Rejected:** Connecting directly to live external APIs during initial layout and state machine engineering.
* **Consequences:**
  * Good, because: Deterministic screenshots, instant testing of extreme scenarios (night storm, geofence aircraft, 30s camera preemption), and zero external secret requirements during development.
  * Bad, because: Live connector integration and error handling remain scheduled for Phase 4.
* **Confirmation:** Capture all four 1920x1080 states via Playwright against the running mock server.
* **Revisit Trigger:** Revisit as live providers are implemented in Phase 4.

### DEC-005: Server side masked credentials and per device display profiles

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-24`
* **Context:** The kiosk supports many external integrations (Weather, Stocks, Crypto, Home Assistant, Proxmox VE, Spotify, Calendar ICS feeds, and Security Cameras) plus dozens of independent displays requiring distinct layout toggles without exposing raw tokens to kiosk browsers.
* **Chosen:** Persist integration credentials strictly on the server inside `DATA_DIR` (`integrations.json`, `cameras.json`), return masked placeholders (`••••XXXX` for keys and tokens, masked URL segments for private feeds and camera credentials) from `/api/integrations`, `/api/cameras`, `/api/state`, and `/ws/display`, and organize display toggles into named server stored profiles (`profiles.json`) selectable per client via a searchable combo box.
* **Rejected:** Storing raw API keys or credentials in browser `localStorage` or broadcasting unmasked integration configs over the public kiosk WebSocket feed.
* **Consequences:**
  * Good, because: Zero raw secret leakage to kiosk displays or screenshots, instant auto save configuration across 12 settings sections, and scalable management across 10 to 50 displays.
  * Bad, because: Operators must re enter a secret when replacing it rather than inspecting the existing plain text value.
* **Confirmation:** Run `node tests/visual-audit.mjs` which verifies zero raw secret leaks across API responses and rendered UI views.
* **Revisit Trigger:** Revisit if multi user authentication, role based access control, or external vault secret rotation is introduced.

### DEC-006: Padded feathered cloud sprites and locked grid odometer market ticker

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-24`
* **Context:** Early ambient builds showed rectangular clipping edges on offscreen cloud sprites where radial gradients exceeded canvas bounds, and horizontal layout jitter in the bottom market ticker as symbol lengths and decimal digits updated.
* **Chosen:** Increase offscreen cloud sprite dimensions with generous inner padding and apply a `destination-in` elliptical feather mask alongside staggered gossamer cirrus puffs. Replace flexbox ticker reflows and Web Animations twitching with borderless locked CSS Grid column tracks (`3.8em 0.85em 5.6em 5.6em` primary and `4.1em 3.8em 0.85em 5.6em` mover), clipped per digit odometer rolls, CSS native `oklch` color flashes, and staggered single symbol drift.
* **Rejected:** Drawing unmasked overlapping puffs directly onto small canvases and using bordered pill blocks or variable width flex containers for ticker entries.
* **Consequences:**
  * Good, because: Smooth natural clouds across daylight and golden hour scenes, luxury borderless typography, and zero horizontal bounce during live quote transitions.
  * Bad, because: Slightly larger offscreen canvas memory allocation per cached cloud sprite and explicit column width tuning if extreme ticker symbol lengths are introduced.
* **Confirmation:** Inspect `obsidian-daylight-idle.png` and `skibide-golden-hour.png` produced by `node tests/visual-audit.mjs`.
* **Revisit Trigger:** Revisit if custom ticker symbols exceed `3.8em` column width or offscreen sprite count strains low RAM kiosk hardware.

### DEC-007: Quiet luxury progressive disclosure modes for Calendar, ISS, and Homelab vitals

* **Status:** Accepted
* **Release:** `v0.1.0`
* **Date:** `2026-12-24`
* **Context:** Adding Calendar ICS events, ISS flyover tracking, Home Assistant metrics, and Proxmox VE cluster stats risked crowding the upper quarter of the ambient viewport and turning a sanctuary display into an engineering console.
* **Chosen:** Implement calm default presentation modes (`editorial-focus` single cycling event for Calendar, `silent-until-pass` minimal arc whisper for ISS, and `alerts-only` / `rotate-with-ha` for Homelab vitals) alongside opt in detailed views (`horizon-ribbon`, `spacious-list`, `footer-whisper`, `celestial-orb`, `merged-vitals`) and smart coupled toggles in `/settings`.
* **Rejected:** Rendering stacked multi row event lists, continuous orbital coordinates under the weather readout, and always visible server telemetry bars by default.
* **Consequences:**
  * Good, because: Preserves generous negative space and luxury visual calm while still exposing deep telemetry when explicitly desired or during notable events (overhead ISS passes, threshold warnings).
  * Bad, because: Operators seeking dense monitoring layouts must opt in to richer presentation modes inside `/settings`.
* **Confirmation:** Verify clean top left sky spacing across `art-deco-golden-hour-idle.png`, `iss-overhead-flyover.png`, and `profile-quiet-minimal.png`.
* **Revisit Trigger:** Revisit if operator feedback calls for additional adaptive modes driven by occupancy or time of day schedules.
