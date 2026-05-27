-- SentinelBIM — Initial Database Migration
-- PostgreSQL 15 + PostGIS 3.3
-- Author: T. Inshuti Abed Patrick · Nankai University
-- Reference: "IoT-BIM Proximity Detection for Construction Safety" (2026)
-- Run: psql -U sentinel -d sentinelbim -f 001_initial_schema.sql

BEGIN;

-- Enable PostGIS
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ── SITES ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sites (
  id          VARCHAR(32)  PRIMARY KEY,
  name        VARCHAR(128) NOT NULL,
  address     TEXT,
  timezone    VARCHAR(64)  DEFAULT 'UTC',
  boundary    GEOMETRY(POLYGON, 4326),
  active      BOOLEAN      DEFAULT TRUE,
  created_at  TIMESTAMPTZ  DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sites_boundary ON sites USING GIST(boundary);

-- ── USERS ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id            UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  name          VARCHAR(128) NOT NULL,
  email         VARCHAR(256) NOT NULL UNIQUE,
  password_hash VARCHAR(128) NOT NULL,
  role          VARCHAR(32)  NOT NULL CHECK(role IN ('admin','safety','engineer')),
  active        BOOLEAN      DEFAULT TRUE,
  last_login    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ  DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  DEFAULT NOW()
);

-- ── WORKERS ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS workers (
  id          UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        VARCHAR(128) NOT NULL,
  employee_id VARCHAR(32)  UNIQUE,
  site_id     VARCHAR(32)  REFERENCES sites(id),
  zone        VARCHAR(16),
  job_title   VARCHAR(128),
  date_of_birth DATE,
  has_ppe     BOOLEAN      DEFAULT TRUE,
  risk_score  NUMERIC(5,2) DEFAULT 0,
  location    GEOMETRY(POINT, 4326),
  x           NUMERIC(10,4),
  z           NUMERIC(10,4),
  last_seen   TIMESTAMPTZ  DEFAULT NOW(),
  created_at  TIMESTAMPTZ  DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workers_location  ON workers USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_workers_site_id   ON workers(site_id);
CREATE INDEX IF NOT EXISTS idx_workers_last_seen ON workers(last_seen DESC);

-- ── EQUIPMENT ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS equipment (
  id          UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
  type        VARCHAR(64)  NOT NULL,
  model       VARCHAR(128),
  site_id     VARCHAR(32)  REFERENCES sites(id),
  status      VARCHAR(32)  DEFAULT 'active'
              CHECK(status IN ('active','idle','maintenance','offline')),
  operator_id UUID         REFERENCES workers(id),
  location    GEOMETRY(POINT, 4326),
  exclusion_radius_m NUMERIC(6,2) DEFAULT 5.0,
  created_at  TIMESTAMPTZ  DEFAULT NOW(),
  updated_at  TIMESTAMPTZ  DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_equipment_location ON equipment USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_equipment_site_id  ON equipment(site_id);

-- ── SENSORS ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS sensors (
  id          UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  type        VARCHAR(32) NOT NULL CHECK(type IN ('UWB','BLE','RFID','CAM','ENV')),
  anchor_id   VARCHAR(32),
  site_id     VARCHAR(32) REFERENCES sites(id),
  location    GEOMETRY(POINT, 4326),
  battery     SMALLINT    CHECK(battery BETWEEN 0 AND 100),
  rssi        SMALLINT,
  last_seen   TIMESTAMPTZ DEFAULT NOW(),
  active      BOOLEAN     DEFAULT TRUE,
  created_at  TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sensors_location ON sensors USING GIST(location);

-- ── ALERTS ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS alerts (
  id            UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  type          VARCHAR(64) NOT NULL,
  severity      VARCHAR(16) NOT NULL CHECK(severity IN ('critical','high','medium','low')),
  worker_id     UUID        REFERENCES workers(id),
  equipment_id  UUID        REFERENCES equipment(id),
  site_id       VARCHAR(32) REFERENCES sites(id),
  location      GEOMETRY(POINT, 4326),
  confidence    NUMERIC(5,2),
  metadata      JSONB,
  resolved_at   TIMESTAMPTZ,
  resolved_by   UUID        REFERENCES users(id),
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_site_id    ON alerts(site_id);
CREATE INDEX IF NOT EXISTS idx_alerts_created_at ON alerts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_severity   ON alerts(severity);
CREATE INDEX IF NOT EXISTS idx_alerts_location   ON alerts USING GIST(location);

-- ── INCIDENTS (OSHA-aligned) ─────────────────────────────────
CREATE TABLE IF NOT EXISTS incidents (
  id                UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  case_number       VARCHAR(32) UNIQUE NOT NULL DEFAULT ('INC-' || EXTRACT(YEAR FROM NOW()) || '-' || LPAD(FLOOR(RANDOM()*9999+1)::text, 4,'0')),
  type              VARCHAR(32) NOT NULL CHECK(type IN ('near-miss','ppe','injury','proximity','property')),
  severity          VARCHAR(16) NOT NULL CHECK(severity IN ('critical','high','medium','low')),
  worker_id         UUID        REFERENCES workers(id),
  site_id           VARCHAR(32) REFERENCES sites(id),
  zone              VARCHAR(32),
  location          GEOMETRY(POINT, 4326),
  description       TEXT        NOT NULL,
  corrective_action TEXT,
  days_lost         SMALLINT    DEFAULT 0,
  recordable        BOOLEAN     DEFAULT FALSE,
  reported_by       UUID        REFERENCES users(id),
  occurred_at       TIMESTAMPTZ DEFAULT NOW(),
  created_at        TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_incidents_site_id     ON incidents(site_id);
CREATE INDEX IF NOT EXISTS idx_incidents_occurred_at ON incidents(occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_recordable  ON incidents(recordable);

-- ── AI QUERY AUDIT LOG ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS ai_queries (
  id         UUID        PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id    UUID        REFERENCES users(id),
  query      TEXT        NOT NULL,
  response   TEXT,
  action     VARCHAR(32),
  site_id    VARCHAR(32),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_queries_user_id    ON ai_queries(user_id);
CREATE INDEX IF NOT EXISTS idx_ai_queries_site_id    ON ai_queries(site_id);
CREATE INDEX IF NOT EXISTS idx_ai_queries_created_at ON ai_queries(created_at DESC);

COMMIT;
