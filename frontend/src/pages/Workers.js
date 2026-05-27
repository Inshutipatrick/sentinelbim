/**
 * SentinelBIM — Workers Page Module
 * Live worker tracking with PPE status, zone info, and position data.
 * Role-aware: Safety + Admin can update PPE; Engineer read-only.
 *
 * Author: T. Inshuti Abed Patrick · Nankai University
 */
import { api } from '../utils/api.js';
import { ws } from '../utils/websocket.js';
import { WorkerList } from '../components/WorkerList.js';

export class WorkersPage {
  constructor(container, { role }) {
    this.container = container;
    this.role = role;
    this._workers = [];
    this._list = null;
    this._unsubs = [];
    this._canEdit = ['admin', 'safety'].includes(role);
  }

  async mount() {
    this.container.innerHTML = this._html();
    this._list = new WorkerList(
      this.container.querySelector('#worker-list-container'),
      { onSelect: (w) => this._showDetail(w) }
    );
    this._bindSearch();
    await this._load();
    this._subscribeWS();
  }

  unmount() {
    this._unsubs.forEach(fn => fn());
    this._list = null;
  }

  async _load() {
    this._setLoading(true);
    try {
      const data = await api.getWorkers({ site: 'alpha' });
      this._workers = data.workers;
      this._list.setWorkers(this._workers);
      this._updateStats();
    } catch (e) {
      this.container.querySelector('#worker-list-container').innerHTML =
        `<div style="padding:20px;color:var(--red);font-size:12px">&#9888; Failed to load workers: ${e.message}</div>`;
    }
    this._setLoading(false);
  }

  _subscribeWS() {
    this._unsubs.push(
      ws.on('worker:positions', ({ workers }) => {
        workers.forEach(({ id, x, z }) => {
          const w = this._workers.find(w => String(w.id) === String(id));
          if (w) { w.x = x; w.z = z; w.lastSeen = new Date().toISOString(); }
        });
        this._list?.setWorkers(this._workers);
        this._updateStats();
      }),
      ws.on('worker:ppe', ({ id, hasPPE }) => {
        const w = this._workers.find(w => String(w.id) === String(id));
        if (w) { w.hasPPE = hasPPE; this._list?.setWorkers(this._workers); this._updateStats(); }
      })
    );
  }

  _updateStats() {
    const violations = this._workers.filter(w => !w.hasPPE).length;
    const el = id => this.container.querySelector(`#${id}`);
    if (el('w-count'))      el('w-count').textContent = this._workers.length;
    if (el('w-ppe-ok'))     el('w-ppe-ok').textContent = this._workers.length - violations;
    if (el('w-ppe-bad'))    el('w-ppe-bad').textContent = violations;
  }

  _bindSearch() {
    const inp = this.container.querySelector('#worker-search');
    inp?.addEventListener('input', () => this._list?.setFilter(inp.value));
  }

  _setLoading(v) {
    const btn = this.container.querySelector('#w-refresh');
    if (btn) btn.textContent = v ? 'Loading…' : '&#8635; Refresh';
  }

  async _showDetail(worker) {
    if (!worker) return;
    const panel = this.container.querySelector('#worker-detail');
    if (!panel) return;
    panel.innerHTML = `
      <div style="padding:14px">
        <div style="font-weight:600;font-size:14px;margin-bottom:6px">${worker.name}</div>
        <div style="font-size:11px;color:var(--tm);margin-bottom:10px;font-family:'IBM Plex Mono',monospace">
          Zone: ${worker.zone || '—'} &nbsp;|&nbsp; PPE: ${worker.hasPPE ? '&#x2714; Compliant' : '&#x2718; Violation'}
          &nbsp;|&nbsp; Risk: ${worker.riskLevel || '—'}
        </div>
        <div style="font-size:10px;color:var(--tm)">Position: (${(worker.x||0).toFixed(1)}, ${(worker.z||0).toFixed(1)})</div>
        <div style="font-size:10px;color:var(--tm);margin-bottom:12px">Last seen: ${worker.lastSeen ? new Date(worker.lastSeen).toLocaleString() : '—'}</div>
        ${this._canEdit ? `
        <button class="btn-sm ${worker.hasPPE ? '' : 'btn-primary'}" onclick="window._wTogglePPE('${worker.id}',${!worker.hasPPE})">
          ${worker.hasPPE ? 'Mark PPE Violation' : 'Mark PPE Compliant'}
        </button>` : ''}
      </div>`;

    window._wTogglePPE = async (id, val) => {
      await api.updateWorkerPPE(id, val);
      await this._load();
    };
  }

  _html() {
    return `
    <div style="padding:20px">
      <div class="ph">
        <div><h1>Worker Tracking</h1><p>Live IoT-BIM position monitoring \xb7 PPE compliance \xb7 Zone assignment</p></div>
        <div style="display:flex;gap:8px">
          <input id="worker-search" placeholder="Search name or zone…"
            style="padding:7px 12px;background:var(--bgc);border:1px solid var(--bdr);border-radius:var(--rs);
            color:var(--tp);font-size:12px;width:200px;outline:none;font-family:inherit" />
          <button id="w-refresh" class="btn-sm" onclick="this.getRootNode().host?null:null">&#8635; Refresh</button>
        </div>
      </div>
      <div class="g4" style="margin-bottom:14px">
        <div class="card"><div class="ct">Total Workers</div><div class="mv" id="w-count" style="color:var(--cyan)">—</div></div>
        <div class="card"><div class="ct">PPE Compliant</div><div class="mv" id="w-ppe-ok" style="color:var(--green)">—</div></div>
        <div class="card"><div class="ct">PPE Violations</div><div class="mv" id="w-ppe-bad" style="color:var(--red)">—</div></div>
        <div class="card"><div class="ct">Active Now</div><div class="mv" style="color:var(--amber)">Live</div></div>
      </div>
      <div class="g2">
        <div class="card" style="padding:0;overflow:hidden">
          <div style="padding:10px 14px;border-bottom:1px solid var(--bdr)"><div class="ct">All Workers</div></div>
          <div id="worker-list-container" style="height:420px;overflow-y:auto">
            <div style="padding:20px;text-align:center;color:var(--tm);font-size:12px">Loading…</div>
          </div>
        </div>
        <div class="card" style="padding:0;overflow:hidden">
          <div style="padding:10px 14px;border-bottom:1px solid var(--bdr)"><div class="ct">Worker Detail</div></div>
          <div id="worker-detail" style="color:var(--tm);padding:20px;font-size:12px">Select a worker to view details.</div>
        </div>
      </div>
    </div>`;
  }
}
