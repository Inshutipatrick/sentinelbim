'use strict';
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { getRedis } = require('../utils/redis');
const { pool } = require('../utils/db');
const logger = require('../utils/logger');

let io;

function initWebSocket(server) {
  io = new Server(server, {
    cors: { origin: process.env.FRONTEND_URL, credentials: true },
    pingInterval: 10000,
    pingTimeout: 5000,
  });

  // JWT auth middleware
  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) return next(new Error('Unauthorized'));
    try {
      socket.user = jwt.verify(token, process.env.JWT_SECRET);
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    logger.info(`WS connect: ${socket.user.name} [${socket.id}]`);

    // Join site room
    socket.on('join:site', (siteId) => {
      socket.join(`site:${siteId}`);
      socket.currentSite = siteId;
    });

    socket.on('disconnect', () => {
      logger.info(`WS disconnect: ${socket.id}`);
    });
  });

  // ── Simulation tick ──────────────────────────────────────
  startSimulationBroadcast();

  return io;
}

// Broadcast synthetic worker position updates every 500ms
function startSimulationBroadcast() {
  const workers = Array.from({ length: 15 }, (_, i) => ({
    id: `w${i + 1}`,
    x: (Math.random() - 0.5) * 60,
    z: (Math.random() - 0.5) * 60,
    vx: (Math.random() - 0.5) * 0.06,
    vz: (Math.random() - 0.5) * 0.06,
    hasPPE: Math.random() > 0.2,
    zone: ['Level-1', 'Level-2', 'Perimeter', 'Crane Zone', 'Foundation'][i % 5],
  }));

  let craneAngle = 0;
  let tick = 0;

  setInterval(() => {
    tick++;
    craneAngle += 0.004;

    // Update worker positions
    workers.forEach(w => {
      w.x += w.vx + (Math.random() - 0.5) * 0.02;
      w.z += w.vz + (Math.random() - 0.5) * 0.02;
      if (Math.abs(w.x) > 45) w.vx *= -1;
      if (Math.abs(w.z) > 45) w.vz *= -1;
    });

    // Broadcast to all connected clients
    if (io) {
      io.emit('worker:positions', { workers: workers.map(w => ({ id:w.id, x:w.x, z:w.z })), tick });
      io.emit('crane:angle', { angle: craneAngle, tick });

      // Periodic stats
      if (tick % 10 === 0) {
        const craneWorkers = workers.filter(w => Math.hypot(w.x - 18, w.z) < 22);
        if (craneWorkers.length > 0) {
          io.emit('alert:new', {
            id: `alert-${tick}`,
            type: 'PROXIMITY_CRANE',
            severity: 'critical',
            message: `${craneWorkers.length} worker(s) in crane sweep zone`,
            workers: craneWorkers.map(w => w.id),
            ts: new Date().toISOString(),
          });
        }
      }
    }
  }, 500);
}

function broadcast(event, data, room) {
  if (!io) return;
  if (room) io.to(room).emit(event, data);
  else io.emit(event, data);
}

module.exports = { initWebSocket, broadcast };
