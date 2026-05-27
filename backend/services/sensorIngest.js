'use strict';
/**
 * SentinelBIM — Sensor Ingest Service
 * Listens on UDP/TCP for raw UWB/BLE position packets from IoT anchors.
 * Validates, transforms, and writes positions to PostgreSQL.
 * Publishes live worker positions via Socket.io.
 *
 * Packet format (JSON over TCP):
 *   { "anchor": "UWB-01", "tag": "W-001", "x": 12.4, "z": -5.2,
 *     "rssi": -72, "battery": 87, "ts": 1716000000000 }
 */
const net  = require('net');
const { pool } = require('../utils/db');
const { broadcast } = require('./websocket');
const logger = require('../utils/logger');

const INGEST_PORT   = parseInt(process.env.SENSOR_INGEST_PORT || '4001');
const BATCH_SIZE    = parseInt(process.env.SENSOR_BATCH_SIZE  || '100');
const FLUSH_INTERVAL= parseInt(process.env.SENSOR_FLUSH_INTERVAL_MS || '200');

let _batch = [];

function _validatePacket(p) {
  return p && typeof p.tag === 'string' &&
    typeof p.x === 'number' && typeof p.z === 'number' &&
    isFinite(p.x) && isFinite(p.z) &&
    Math.abs(p.x) < 500 && Math.abs(p.z) < 500;
}

async function _flushBatch() {
  if (!_batch.length) return;
  const b = _batch.splice(0, BATCH_SIZE);
  try {
    for (const p of b) {
      await pool.query(
        `UPDATE workers SET
           location = ST_SetSRID(ST_MakePoint($1,$2),4326),
           x=$1, z=$2, last_seen=NOW()
         WHERE id=$3 OR name=$3`,
        [p.x, p.z, p.tag]
      );
    }
    // Broadcast position batch to connected clients
    broadcast('worker:positions', {
      workers: b.map(p => ({ id: p.tag, x: p.x, z: p.z })),
      tick: Date.now(),
    });
  } catch (err) {
    logger.error('Sensor ingest flush error:', err.message);
  }
}

function startSensorIngest() {
  setInterval(_flushBatch, FLUSH_INTERVAL);

  const server = net.createServer((socket) => {
    let buf = '';
    socket.on('data', (chunk) => {
      buf += chunk.toString();
      const lines = buf.split('\n');
      buf = lines.pop();
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const packet = JSON.parse(line);
          if (_validatePacket(packet)) _batch.push(packet);
        } catch { /* malformed packet — skip */ }
      }
    });
    socket.on('error', () => {});
  });

  server.listen(INGEST_PORT, () => {
    logger.info(`Sensor ingest listening on TCP :${INGEST_PORT}`);
  });
}

module.exports = { startSensorIngest };
