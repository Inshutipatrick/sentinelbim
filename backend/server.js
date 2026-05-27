'use strict';
require('dotenv').config();
const http = require('http');
const app = require('./app');
const { initWebSocket } = require('./services/websocket');
const { connectDB } = require('./utils/db');
const { connectRedis } = require('./utils/redis');
const logger = require('./utils/logger');

const PORT = process.env.PORT || 4000;

async function main() {
  try {
    await connectDB();
    logger.info('PostgreSQL connected');

    await connectRedis();
    logger.info('Redis connected');

    const server = http.createServer(app);
    initWebSocket(server);

    server.listen(PORT, () => {
      logger.info(`SentinelBIM API running on port ${PORT} [${process.env.NODE_ENV}]`);
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      logger.info('SIGTERM received — shutting down');
      server.close(() => process.exit(0));
    });
  } catch (err) {
    logger.error('Startup failed:', err);
    process.exit(1);
  }
}

main();
