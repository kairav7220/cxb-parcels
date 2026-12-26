<p align="center">
  <a href="https://github.com/kairav7220/cxb-parcels" target="_blank">
    <img src="https://capsule-render.vercel.app/api?type=waving&color=gradient&height=200&section=header&text=CXB%20Parcels&fontSize=55&fontAlignY=35&desc=Rust%20%2B%20Axum%20%E2%80%94%20Clap%20CLI%20%E2%80%94%20Tailwind%20TypeScript%20UI&descAlignY=55" />
  </a>
</p>

<p align="center">
  <a href="https://github.com/kairav7220/cxb-parcels" target="_blank">
    <img src="https://img.shields.io/badge/Repo-GitHub-000000?logo=github&logoColor=white" alt="Repository"/>
  </a>
  <a href="https://cxb-parcels.vercel.app" target="_blank">
    <img src="https://img.shields.io/badge/Live_Demo-Vercel-000000?logo=vercel&logoColor=white" alt="Live Demo"/>
  </a>
  <a href="#quick-start">
    <img src="https://img.shields.io/badge/Run-localhost%3A3000-1f4b99" alt="Run locally"/>
  </a>
</p>

<p align="center">
  <a href="#features">Features</a> •
  <a href="#architecture">Architecture</a> •
  <a href="#measured-facts">Measured Facts</a> •
  <a href="#quick-start">Quick Start</a> •
  <a href="#cli">CLI</a> •
  <a href="#api">API</a> •
  <a href="#data-and-pricing">Data</a> •
  <a href="#configuration">Configuration</a> •
  <a href="#docker">Docker</a> •
  <a href="#deployment">Deployment</a> •
  <a href="#project-structure">Structure</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/rust-2024-orange?logo=rust&logoColor=white" alt="Rust 2024"/>
  <img src="https://img.shields.io/badge/Axum-0.8-000000" alt="Axum"/>
  <img src="https://img.shields.io/badge/Tokio-async-000000?logo=rust" alt="Tokio"/>
  <img src="https://img.shields.io/badge/Clap-4.6-CE422B" alt="Clap CLI"/>
  <img src="https://img.shields.io/badge/TypeScript-7.1-3178C6?logo=typescript&logoColor=white" alt="TypeScript"/>
  <img src="https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white" alt="Vite"/>
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS"/>
  <img src="https://img.shields.io/badge/Docker-ready-2496ED?logo=docker&logoColor=white" alt="Docker"/>
  <img src="https://img.shields.io/badge/Vercel-Container-000000?logo=vercel&logoColor=white" alt="Vercel"/>
  <img src="https://img.shields.io/badge/license-MIT-green" alt="MIT License"/>
</p>

---

A front-desk parcel manifest for **CXB Parcels**. One Rust workspace holds the shared domain library, a Clap CLI for the counter, and an Axum server that exposes the REST API and serves a Tailwind-styled TypeScript UI — all backed by a single `parcels.json` ledger.

## Features

- **Shared domain crate** — `parcels-core` defines `Parcel`, `Status` (`Received → InTransit → Delivered`), `ParcelError`, and a JSON-backed `ParcelStore` with case-insensitive IDs
- **Pricing built in** — ₹50 base fare plus ₹35 per kilogram, calculated in one place and reused by the CLI, the API, and the UI estimate
- **REST API** — Axum routes to list, fetch, create, and update parcel status, with 400 / 404 / 500 error mapping
- **CLI front desk** — `parcels add | list | track | update` built with Clap derive
- **Waybill UI** — Vite + TypeScript + Tailwind CSS v4 manifest with stamp-style status badges, ID-derived barcodes, search, status filters, live ledger stats, and toasts
- **Book a parcel form** — live freight estimate while typing, native validation, and inline server errors
- **One process** — Axum serves the built UI bundle from `parcels-ui/dist` next to `/parcels`, so `http://127.0.0.1:3000` is the whole app
- **Docker image** — multi-stage build compiles the UI, the release binary, and ships a slim Debian runtime

## Architecture

