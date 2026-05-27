/**
 * SentinelBIM — useWorkers hook
 * Manages worker list state, live position updates from WebSocket,
 * and PPE compliance tracking.
 * Author: T. Inshuti Abed Patrick · Nankai University
 */
import { ws } from '../utils/websocket.js';
import { api } from '../utils/api.js';

export function useWorkers({ siteId = 'alpha', onUpdate } = {}) {
  const state = {
    workers: new Map(),  // id -> worker object
    ppeViolations: 0,
    loading: false,
    error: null,
  };

  // Subscribe to live position updates from WebSocket
  const unsubPositions = ws.on('worker:positions', ({ workers }) => {
    workers.forEach(({ id, x, z }) => {
      const w = state.workers.get(String(id));
      if (w) { w.x = x; w.z = z; w.lastSeen = new Date().toISOString(); }
    });
    if (onUpdate) onUpdate(_snapshot());
  });

  // Subscribe to PPE status changes
  const unsubPPE = ws.on('worker:ppe', ({ id, hasPPE }) => {
    const w = state.workers.get(String(id));
    if (w) {
      w.hasPPE = hasPPE;
      _recalcPPE();
      if (onUpdate) onUpdate(_snapshot());
    }
  });

  function _recalcPPE() {
    state.ppeViolations = Array.from(state.workers.values()).filter(w => !w.hasPPE).length;
  }

  function _snapshot() {
    return {
      workers: Array.from(state.workers.values()),
      ppeViolations: state.ppeViolations,
      loading: state.loading,
      error: state.error,
    };
  }

  async function load(params = {}) {
    state.loading = true;
    if (onUpdate) onUpdate(_snapshot());
    try {
      const data = await api.getWorkers({ site: siteId, ...params });
      state.workers.clear();
      data.workers.forEach(w => state.workers.set(String(w.id), w));
      _recalcPPE();
      state.loading = false;
    } catch (err) {
      state.error = err.message;
      state.loading = false;
    }
    if (onUpdate) onUpdate(_snapshot());
  }

  async function updatePPE(workerId, hasPPE) {
    await api.updateWorkerPPE(workerId, hasPPE);
  }

  function destroy() {
    unsubPositions();
    unsubPPE();
  }

  return { state: _snapshot, load, updatePPE, destroy };
}
