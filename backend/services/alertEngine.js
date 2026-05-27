'use strict';
/**
 * SentinelBIM — Alert Engine Service
 * Runs spatial proximity checks every 500ms against the PostGIS database.
 * Publishes alerts via Socket.io and stores them in the incidents table.
 *
 * Reference: T. Inshuti Abed Patrick, "IoT-BIM Proximity Detection for
 * Construction Safety" (2026), Nankai University.
 */
const { pool } = require('../utils/db');
const { broadcast } = require('./websocket');
const logger = require('../utils/logger');

const CRANE_RADIUS_M   = parseFloat(process.env.ALERT_CRANE_RADIUS_M   || '22.0');
const PROXIMITY_M      = parseFloat(process.env.ALERT_PROXIMITY_THRESHOLD_M || '2.0');
const TICK_MS          = parseInt(process.env.WS_TICK_INTERVAL_MS || '500');

// Track last-seen alert states to avoid duplicate floods
const _seenAlerts = new Map();
const COOLDOWN_MS = 15000;

function _cooldownKey(workerId, type) { return `${workerId}:${type}`; }

async function runProximityCheck() {
  try {
    // 1. Worker–Equipment proximity
    const { rows: proxRows } = await pool.query(`
      SELECT w.id AS worker_id, w.name AS worker_name, w.site_id,
             e.id AS equip_id, e.type AS equip_type,
             ROUND(ST_Distance(w.location::geography, e.location::geography)::numeric, 2) AS dist_m
      FROM workers w
      JOIN equipment e ON e.site_id = w.site_id AND e.status = 'active'
      WHERE ST_DWithin(w.location::geography, e.location::geography, $1)
        AND w.last_seen > NOW() - INTERVAL '10s'
      LIMIT 20
    `, [PROXIMITY_M]);

    for (const row of proxRows) {
      const key = _cooldownKey(row.worker_id, 'PROXIMITY');
      if (_seenAlerts.has(key) && Date.now() - _seenAlerts.get(key) < COOLDOWN_MS) continue;
      _seenAlerts.set(key, Date.now());
      const alert = {
        id: `alert-${Date.now()}-${row.worker_id.slice(0,6)}`,
        type: 'PROXIMITY_EQUIPMENT',
        severity: row.dist_m < 1.0 ? 'critical' : 'high',
        message: `${row.worker_name} within ${row.dist_m}m of ${row.equip_type}`,
        workerId: row.worker_id, workerName: row.worker_name,
        equipId: row.equip_id, equipType: row.equip_type,
        siteId: row.site_id, distM: row.dist_m,
        ts: new Date().toISOString(),
      };
      broadcast('alert:new', alert, `site:${row.site_id}`);
      await pool.query(
        `INSERT INTO alerts (type, severity, worker_id, equipment_id, site_id, metadata, created_at)
         VALUES ($1,$2,$3,$4,$5,$6::jsonb,NOW()) ON CONFLICT DO NOTHING`,
        [alert.type, alert.severity, row.worker_id, row.equip_id, row.site_id, JSON.stringify(alert)]
      );
    }

    // 2. Crane exclusion zone check (radius only — boom angle handled client-side)
    const { rows: craneRows } = await pool.query(`
      SELECT w.id AS worker_id, w.name AS worker_name, w.site_id,
             e.id AS crane_id,
             ROUND(ST_Distance(w.location::geography, e.location::geography)::numeric, 2) AS dist_m
      FROM workers w
      JOIN equipment e ON e.site_id = w.site_id AND e.type ILIKE '%crane%' AND e.status = 'active'
      WHERE ST_DWithin(w.location::geography, e.location::geography, $1)
        AND w.last_seen > NOW() - INTERVAL '10s'
      LIMIT 10
    `, [CRANE_RADIUS_M]);

    for (const row of craneRows) {
      const key = _cooldownKey(row.worker_id, 'CRANE');
      if (_seenAlerts.has(key) && Date.now() - _seenAlerts.get(key) < COOLDOWN_MS) continue;
      _seenAlerts.set(key, Date.now());
      broadcast('alert:new', {
        id: `crane-${Date.now()}`,
        type: 'PROXIMITY_CRANE',
        severity: 'critical',
        message: `${row.worker_name} inside crane exclusion zone (${row.dist_m}m)`,
        workerId: row.worker_id, siteId: row.site_id, distM: row.dist_m,
        ts: new Date().toISOString(),
      }, `site:${row.site_id}`);
    }
    // 3. PPE violation check
    const { rows: ppeRows } = await pool.query(`
      SELECT id AS worker_id, name AS worker_name, site_id, zone
      FROM workers
      WHERE has_ppe = FALSE AND last_seen > NOW() - INTERVAL '10s'
      LIMIT 20
    `);

    for (const row of ppeRows) {
      const key = _cooldownKey(row.worker_id, 'PPE');
      if (_seenAlerts.has(key) && Date.now() - _seenAlerts.get(key) < COOLDOWN_MS) continue;
      _seenAlerts.set(key, Date.now());
      const alert = {
        id: `ppe-${Date.now()}-${row.worker_id.slice(0,6)}`,
        type: 'PPE_VIOLATION',
        severity: 'high',
        message: `${row.worker_name} detected without required PPE in zone ${row.zone || 'unknown'}`,
        workerId: row.worker_id, workerName: row.worker_name,
        siteId: row.site_id, zone: row.zone,
        ts: new Date().toISOString(),
      };
      broadcast('alert:new', alert, `site:${row.site_id}`);
      await pool.query(
        `INSERT INTO alerts (type, severity, worker_id, site_id, metadata, created_at)
         VALUES ($1,$2,$3,$4,$5::jsonb,NOW()) ON CONFLICT DO NOTHING`,
        [alert.type, alert.severity, row.worker_id, row.site_id, JSON.stringify(alert)]
      );
    }
  } catch (err) {
    logger.error('Alert engine error:', err.message);
  }
}

function startAlertEngine() {
  logger.info(`Alert engine started (tick=${TICK_MS}ms, proximity=${PROXIMITY_M}m, crane=${CRANE_RADIUS_M}m)`);
  setInterval(runProximityCheck, TICK_MS);
}

module.exports = { startAlertEngine };
