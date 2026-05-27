'use strict';
const router = require('express').Router();
const { query, param, body, validationResult } = require('express-validator');
const { pool } = require('../utils/db');
const { requireRole } = require('../middleware/auth');

// GET /api/workers?site=alpha&zone=crane&ppe=false
router.get('/', [
  query('site').optional().isString(),
  query('zone').optional().isString(),
  query('ppe').optional().isBoolean(),
  query('limit').optional().isInt({ min: 1, max: 500 }).toInt(),
], async (req, res, next) => {
  try {
    validationResult(req).throw();
    const { site, zone, ppe, limit = 200 } = req.query;
    const where = ['1=1'];
    const vals = [];
    if (site) { where.push(`site_id = $${vals.push(site)}`); }
    if (zone) { where.push(`zone = $${vals.push(zone)}`); }
    if (ppe !== undefined) { where.push(`has_ppe = $${vals.push(ppe === 'true')}`); }
    vals.push(limit);
    const { rows } = await pool.query(
      `SELECT w.*, ST_AsGeoJSON(w.location)::json AS geojson
       FROM workers w
       WHERE ${where.join(' AND ')}
       ORDER BY w.last_seen DESC
       LIMIT $${vals.length}`,
      vals
    );
    res.json({ workers: rows, total: rows.length });
  } catch (err) { next(err); }
});

// GET /api/workers/:id
router.get('/:id', param('id').isUUID(), async (req, res, next) => {
  try {
    validationResult(req).throw();
    const { rows } = await pool.query(
      `SELECT w.*, ST_AsGeoJSON(w.location)::json AS geojson,
              json_agg(a ORDER BY a.created_at DESC) FILTER (WHERE a.id IS NOT NULL) AS recent_alerts
       FROM workers w
       LEFT JOIN alerts a ON a.worker_id = w.id AND a.created_at > NOW() - INTERVAL '24h'
       WHERE w.id = $1
       GROUP BY w.id`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Worker not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

// PATCH /api/workers/:id/ppe
router.patch('/:id/ppe',
  requireRole(['admin', 'safety']),
  param('id').isUUID(),
  body('ppe').isBoolean(),
  async (req, res, next) => {
    try {
      validationResult(req).throw();
      const { rows } = await pool.query(
        `UPDATE workers SET has_ppe = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
        [req.body.ppe, req.params.id]
      );
      if (!rows.length) return res.status(404).json({ message: 'Worker not found' });
      res.json(rows[0]);
    } catch (err) { next(err); }
  }
);

// PATCH /api/workers/:id/position (called by sensor ingest service)
router.patch('/:id/position',
  requireRole(['admin', 'engineer']),
  param('id').isUUID(),
  body('x').isFloat(),
  body('z').isFloat(),
  async (req, res, next) => {
    try {
      validationResult(req).throw();
      const { x, z } = req.body;
      await pool.query(
        `UPDATE workers
         SET location = ST_SetSRID(ST_MakePoint($1, $2), 4326),
             x = $1, z = $2, last_seen = NOW()
         WHERE id = $3`,
        [x, z, req.params.id]
      );
      res.json({ ok: true });
    } catch (err) { next(err); }
  }
);

module.exports = router;
