/**
 * SentinelBIM — AlertCard Component
 * Renders a single alert item with severity colour, type icon, and acknowledge button.
 * Author: T. Inshuti Abed Patrick · Nankai University
 */

/**
 * @param {Object} alert
 * @param {Function} onAcknowledge
 * @returns {HTMLElement}
 */
export function AlertCard(alert, onAcknowledge) {
  const colors = {
    critical: { bg: 'rgba(255,82,82,.1)', border: 'rgba(255,82,82,.3)', text: '#ff5252' },
    high:     { bg: 'rgba(255,171,64,.1)', border: 'rgba(255,171,64,.3)', text: '#ffab40' },
    medium:   { bg: 'rgba(206,147,216,.1)', border: 'rgba(206,147,216,.3)', text: '#ce93d8' },
    low:      { bg: 'rgba(0,188,212,.1)', border: 'rgba(0,188,212,.3)', text: '#00bcd4' },
  };
  const icons = {
    PROXIMITY_CRANE: '🏗',
    PROXIMITY_EQUIPMENT: '⚠',
    PPE_VIOLATION: '🦺',
    ZONE_BREACH: '🚫',
  };

  const c = colors[alert.severity] || colors.low;
  const icon = icons[alert.type] || '⚠';

  const el = document.createElement('div');
  el.style.cssText = `
    display:flex;align-items:flex-start;gap:10px;padding:8px 12px;
    background:${c.bg};border:1px solid ${c.border};border-radius:6px;
    margin-bottom:6px;font-family:'IBM Plex Mono',monospace;font-size:11px;
  `;

  el.innerHTML = `
    <span style="font-size:16px;flex-shrink:0;margin-top:1px">${icon}</span>
    <div style="flex:1;min-width:0">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:2px">
        <span style="font-weight:600;color:${c.text};text-transform:uppercase;font-size:10px">${alert.severity}</span>
        <span style="color:#5c6285;font-size:9px">${new Date(alert.ts || Date.now()).toLocaleTimeString('en-US',{hour12:false})}</span>
        ${alert.workerName ? `<span style="color:#a8adc4;font-size:10px">${alert.workerName}</span>` : ''}
      </div>
      <div style="color:#a8adc4;line-height:1.4">${alert.message}</div>
    </div>
    ${onAcknowledge ? `<button onclick="this.closest('[data-alert-id]')&&arguments[0]" 
      style="flex-shrink:0;padding:2px 8px;border-radius:3px;border:1px solid ${c.border};
      background:transparent;color:${c.text};font-size:9px;cursor:pointer;font-family:inherit">ACK</button>` : ''}
  `;

  el.dataset.alertId = alert.id;
  if (onAcknowledge) {
    el.querySelector('button')?.addEventListener('click', () => onAcknowledge(alert.id));
  }
  return el;
}
