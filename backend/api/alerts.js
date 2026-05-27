'use strict';
const router = require('express').Router();
const { query, param, validationResult } = require('express-validator');
const { pool } = require('../utils/db');
const { broadcast } = require('../services/websocket');

// GET /api/alerts?severity=critical&resolved=false&site=alpha&limit=50
router.get('/', [
  query('severity').optional().isIn(['critical','high','medium','low']),
  query('resolved').optional().isBoolean(),
  query('site').optional().isString(),
  query('limit').optional().isInt({ min:1, max:500 }).toInt(),
], async (req, res, next) => {
  try {
    validationResult(req).throw();
    const { severity, resolved, site, limit = 100 } = req.query;
    const where = ['1=1']; const vals = [];
    if (severity)  where.push(`a.severity = $${vals.push(severity)}`);
    if (site)      where.push(`a.site_id = $${vals.push(site)}`);
    if (resolved !== undefined) {
      where.push(resolved === 'true' ? 'a.resolved_at IS NOT NULL' : 'a.resolved_at IS NULL');
    }
    vals.push(limit);
    const { rows } = await pool.query(
      `SELECT a.*, w.name AS worker_name, e.type AS equipment_type
       FROM alerts a
       LEFT JOIN workers w ON a.worker_id = w.id
       LEFT JOIN equipment e ON a.equipment_id = e.id
       WHERE ${where.join(' AND ')}
       ORDER BY a.created_at DESC LIMIT $${vals.length}`,
      vals
    );
    res.json({ alerts: rows, total: rows.length });
  } catch (e) { next(e); }
});

// POST /api/alerts/:id/acknowledge
router.post('/:id/acknowledge', param('id').isUUID(), async (req, res, next) => {
  try {
    validationResult(req).throw();
    const { rows } = await pool.query(
      `UPDATE alerts SET resolved_at=NOW(), resolved_by=$1 WHERE id=$2 RETURNING *`,
      [req.user.id, req.params.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Alert not found' });
    broadcast('alert:resolved', { id: rows[0].id, resolvedAt: rows[0].resolved_at });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

module.exports = router;
