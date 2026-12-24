# THEE Lakehouse Atrium

[![Release](https://img.shields.io/github/v/release/upioneer/lakehouse-atrium?display_name=tag)](https://github.com/upioneer/lakehouse-atrium/releases)
[![CI](https://img.shields.io/github/actions/workflow/status/upioneer/lakehouse-atrium/ci.yml?branch=main)](https://github.com/upioneer/lakehouse-atrium/actions/workflows/ci.yml)
[![Repo Size](https://img.shields.io/github/repo-size/upioneer/lakehouse-atrium)](https://github.com/upioneer/lakehouse-atrium)
[![License](https://img.shields.io/badge/license-Proprietary-slate)](./LICENSE.md)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-%3E%3D22-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)

A zero-input luxury ambient dashboard designed for a 27-inch 16:9 rack-mounted monitor running on low-power hardware. Built as a single TypeScript monorepo combining a Fastify API/WebSocket backend, a React 19 kiosk display powered by HTML5 Canvas 2D living scenery, and a shared Zod Capability Core prepared for WLED emulation, MCP, ACP, and Hybrid Telegram control planes.

## Visual Preview

| Primary Living Scenery (`skibide` Golden Hour) | Art Deco Golden Hour Idle |
| :---: | :---: |
| ![THEE Lakehouse Atrium golden hour view](./project_details/changelog/v0.1.0/demo_main.png) | ![THEE Lakehouse Atrium art deco idle view](./project_details/changelog/v0.1.0/demo_splash.png) |

## Key Capabilities

* **Living Scenery Canvas 2D Engine:** Lightweight non-WebGL atmospheric sky (`minimal`, `normal`, `skibide`) with feathered offscreen cloud sprites, gossamer cirrus puffs, crepuscular god-rays, branching storm lightning, parallax precipitation, aerial mountain ridges, swaying pines, reflective lake water, birds, fireflies, shooting stars, and chimney woodsmoke.
* **Adaptive Contrast & Luxury Typography:** Automatic WCAG luminosity contrast detection adds text glow on darker backgrounds and shadow depth on brighter scenes, paired with crisp tabular numerals and borderless Horizon layout.
* **Dual-Location Weather & Rotating Severe Alerts:** City-name geocoding for primary and secondary locations, automatic sunrise/sunset swap countdown, conditional multi-day rain outlook, and rotating banners for multiple active severe weather alerts.
* **Locked-Grid Odometer Market Ticker:** Borderless fixed-track CSS Grid layout with per-digit clipped odometer rolls, `oklch` flash transitions, staggered single-symbol drift, MOVER toggle, and per-profile custom symbol watchlists.
* **Multi-Device Profiles & Instant-Save Settings (`/settings`):** Delayed cursor-reveal trigger, floating `48x48` close control, searchable profile combo box, and 12 instant auto-save sections.
* **Server-Side Masked Integrations:** Secrets stay strictly in server `DATA_DIR` with masked API/WebSocket responses across Weather (14 providers), Stocks (23 providers), Crypto (14 providers), Home Assistant, Proxmox VE (live connection tester + cluster display modes), Calendar ICS feeds (3 luxury modes + RRULE expansion), ISS flyover tracking & orbital sky arc (3 modes), persistent Spotify audio deck, and Security Cameras (WebRTC, HLS, MJPEG, Snapshot, Mock).
* **Priority Overlay State Machine & Dev Drawer:** Seamless preemption for security cameras, severe alerts, aircraft geofence callouts, ISS flyovers, and the showcase features overlay, testable locally via `?sim=1` or `Shift+D`.

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| Monorepo | `pnpm` workspaces (`packages/core`, `apps/server`, `apps/web`) |
| Frontend | React 19, Vite, Tailwind CSS, HTML5 Canvas 2D, `oklch()` CSS |
| Backend | Fastify, Node.js `>= 22`, WebSocket (`/ws/display`) |
| Schemas & Core | TypeScript 5.x, Zod `CapabilityRegistry`, RFC 5545 ICS parser, solar & orbital math |
| Verification | Node test runner (`@lakehouse/core`), Playwright visual & secret-leak audit |
| CI/CD | GitHub Actions (Node.js 24-native action pins) |

## Getting Started

### Prerequisites

* Node.js `>= 22`
* `pnpm` `>= 11`

### Installation

```bash
git clone https://github.com/upioneer/lakehouse-atrium.git
cd lakehouse-atrium
pnpm install
```

### Environment Setup

Copy `.env.example` to `.env` and populate only the settings you need. All external data providers default to `mock` mode so the full dashboard runs immediately without API keys.

```bash
cp .env.example .env
```

### Development

```bash
pnpm dev
```

* Kiosk display: `http://127.0.0.1:5173`
* Settings console: `http://127.0.0.1:5173/settings`
* Simulation dev drawer: `http://127.0.0.1:5173/?sim=1`
* Backend API & health probe: `http://127.0.0.1:3080/healthz`

## Scripts

| Command | Description |
| :--- | :--- |
| `pnpm dev` | Start backend API server and Vite frontend together |
| `pnpm dev:server` | Start Fastify backend server only |
| `pnpm dev:web` | Start Vite frontend dev server only |
| `pnpm typecheck` | Run TypeScript typechecking across all workspaces |
| `pnpm test` | Run `@lakehouse/core` unit test suite |
| `pnpm build` | Build production bundles for all workspaces |

## Project Structure

```text
.
├── apps/
│   ├── server/                 # Fastify API, WebSocket push, masked store, simulation & connectors
│   └── web/                    # React 19 kiosk SPA, Canvas 2D scenery, overlays, /settings
├── packages/
│   └── core/                   # Shared Zod schemas, solar/ISS/ICS math, contrast, CapabilityRegistry
├── project_details/
│   ├── changelog/              # Immutable release snapshots, decisions.md, public-safe page-map.md
│   ├── playbooks/              # Operational automation scripts
│   └── proof/                  # Playwright verification screenshots
├── scripts/                    # Monorepo dev launcher utilities
├── tests/                      # Visual audit and secret-leak verification suite
├── .github/workflows/ci.yml    # Node.js 24-native CI pipeline
└── .env.example                # Environment variable template (no secrets committed)
```

## Documentation & Release History

* Latest release walkthrough: [project_details/changelog/v0.1.0/readme.md](./project_details/changelog/v0.1.0/readme.md)
* Architectural decision ledger (Why X over Y): [project_details/changelog/decisions.md](./project_details/changelog/decisions.md)
* Living operational page map (`public-safe`): [project_details/changelog/page-map.md](./project_details/changelog/page-map.md)

## Included Agent Skills

Alphabetized skill modules stored in `.skills/`:

* `a2a`
* `a2ui`
* `agentwire`
* `changelog-plus`
* `docker`
* `firebase`
* `github`
* `hyperframes`
* `kinetic-canvas`
* `mcp-generator`
* `mobile-pwa`
* `open-design`
* `playwright`
* `privacy-policy`
* `react-modernization`
* `revealjs`
* `rust`
* `seo-geo-aeo-auditor`
* `skeleton`
* `tasty`
* `trackio`
* `website-deploy-linux`

## License

See [LICENSE.md](./LICENSE.md) for full license terms.
