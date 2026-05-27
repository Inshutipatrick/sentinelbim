'use strict';
const Redis = require('ioredis');
const logger = require('./logger');

let redis;

async function connectRedis() {
  redis = new Redis({
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD || undefined,
    retryStrategy: (times) => Math.min(times * 100, 3000),
  });
  redis.on('error', (e) => logger.error('Redis error:', e.message));
  await redis.ping();
}

function getRedis() { return redis; }

module.exports = { connectRedis, getRedis };
