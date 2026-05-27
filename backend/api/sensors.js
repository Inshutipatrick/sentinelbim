'use strict';
// ── sensors.js ────────────────────────────────────────────────
const router = require('express').Router();
const { query, validationResult } = require('express-validator');
const { pool } = require('../utils/db');

router.get('/', [query('site').optional().isString()], async (req, res, next) => {
  try {
    validationResult(req).throw();
    const { site } = req.query;
    const vals = []; const where = ['1=1'];
    if (site) where.push(`site_id = $${vals.push(site)}`);
    const { rows } = await pool.query(
      `SELECT s.*, ST_AsGeoJSON(s.location)::json AS geojson FROM sensors s WHERE ${where.join(' AND ')} ORDER BY s.type`,
      vals
    );
    res.json({ sensors: rows, total: rows.length });
  } catch (e) { next(e); }
});

module.exports = router;
