/**
 * SentinelBIM — API Client
 * Thin wrapper around fetch for all REST calls to the backend.
 */

const BASE = import.meta.env.VITE_API_URL || '/api';

async function request(method, path, body) {
  const token = localStorage.getItem('sbim_token');
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ message: res.statusText }));
    throw new Error(err.message || 'API error');
  }
  return res.json();
}

export const api = {
  // Auth
  login: (email, password, role) => request('POST', '/auth/login', { email, password, role }),
  logout: () => request('POST', '/auth/logout'),

  // Workers
  getWorkers: (siteId) => request('GET', `/workers?site=${siteId}`),
  getWorker: (id) => request('GET', `/workers/${id}`),
  updateWorkerPPE: (id, ppe) => request('PATCH', `/workers/${id}/ppe`, { ppe }),

  // Equipment
  getEquipment: (siteId) => request('GET', `/equipment?site=${siteId}`),

  // Alerts
  getAlerts: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request('GET', `/alerts${qs ? '?' + qs : ''}`);
  },
  acknowledgeAlert: (id) => request('POST', `/alerts/${id}/acknowledge`),

  // Incidents
  getIncidents: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request('GET', `/incidents${qs ? '?' + qs : ''}`);
  },
  createIncident: (data) => request('POST', '/incidents', data),
  getIncident: (id) => request('GET', `/incidents/${id}`),

  // Sites
  getSites: () => request('GET', '/sites'),
  getSiteStats: (siteId) => request('GET', `/sites/${siteId}/stats`),

  // Sensors
  getSensors: (siteId) => request('GET', `/sensors?site=${siteId}`),

  // NLP / AI
  nlpQuery: (query, sceneContext) => request('POST', '/ai/query', { query, sceneContext }),

  // OSHA export
  exportOSHA300: (params) => request('POST', '/reports/osha300', params),
  exportOSHA301: (incidentId) => request('GET', `/reports/osha301/${incidentId}`),

  // Analytics
  getRiskScore: (siteId) => request('GET', `/analytics/risk?site=${siteId}`),
  getHeatmapData: (siteId, hours) => request('GET', `/analytics/heatmap?site=${siteId}&hours=${hours}`),
};
