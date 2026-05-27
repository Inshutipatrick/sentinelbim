'use strict';
const router = require('express').Router();
const { query, param, body, validationResult } = require('express-validator');
const { pool } = require('../utils/db');
const { requireRole } = require('../middleware/auth');

// GET /api/incidents?site=alpha&type=near-miss&severity=critical&from=2026-05-01
router.get('/', [
  query('site').optional().isString(),
  query('type').optional().isIn(['near-miss', 'ppe', 'injury', 'proximity', 'all']),
  query('severity').optional().isIn(['critical', 'high', 'medium', 'low']),
  query('from').optional().isISO8601(),
  query('to').optional().isISO8601(),
  query('limit').optional().isInt({ min: 1, max: 1000 }).toInt(),
], async (req, res, next) => {
  try {
    validationResult(req).throw();
    const { site, type, severity, from, to, limit = 100 } = req.query;
    const where = ['1=1'];
    const vals = [];
    if (site) where.push(`i.site_id = $${vals.push(site)}`);
    if (type && type !== 'all') where.push(`i.type = $${vals.push(type)}`);
    if (severity) where.push(`i.severity = $${vals.push(severity)}`);
    if (from) where.push(`i.occurred_at >= $${vals.push(from)}`);
    if (to) where.push(`i.occurred_at <= $${vals.push(to)}`);
    vals.push(limit);
    const { rows } = await pool.query(
      `SELECT i.*, w.name AS worker_name, w.zone,
              ST_AsGeoJSON(i.location)::json AS geojson
       FROM incidents i
       LEFT JOIN workers w ON i.worker_id = w.id
       WHERE ${where.join(' AND ')}
       ORDER BY i.occurred_at DESC
       LIMIT $${vals.length}`,
      vals
    );
    res.json({ incidents: rows, total: rows.length });
  } catch (err) { next(err); }
});

// POST /api/incidents
router.post('/', requireRole(['admin', 'safety']), [
  body('type').isIn(['near-miss', 'ppe', 'injury', 'proximity']),
  body('severity').isIn(['critical', 'high', 'medium', 'low']),
  body('worker_id').optional().isUUID(),
  body('site_id').isString(),
  body('zone').optional().isString(),
  body('description').isString().isLength({ min: 5, max: 2000 }),
  body('x').optional().isFloat(),
  body('z').optional().isFloat(),
], async (req, res, next) => {
  try {
    validationResult(req).throw();
    const { type, severity, worker_id, site_id, zone, description, x, z } = req.body;
    const { rows } = await pool.query(
      `INSERT INTO incidents
         (type, severity, worker_id, site_id, zone, description, location, reported_by, occurred_at)
       VALUES ($1,$2,$3,$4,$5,$6,
         ${x != null ? `ST_SetSRID(ST_MakePoint($7,$8),4326)` : 'NULL'},
         $${x != null ? 9 : 7}, NOW())
       RETURNING *`,
      x != null
        ? [type, severity, worker_id || null, site_id, zone, description, x, z, req.user.id]
        : [type, severity, worker_id || null, site_id, zone, description, req.user.id]
    );
    res.status(201).json(rows[0]);
  } catch (err) { next(err); }
});

// GET /api/incidents/:id
router.get('/:id', param('id').isUUID(), async (req, res, next) => {
  try {
    validationResult(req).throw();
    const { rows } = await pool.query(
      `SELECT i.*, w.name AS worker_name, u.name AS reporter_name,
              ST_AsGeoJSON(i.location)::json AS geojson
       FROM incidents i
       LEFT JOIN workers w ON i.worker_id = w.id
       LEFT JOIN users u ON i.reported_by = u.id
       WHERE i.id = $1`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Incident not found' });
    res.json(rows[0]);
  } catch (err) { next(err); }
});

module.exports = router;
