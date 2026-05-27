'use strict';
const logger = require('../utils/logger');

module.exports = function errorHandler(err, req, res, next) {
  // express-validator errors
  if (err.type === 'field' || err.array) {
    return res.status(422).json({ message: 'Validation error', errors: err.array?.() || [err] });
  }

  const status = err.status || err.statusCode || 500;
  const message = status < 500 ? err.message : 'Internal server error';

  if (status >= 500) logger.error(`[${req.method}] ${req.path} → ${err.message}`, { stack: err.stack });

  res.status(status).json({ message, ...(process.env.NODE_ENV === 'development' ? { stack: err.stack } : {}) });
};
