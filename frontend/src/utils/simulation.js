/**
 * SentinelBIM — Client-Side Simulation Engine
 * Drives worker/equipment positions locally when no live WebSocket feed
 * is available, or blends WS data with physics for smooth interpolation.
 */

const TICK_MS = 500;
const SITE_BOUNDS = { x: [-45, 45], z: [-45, 45] };

class SimEngine {
  constructor() {
    this.workers = [];
    this.equipment = [];
    this.tickListeners = [];
    this.alertListeners = [];
    this._intervalId = null;
    this._tick = 0;
  }

  init(workerCount = 15, equipmentCount = 4) {
    this.workers = Array.from({ length: workerCount }, (_, i) => ({
      id: i,
      name: `W${String(i + 1).padStart(2, '0')}`,
      x: (Math.random() - 0.5) * 60,
      z: (Math.random() - 0.5) * 60,
      vx: (Math.random() - 0.5) * 0.06,
      vz: (Math.random() - 0.5) * 0.06,
      hasPPE: Math.random() > 0.2,
      zone: ['Level-1', 'Level-2', 'Perimeter', 'Crane Zone', 'Foundation'][i % 5],
      riskScore: Math.random(),
    }));
    return this;
  }

  start() {
    if (this._intervalId) return;
    this._intervalId = setInterval(() => this._step(), TICK_MS);
    return this;
  }

  stop() {
    clearInterval(this._intervalId);
    this._intervalId = null;
  }

  on(event, cb) {
    if (event === 'tick') this.tickListeners.push(cb);
    if (event === 'alert') this.alertListeners.push(cb);
    return this;
  }

  getWorkers() { return this.workers; }

  // Apply live WS position update to a specific worker
  applyWSUpdate(workerId, x, z) {
    const w = this.workers.find(w => w.id === workerId);
    if (w) { w.x = x; w.z = z; }
  }

  _step() {
    this._tick++;
    this.workers.forEach(w => {
      w.x += w.vx + (Math.random() - 0.5) * 0.02;
      w.z += w.vz + (Math.random() - 0.5) * 0.02;
      if (w.x < SITE_BOUNDS.x[0] || w.x > SITE_BOUNDS.x[1]) w.vx *= -1;
      if (w.z < SITE_BOUNDS.z[0] || w.z > SITE_BOUNDS.z[1]) w.vz *= -1;
      w.x = Math.max(SITE_BOUNDS.x[0], Math.min(SITE_BOUNDS.x[1], w.x));
      w.z = Math.max(SITE_BOUNDS.z[0], Math.min(SITE_BOUNDS.z[1], w.z));
    });

    // Proximity alert check (crane zone)
    const craneBase = { x: 18, z: 0 };
    this.workers.forEach(w => {
      const dist = Math.hypot(w.x - craneBase.x, w.z - craneBase.z);
      if (dist < 22 && Math.random() < 0.02) {
        this.alertListeners.forEach(cb => cb({
          type: 'PROXIMITY_CRANE',
          worker: w,
          distance: dist.toFixed(1),
          severity: 'critical',
          timestamp: new Date().toISOString(),
        }));
      }
    });

    this.tickListeners.forEach(cb => cb({ tick: this._tick, workers: this.workers }));
  }
}

export const Sim = new SimEngine();
window.Sim = Sim; // expose for legacy inline scripts
