'use strict';
/**
 * SentinelBIM — Incident Model (Data Access Layer)
 * OSHA-aligned data access for incidents table.
 * Author: T. Inshuti Abed Patrick · Nankai University
 * Reference: "IoT-BIM Proximity Detection for Construction Safety" (2026)
 */
const { pool } = require('../utils/db');

class IncidentModel {
  static async findAll({ siteId, type, severity, from, to, limit = 100 } = {}) {
    const where = ['1=1']; const vals = [];
    if (siteId)   where.push(`i.site_id=$${vals.push(siteId)}`);
    if (type)     where.push(`i.type=$${vals.push(type)}`);
    if (severity) where.push(`i.severity=$${vals.push(severity)}`);
    if (from)     where.push(`i.occurred_at>=$${vals.push(from)}`);
    if (to)       where.push(`i.occurred_at<=$${vals.push(to)}`);
    vals.push(limit);
    const { rows } = await pool.query(
      `SELECT i.*, w.name AS worker_name, w.zone, ST_AsGeoJSON(i.location)::json AS geojson
       FROM incidents i LEFT JOIN workers w ON i.worker_id=w.id
       WHERE ${where.join(' AND ')} ORDER BY i.occurred_at DESC LIMIT $${vals.length}`,
      vals
    );
    return rows;
  }

  static async create({ type, severity, workerId, siteId, zone, description, x, z, recordable, reportedBy }) {
    const loc = x != null ? `ST_SetSRID(ST_MakePoint(${parseFloat(x)},${parseFloat(z)}),4326)` : 'NULL';
    const { rows } = await pool.query(
      `INSERT INTO incidents (type,severity,worker_id,site_id,zone,description,location,recordable,reported_by,occurred_at)
       VALUES ($1,$2,$3,$4,$5,$6,${loc},$7,$8,NOW()) RETURNING *`,
      [type, severity, workerId || null, siteId, zone, description, recordable || false, reportedBy]
    );
    return rows[0];
  }

  static async getOSHA300Summary(siteId, from, to) {
    const { rows } = await pool.query(
      `SELECT
         COUNT(*) AS total_cases,
         COUNT(*) FILTER(WHERE recordable) AS recordable_cases,
         COUNT(*) FILTER(WHERE type='injury') AS injury_cases,
         COALESCE(SUM(days_lost) FILTER(WHERE type='injury'),0) AS total_days_lost,
         COUNT(*) FILTER(WHERE type='near-miss') AS near_miss_events,
         COUNT(*) FILTER(WHERE type='ppe') AS ppe_violations
       FROM incidents
       WHERE site_id=$1 AND occurred_at BETWEEN $2 AND $3`,
      [siteId, from, to]
    );
    return rows[0];
  }
}

module.exports = IncidentModel;
