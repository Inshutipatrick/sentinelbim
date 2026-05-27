/**
 * SentinelBIM — Dashboard Page Module
 * Renders the main dashboard with live KPI cards, alert stream, and charts.
 * All KPI cards are role-aware and navigate to their target pages.
 *
 * Author: T. Inshuti Abed Patrick · Nankai University
 */
import { api } from '../utils/api.js';
import { ws } from '../utils/websocket.js';

export class DashboardPage {
  constructor(container, { role, goRoleAware }) {
    this.container = container;
    this.role = role;
    this.goRoleAware = goRoleAware;
    this._unsubs = [];
    this._stats = { workers: 0, criticalAlerts: 0, ppeViolations: 0, confAvg: null };
  }

  async mount() {
    this.container.innerHTML = this._html();
    await this._loadStats();
    this._subscribeWS();
  }

  unmount() {
    this._unsubs.forEach(fn => fn());
  }

  async _loadStats() {
    try {
      const [siteStats, alerts] = await Promise.all([
        api.getSiteStats('alpha'),
        api.getAlerts({ resolved: false, limit: 50 }),
      ]);
      this._stats.workers = siteStats.workers?.total || 0;
      this._stats.criticalAlerts = alerts.alerts.filter(a => a.severity === 'critical').length;
      this._stats.ppeViolations = siteStats.workers?.total - siteStats.workers?.ppe_ok || 0;
      this._updateKPIs();
    } catch (e) {
      console.warn('Dashboard stats load failed (demo mode):', e.message);
    }
  }

  _subscribeWS() {
    this._unsubs.push(
      ws.on('alert:new', (alert) => {
        if (alert.severity === 'critical') {
          this._stats.criticalAlerts++;
          this._updateKPIs();
        }
        this._prependAlert(alert);
      }),
      ws.on('alert:resolved', () => {
        this._stats.criticalAlerts = Math.max(0, this._stats.criticalAlerts - 1);
        this._updateKPIs();
      })
    );
  }

  _updateKPIs() {
    const el = id => this.container.querySelector(`#${id}`);
    if (el('kpi-workers')) el('kpi-workers').textContent = this._stats.workers || '—';
    if (el('kpi-critical')) el('kpi-critical').textContent = this._stats.criticalAlerts;
  }

  _prependAlert(alert) {
    const feed = this.container.querySelector('#dash-alert-feed');
    if (!feed) return;
    const colors = { critical: '#ff5252', high: '#ffab40', medium: '#ce93d8', low: '#00e676' };
    const div = document.createElement('div');
    div.style.cssText = `padding:6px 10px;border-bottom:1px solid rgba(255,255,255,.05);
      font-size:11px;font-family:'IBM Plex Mono',monospace;color:${colors[alert.severity]||'#a8adc4'}`;
    div.textContent = `${new Date().toLocaleTimeString('en-US',{hour12:false})} [${alert.severity.toUpperCase()}] ${alert.message}`;
    feed.insertBefore(div, feed.firstChild);
    if (feed.children.length > 30) feed.lastChild.remove();
  }

  _html() {
    const kpiCard = (id, title, value, color, page, navId) => `
      <div class="card kpi-nav" onclick="goRoleAware('${page}','${navId}')" title="Go to ${title}">
        <div class="ct">${title}</div>
        <div class="mv" id="${id}" style="color:${color}">${value}</div>
        <div class="ml">Click to navigate <span class="kpi-arrow">&#x2192;</span></div>
      </div>`;

    return `
    <div style="padding:20px">
      <div style="margin-bottom:16px">
        <h1 style="font-size:20px;font-weight:700;margin-bottom:4px">Dashboard</h1>
        <p style="font-size:12px;color:var(--tm)">
          SentinelBIM IoT-BIM Safety Platform \xb7 T. Inshuti Abed Patrick \xb7 Nankai University
        </p>
      </div>
      <div class="g4" style="margin-bottom:12px">
        ${kpiCard('kpi-workers','Total Workers','—','var(--cyan)','workers','nav-workers')}
        ${kpiCard('kpi-ws','WS Messages/sec','0','var(--green)','websocket','nav-websocket')}
        ${kpiCard('kpi-critical','Critical Alerts','0','var(--red)','alerts','nav-alerts')}
        ${kpiCard('kpi-conf','AI Confidence','—','var(--purple)','anomalies','nav-anomalies')}
      </div>
      <div class="card">
        <div class="ch"><div class="ct">Live Alert Stream</div><span class="chip chon">LIVE</span></div>
        <div id="dash-alert-feed" style="height:200px;overflow-y:auto">
          <div style="padding:20px;text-align:center;color:var(--tm);font-size:12px">Waiting for alerts…</div>
        </div>
      </div>
    </div>`;
  }
}