```mermaid
flowchart LR
  UI["Waybill UI<br/>Vite + TypeScript + Tailwind"] -->|"GET / POST / PATCH"| API["Axum Router<br/>parcels-server"]
  CLI["parcels CLI<br/>Clap"] --> Core["parcels-core<br/>Parcel · Status · ParcelStore"]
  API --> Core
  Core -->|"load / save pretty JSON"| File[("parcels.json")]
  API -->|"static files + index.html fallback"| Dist["parcels-ui/dist"]
```

| Layer | Technology |
|---|---|
| **Frontend** | Vite 8, TypeScript 7, Tailwind CSS v4 (`@tailwindcss/vite`) — no UI framework |
| **API** | Axum 0.8, Tokio, Tower HTTP (`ServeDir` / `ServeFile`), serde |
| **CLI** | Clap 4 derive — binary named `parcels` |
| **Core** | `parcels-core` library — `Parcel`, `Status`, `ParcelError`, `ParcelStore` |
| **Storage** | Pretty-printed `parcels.json` in the working directory |
| **Deployment** | Multi-stage Docker build: Node UI builder → Rust release builder → Debian slim runtime |

## Measured Facts

Numbers below were measured on this project, not estimated.

### Build footprint

| Artifact | Measured size |
|---|---|
| Release binary (`parcels-server`, Windows) | **1.7 MB** |
| Docker image (`cxb-parcels`) | **117 MB** |
| UI HTML | **9.8 KB** (2.7 KB gzip) |
| UI CSS (Tailwind) | **23.2 KB** (5.9 KB gzip) |
| UI JS | **11.8 KB** (4.4 KB gzip) |

### Tests and checks

| Check | Result |
|---|---|
| `cargo test --workspace` | **3 passed** — pricing, invalid weight, store add/find/update |
| `cargo clippy --workspace -- -D warnings` | **clean** |
| `cargo fmt --all -- --check` | **clean** |
| `npm run build` (`tsc --noEmit && vite build`) | **clean** |
| Docker container smoke test | `GET /`, CSS asset, `GET /parcels` → **200** |

## Quick Start

```bash
git clone https://github.com/kairav7220/cxb-parcels.git
cd cxb-parcels
```

Build the UI bundle first, then start the server:

```bash
cd parcels-ui
npm install
npm run build
cd ..
cargo run -p parcels-server
```

Open `http://127.0.0.1:3000`. The server exposes the API and serves the built UI from one process. The repo ships without a ledger — `parcels.json` is created in the working directory on the first save.

For UI development with hot reload, run the Vite dev server next to the Rust server:

```bash
cargo run -p parcels-server      # terminal 1 → API on :3000
cd parcels-ui && npm run dev     # terminal 2 → UI on :5173
```

Vite proxies `/parcels` and `/health` to `127.0.0.1:3000`.

## CLI

The `parcels-cli` package builds the `parcels` binary. Run it through Cargo from the workspace root:

```bash
cargo run -p parcels-cli -- add --id CXB-101 --sender Aarav --destination Hamirpur --weight 2.5
cargo run -p parcels-cli -- list
cargo run -p parcels-cli -- track --id CXB-101
cargo run -p parcels-cli -- update --id CXB-101 --status transit
```

| Command | Flags | What it does |
|---|---|---|
| `add` | `-i --id`, `-s --sender`, `-d --destination`, `-w --weight` | Registers a parcel and prints its calculated freight |
| `list` | — | Prints the whole ledger |
| `track` | `-i --id` | Looks up one parcel (case-insensitive ID) |
| `update` | `-i --id`, `-s --status` | Sets status: `received`, `transit` / `intransit`, `delivered` |

## API

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Liveness check — `CXB Parcels API is online!` |
| `GET` | `/parcels` | List every parcel |
| `POST` | `/parcels` | Create a parcel (`id`, `sender`, `destination`, `weight_kg`) → `201` + parcel |
| `GET` | `/parcels/{id}` | Fetch one parcel (case-insensitive ID) or `404` |
| `PATCH` | `/parcels/{id}` | Update status (`status` string, case-insensitive) → `200` |
| `GET` | `/*` | Built UI from `parcels-ui/dist` with `index.html` fallback |

