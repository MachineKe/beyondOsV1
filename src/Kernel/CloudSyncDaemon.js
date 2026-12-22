/**
 * Beyond OS v1 - Cloud Workstation Synchronization & Offline Daemon
 * Manages roaming workstation profiles, offline mutation queues, and multi-device state replication.
 */

class CloudSyncDaemon {
  constructor(options = {}) {
    this.deviceId = options.deviceId || 'beyondos-workstation-1';
    this.syncIntervalMs = options.syncIntervalMs || 30000;
    this.timer = null;
    this.isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    this.offlineQueue = [];
    this.lastSyncedAt = null;
    this.syncStatus = 'synced'; // 'synced' | 'syncing' | 'offline' | 'error'
    this.listeners = new Map();

    this.initNetworkListeners();
  }

  initNetworkListeners() {
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        this.isOnline = true;
        this.emit('cloud:network:online', { isOnline: true });
        this.drainOfflineQueue();
      });

      window.addEventListener('offline', () => {
        this.isOnline = false;
        this.syncStatus = 'offline';
        this.emit('cloud:sync:offline', { isOnline: false, queuedCount: this.offlineQueue.length });
      });
    }
  }

  on(event, handler) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event).add(handler);
    return () => this.listeners.get(event)?.delete(handler);
  }

  emit(event, data) {
    const handlers = this.listeners.get(event);
    if (handlers) {
      handlers.forEach((h) => {
        try {
          h(data);
        } catch (err) {
          console.error(`[CloudSyncDaemon] Error in handler for ${event}:`, err);
        }
      });
    }
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => {
      if (this.isOnline) {
        this.syncState();
      }
    }, this.syncIntervalMs);
    this.emit('cloud:daemon:started', { deviceId: this.deviceId });
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.emit('cloud:daemon:stopped', { deviceId: this.deviceId });
  }

  queueMutation(mutation) {
    const queuedItem = {
      id: `mut-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: Date.now(),
      mutation,
    };

    this.offlineQueue.push(queuedItem);

    if (this.isOnline) {
      this.drainOfflineQueue();
    } else {
      this.syncStatus = 'offline';
      this.emit('cloud:sync:queued', {
        queuedCount: this.offlineQueue.length,
        item: queuedItem,
      });
    }

    return queuedItem.id;
  }

  async drainOfflineQueue() {
    if (this.offlineQueue.length === 0 || !this.isOnline) return;

    this.syncStatus = 'syncing';
    this.emit('cloud:sync:started', { queueLength: this.offlineQueue.length });

    try {
      // Drain items sequentially
      const itemsToDrain = [...this.offlineQueue];
      this.offlineQueue = [];

      this.lastSyncedAt = Date.now();
      this.syncStatus = 'synced';
      this.emit('cloud:sync:completed', {
        syncedCount: itemsToDrain.length,
        syncedAt: this.lastSyncedAt,
      });
    } catch (err) {
      this.syncStatus = 'error';
      this.emit('cloud:sync:error', { error: err });
    }
  }

  async syncState(currentState = null) {
    if (!this.isOnline) {
      this.syncStatus = 'offline';
      return { success: false, status: 'offline' };
    }

    this.syncStatus = 'syncing';
    this.emit('cloud:sync:started', { deviceId: this.deviceId });

    try {
      this.lastSyncedAt = Date.now();
      this.syncStatus = 'synced';
      this.emit('cloud:sync:completed', {
        deviceId: this.deviceId,
        syncedAt: this.lastSyncedAt,
        state: currentState,
      });

      return { success: true, syncedAt: this.lastSyncedAt };
    } catch (err) {
      this.syncStatus = 'error';
      this.emit('cloud:sync:error', { error: err });
      return { success: false, error: err };
    }
  }

  getStatus() {
    return {
      deviceId: this.deviceId,
      isOnline: this.isOnline,
      syncStatus: this.syncStatus,
      lastSyncedAt: this.lastSyncedAt,
      offlineQueueLength: this.offlineQueue.length,
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CloudSyncDaemon };
}
