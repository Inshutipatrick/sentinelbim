'use strict';
const router = require('express').Router();
const { body, validationResult } = require('express-validator');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../utils/db');
const logger = require('../utils/logger');

// POST /api/auth/login
router.post('/login', [
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 1 }),
  body('role').optional().isIn(['admin', 'safety', 'engineer']),
], async (req, res, next) => {
  try {
    validationResult(req).throw();
    const { email, password } = req.body;

    const { rows } = await pool.query(
      'SELECT * FROM users WHERE email = $1 AND active = true LIMIT 1',
      [email]
    );

    // Demo mode: allow hardcoded credentials when DB is not seeded
    const isDemoMode = process.env.NODE_ENV === 'development' && !rows.length;
    const demoUsers = {
      'admin@sentinelbim.io': { id: 'demo-admin', name: 'Admin User', role: 'admin', password: 'demo1234' },
      'safety@sentinelbim.io': { id: 'demo-safety', name: 'Safety Officer', role: 'safety', password: 'demo1234' },
      'engineer@sentinelbim.io': { id: 'demo-eng', name: 'Site Engineer', role: 'engineer', password: 'demo1234' },
    };

    let user = rows[0] || (isDemoMode ? demoUsers[email] : null);
    if (!user) return res.status(401).json({ message: 'Invalid credentials' });

    const valid = user.password_hash
      ? await bcrypt.compare(password, user.password_hash)
      : (isDemoMode && password === user.password);

    if (!valid) return res.status(401).json({ message: 'Invalid credentials' });

    const token = jwt.sign(
      { id: user.id, role: user.role, name: user.name },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
    );

    logger.info(`Login: ${email} [${user.role}]`);
    res.json({ token, user: { id: user.id, name: user.name, role: user.role } });
  } catch (err) { next(err); }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  // JWT is stateless; client discards the token
  // In production: add to Redis denylist until expiry
  res.json({ ok: true });
});

// POST /api/auth/refresh — issue a fresh token for still-valid sessions
router.post('/refresh', require('../middleware/auth').authenticate, (req, res) => {
  const { id, role, name } = req.user;
  const token = jwt.sign(
    { id, role, name },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '8h' }
  );
  res.json({ token });
});

module.exports = router;
