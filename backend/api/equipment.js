'use strict';
const router = require('express').Router();
const { query, param, body, validationResult } = require('express-validator');
const { pool } = require('../utils/db');

// GET /api/equipment?site=alpha&type=crane&status=active
router.get('/', [
  query('site').optional().isString(),
  query('type').optional().isString(),
  query('status').optional().isIn(['active','idle','maintenance','offline']),
], async (req, res, next) => {
  try {
    validationResult(req).throw();
    const { site, type, status } = req.query;
    const where = ['1=1']; const vals = [];
    if (site)   where.push(`site_id = $${vals.push(site)}`);
    if (type)   where.push(`type ILIKE $${vals.push('%'+type+'%')}`);
    if (status) where.push(`status = $${vals.push(status)}`);
    const { rows } = await pool.query(
      `SELECT e.*, ST_AsGeoJSON(e.location)::json AS geojson
       FROM equipment e WHERE ${where.join(' AND ')} ORDER BY e.type`,
      vals
    );
    res.json({ equipment: rows, total: rows.length });
  } catch (e) { next(e); }
});

// PATCH /api/equipment/:id/status
router.patch('/:id/status',
  param('id').isUUID(),
  body('status').isIn(['active','idle','maintenance','offline']),
  async (req, res, next) => {
    try {
      validationResult(req).throw();
      const { rows } = await pool.query(
        `UPDATE equipment SET status=$1, updated_at=NOW() WHERE id=$2 RETURNING *`,
        [req.body.status, req.params.id]
      );
      if (!rows.length) return res.status(404).json({ message: 'Equipment not found' });
      res.json(rows[0]);
    } catch (e) { next(e); }
  }
);

module.exports = router;
