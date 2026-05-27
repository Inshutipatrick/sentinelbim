# SentinelBIM — Architecture Overview
Author: T. Inshuti Abed Patrick · Nankai University
Reference: "IoT-BIM Proximity Detection for Construction Safety" (2026)

## System Tiers

### Tier 1 — Frontend (Browser)
- Single HTML file (10,000+ lines) with all phase modules
- Three.js r128 for 3D Digital Twin WebGL rendering
- Chart.js 4 for analytics dashboards
- Socket.io client for real-time WebSocket data
- RBAC enforced client-side: nav items hidden, KPI cards locked, toast on denied access
- Modules: Dashboard, Workers, Alerts, BIM, Equipment, Sensors, Analytics,
  Multi-Site, Near-Miss, Exclusion Zones, Spatial Risk, AI Anomaly,
  Predictive Risk, CV Panel, 3D Digital Twin, OSHA Export, User Management

### Tier 2 — Backend (Node.js)
- Express 4 REST API with JWT Bearer auth
- Socket.io 4 for bidirectional WebSocket communication
- Alert engine: spatial proximity check every 500ms via PostGIS
- Sensor ingest: TCP server on :4001 accepting JSON newline-delimited packets
- AI proxy: forwards NLP queries to Anthropic Claude API with live scene context
- OSHA reports: generates Form 300/300A/301 from incident database

### Tier 3 — Database
- PostgreSQL 15 + PostGIS 3.3
- GiST spatial indexes on all GEOMETRY columns
- Redis 7 for Socket.io pub/sub (multi-process scaling) and session cache
- 8 primary tables: sites, workers, equipment, sensors, alerts, incidents, users, ai_queries

## Real-Time Data Flow

```
UWB/BLE Anchors
      │ TCP packet (JSON)
      ▼
Sensor Ingest Service (:4001)
      │ UPDATE workers SET location=...
      ▼
PostgreSQL (workers table)
      │ DB trigger / interval query
      ▼
Alert Engine (every 500ms)
      │ ST_DWithin proximity check
      ▼
Socket.io broadcast → browser
      │ worker:positions, crane:angle, alert:new
      ▼
3D Digital Twin (Three.js)
      │ mesh.position.set(x,y,z)
      ▼
Worker sphere moves on screen
```

## RBAC Flow

```
Login (select role)
      │
      ▼
doLogin() → JWT token stored
      │
      ├── applyRoleUI(role)  → hides/shows nav items
      ├── _applyKpiLocks()   → locks/unlocks KPI cards
      └── _updateDashRoleContext() → role strip text + admin panel

Click KPI card
      │
      ▼
goRoleAware(pageId)
      │
      ├── canAccess(pageId)? YES → go(pageId) [navigate]
      └── canAccess(pageId)? NO  → _showAccessToast() [blocked]

REST API call
      │
      ▼
authenticate() middleware → verify JWT
      │
      ▼
requireRole(['admin','safety']) → 403 if not permitted
```

## Crane Exclusion Zone Algorithm

Per animation frame (60fps):
1. Increment boom angle by 0.004 rad
2. Compute boom heading vector: (cos(angle - π/2), sin(angle - π/2))
3. For each worker:
   - dx = worker.x - 18 (crane base x)
   - dz = worker.z - 0  (crane base z)
   - dist = √(dx² + dz²)
   - workerAngle = atan2(dz, dx)
   - angDiff = |workerAngle - boomHeading|
   - if dist ≤ 22 AND dist > 1 AND angDiff ≤ 0.45 → CRITICAL ALERT
4. Flash worker sphere red, update HUD counter

Reference: Liu et al. (2023); T. Inshuti Abed Patrick (2026)
