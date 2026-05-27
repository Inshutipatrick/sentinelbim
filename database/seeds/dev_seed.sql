-- SentinelBIM — Development Seed Data
-- Run after 001_initial_schema.sql
-- Author: T. Inshuti Abed Patrick · Nankai University

BEGIN;

-- ── Sites ─────────────────────────────────────────────────────
INSERT INTO sites (id, name, address, timezone) VALUES
  ('alpha', 'Site Alpha — Tianjin Tower', '12 Binhai New Area, Tianjin', 'Asia/Shanghai'),
  ('beta',  'Site Beta — Nankai Campus',  '94 Weijin Road, Nankai, Tianjin', 'Asia/Shanghai'),
  ('gamma', 'Site Gamma — Riverside Loft','18 Haihe East Road, Tianjin', 'Asia/Shanghai')
ON CONFLICT DO NOTHING;

-- ── Users (passwords = bcrypt of "demo1234") ─────────────────
INSERT INTO users (id, name, email, password_hash, role) VALUES
  ('00000000-0000-0000-0000-000000000001','Admin User','admin@sentinelbim.io',
   '$2b$10$X3.H/dGSNfFNlElhpBvOoO3RFPLnPWh0gQ.NP5pGwM1XQY2r4FJuK','admin'),
  ('00000000-0000-0000-0000-000000000002','Sarah Chen','safety@sentinelbim.io',
   '$2b$10$X3.H/dGSNfFNlElhpBvOoO3RFPLnPWh0gQ.NP5pGwM1XQY2r4FJuK','safety'),
  ('00000000-0000-0000-0000-000000000003','Mike Torres','engineer@sentinelbim.io',
   '$2b$10$X3.H/dGSNfFNlElhpBvOoO3RFPLnPWh0gQ.NP5pGwM1XQY2r4FJuK','engineer')
ON CONFLICT DO NOTHING;

-- ── Equipment ─────────────────────────────────────────────────
INSERT INTO equipment (type, model, site_id, status, location, exclusion_radius_m) VALUES
  ('Tower Crane', 'Liebherr 280 EC-H', 'alpha', 'active',
   ST_SetSRID(ST_MakePoint(18,0),4326), 22.0),
  ('Excavator', 'CAT 320', 'alpha', 'active',
   ST_SetSRID(ST_MakePoint(-18,8),4326), 5.0),
  ('Forklift', 'Linde H50', 'alpha', 'idle',
   ST_SetSRID(ST_MakePoint(-12,-14),4326), 3.0),
  ('Concrete Pump', 'Putzmeister M38', 'alpha', 'active',
   ST_SetSRID(ST_MakePoint(-20,-5),4326), 4.0);

-- ── Sensors ───────────────────────────────────────────────────
INSERT INTO sensors (type, anchor_id, site_id, battery, location) VALUES
  ('UWB','UWB-01','alpha',92, ST_SetSRID(ST_MakePoint(-40,40),4326)),
  ('UWB','UWB-02','alpha',88, ST_SetSRID(ST_MakePoint(40,40),4326)),
  ('UWB','UWB-03','alpha',95, ST_SetSRID(ST_MakePoint(-40,-40),4326)),
  ('UWB','UWB-04','alpha',79, ST_SetSRID(ST_MakePoint(40,-40),4326)),
  ('BLE','BLE-01','alpha',64, ST_SetSRID(ST_MakePoint(0,0),4326)),
  ('CAM','CAM-01','alpha',100,ST_SetSRID(ST_MakePoint(0,30),4326));

-- ── Sample incidents ──────────────────────────────────────────
INSERT INTO incidents (type, severity, site_id, zone, description, recordable, occurred_at) VALUES
  ('near-miss','critical','alpha','Crane Zone',
   'Worker entered crane sweep radius without clearance. Boom passed within 1.2m.',
   TRUE, NOW() - INTERVAL '2 hours'),
  ('ppe','high','alpha','Level-2',
   'Hard hat removed in active construction zone. Verbal warning issued.',
   FALSE, NOW() - INTERVAL '4 hours'),
  ('proximity','medium','alpha','Perimeter',
   'Worker within 1.5m of moving excavator. Stopped before contact.',
   TRUE, NOW() - INTERVAL '6 hours');

COMMIT;
