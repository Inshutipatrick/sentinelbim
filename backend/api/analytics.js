'use strict';
const router = require('express').Router();
const { query, validationResult } = require('express-validator');
const { pool } = require('../utils/db');

// GET /api/analytics/risk?site=alpha
router.get('/risk', [query('site').optional().isString()], async (req, res, next) => {
  try {
    validationResult(req).throw();
    const site = req.query.site || 'alpha';
    const { rows } = await pool.query(
      `SELECT
         COUNT(*) FILTER(WHERE severity='critical' AND resolved_at IS NULL) AS critical_alerts,
         COUNT(*) FILTER(WHERE severity='high' AND resolved_at IS NULL) AS high_alerts,
         COUNT(*) FILTER(WHERE NOT has_ppe) AS ppe_violations
       FROM alerts a FULL JOIN workers w ON w.site_id=a.site_id
       WHERE COALESCE(a.site_id,w.site_id)=$1`, [site]
    );
    const r = rows[0];
    const score = Math.min(100,
      (r.critical_alerts * 20) + (r.high_alerts * 8) + (r.ppe_violations * 3));
    res.json({ siteId: site, score, ...r, generatedAt: new Date().toISOString() });
  } catch (e) { next(e); }
});

// GET /api/analytics/heatmap?site=alpha&hours=8
router.get('/heatmap', [
  query('site').optional().isString(),
  query('hours').optional().isInt({ min:1,max:168 }).toInt(),
], async (req, res, next) => {
  try {
    validationResult(req).throw();
    const { site='alpha', hours=8 } = req.query;
    const { rows } = await pool.query(
      `SELECT ST_X(location::geometry) AS x, ST_Y(location::geometry) AS z,
              COUNT(*) AS density, severity
       FROM alerts
       WHERE site_id=$1 AND created_at > NOW()-($2 || ' hours')::interval
         AND location IS NOT NULL
       GROUP BY x, z, severity
       ORDER BY density DESC LIMIT 500`,
      [site, hours]
    );
    res.json({ heatmap: rows, siteId: site, hours, generatedAt: new Date().toISOString() });
  } catch (e) { next(e); }
});

module.exports = router;

// GET /api/analytics/summary?site=alpha — dashboard KPI summary
router.get('/summary', [query('site').optional().isString()], async (req, res, next) => {
  try {
    const site = req.query.site || 'alpha';
    const [alertRow, workerRow, incRow] = await Promise.all([
      pool.query(
        `SELECT
           COUNT(*) FILTER(WHERE severity='critical' AND resolved_at IS NULL) AS critical,
           COUNT(*) FILTER(WHERE severity='high' AND resolved_at IS NULL) AS high,
           COUNT(*) FILTER(WHERE resolved_at IS NOT NULL AND created_at > NOW()-INTERVAL'24h') AS resolved_24h
         FROM alerts WHERE site_id=$1`, [site]),
      pool.query(
        `SELECT COUNT(*) AS total,
                COUNT(*) FILTER(WHERE has_ppe=FALSE) AS ppe_violations,
                COUNT(*) FILTER(WHERE last_seen > NOW()-INTERVAL'5m') AS active
         FROM workers WHERE site_id=$1`, [site]),
      pool.query(
        `SELECT COUNT(*) AS total_incidents,
                COUNT(*) FILTER(WHERE recordable=TRUE) AS recordable
         FROM incidents WHERE site_id=$1 AND occurred_at > NOW()-INTERVAL'30d'`, [site]),
    ]);
    res.json({
      siteId: site,
      alerts: alertRow.rows[0],
      workers: workerRow.rows[0],
      incidents: incRow.rows[0],
      generatedAt: new Date().toISOString(),
    });
  } catch (e) { next(e); }
});

// GET /api/analytics/trends?site=alpha&days=7
router.get('/trends', [
  query('site').optional().isString(),
  query('days').optional().isInt({ min: 1, max: 90 }).toInt(),
], async (req, res, next) => {
  try {
    const { site = 'alpha', days = 7 } = req.query;
    const { rows } = await pool.query(
      `SELECT DATE_TRUNC('day', created_at) AS day,
              severity,
              COUNT(*) AS count
       FROM alerts
       WHERE site_id=$1 AND created_at > NOW()-($2 || ' days')::interval
       GROUP BY day, severity
       ORDER BY day ASC`,
      [site, days]
    );
    res.json({ trends: rows, siteId: site, days, generatedAt: new Date().toISOString() });
  } catch (e) { next(e); }
});
