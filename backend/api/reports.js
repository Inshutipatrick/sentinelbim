'use strict';
const router = require('express').Router();
const { body, param, validationResult } = require('express-validator');
const { pool } = require('../utils/db');
const { requireRole } = require('../middleware/auth');

// POST /api/reports/osha300 — generate Form 300 log
router.post('/osha300', requireRole(['admin', 'safety']), [
  body('siteId').isString(),
  body('from').isISO8601(),
  body('to').isISO8601(),
], async (req, res, next) => {
  try {
    validationResult(req).throw();
    const { siteId, from, to } = req.body;

    const { rows: incidents } = await pool.query(
      `SELECT i.id, i.case_number, i.occurred_at::date AS date,
              w.name AS employee_name, i.zone AS department,
              i.description, i.type, i.severity,
              i.days_lost, i.recordable
       FROM incidents i
       LEFT JOIN workers w ON i.worker_id = w.id
       WHERE i.site_id = $1
         AND i.occurred_at BETWEEN $2 AND $3
       ORDER BY i.occurred_at DESC`,
      [siteId, from, to]
    );

    const recordable = incidents.filter(i => i.recordable);
    const injuries = incidents.filter(i => i.type === 'injury');

    const report = {
      form: 'OSHA-300',
      establishment: `SentinelBIM Construction — Site ${siteId.toUpperCase()}`,
      period: { from, to },
      generatedAt: new Date().toISOString(),
      generatedBy: req.user.name,
      summary: {
        totalCases: incidents.length,
        recordableCases: recordable.length,
        lostWorkdayCases: injuries.length,
        totalDaysLost: injuries.reduce((s, i) => s + (i.days_lost || 0), 0),
        nearMissEvents: incidents.filter(i => i.type === 'near-miss').length,
        ppeViolations: incidents.filter(i => i.type === 'ppe').length,
        trir: recordable.length > 0
          ? ((recordable.length / 200000) * 100 * 1000).toFixed(2)
          : '0.00',
      },
      cases: incidents,
    };

    res.json(report);
  } catch (err) { next(err); }
});

// GET /api/reports/osha301/:incidentId — Form 301 individual report
router.get('/osha301/:incidentId',
  requireRole(['admin', 'safety']),
  param('incidentId').isUUID(),
  async (req, res, next) => {
    try {
      validationResult(req).throw();
      const { rows } = await pool.query(
        `SELECT i.*,
                w.name AS employee_name, w.zone AS department,
                w.date_of_birth, w.job_title,
                u.name AS supervisor_name,
                ST_AsGeoJSON(i.location)::json AS geojson
         FROM incidents i
         LEFT JOIN workers w ON i.worker_id = w.id
         LEFT JOIN users u ON i.reported_by = u.id
         WHERE i.id = $1`,
        [req.params.incidentId]
      );
      if (!rows.length) return res.status(404).json({ message: 'Incident not found' });

      const inc = rows[0];
      res.json({
        form: 'OSHA-301',
        caseNumber: inc.case_number,
        employee: {
          name: inc.employee_name,
          department: inc.department,
          dateOfBirth: inc.date_of_birth,
          jobTitle: inc.job_title,
        },
        incident: {
          date: inc.occurred_at,
          location: inc.zone,
          description: inc.description,
          type: inc.type,
          severity: inc.severity,
          daysLost: inc.days_lost,
          recordable: inc.recordable,
        },
        investigation: {
          supervisor: inc.supervisor_name,
          correctiveAction: inc.corrective_action,
          reportedAt: inc.created_at,
        },
      });
    } catch (err) { next(err); }
  }
);

module.exports = router;
