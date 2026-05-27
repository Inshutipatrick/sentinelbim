'use strict';
/**
 * SentinelBIM — Unit Tests: Alert Engine Proximity Logic
 * Tests the spatial distance computations and alert generation
 * Author: T. Inshuti Abed Patrick · Nankai University
 */
const assert = require('assert');

// Pure proximity calculation (mirrors the SQL ST_Distance logic for unit testing)
function euclideanDistance(x1, z1, x2, z2) {
  return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(z2 - z1, 2));
}

function isInCraneSweep(workerX, workerZ, craneX, craneZ, boomAngle, sweepRadius, halfAngle) {
  const dx = workerX - craneX, dz = workerZ - craneZ;
  const dist = Math.sqrt(dx * dx + dz * dz);
  if (dist > sweepRadius || dist < 1) return false;
  const wAngle = Math.atan2(dz, dx);
  let diff = Math.abs(wAngle - (boomAngle - Math.PI / 2));
  while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
  return diff < halfAngle;
}

// ── Tests ────────────────────────────────────────────────────
describe('Proximity Engine', () => {
  it('calculates Euclidean distance correctly', () => {
    assert.strictEqual(euclideanDistance(0,0,3,4), 5);
    assert.strictEqual(euclideanDistance(0,0,0,0), 0);
    assert.ok(Math.abs(euclideanDistance(1,1,4,5) - 5) < 0.001);
  });

  it('detects worker within equipment proximity threshold', () => {
    const threshold = 2.0;
    assert.ok(euclideanDistance(10,10, 10.5, 10.5) < threshold, 'Close worker should trigger');
    assert.ok(euclideanDistance(10,10, 15, 15) > threshold, 'Far worker should not trigger');
  });

  it('detects worker in crane sweep sector', () => {
    // Crane at (18,0), boom pointing along -X (angle=0 rad → boomDir = -Y direction)
    assert.ok(isInCraneSweep(18, 15, 18, 0, 0, 22, 0.45), 'Worker at crane radius in sweep = danger');
    assert.ok(!isInCraneSweep(18, 25, 18, 0, 0, 22, 0.45), 'Worker beyond crane radius = safe');
    assert.ok(!isInCraneSweep(-10, 0, 18, 0, 0, 22, 0.45), 'Worker opposite side = safe');
  });

  it('excludes worker at crane base from sweep', () => {
    assert.ok(!isInCraneSweep(18, 0.5, 18, 0, 0, 22, 0.45), 'Worker at mast base excluded');
  });
});

describe('Sensor Packet Validation', () => {
  function validatePacket(p) {
    return p && typeof p.tag === 'string' &&
      typeof p.x === 'number' && typeof p.z === 'number' &&
      isFinite(p.x) && isFinite(p.z) &&
      Math.abs(p.x) < 500 && Math.abs(p.z) < 500;
  }

  it('accepts valid packet', () => {
    assert.ok(validatePacket({ tag:'W-001', x:12.4, z:-5.2, rssi:-72 }));
  });
  it('rejects missing tag', () => {
    assert.ok(!validatePacket({ x:12.4, z:-5.2 }));
  });
  it('rejects out-of-bounds coordinates', () => {
    assert.ok(!validatePacket({ tag:'W-001', x:9999, z:0 }));
  });
  it('rejects non-finite coordinates', () => {
    assert.ok(!validatePacket({ tag:'W-001', x:NaN, z:0 }));
    assert.ok(!validatePacket({ tag:'W-001', x:Infinity, z:0 }));
  });
});

if (require.main === module) {
  console.log('Run with: npx jest tests/unit/alertEngine.test.js');
}
