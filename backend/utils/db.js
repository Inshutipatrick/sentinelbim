'use strict';
const { Pool } = require('pg');
const logger = require('./logger');

const pool = new Pool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME     || 'sentinelbim',
  user:     process.env.DB_USER     || 'sentinel',
  password: process.env.DB_PASSWORD,
  max: 20,
  idleTimeoutMillis:     30_000,
  connectionTimeoutMillis: 5_000,
  statement_timeout:     30_000,   // kill runaway queries after 30s
});

pool.on('error', (err) => logger.error('PG pool error:', err.message));
pool.on('connect', () => logger.debug('PG new client connected'));

/**
 * Verify DB connectivity with exponential-backoff retries.
 * @param {number} retries
 */
async function connectDB(retries = 5) {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const client = await pool.connect();
      await client.query('SELECT 1');
      client.release();
      logger.info('Database connected successfully');
      return;
    } catch (err) {
      const delay = 1000 * Math.pow(2, attempt - 1);   // 1s, 2s, 4s…
      logger.warn(`DB connection attempt ${attempt}/${retries} failed: ${err.message}. Retrying in ${delay}ms…`);
      if (attempt === retries) throw err;
      await new Promise(r => setTimeout(r, delay));
    }
  }
}

module.exports = { pool, connectDB };
