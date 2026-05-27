# SentinelBIM — Intelligent Construction Safety Platform

**Author:** T. Inshuti Abed Patrick · 2025226044 · College of Software, Nankai University  
**Phase:** 8 — Digital Twin + Intelligence Capstone

---

## Project Structure

```
sentinelbim/
├── frontend/          # Single-page application (vanilla JS + Three.js)
├── backend/           # Node.js/Express REST API + WebSocket server
├── database/          # PostgreSQL + PostGIS schemas, migrations, seeds
├── docker/            # Docker & docker-compose configuration
├── scripts/           # Dev, deployment, and data-generation scripts
├── tests/             # Unit, integration, and E2E test suites
└── docs/              # Architecture diagrams and API documentation
```

## Quick Start

```bash
# 1. Clone and install
git clone https://github.com/inshuti/sentinelbim.git
cd sentinelbim

# 2. Start all services with Docker
docker-compose up --build

# 3. Open the app
open http://localhost:3000
```

## Services

| Service     | Port  | Description                          |
|-------------|-------|--------------------------------------|
| Frontend    | 3000  | Static SPA served by Nginx           |
| API Server  | 4000  | Express REST + WebSocket             |
| PostgreSQL  | 5432  | Relational DB with PostGIS           |
| Redis       | 6379  | WebSocket pub/sub & session cache    |
| Grafana     | 3001  | Metrics dashboard                    |

## Environment Variables

Copy `.env.example` to `.env` and fill in:

```bash
cp .env.example .env
```

## Tech Stack

- **Frontend:** Vanilla JS, Three.js r128, Chart.js 4, IBM Plex Mono / Space Grotesk
- **Backend:** Node.js 20, Express 4, Socket.io, Fastify (sensor ingest)
- **Database:** PostgreSQL 15 + PostGIS 3.3, Redis 7
- **AI:** Anthropic Claude API (claude-sonnet-4-20250514)
- **Infrastructure:** Docker, Nginx, GitHub Actions CI/CD

## Phases

| Phase | Feature |
|-------|---------|
| 1–4   | IoT sensor ingestion, BIM viewer, alert engine, near-miss detection |
| 5     | Multi-site operations, collision heatmaps, trajectory visualisation |
| 6     | WebSocket latency monitor, validation framework |
| 7     | AI confidence traces, PPE detection, risk forecast |
| **8** | **3D Digital Twin, crane swing simulation, evacuation pathfinding, NLP assistant, OSHA export** |
