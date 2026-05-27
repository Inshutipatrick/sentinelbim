# SentinelBIM — Database Schema Documentation
# Author: T. Inshuti Abed Patrick · Nankai University
# Reference: "IoT-BIM Proximity Detection for Construction Safety" (2026)

## Overview

PostgreSQL 15 + PostGIS 3.3. All geometry columns use EPSG:4326 (WGS84).
Spatial indexes: GiST on all GEOMETRY columns for ST_DWithin range queries.

## Tables

### sites
Primary registry of construction sites.
- id VARCHAR(32) PK — short slug (e.g. 'alpha', 'beta')
- name, address, timezone
- boundary GEOMETRY(POLYGON, 4326) — site perimeter for zone queries

### workers
Personnel tracking table. Core real-time table.
- id UUID PK
- name, employee_id, site_id FK→sites, zone, job_title
- has_ppe BOOLEAN — PPE compliance flag (updated by CV detection or manual)
- risk_score NUMERIC — composite risk (0–100)
- location GEOMETRY(POINT, 4326) — live position from UWB/BLE
- x, z NUMERIC — denormalised 2D coordinates for quick access
- last_seen TIMESTAMPTZ — used to filter stale records (>30s = inactive)

### equipment
Plant and machinery registry.
- type VARCHAR(64) — 'Tower Crane', 'Excavator', 'Forklift', etc.
- status — active | idle | maintenance | offline
- location GEOMETRY(POINT, 4326) — live position
- exclusion_radius_m — per-unit configurable proximity threshold

### alerts
Real-time hazard alert log.
- type — PROXIMITY_CRANE | PROXIMITY_EQUIPMENT | PPE_VIOLATION | ZONE_BREACH
- severity — critical | high | medium | low
- worker_id FK→workers, equipment_id FK→equipment
- location GEOMETRY(POINT, 4326) — alert origin
- confidence NUMERIC(5,2) — AI confidence score (0–100)
- resolved_at TIMESTAMPTZ — NULL = unresolved

### incidents (OSHA-aligned)
Permanent incident log structured for OSHA Forms 300, 300A, 301.
- case_number — auto-generated 'INC-YYYY-NNNN'
- type — near-miss | ppe | injury | proximity | property
- days_lost SMALLINT — lost workdays (Form 300)
- recordable BOOLEAN — OSHA recordability determination

### sensors
IoT anchor node registry.
- type — UWB | BLE | RFID | CAM | ENV
- anchor_id — hardware identifier
- battery SMALLINT — battery percentage
- rssi SMALLINT — last signal strength reading

### users
Platform user accounts.
- role — admin | safety | engineer
- password_hash — bcrypt($cost=10)

### ai_queries
Immutable audit log of all NLP assistant interactions.
Required for ethics compliance and security audit.

## Key Spatial Queries

### Worker–Equipment proximity (alert engine, runs every 500ms)
```sql
SELECT w.id, w.name, e.id, e.type,
       ST_Distance(w.location::geography, e.location::geography) AS dist_m
FROM workers w
JOIN equipment e ON e.site_id = w.site_id AND e.status = 'active'
WHERE ST_DWithin(w.location::geography, e.location::geography, 2.0)
  AND w.last_seen > NOW() - INTERVAL '10s';
```

### Crane exclusion zone (22m radius)
```sql
SELECT w.id, w.name,
       ST_Distance(w.location::geography, e.location::geography) AS dist_m
FROM workers w
JOIN equipment e ON e.site_id = w.site_id AND e.type ILIKE '%crane%'
WHERE ST_DWithin(w.location::geography, e.location::geography, 22.0)
  AND w.last_seen > NOW() - INTERVAL '10s';
```

### Heatmap density grid
```sql
SELECT ST_X(location::geometry) AS x, ST_Y(location::geometry) AS z,
       COUNT(*) AS density, severity
FROM alerts
WHERE site_id = 'alpha' AND created_at > NOW() - INTERVAL '8 hours'
  AND location IS NOT NULL
GROUP BY x, z, severity
ORDER BY density DESC LIMIT 500;
```
