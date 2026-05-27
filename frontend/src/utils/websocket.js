/**
 * SentinelBIM — WebSocket Manager
 * Connects to the backend Socket.io server and dispatches live events
 * to registered listeners. Handles reconnection automatically.
 */

const WS_URL = import.meta.env.VITE_WS_URL || window.location.origin;

class WSManager {
  constructor() {
    this.socket = null;
    this.listeners = {};
    this.connected = false;
    this.reconnectDelay = 1000;
  }

  connect(token) {
    // Dynamic import of socket.io-client (loaded from CDN in production)
    const io = window.io;
    if (!io) { console.error('Socket.io client not loaded'); return; }

    this.socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnectionDelay: this.reconnectDelay,
    });

    this.socket.on('connect', () => {
      this.connected = true;
      this._emit('connect', { id: this.socket.id });
      console.log('[WS] Connected:', this.socket.id);
    });

    this.socket.on('disconnect', (reason) => {
      this.connected = false;
      this._emit('disconnect', { reason });
    });

    // ── Live data events ──────────────────────────────────
    ['worker:position', 'worker:ppe', 'equipment:position',
     'alert:new', 'alert:resolved', 'crane:angle',
     'sensor:reading', 'site:stats', 'incident:new',
     'evacuation:start', 'evacuation:cancel',
    ].forEach(event => {
      this.socket.on(event, (data) => this._emit(event, data));
    });
  }

  on(event, cb) {
    if (!this.listeners[event]) this.listeners[event] = [];
    this.listeners[event].push(cb);
    return () => this.off(event, cb); // returns unsubscribe fn
  }

  off(event, cb) {
    if (!this.listeners[event]) return;
    this.listeners[event] = this.listeners[event].filter(fn => fn !== cb);
  }

  emit(event, data) {
    if (this.socket?.connected) this.socket.emit(event, data);
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
    this.connected = false;
  }

  _emit(event, data) {
    (this.listeners[event] || []).forEach(cb => cb(data));
    (this.listeners['*'] || []).forEach(cb => cb(event, data));
  }
}

export const ws = new WSManager();