```bash
curl -X POST http://127.0.0.1:3000/parcels \
  -H "Content-Type: application/json" \
  -d '{"id":"CXB-103","sender":"Neha","destination":"Dharamshala","weight_kg":3.2}'

curl -X PATCH http://127.0.0.1:3000/parcels/CXB-103 \
  -H "Content-Type: application/json" \
  -d '{"status":"InTransit"}'
```

## Data and Pricing

Each parcel is stored in `parcels.json` in this shape:

```json
{
  "id": "CXB-101",
  "sender": "Aarav",
  "destination": "Hamirpur",
  "weight_kg": 2.5,
  "price_inr": 137.5,
  "status": "Received"
}
```

| Rule | Value |
|---|---|
| Freight | `price_inr = 50 + weight_kg × 35` |
| Weight validation | Must be greater than `0` kg (`InvalidWeight` otherwise) |
| Statuses | `Received` → `InTransit` → `Delivered` |
| ID lookup | Case-insensitive (`cxb-101` finds `CXB-101`) |

## Configuration

| Variable | Default | Purpose |
|---|---|---|
| `HOST` | `127.0.0.1` | Bind address for the Axum server |
| `PORT` | `3000` | Port to listen on |

The ledger path is `parcels.json` in the current working directory. Delete the file to start with an empty ledger.

## Docker

```bash
docker build -t parcels-server .
docker run --rm -p 3000:3000 -v parcels-data:/data parcels-server
```

Open `http://127.0.0.1:3000`. The image builds the UI with Node 22, compiles the release server binary, and copies both into `debian:bookworm-slim`. It sets `HOST=0.0.0.0` so the port can be published, and runs from `/data`, where `parcels.json` lives — mount a volume there to keep the ledger across containers.

## Deployment

Live at **[cxb-parcels.vercel.app](https://cxb-parcels.vercel.app)**. Vercel auto-detects the root `Dockerfile` as the **Container** preset, the server binds to `0.0.0.0:$PORT` (`PORT=3000` is set in the project environment variables), and every push to `master` triggers a production deployment.

The container filesystem is ephemeral, so `parcels.json` starts empty and edits do not survive instance replacement or redeploys. That is fine for a demo; a ledger that must persist needs an external store such as Upstash Redis.

## Project Structure

```
cxb-parcels/
├── Cargo.toml                  # Workspace: parcels-core, parcels-cli, parcels-server
├── Cargo.lock
├── Dockerfile                  # Node UI build → Rust release build → slim runtime
├── .dockerignore
├── .gitignore
├── .github/
│   └── workflows/
│       └── rust.yml            # CI: cargo test + clippy -D warnings
├── parcels-core/
│   ├── Cargo.toml
│   └── src/
│       └── lib.rs              # Parcel, Status, ParcelError, ParcelStore + unit tests
├── parcels-cli/
│   ├── Cargo.toml
│   └── src/
│       └── main.rs             # Clap CLI: add, list, track, update
├── parcels-server/
│   ├── Cargo.toml
│   └── src/
│       └── main.rs             # Axum API + static UI + index fallback + HOST/PORT
└── parcels-ui/
    ├── .gitignore
    ├── index.html              # App shell, fonts, static markup
    ├── package.json
    ├── package-lock.json
    ├── tsconfig.json
    ├── vite.config.ts          # Tailwind plugin + dev proxy to :3000
    ├── src/
    │   ├── main.ts             # State, rendering, filters, form, toasts
    │   ├── api.ts              # Typed fetch client for /parcels
    │   ├── types.ts            # Parcel + Status types
    │   └── style.css           # Tailwind v4 theme tokens + components
    └── dist/                   # Built bundle served by Axum (gitignored)
```

## License

MIT © [kairav7220](https://github.com/kairav7220)

---

<p align="center">
  Built with <a href="https://www.rust-lang.org">Rust</a> •
  <a href="https://github.com/tokio-rs/axum">Axum</a> •
  <a href="https://github.com/clap-rs/clap">Clap</a> •
  <a href="https://vite.dev">Vite</a> •
  <a href="https://www.typescriptlang.org">TypeScript</a> •
  <a href="https://tailwindcss.com">Tailwind CSS</a>
</p>
