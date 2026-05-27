'use strict';
/**
 * SentinelBIM — AI NLP Route (Google Gemini)
 * Uses the official @google/generative-ai SDK with Gemini 1.5 Flash.
 * Free tier: 15 req/min — https://aistudio.google.com/app/apikey
 *
 * Author: T. Inshuti Abed Patrick · Nankai University
 * Reference: "IoT-BIM Proximity Detection for Construction Safety" (2026)
 */
'use strict';
const router   = require('express').Router();
const { body, query, validationResult } = require('express-validator');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const rateLimit = require('express-rate-limit');
const { pool }  = require('../utils/db');
const logger    = require('../utils/logger');

// ── Gemini client (lazy-init so missing key gives a clean error) ─────────
let _geminiModel = null;
function getModel() {
  if (_geminiModel) return _geminiModel;
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not configured');
  const genAI = new GoogleGenerativeAI(key);
  _geminiModel = genAI.getGenerativeModel({
    model: 'gemini-1.5-flash',
    generationConfig: { maxOutputTokens: 600, temperature: 0.3 },
    systemInstruction: SYSTEM_PROMPT,
  });
  return _geminiModel;
}

const SYSTEM_PROMPT = `You are the SentinelBIM AI assistant for an intelligent \
construction site safety platform. You monitor workers, equipment, crane \
operations, and safety incidents in real time. \
Always respond in 2-3 sentences using real numbers from the scene context provided. \
End EVERY response with this exact JSON block on its own line: \
{"action":"<highlight_crane|highlight_no_ppe|highlight_risk|evacuate|clear|osha_export|none>","detail":"<brief label>"} \
Be factual, safety-focused, and concise.`;

// ── Per-user AI rate limit: 20 requests / minute ─────────────────────────
const aiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: req => req.user?.id || req.ip,
  message: { message: 'AI query rate limit exceeded — please wait a minute.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// ── Helpers ──────────────────────────────────────────────────────────────
function parseActionBlock(rawText) {
  const m = rawText.match(/\{[^{}]*"action"[^{}]*\}/);
  if (!m) return { responseText: rawText.trim(), action: { action: 'none', detail: '' } };
  try {
    const action = JSON.parse(m[0]);
    const responseText = rawText.replace(m[0], '').trim();
    return { responseText, action };
  } catch {
    return { responseText: rawText.trim(), action: { action: 'none', detail: '' } };
  }
}

// ── POST /api/ai/query ───────────────────────────────────────────────────
router.post('/query', aiLimiter, [
  body('query').isString().trim().isLength({ min: 1, max: 500 }),
  body('sceneContext').optional().isObject(),
], async (req, res, next) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ errors: errors.array() });

    const { query: userQuery, sceneContext = {} } = req.body;
    const siteId = sceneContext.siteId || 'alpha';

    // Enrich with live DB data (non-fatal if DB unavailable)
    let liveCtx = { ...sceneContext };
    try {
      const [wRow, incRows] = await Promise.all([
        pool.query(
          'SELECT COUNT(*) AS total, COUNT(*) FILTER(WHERE NOT has_ppe) AS ppe_violations FROM workers WHERE site_id=$1',
          [siteId]),
        pool.query(
          `SELECT type,severity,zone,occurred_at FROM incidents
           WHERE site_id=$1 AND occurred_at>NOW()-INTERVAL'1h'
           ORDER BY occurred_at DESC LIMIT 5`,
          [siteId]),
      ]);
      liveCtx.db = {
        totalWorkers:    wRow.rows[0]?.total          || sceneContext.workersTotal,
        ppeViolations:   wRow.rows[0]?.ppe_violations || sceneContext.ppeMissingCount,
        recentIncidents: incRows.rows,
      };
    } catch (e) {
      logger.warn('DB enrich skipped:', e.message);
    }

    const prompt = `Scene context:\n${JSON.stringify(liveCtx, null, 2)}\n\nUser query: ${userQuery}`;

    let rawText;
    try {
      const result = await getModel().generateContent(prompt);
      rawText = result.response.text();
    } catch (err) {
      logger.error('Gemini API error:', err.message);
      return res.status(502).json({ message: 'Gemini API unavailable', detail: err.message });
    }

    const { responseText, action } = parseActionBlock(rawText);

    // Audit log (non-blocking)
    pool.query(
      'INSERT INTO ai_queries (user_id,query,response,action,site_id,created_at) VALUES ($1,$2,$3,$4,$5,NOW())',
      [req.user.id, userQuery, responseText, action.action, siteId]
    ).catch(e => logger.warn('AI audit log failed:', e.message));

    res.json({ response: responseText, action });
  } catch (err) {
    logger.error('AI route error:', err.message);
    next(err);
  }
});

// ── GET /api/ai/history — last 20 AI queries for current user ────────────
router.get('/history', [
  query('limit').optional().isInt({ min: 1, max: 50 }).toInt(),
], async (req, res, next) => {
  try {
    const limit = req.query.limit || 20;
    const { rows } = await pool.query(
      `SELECT id, query, response, action, site_id, created_at
       FROM ai_queries WHERE user_id=$1
       ORDER BY created_at DESC LIMIT $2`,
      [req.user.id, limit]
    );
    res.json({ history: rows });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/ai/status — confirm Gemini key is configured ───────────────
router.get('/status', (req, res) => {
  const configured = !!process.env.GEMINI_API_KEY;
  res.json({
    provider: 'Google Gemini 1.5 Flash',
    configured,
    model: 'gemini-1.5-flash',
    message: configured
      ? 'Gemini AI is ready'
      : 'Set GEMINI_API_KEY in .env to enable the NLP assistant',
  });
});

module.exports = router;
