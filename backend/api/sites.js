'use strict';
const router = require('express').Router();
const { param, validationResult } = require('express-validator');
const { pool } = require('../utils/db');

// GET /api/sites
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM sites ORDER BY name');
    res.json({ sites: rows });
  } catch (e) { next(e); }
});

// GET /api/sites/:id/stats
router.get('/:id/stats', param('id').isString(), async (req, res, next) => {
  try {
    validationResult(req).throw();
    const id = req.params.id;
    const [wRow, aRow, iRow] = await Promise.all([
      pool.query(`SELECT COUNT(*) AS total, COUNT(*) FILTER(WHERE has_ppe) AS ppe_ok FROM workers WHERE site_id=$1`,[id]),
      pool.query(`SELECT COUNT(*) FILTER(WHERE severity='critical' AND resolved_at IS NULL) AS critical,
                         COUNT(*) FILTER(WHERE resolved_at IS NULL) AS open FROM alerts WHERE site_id=$1`,[id]),
      pool.query(`SELECT COUNT(*) AS total, COUNT(*) FILTER(WHERE recordable) AS recordable FROM incidents WHERE site_id=$1 AND occurred_at > NOW()-INTERVAL '30d'`,[id]),
    ]);
    res.json({
      siteId: id,
      workers: wRow.rows[0],
      alerts: aRow.rows[0],
      incidents: iRow.rows[0],
      trir: iRow.rows[0].recordable > 0
        ? ((iRow.rows[0].recordable / 200000) * 100 * 1000).toFixed(2) : '0.00',
      generatedAt: new Date().toISOString(),
    });
  } catch (e) { next(e); }
});

module.exports = router;
