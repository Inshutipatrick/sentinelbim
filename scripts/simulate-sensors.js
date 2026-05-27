#!/usr/bin/env node
/**
 * SentinelBIM — Sensor Simulator
 * Sends synthetic UWB position packets to the TCP ingest port.
 * Useful for testing the backend sensor ingest pipeline without hardware.
 * Author: T. Inshuti Abed Patrick · Nankai University
 * Usage: node scripts/simulate-sensors.js [--workers 15] [--hz 2]
 */
'use strict';
const net = require('net');

const INGEST_HOST = process.env.INGEST_HOST || 'localhost';
const INGEST_PORT = parseInt(process.env.INGEST_PORT || '4001');
const NUM_WORKERS = parseInt(process.argv.find(a => a.startsWith('--workers='))?.split('=')[1] || '15');
const HZ          = parseInt(process.argv.find(a => a.startsWith('--hz='))?.split('=')[1] || '2');
const INTERVAL_MS = Math.round(1000 / HZ);

// Worker state
const workers = Array.from({ length: NUM_WORKERS }, (_, i) => ({
  tag: `W-${String(i+1).padStart(3,'0')}`,
  x: (Math.random() - 0.5) * 60,
  z: (Math.random() - 0.5) * 60,
  vx: (Math.random() - 0.5) * 0.08,
  vz: (Math.random() - 0.5) * 0.08,
  rssi: -60 - Math.floor(Math.random() * 30),
  battery: 60 + Math.floor(Math.random() * 40),
}));

let socket = null;
let connected = false;

function connect() {
  socket = new net.Socket();
  socket.connect(INGEST_PORT, INGEST_HOST, () => {
    connected = true;
    console.log(`[SIM] Connected to sensor ingest at ${INGEST_HOST}:${INGEST_PORT}`);
    console.log(`[SIM] Simulating ${NUM_WORKERS} workers at ${HZ}Hz`);
  });
  socket.on('error', (e) => { console.error('[SIM] Socket error:', e.message); connected = false; });
  socket.on('close', () => { connected = false; setTimeout(connect, 2000); });
}

function tick() {
  if (!connected) return;
  workers.forEach(w => {
    w.x += w.vx + (Math.random() - 0.5) * 0.02;
    w.z += w.vz + (Math.random() - 0.5) * 0.02;
    if (Math.abs(w.x) > 45) w.vx *= -1;
    if (Math.abs(w.z) > 45) w.vz *= -1;
    const packet = JSON.stringify({
      anchor: 'UWB-01',
      tag: w.tag,
      x: parseFloat(w.x.toFixed(3)),
      z: parseFloat(w.z.toFixed(3)),
      rssi: w.rssi,
      battery: w.battery,
      ts: Date.now(),
    });
    socket.write(packet + '\n');
  });
}

connect();
setInterval(tick, INTERVAL_MS);
