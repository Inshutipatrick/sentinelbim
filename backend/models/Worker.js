'use strict';
/**
 * SentinelBIM — Worker Model (Data Access Layer)
 * Author: T. Inshuti Abed Patrick · Nankai University
 */
const { pool } = require('../utils/db');

class WorkerModel {
  static async findAll({ siteId, zone, hasPPE, limit = 200 } = {}) {
    const where = ['1=1']; const vals = [];
    if (siteId) where.push(`site_id = $${vals.push(siteId)}`);
    if (zone)   where.push(`zone = $${vals.push(zone)}`);
    if (hasPPE !== undefined) where.push(`has_ppe = $${vals.push(hasPPE)}`);
    vals.push(limit);
    const { rows } = await pool.query(
      `SELECT *, ST_AsGeoJSON(location)::json AS geojson FROM workers
       WHERE ${where.join(' AND ')} ORDER BY last_seen DESC LIMIT $${vals.length}`,
      vals
    );
    return rows;
  }

  static async findById(id) {
    const { rows } = await pool.query(
      'SELECT *, ST_AsGeoJSON(location)::json AS geojson FROM workers WHERE id=$1', [id]
    );
    return rows[0] || null;
  }

  static async updatePosition(id, x, z) {
    await pool.query(
      `UPDATE workers SET location=ST_SetSRID(ST_MakePoint($1,$2),4326), x=$1, z=$2, last_seen=NOW() WHERE id=$3`,
      [x, z, id]
    );
  }

  static async updatePPE(id, hasPPE) {
    const { rows } = await pool.query(
      'UPDATE workers SET has_ppe=$1, updated_at=NOW() WHERE id=$2 RETURNING *',
      [hasPPE, id]
    );
    return rows[0] || null;
  }

  static async countBySite(siteId) {
    const { rows } = await pool.query(
      `SELECT COUNT(*) AS total,
              COUNT(*) FILTER(WHERE has_ppe) AS ppe_compliant,
              COUNT(*) FILTER(WHERE NOT has_ppe) AS ppe_violations,
              COUNT(*) FILTER(WHERE last_seen > NOW()-INTERVAL '30s') AS active_now
       FROM workers WHERE site_id=$1`, [siteId]
    );
    return rows[0];
  }

  // Spatial: find workers within radius of a point
  static async findWithinRadius(x, z, radiusM, siteId) {
    const { rows } = await pool.query(
      `SELECT *, ST_Distance(location::geography, ST_SetSRID(ST_MakePoint($1,$2),4326)::geography) AS dist_m
       FROM workers
       WHERE ST_DWithin(location::geography, ST_SetSRID(ST_MakePoint($1,$2),4326)::geography, $3)
         AND site_id=$4
         AND last_seen > NOW()-INTERVAL '30s'
       ORDER BY dist_m`,
      [x, z, radiusM, siteId]
    );
    return rows;
  }
}

module.exports = WorkerModel;
