/**
 * SentinelBIM — WorkerList Component
 * Renders a filterable, sortable list of worker rows with live PPE and zone status.
 * Author: T. Inshuti Abed Patrick · Nankai University
 */

export class WorkerList {
  constructor(container, options = {}) {
    this.container = container;
    this.workers = [];
    this.filter = '';
    this.onSelect = options.onSelect || null;
    this.render();
  }

  setWorkers(workers) {
    this.workers = workers;
    this.render();
  }

  setFilter(text) {
    this.filter = text.toLowerCase();
    this.render();
  }

  render() {
    const f = this.filter;
    const visible = f
      ? this.workers.filter(w => w.name.toLowerCase().includes(f) || w.zone?.toLowerCase().includes(f))
      : this.workers;

    this.container.innerHTML = visible.length === 0
      ? `<div style="padding:20px;text-align:center;color:#5c6285;font-size:12px">No workers match filter</div>`
      : visible.map(w => this._rowHTML(w)).join('');

    this.container.querySelectorAll('[data-worker-id]').forEach(row => {
      row.addEventListener('click', () => {
        const id = row.dataset.workerId;
        if (this.onSelect) this.onSelect(this.workers.find(w => w.id == id));
      });
    });
  }

  _rowHTML(w) {
    const riskColor = { critical: '#ff5252', high: '#ffab40', medium: '#ce93d8', low: '#00e676' };
    const ppeColor = w.hasPPE ? '#00e676' : '#ff5252';
    const ppeLabel = w.hasPPE ? '✓ PPE' : '✗ PPE';
    return `
      <div data-worker-id="${w.id}" style="
        display:flex;align-items:center;gap:10px;padding:8px 12px;
        border-bottom:1px solid rgba(255,255,255,.05);cursor:pointer;
        transition:background .12s;font-size:11px"
        onmouseover="this.style.background='rgba(255,255,255,.03)'"
        onmouseout="this.style.background=''">
        <div style="width:8px;height:8px;border-radius:50%;flex-shrink:0;
          background:${riskColor[w.riskLevel] || '#5c6285'}"></div>
        <div style="flex:1;min-width:0">
          <div style="font-weight:500;color:#e8eaf0">${w.name}</div>
          <div style="color:#5c6285;font-size:10px;font-family:'IBM Plex Mono',monospace">${w.zone || '—'}</div>
        </div>
        <span style="font-size:9.5px;padding:2px 7px;border-radius:3px;
          background:${w.hasPPE ? 'rgba(0,230,118,.1)' : 'rgba(255,82,82,.1)'};
          color:${ppeColor};border:1px solid ${ppeColor}40;font-family:'IBM Plex Mono',monospace">${ppeLabel}</span>
        <span style="font-size:9px;color:#5c6285;white-space:nowrap">
          ${w.lastSeen ? new Date(w.lastSeen).toLocaleTimeString('en-US',{hour12:false}) : '—'}
        </span>
      </div>`;
  }
}
