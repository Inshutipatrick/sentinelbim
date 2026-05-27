'use strict';
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const authRoutes = require('./api/auth');
const workerRoutes = require('./api/workers');
const equipmentRoutes = require('./api/equipment');
const alertRoutes = require('./api/alerts');
const incidentRoutes = require('./api/incidents');
const siteRoutes = require('./api/sites');
const sensorRoutes = require('./api/sensors');
const analyticsRoutes = require('./api/analytics');
const aiRoutes = require('./api/ai');
const reportRoutes = require('./api/reports');

const { authenticate } = require('./middleware/auth');
const errorHandler = require('./middleware/errorHandler');
const logger = require('./utils/logger');

const app = express();

// ── Security & Parsing ───────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      connectSrc: ["'self'", 'https://generativelanguage.googleapis.com'],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
    },
  },
}));
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(morgan('combined', { stream: { write: msg => logger.http(msg.trim()) } }));

// ── Rate limiting ────────────────────────────────────────────
app.use('/api/', rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
}));

// ── Health check ─────────────────────────────────────────────
app.get('/health', (req, res) => res.json({ status: 'ok', ts: Date.now() }));

// ── Public routes ─────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/ai/status', aiRoutes); // key-check — no auth needed

// ── Protected routes ──────────────────────────────────────────
app.use('/api/workers', authenticate, workerRoutes);
app.use('/api/equipment', authenticate, equipmentRoutes);
app.use('/api/alerts', authenticate, alertRoutes);
app.use('/api/incidents', authenticate, incidentRoutes);
app.use('/api/sites', authenticate, siteRoutes);
app.use('/api/sensors', authenticate, sensorRoutes);
app.use('/api/analytics', authenticate, analyticsRoutes);
app.use('/api/ai', authenticate, aiRoutes);
app.use('/api/reports', authenticate, reportRoutes);

// ── Error handler ─────────────────────────────────────────────
app.use(errorHandler);

module.exports = app;
