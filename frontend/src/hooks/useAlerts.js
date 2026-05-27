/**
 * SentinelBIM — useAlerts hook
 * Manages the live alert stream, unread count, and acknowledgement state.
 * Subscribes to WebSocket 'alert:new' and 'alert:resolved' events.
 * Author: T. Inshuti Abed Patrick · Nankai University
 */
import { ws } from '../utils/websocket.js';
import { api } from '../utils/api.js';

export function useAlerts({ onNew, onUpdate } = {}) {
  const state = {
    alerts: [],
    unreadCount: 0,
    loading: false,
    error: null,
  };

  // Subscribe to live alert events
  const unsubNew = ws.on('alert:new', (alert) => {
    state.alerts.unshift(alert);
    state.unreadCount++;
    if (onNew) onNew(alert, state);
    if (onUpdate) onUpdate({ ...state });
  });

  const unsubResolved = ws.on('alert:resolved', ({ id }) => {
    const a = state.alerts.find(a => a.id === id);
    if (a) { a.resolvedAt = new Date().toISOString(); state.unreadCount = Math.max(0, state.unreadCount - 1); }
    if (onUpdate) onUpdate({ ...state });
  });

  // Load initial alert history from REST API
  async function load(params = {}) {
    state.loading = true;
    if (onUpdate) onUpdate({ ...state });
    try {
      const data = await api.getAlerts({ resolved: false, limit: 50, ...params });
      state.alerts = data.alerts;
      state.unreadCount = data.alerts.filter(a => !a.resolvedAt).length;
      state.loading = false;
      state.error = null;
    } catch (err) {
      state.error = err.message;
      state.loading = false;
    }
    if (onUpdate) onUpdate({ ...state });
  }

  // Acknowledge an alert
  async function acknowledge(alertId) {
    try {
      await api.acknowledgeAlert(alertId);
      const a = state.alerts.find(a => a.id === alertId);
      if (a) { a.resolvedAt = new Date().toISOString(); state.unreadCount = Math.max(0, state.unreadCount - 1); }
      if (onUpdate) onUpdate({ ...state });
    } catch (err) {
      console.error('Acknowledge failed:', err);
    }
  }

  function destroy() {
    unsubNew();
    unsubResolved();
  }

  return { state, load, acknowledge, destroy };
}
